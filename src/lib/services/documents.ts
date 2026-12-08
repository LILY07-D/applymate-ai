import "server-only";
import type { UserStore } from "@/lib/data";
import type { CoverLetter, TailoredResume, TailoredResumeContent } from "@/lib/types";
import { aiCoverLetter, aiTailorResume, draftToContent, profileForAI } from "@/lib/ai/claude";
import { withFallback } from "@/lib/ai/run";
import { baseContent, guardTailoredContent, heuristicTailor } from "@/lib/tailoring/tailor";
import { getProfile } from "./profile";
import { getPreferences } from "./preferences";
import { computeMatch, getMatch } from "./jobs";
import { logActivity } from "./activity";

async function loadContext(store: UserStore, jobId: string) {
  const [job, profile, prefs] = await Promise.all([store.collection("jobs").get(jobId), getProfile(store), getPreferences(store)]);
  if (!job) throw new Error("Job not found");
  if (!profile) throw new Error("Upload your CV first — tailoring needs your candidate profile.");
  return { job, profile, prefs };
}

export async function generateTailoredResume(store: UserStore, jobId: string): Promise<{ resume: TailoredResume; aiError?: string }> {
  const { job, profile } = await loadContext(store, jobId);
  const match = (await getMatch(store, jobId)) ?? (await computeMatch(store, jobId, { narrative: false }));
  let changeNotes: string[] = [];
  let warnings: string[] = [];
  const out = await withFallback(
    async () => {
      // Contact details are never needed for tailoring, so they're never sent.
      const draft = await aiTailorResume(profileForAI(profile, false), job, match?.matched_skills ?? []);
      changeNotes = draft.change_notes;
      const guarded = guardTailoredContent(profile, draftToContent(baseContent(profile), draft));
      warnings = guarded.warnings;
      return guarded.content;
    },
    () => {
      const h = heuristicTailor(profile, job);
      changeNotes = h.notes;
      warnings = [];
      return h.content;
    },
  );
  const existing = await store.collection("tailored_resumes").list({ where: { job_id: jobId } });
  const version = existing.reduce((m, r) => Math.max(m, r.version), 0) + 1;
  const resume = await store.collection("tailored_resumes").insert({
    job_id: jobId,
    profile_id: profile.id,
    version,
    label: `${job.company || "Job"} — ${job.title || "Tailored CV"} (v${version})`,
    content: out.value,
    change_notes: changeNotes,
    guard_warnings: warnings,
    method: out.method === "ai" ? "ai" : "heuristic",
    is_demo: job.is_demo ?? false,
  });
  await logActivity(store, "resume", `Generated tailored CV v${version} for ${job.title || "a job"}`, `/jobs/${jobId}?tab=cv`);
  return { resume, aiError: out.error };
}

export async function saveTailoredResume(store: UserStore, id: string, content: TailoredResumeContent) {
  const r = await store.collection("tailored_resumes").get(id);
  if (!r) throw new Error("Tailored CV not found");
  const profile = await getProfile(store);
  // Manual edits are allowed (it's your CV), but we still surface what isn't in your profile.
  const warnings = profile ? guardTailoredContent(profile, content).warnings.map((w) => `Check: ${w}`) : [];
  return store.collection("tailored_resumes").update(id, { content, guard_warnings: warnings });
}

function templateLetter(p: Awaited<ReturnType<typeof getProfile>>, job: { title: string; company: string; required_skills: string[]; responsibilities: string[] }, matched: string[]) {
  if (!p) return "";
  const recent = p.experience[0];
  const skills = matched.slice(0, 3);
  const bullet = recent?.bullets[0];
  const project = p.projects[0];
  return [
    "Dear Hiring Manager,",
    `I'd like to be considered for the ${job.title || "open"} role${job.company ? ` at ${job.company}` : ""}. ${recent ? `In my current work as ${recent.title}${recent.company ? ` at ${recent.company}` : ""}` : "In my work so far"}, I have built experience that lines up with what you're looking for${skills.length ? `, particularly ${skills.join(", ")}` : ""}.`,
    bullet ? `One example: ${bullet.replace(/\.$/, "")}. ${project ? `I also worked on ${project.name}${project.description ? ` — ${project.description.replace(/\.$/, "")}` : ""}.` : ""}` : project ? `A recent example is ${project.name}${project.description ? `: ${project.description}` : ""}.` : "",
    job.responsibilities[0] ? `I noticed the role involves ${job.responsibilities[0].charAt(0).toLowerCase() + job.responsibilities[0].slice(1).replace(/\.$/, "")}. That's the kind of work I want to keep doing, and I'd bring a practical, detail-focused approach to it.` : "",
    "Thank you for your time. I'd welcome the chance to talk about how I could contribute.",
    `Kind regards,\n${p.full_name || "[Your name]"}`,
  ].filter(Boolean).join("\n\n");
}

export async function generateCoverLetter(store: UserStore, jobId: string, tone: CoverLetter["tone"] = "professional"): Promise<{ letter: CoverLetter; aiError?: string }> {
  const { job, profile, prefs } = await loadContext(store, jobId);
  const match = await getMatch(store, jobId);
  const out = await withFallback(
    () => aiCoverLetter(profileForAI(profile, prefs.share_contact_details_with_ai), job, tone, profile.full_name),
    () => templateLetter(profile, job, match?.matched_skills ?? []),
  );
  const existing = await store.collection("cover_letters").list({ where: { job_id: jobId } });
  const version = existing.reduce((m, r) => Math.max(m, r.version), 0) + 1;
  const letter = await store.collection("cover_letters").insert({
    job_id: jobId, profile_id: profile.id, version, tone, body: out.value, method: out.method === "ai" ? "ai" : "template", is_demo: job.is_demo ?? false,
  });
  await logActivity(store, "letter", `Generated cover letter v${version} for ${job.title || "a job"}`, `/jobs/${jobId}?tab=letter`);
  return { letter, aiError: out.error };
}

export async function saveCoverLetter(store: UserStore, id: string, body: string) {
  if (body.length > 20000) throw new Error("Cover letter is too long.");
  return store.collection("cover_letters").update(id, { body });
}
