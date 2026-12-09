"use server";
import { z } from "zod";
import { getStore } from "@/lib/data";
import { computeMatch, createJob, deleteJob, reanalyseJob, recomputeAllMatches, updateJobFields } from "@/lib/services/jobs";
import { fetchJobPage, UrlImportError } from "@/lib/jobs/fetch-url";
import { greenhouseQuestions, searchAllSources, type DiscoveredJob, type SearchQuery } from "@/lib/jobs/sources";
import { JobInput } from "@/lib/validation";
import { getReadyToApply } from "@/lib/services/ready-to-apply";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { env } from "@/lib/env";
import { getPreferences } from "@/lib/services/preferences";
import { getProfile } from "@/lib/services/profile";
import { heuristicAnalyseJob } from "@/lib/ai/heuristics/job";
import { scoreMatch } from "@/lib/matching/score";
import { canonicalUrl, dedupeKey } from "@/lib/services/jobs";
import type { JobAnalysis, JobSource, WorkMode } from "@/lib/types";

function zodMsg(e: z.ZodError) {
  return e.issues[0]?.message ?? "Invalid input";
}

export async function createJobAction(input: unknown): Promise<ActionResult> {
  try {
    const data = JobInput.parse(input);
    const store = await getStore();
    const { job, duplicateOf, aiError } = await createJob(store, {
      description: data.description,
      source: "manual",
      hints: { title: data.title || undefined, company: data.company || undefined, location: data.location || undefined, application_url: data.application_url || undefined },
    });
    if (duplicateOf) return ok("This job is already saved — opening it.", { redirectTo: `/jobs/${job.id}` });
    return ok("Job analysed.", { redirectTo: `/jobs/${job.id}`, warning: aiError ? `AI analysis failed, offline engine used: ${aiError}` : undefined });
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: zodMsg(e) };
    return fail(e);
  }
}

export async function importJobUrlAction(url: string): Promise<ActionResult> {
  try {
    const page = await fetchJobPage(url);
    const s = page.structured;
    const store = await getStore();
    const hints: Partial<JobAnalysis> = { application_url: page.url };
    if (s?.title) hints.title = s.title;
    if (s?.company) hints.company = s.company;
    if (s?.location) hints.location = s.location;
    if (s?.remote) hints.work_mode = "remote";
    const { job, duplicateOf, aiError } = await createJob(store, { description: page.text, source: "url", source_url: page.url, posted_at: s?.datePosted ?? null, hints });
    if (duplicateOf) return ok("This job is already saved — opening it.", { redirectTo: `/jobs/${job.id}` });
    return ok("Job imported and analysed. Please check the extracted details.", { redirectTo: `/jobs/${job.id}`, warning: aiError ? `AI analysis failed, offline engine used: ${aiError}` : undefined });
  } catch (e) {
    if (e instanceof UrlImportError) return { ok: false, error: e.message };
    return fail(e);
  }
}

export async function reanalyseJobAction(jobId: string): Promise<ActionResult> {
  try {
    await reanalyseJob(await getStore(), jobId);
    return ok("Job re-analysed and match updated.");
  } catch (e) {
    return fail(e);
  }
}

export async function rematchJobAction(jobId: string): Promise<ActionResult> {
  try {
    const m = await computeMatch(await getStore(), jobId);
    if (!m) return { ok: false, error: "Upload your CV first to calculate a match." };
    return ok(`Match recalculated: ${m.score}/100.`);
  } catch (e) {
    return fail(e);
  }
}

export async function recomputeAllAction(): Promise<ActionResult> {
  try {
    const n = await recomputeAllMatches(await getStore());
    return ok(`Recalculated ${n} match${n === 1 ? "" : "es"}.`);
  } catch (e) {
    return fail(e);
  }
}

const JobEdit = z.object({
  title: z.string().max(200), company: z.string().max(200), location: z.string().max(200),
  work_mode: z.enum(["remote", "hybrid", "onsite", "unknown"]),
  min_years_experience: z.number().min(0).max(40).nullable(),
  required_skills: z.array(z.string().max(80)).max(80), preferred_skills: z.array(z.string().max(80)).max(80),
  salary: z.string().max(120).nullable(), application_url: z.string().max(1000).nullable(),
});

export async function updateJobAction(jobId: string, input: unknown): Promise<ActionResult> {
  try {
    const data = JobEdit.parse(input);
    await updateJobFields(await getStore(), jobId, data);
    return ok("Job details saved and match recalculated.");
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: zodMsg(e) };
    return fail(e);
  }
}

export async function deleteJobAction(jobId: string): Promise<ActionResult> {
  try {
    await deleteJob(await getStore(), jobId);
    return ok("Job deleted.", { redirectTo: "/jobs" });
  } catch (e) {
    return fail(e);
  }
}

/* ---------------- Discovery ---------------- */

export interface DiscoveryResult extends DiscoveredJob {
  estimated_score: number | null;
  already_saved_job_id: string | null;
  min_years: number | null;
  skills: string[];
}

const SearchInput = z.object({
  keywords: z.string().max(200).default(""),
  location: z.string().max(100).default(""),
  sources: z.array(z.enum(["greenhouse", "lever", "remotive", "arbeitnow", "jooble"])).min(1, "Choose at least one source"),
});

export async function searchJobsAction(input: unknown): Promise<{ ok: true; results: DiscoveryResult[]; errors: { source: string; message: string }[]; counts: Record<string, number>; diagnostics: string[] } | { ok: false; error: string }> {
  try {
    const q = SearchInput.parse(input);
    const store = await getStore();
    const [prefs, profile, saved] = await Promise.all([getPreferences(store), getProfile(store), store.collection("jobs").list()]);
    const sources = q.sources.filter((s) => env.enablePublicJobFeeds || (s !== "remotive" && s !== "arbeitnow")) as JobSource[];
    if (sources.includes("greenhouse") && prefs.greenhouse_boards.length === 0 && sources.length === 1) {
      return { ok: false, error: "Add at least one Greenhouse board in Settings → Job sources." };
    }
    if (!q.keywords?.trim() && q.sources.some((s) => s !== "greenhouse" && s !== "lever")) return { ok: false, error: "Type a job title or keywords first." };
    const query: SearchQuery = { keywords: q.keywords, location: q.location, greenhouseBoards: prefs.greenhouse_boards, leverCompanies: prefs.lever_companies };
    const { jobs, errors, counts, diagnostics } = await searchAllSources(query, sources);
    const results: DiscoveryResult[] = jobs.slice(0, 80).map((j) => {
      const analysis = heuristicAnalyseJob(j.description, { title: j.title, company: j.company, location: j.location, work_mode: j.work_mode });
      const dup = saved.find((s) => (s.external_id && s.external_id === j.external_id && s.source === j.source) || canonicalUrl(s.source_url) === canonicalUrl(j.url) || s.dedupe_key === dedupeKey(analysis));
      return {
        ...j,
        description: j.description.slice(0, 1200),
        estimated_score: profile ? scoreMatch(profile, analysis, prefs).score : null,
        already_saved_job_id: dup?.id ?? null,
        min_years: analysis.min_years_experience ?? null,
        skills: analysis.required_skills.slice(0, 8),
      };
    });
    results.sort((a, b) => (b.estimated_score ?? 0) - (a.estimated_score ?? 0));
    return { ok: true, results, errors, counts, diagnostics };
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: zodMsg(e) };
    return { ok: false, error: e instanceof Error ? e.message : "Search failed" };
  }
}

const SaveDiscovered = z.object({
  source: z.enum(["greenhouse", "lever", "remotive", "arbeitnow", "jooble"]), external_id: z.string().max(200), url: z.url(),
  title: z.string().max(300), company: z.string().max(200), location: z.string().max(200),
  work_mode: z.enum(["remote", "hybrid", "onsite", "unknown"]), posted_at: z.string().nullable(),
  keywords: z.string().max(200).default(""),
  /** Jooble only returns a snippet; it is used if the full page can't be fetched. */
  snippet: z.string().max(5000).default(""),
  salary: z.string().max(200).nullable().optional(),
});

type Saved = { ok: true; jobId: string; duplicate: boolean; note: string } | { ok: false; error: string };

/** Save a discovered job: fetch its full description from the source and analyse it. */
async function saveDiscovered(store: Awaited<ReturnType<typeof getStore>>, d: z.infer<typeof SaveDiscovered>): Promise<Saved> {
  const prefs = await getPreferences(store);
  if (d.source === "jooble") {
    // Jooble only gives a short snippet. Try the public job page for the full text
    // (same SSRF-guarded fetcher as URL import); fall back to the snippet.
    let description = d.snippet;
    try {
      const page = await fetchJobPage(d.url);
      if (page.text.length > description.length + 200) description = page.text;
    } catch { /* page may block bots or need a login: keep the snippet */ }
    if (description.trim().length < 40) return { ok: false, error: "This listing has too little text to analyse. Open it and paste the full description instead." };
    const { job, duplicateOf } = await createJob(store, {
      description, source: d.source, source_url: d.url, external_id: d.external_id, posted_at: d.posted_at,
      hints: { title: d.title, company: d.company, location: d.location, work_mode: d.work_mode as WorkMode, application_url: d.url, salary: d.salary ?? undefined },
    });
    const note = description === d.snippet ? "Only a summary of this job was available, so paste the full description on the job page for a more accurate result." : "";
    return { ok: true, jobId: job.id, duplicate: Boolean(duplicateOf), note };
  }
  const { jobs } = await searchAllSources(
    { keywords: d.source === "remotive" ? d.title : "", greenhouseBoards: prefs.greenhouse_boards, leverCompanies: prefs.lever_companies },
    [d.source],
  );
  const full = jobs.find((j) => j.external_id === d.external_id);
  if (!full) return { ok: false, error: "This posting is no longer available from the source." };
  const form_questions = d.source === "greenhouse" ? await greenhouseQuestions(d.external_id).catch(() => []) : [];
  const { job, duplicateOf } = await createJob(store, {
    description: full.description, source: d.source, source_url: d.url, external_id: d.external_id, posted_at: d.posted_at,
    hints: { title: d.title, company: d.company, location: d.location, work_mode: d.work_mode as WorkMode, application_url: d.url, salary: full.salary ?? undefined },
    form_questions,
  });
  return { ok: true, jobId: job.id, duplicate: Boolean(duplicateOf), note: "" };
}

export async function saveDiscoveredJobAction(input: unknown): Promise<ActionResult> {
  try {
    const d = SaveDiscovered.parse(input);
    const saved = await saveDiscovered(await getStore(), d);
    if (!saved.ok) return { ok: false, error: saved.error };
    return ok(saved.duplicate ? "Already saved." : `Saved and analysed.${saved.note ? ` ${saved.note}` : ""}`, { redirectTo: `/jobs/${saved.jobId}` });
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: zodMsg(e) };
    return fail(e);
  }
}

/**
 * One click from search results: save + analyse the job, then prepare the tailored CV,
 * cover letter and draft answers. Nothing is submitted; the user reviews, approves and
 * applies on the employer's site themselves.
 */
export async function getReadyToApplyFromSearchAction(input: unknown): Promise<ActionResult> {
  try {
    const d = SaveDiscovered.parse(input);
    const store = await getStore();
    const saved = await saveDiscovered(store, d);
    if (!saved.ok) return { ok: false, error: saved.error };
    const { applicationId, warning } = await getReadyToApply(store, saved.jobId);
    return ok("Your tailored CV, cover letter and answers are ready. Review them, then apply on the job site.", {
      redirectTo: `/applications/${applicationId}`,
      warning: [saved.note, warning].filter(Boolean).join(" ") || undefined,
    });
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: zodMsg(e) };
    return fail(e);
  }
}

/** Same as above for a job that is already saved. */
export async function getReadyToApplyAction(jobId: string): Promise<ActionResult> {
  try {
    const { applicationId, warning } = await getReadyToApply(await getStore(), jobId);
    return ok("Your tailored CV, cover letter and answers are ready. Review them, then apply on the job site.", { redirectTo: `/applications/${applicationId}`, warning });
  } catch (e) {
    return fail(e);
  }
}
