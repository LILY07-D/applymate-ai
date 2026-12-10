import "server-only";
import type { UserStore } from "@/lib/data";
import type { Application, ApplicationAnswer, ApplicationStatus, CandidateProfile, Job } from "@/lib/types";
import { APPLICATION_STATUSES, STATUS_LABELS } from "@/lib/types";
import { aiScreeningAnswers, profileForAI } from "@/lib/ai/claude";
import { withFallback } from "@/lib/ai/run";
import { getProfile } from "./profile";
import { getPreferences } from "./preferences";
import { getMatch } from "./jobs";
import { logActivity, notify } from "./activity";
import { addDays, MAX_FOLLOW_UPS, sentFollowUps } from "@/lib/followups";

export const COMMON_SCREENING_QUESTIONS = [
  "Why are you interested in this role?",
  "Why are you a good fit for this position?",
  "What is your notice period / earliest start date?",
  "What are your salary expectations?",
  "Are you legally authorised to work in the job's location?",
];

/** Standard fields that most application forms ask for, filled only from your profile. */
export function standardFields(p: CandidateProfile | null): { key: string; question: string; answer: string }[] {
  if (!p) return [];
  const [first, ...rest] = (p.full_name || "").split(" ");
  const current = p.experience.find((e) => e.is_current) ?? p.experience[0];
  return [
    { key: "first_name", question: "First name", answer: first ?? "" },
    { key: "last_name", question: "Last name", answer: rest.join(" ") },
    { key: "email", question: "Email", answer: p.email },
    { key: "phone", question: "Phone", answer: p.phone },
    { key: "location", question: "Current location", answer: p.location },
    { key: "linkedin", question: "LinkedIn profile", answer: p.linkedin_url ?? "" },
    { key: "website", question: "Website / portfolio", answer: p.portfolio_url ?? "" },
    { key: "current_title", question: "Current job title", answer: current?.title ?? "" },
    { key: "current_company", question: "Current company", answer: current?.company ?? "" },
    { key: "years_experience", question: "Total years of experience", answer: p.years_experience ? String(p.years_experience) : "" },
  ];
}

function templateAnswer(q: string, p: CandidateProfile, job: Job, matched: string[]) {
  const ql = q.toLowerCase();
  if (/interest|why.*(role|company|us|join)/.test(ql)) {
    return `The ${job.title} role${job.company ? ` at ${job.company}` : ""} matches the work I do${matched.length ? ` with ${matched.slice(0, 3).join(", ")}` : ""}, and I'd like to keep growing in that direction. [Personalise: add what draws you to this company]`;
  }
  if (/fit|qualif|why should/.test(ql)) {
    const recent = p.experience[0];
    return `${recent ? `As ${recent.title}${recent.company ? ` at ${recent.company}` : ""}, ` : ""}I've worked with ${matched.slice(0, 4).join(", ") || "the core tools for this role"}.${recent?.bullets[0] ? ` For example: ${recent.bullets[0]}` : ""}`;
  }
  return "[Please fill in]";
}

export async function getApplicationForJob(store: UserStore, jobId: string) {
  return store.collection("applications").findOne({ job_id: jobId });
}

/**
 * Prepare (or refresh) the application for a job: attach the latest tailored CV
 * and cover letter, fill standard fields and draft screening answers.
 * Nothing is ever submitted from here.
 */
export async function prepareApplication(store: UserStore, jobId: string): Promise<{ application: Application; aiError?: string }> {
  const [job, profile, prefs] = await Promise.all([store.collection("jobs").get(jobId), getProfile(store), getPreferences(store)]);
  if (!job) throw new Error("Job not found");
  if (!profile) throw new Error("Upload your CV first.");
  const match = await getMatch(store, jobId);
  const resumes = await store.collection("tailored_resumes").list({ where: { job_id: jobId }, orderBy: "version" });
  const letters = await store.collection("cover_letters").list({ where: { job_id: jobId }, orderBy: "version" });

  const apps = store.collection("applications");
  let app = await apps.findOne({ job_id: jobId });
  const now = new Date().toISOString();
  if (!app) {
    app = await apps.insert({
      job_id: jobId,
      status: match ? "matched" : "saved",
      review_state: "draft",
      tailored_resume_id: resumes[0]?.id ?? null,
      cover_letter_id: letters[0]?.id ?? null,
      application_url: job.application_url || job.source_url || null,
      notes: "",
      status_history: [{ status: match ? "matched" : "saved", at: now, note: "Application prepared" }],
      is_demo: job.is_demo ?? false,
    });
  } else {
    app = await apps.update(app.id, {
      tailored_resume_id: app.tailored_resume_id ?? resumes[0]?.id ?? null,
      cover_letter_id: app.cover_letter_id ?? letters[0]?.id ?? null,
      review_state: "draft",
      approved_at: null,
    });
  }

  // Answers: standard fields (from profile) + screening questions (AI / template).
  const answers = store.collection("application_answers");
  const userEdited = (await answers.list({ where: { application_id: app.id } })).filter((a) => a.source === "user");
  await answers.removeWhere({ application_id: app.id, source: "profile" });
  await answers.removeWhere({ application_id: app.id, source: "ai" });
  await answers.removeWhere({ application_id: app.id, source: "template" });
  const editedQs = new Set(userEdited.map((a) => a.question));

  for (const f of standardFields(profile)) {
    if (editedQs.has(f.question)) continue;
    await answers.insert({ application_id: app.id, question: f.question, answer: f.answer, field_key: f.key, source: "profile", needs_review: !f.answer, is_demo: app.is_demo });
  }
  const custom = (job.form_questions ?? []).filter((q) => q.type === "text" || q.type === "textarea").map((q) => q.label);
  const questions = [...new Set([...custom, ...COMMON_SCREENING_QUESTIONS])].filter((q) => !editedQs.has(q) && !standardFields(profile).some((f) => f.question.toLowerCase() === q.toLowerCase()));
  const matched = match?.matched_skills ?? [];
  const out = await withFallback(
    async () => (await aiScreeningAnswers(profileForAI(profile, prefs.share_contact_details_with_ai), job, questions)).answers,
    () => questions.map((q) => ({ question: q, answer: templateAnswer(q, profile, job, matched), needs_review: true })),
  );
  for (const a of out.value) {
    await answers.insert({
      application_id: app.id, question: a.question, answer: a.answer, source: out.method === "ai" ? "ai" : "template",
      needs_review: a.needs_review || /\[please fill in\]|\[personalise/i.test(a.answer), is_demo: app.is_demo,
    });
  }
  await logActivity(store, "application", `Prepared application for ${job.title}${job.company ? ` at ${job.company}` : ""}`, `/applications/${app.id}`);
  return { application: app, aiError: out.error };
}

/** Any change to an approved package sends it back to draft so you re-approve what will be sent. */
async function revokeApproval(store: UserStore, appId: string, reason: string) {
  const app = await store.collection("applications").get(appId);
  if (app && app.review_state === "approved" && !app.applied_at) {
    await store.collection("applications").update(appId, {
      review_state: "draft", approved_at: null, status: app.status === "ready_to_apply" ? "matched" : app.status,
      status_history: [...app.status_history, { status: app.status === "ready_to_apply" ? "matched" : app.status, at: new Date().toISOString(), note: `Approval reset: ${reason}` }],
    });
  }
}

export async function updateAnswer(store: UserStore, id: string, answer: string) {
  if (answer.length > 10000) throw new Error("Answer is too long.");
  const saved = await store.collection("application_answers").update(id, { answer, source: "user", needs_review: false });
  await revokeApproval(store, saved.application_id, "an answer was edited");
  return saved;
}

export async function approveApplication(store: UserStore, id: string) {
  const app = await store.collection("applications").get(id);
  if (!app) throw new Error("Application not found");
  if (!app.tailored_resume_id) throw new Error("Attach a CV version before approving.");
  const pending = (await store.collection("application_answers").list({ where: { application_id: id } })).filter((a) => a.needs_review);
  if (pending.length) throw new Error(`Review ${pending.length} answer(s) marked "needs review" before approving.`);
  const now = new Date().toISOString();
  const updated = await store.collection("applications").update(id, {
    review_state: "approved",
    approved_at: now,
    status: "ready_to_apply",
    status_history: [...app.status_history, { status: "ready_to_apply", at: now, note: "You approved the application package" }],
  });
  await logActivity(store, "application", "Approved an application package — ready to submit", `/applications/${id}`);
  return updated;
}

/**
 * Record that YOU submitted the application on the employer's site.
 * ApplyMate never submits on your behalf, so it only marks "Applied" with your confirmation.
 */
export async function confirmSubmitted(store: UserStore, id: string, confirmation: string) {
  const app = await store.collection("applications").get(id);
  if (!app) throw new Error("Application not found");
  if (app.review_state !== "approved") throw new Error("Approve the application package before marking it as submitted.");
  const now = new Date().toISOString();
  const prefs = await getPreferences(store);
  const updated = await store.collection("applications").update(id, {
    status: "applied",
    applied_at: now,
    follow_up_due_at: addDays(now, prefs.follow_up_days || 10),
    submission_confirmation: confirmation.trim().slice(0, 500) || "Confirmed by you",
    status_history: [...app.status_history, { status: "applied", at: now, note: "You confirmed you submitted it" }],
  });
  await logActivity(store, "application", "Marked an application as submitted", `/applications/${id}`);
  return updated;
}

export async function setStatus(store: UserStore, id: string, status: ApplicationStatus, note?: string, interviewAt?: string | null) {
  if (!APPLICATION_STATUSES.includes(status)) throw new Error("Invalid status");
  const app = await store.collection("applications").get(id);
  if (!app) throw new Error("Application not found");
  const now = new Date().toISOString();
  const patch: Partial<Application> = {
    status,
    status_history: [...app.status_history, { status, at: now, note }],
  };
  if (status === "applied" && !app.applied_at) {
    patch.applied_at = now;
    patch.submission_confirmation = app.submission_confirmation ?? "Marked as applied manually";
  }
  if (status === "interview" && interviewAt !== undefined) patch.interview_at = interviewAt;
  // Follow-up reminders only make sense while you're waiting for a first reply.
  if (status === "applied") {
    if (!app.follow_up_due_at && sentFollowUps(app) < MAX_FOLLOW_UPS) {
      const prefs = await getPreferences(store);
      patch.follow_up_due_at = addDays(app.applied_at ?? now, prefs.follow_up_days || 10);
    }
  } else if (app.follow_up_due_at) patch.follow_up_due_at = null;
  const updated = await store.collection("applications").update(id, patch);
  const job = await store.collection("jobs").get(app.job_id);
  await logActivity(store, "status", `${job?.title ?? "Application"} moved to ${STATUS_LABELS[status]}`, `/applications/${id}`);
  if (status === "interview") await notify(store, { kind: "interview", title: `Interview stage: ${job?.title ?? ""}`, body: "Open Interview Preparation to get ready. After the interview, ApplyMate can draft a thank-you note on the application page.", link: `/interview-prep?job=${app.job_id}` });
  return updated;
}

export async function updateApplicationMeta(store: UserStore, id: string, patch: Pick<Partial<Application>, "notes" | "tailored_resume_id" | "cover_letter_id" | "application_url" | "interview_at">) {
  const before = await store.collection("applications").get(id);
  if (!before) throw new Error("Application not found");
  const saved = await store.collection("applications").update(id, patch);
  if ((patch.tailored_resume_id !== undefined && patch.tailored_resume_id !== before.tailored_resume_id) || (patch.cover_letter_id !== undefined && patch.cover_letter_id !== before.cover_letter_id)) {
    await revokeApproval(store, id, "attached documents changed");
  }
  return saved;
}

export async function ensureApplication(store: UserStore, jobId: string, status: ApplicationStatus = "saved") {
  const existing = await getApplicationForJob(store, jobId);
  if (existing) return existing;
  const job = await store.collection("jobs").get(jobId);
  return store.collection("applications").insert({
    job_id: jobId, status, review_state: "draft", notes: "", application_url: job?.application_url || job?.source_url || null,
    status_history: [{ status, at: new Date().toISOString() }], is_demo: job?.is_demo ?? false,
  });
}

export interface ApplicationRow extends Application {
  job: Job | null;
  score: number | null;
  resume_label: string | null;
  letter_version: number | null;
}

export async function listApplications(store: UserStore): Promise<ApplicationRow[]> {
  const [apps, jobs, matches, resumes, letters] = await Promise.all([
    store.collection("applications").list({ orderBy: "updated_at" }),
    store.collection("jobs").list(),
    store.collection("job_matches").list(),
    store.collection("tailored_resumes").list(),
    store.collection("cover_letters").list(),
  ]);
  return apps.map((a) => ({
    ...a,
    job: jobs.find((j) => j.id === a.job_id) ?? null,
    score: matches.find((m) => m.job_id === a.job_id)?.score ?? null,
    resume_label: resumes.find((r) => r.id === a.tailored_resume_id)?.label ?? null,
    letter_version: letters.find((l) => l.id === a.cover_letter_id)?.version ?? null,
  }));
}

export type { ApplicationAnswer };
