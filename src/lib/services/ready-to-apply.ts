import "server-only";
import type { UserStore } from "@/lib/data";
import { generateCoverLetter, generateTailoredResume } from "@/lib/services/documents";
import { prepareApplication } from "@/lib/services/applications";
import { updateApplicationMeta } from "@/lib/services/applications";

/**
 * Prepare everything needed to apply for a saved job: a tailored CV and cover letter
 * (only if none exist yet) and a draft application with answers. Never submits anything.
 */
export async function getReadyToApply(store: UserStore, jobId: string): Promise<{ applicationId: string; warning?: string }> {
  const warnings: string[] = [];
  const [resumes, letters] = await Promise.all([
    store.collection("tailored_resumes").list({ where: { job_id: jobId }, orderBy: "version" }),
    store.collection("cover_letters").list({ where: { job_id: jobId }, orderBy: "version" }),
  ]);
  const resume = resumes[0] ?? (await generateTailoredResume(store, jobId).then((r) => { if (r.aiError) warnings.push("AI unavailable, offline engine used."); return r.resume; }));
  const letter = letters[0] ?? (await generateCoverLetter(store, jobId).then((r) => { if (r.aiError) warnings.push("AI unavailable, offline engine used."); return r.letter; }));
  const { application, aiError } = await prepareApplication(store, jobId);
  if (aiError) warnings.push("AI unavailable, template answers used.");
  if (application.tailored_resume_id !== resume.id || application.cover_letter_id !== letter.id) {
    await updateApplicationMeta(store, application.id, { tailored_resume_id: application.tailored_resume_id ?? resume.id, cover_letter_id: application.cover_letter_id ?? letter.id });
  }
  return { applicationId: application.id, warning: [...new Set(warnings)].join(" ") || undefined };
}
