import type { Application, ApplicationAnswer, CandidateProfile, CoverLetter, Job, TailoredResume } from "@/lib/types";

/**
 * The data the ApplyMate browser extension reads from an APPROVED application page.
 * Only rendered after approval; files are links to ApplyMate's own download routes,
 * fetched by the extension with the user's session. Nothing here is sent anywhere else.
 */
export interface ExtensionPackage {
  version: 1;
  applicationId: string;
  job: { title: string; company: string; url: string | null };
  fields: Record<string, string>;
  answers: { question: string; answer: string }[];
  files: { resume?: { url: string; name: string }; cover_letter?: { url: string; name: string } };
}

const safe = (s: string) => s.replace(/[^\w\- ]+/g, "").trim();

export function buildExtensionPackage(app: Application, job: Job | null, answers: ApplicationAnswer[], profile: CandidateProfile | null, resume: TailoredResume | undefined, letter: CoverLetter | undefined): ExtensionPackage | null {
  if (app.review_state !== "approved") return null;
  const fields: Record<string, string> = {};
  for (const a of answers) if (a.field_key && a.answer?.trim()) fields[a.field_key] = a.answer.trim();
  if (profile?.full_name && !fields.full_name) fields.full_name = profile.full_name;
  if (letter?.body) fields.cover_letter = letter.body;
  return {
    version: 1,
    applicationId: app.id,
    job: { title: job?.title ?? "", company: job?.company ?? "", url: app.application_url ?? job?.application_url ?? job?.source_url ?? null },
    fields,
    answers: answers.filter((a) => !a.field_key && a.answer?.trim()).map((a) => ({ question: a.question, answer: a.answer.trim() })),
    files: {
      resume: resume ? { url: `/api/tailored/${resume.id}/pdf`, name: `${safe(`${resume.content.full_name || "CV"} - ${job?.company || "CV"}`)}.pdf` } : undefined,
      cover_letter: letter ? { url: `/api/letters/${letter.id}/pdf`, name: `${safe(`Cover letter - ${job?.company || "Job"}`)}.pdf` } : undefined,
    },
  };
}

/** JSON that is safe to place inside a <script type="application/json"> element. */
export function packageJson(pkg: ExtensionPackage) {
  return JSON.stringify(pkg).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}
