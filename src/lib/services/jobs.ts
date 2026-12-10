import "server-only";
import type { UserStore } from "@/lib/data";
import type { FormQuestion, Job, JobAnalysis, JobMatch, JobSource } from "@/lib/types";
import { heuristicAnalyseJob } from "@/lib/ai/heuristics/job";
import { aiAnalyseJob, aiMatchNarrative, profileForAI } from "@/lib/ai/claude";
import { withFallback } from "@/lib/ai/run";
import { uniqueSkills } from "@/lib/ai/heuristics/skills";
import { scoreMatch } from "@/lib/matching/score";
import { getProfile } from "./profile";
import { getPreferences } from "./preferences";
import { logActivity, notify } from "./activity";
import { isAIConfigured } from "@/lib/env";

export function normaliseForKey(s: string | null | undefined) {
  return (s ?? "")
    .toLowerCase()
    .replace(/\b(pvt|private|ltd|limited|inc|llc|gmbh|corp|corporation|co)\b\.?/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function canonicalUrl(u?: string | null) {
  if (!u) return "";
  try {
    const url = new URL(u);
    url.hash = "";
    for (const k of [...url.searchParams.keys()]) if (/^(utm_|ref|source|trk|gh_src|lever-source)/i.test(k)) url.searchParams.delete(k);
    return `${url.hostname.replace(/^www\./, "")}${url.pathname.replace(/\/$/, "")}${url.search}`.toLowerCase();
  } catch {
    return u.toLowerCase();
  }
}

/** Two postings with the same company + title + location are treated as duplicates. */
export function dedupeKey(job: Pick<JobAnalysis, "company" | "title" | "location">) {
  return [normaliseForKey(job.company), normaliseForKey(job.title), normaliseForKey(job.location).split(" ")[0] ?? ""].join("|");
}

export async function findDuplicate(store: UserStore, candidate: { dedupe_key: string; source_url?: string | null; external_id?: string | null; source: JobSource }) {
  const jobs = await store.collection("jobs").list();
  const url = canonicalUrl(candidate.source_url);
  return (
    jobs.find((j) => candidate.external_id && j.external_id === candidate.external_id && j.source === candidate.source) ??
    jobs.find((j) => url && canonicalUrl(j.source_url) === url) ??
    jobs.find((j) => j.dedupe_key === candidate.dedupe_key && !candidate.dedupe_key.startsWith("||")) ??
    null
  );
}

export async function analyseDescription(description: string, hints: Partial<JobAnalysis>) {
  const heuristic = heuristicAnalyseJob(description, hints);
  const out = await withFallback(async () => {
    const ai = await aiAnalyseJob(description, hints);
    return {
      ...ai,
      company: hints.company || ai.company,
      title: hints.title || ai.title,
      location: hints.location || ai.location,
      application_url: hints.application_url || ai.application_url,
      required_skills: uniqueSkills(ai.required_skills),
      preferred_skills: uniqueSkills(ai.preferred_skills),
    } satisfies JobAnalysis;
  }, () => heuristic);
  return { analysis: out.value, method: out.method === "ai" ? ("ai" as const) : ("heuristic" as const), error: out.error };
}

export interface CreateJobInput {
  description: string;
  source: JobSource;
  source_url?: string | null;
  external_id?: string | null;
  posted_at?: string | null;
  hints?: Partial<JobAnalysis>;
  form_questions?: FormQuestion[];
  is_demo?: boolean;
  /** compute the match immediately (default true) */
  match?: boolean;
}

export async function createJob(store: UserStore, input: CreateJobInput): Promise<{ job: Job; duplicateOf?: Job; aiError?: string }> {
  const description = input.description.trim();
  if (description.length < 50) throw new Error("The job description is too short to analyse (min 50 characters).");
  if (description.length > 60000) throw new Error("The job description is too long (max 60,000 characters).");
  const { analysis, method, error } = await analyseDescription(description, input.hints ?? {});
  const key = dedupeKey(analysis);
  const dup = await findDuplicate(store, { dedupe_key: key, source_url: input.source_url, external_id: input.external_id, source: input.source });
  if (dup) return { job: dup, duplicateOf: dup };

  const job = await store.collection("jobs").insert({
    ...analysis,
    source: input.source,
    source_url: input.source_url ?? null,
    external_id: input.external_id ?? null,
    description,
    posted_at: input.posted_at ?? null,
    dedupe_key: key,
    analysis_method: method,
    form_questions: input.form_questions ?? [],
    saved: true,
    is_demo: input.is_demo ?? false,
  });
  await logActivity(store, "job", `Saved job: ${job.title || "Untitled"}${job.company ? ` at ${job.company}` : ""}`, `/jobs/${job.id}`);
  if (input.match !== false) await computeMatch(store, job.id);
  return { job, aiError: error };
}

export async function reanalyseJob(store: UserStore, jobId: string) {
  const job = await store.collection("jobs").get(jobId);
  if (!job) throw new Error("Job not found");
  const { analysis, method } = await analyseDescription(job.description, { application_url: job.application_url ?? undefined });
  await store.collection("jobs").update(jobId, { ...analysis, analysis_method: method, dedupe_key: dedupeKey(analysis) });
  return computeMatch(store, jobId);
}

export async function updateJobFields(store: UserStore, jobId: string, patch: Partial<JobAnalysis>) {
  const current = await store.collection("jobs").get(jobId);
  if (!current) throw new Error("Job not found");
  const merged = { ...current, ...patch };
  await store.collection("jobs").update(jobId, { ...patch, dedupe_key: dedupeKey(merged) });
  return computeMatch(store, jobId);
}

export async function deleteJob(store: UserStore, jobId: string) {
  for (const c of ["job_matches", "tailored_resumes", "cover_letters", "interview_preps"] as const) await store.collection(c).removeWhere({ job_id: jobId });
  const apps = await store.collection("applications").list({ where: { job_id: jobId } });
  for (const a of apps) {
    await store.collection("application_answers").removeWhere({ application_id: a.id });
    await store.collection("applications").remove(a.id);
  }
  await store.collection("jobs").remove(jobId);
}

export async function getMatch(store: UserStore, jobId: string) {
  return store.collection("job_matches").findOne({ job_id: jobId });
}

/**
 * Compute (or recompute) the match for one job. The score is deterministic;
 * if AI is configured, Claude adds a plain-English explanation on top.
 */
export async function computeMatch(store: UserStore, jobId: string, opts: { narrative?: boolean } = {}): Promise<JobMatch | null> {
  const [job, profile, prefs] = await Promise.all([store.collection("jobs").get(jobId), getProfile(store), getPreferences(store)]);
  if (!job || !profile) return null;
  const result = scoreMatch(profile, job, prefs);
  let narrative_method: "ai" | "heuristic" = "heuristic";
  if (opts.narrative !== false && isAIConfigured()) {
    const n = await withFallback(
      () => aiMatchNarrative(profileForAI(profile, false), job, { score: result.score, breakdown: result.breakdown, matched: result.matched_skills, missing: result.missing_required_skills, gates: result.gates }),
      () => null,
    );
    if (n.value) {
      narrative_method = "ai";
      result.summary = n.value.summary;
      result.strengths = n.value.strengths.length ? n.value.strengths : result.strengths;
      result.concerns = n.value.concerns.length ? n.value.concerns : result.concerns;
      result.reasons_to_apply = n.value.reasons_to_apply.length ? n.value.reasons_to_apply : result.reasons_to_apply;
      // Gate outcomes are deterministic and must stay visible whatever the narrative says.
      const gateConcerns = result.gates.filter((g) => g.verdict !== "pass").map((g) => `${g.title}: ${g.detail}`);
      result.concerns = [...gateConcerns, ...result.concerns.filter((c) => !gateConcerns.includes(c))];
      if (result.gates.some((g) => g.verdict === "fail")) result.summary = `Hard stop: this job fails a work-eligibility or language check, so it's marked Skip. ${result.summary}`;
    }
  }
  const matches = store.collection("job_matches");
  const existing = await matches.findOne({ job_id: jobId });
  const data = { ...result, job_id: jobId, profile_id: profile.id, narrative_method, is_demo: job.is_demo ?? false };
  const saved = existing ? await matches.update(existing.id, data) : await matches.insert(data);
  if (!existing && result.score >= (prefs.strong_match_threshold ?? 75) && result.recommendation !== "skip") {
    await notify(store, { kind: "match", title: `Strong match: ${job.title}`, body: `${job.company || "A company"} — ${result.score}/100`, link: `/jobs/${job.id}`, is_demo: job.is_demo ?? false });
  }
  return saved;
}

export async function recomputeAllMatches(store: UserStore) {
  const jobs = await store.collection("jobs").list();
  for (const j of jobs) await computeMatch(store, j.id, { narrative: false });
  return jobs.length;
}

export interface JobWithMatch extends Job {
  match: JobMatch | null;
}

export async function listJobsWithMatches(store: UserStore): Promise<JobWithMatch[]> {
  const [jobs, matches] = await Promise.all([store.collection("jobs").list(), store.collection("job_matches").list()]);
  const byJob = new Map(matches.map((m) => [m.job_id, m]));
  return jobs.map((j) => ({ ...j, match: byJob.get(j.id) ?? null }));
}
