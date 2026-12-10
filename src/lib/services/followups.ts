import "server-only";
import { randomUUID } from "node:crypto";
import type { UserStore } from "@/lib/data";
import type { Application, FollowUp } from "@/lib/types";
import { aiFollowUp } from "@/lib/ai/claude";
import { withFallback } from "@/lib/ai/run";
import { addDays, daysSince, isFollowUpDue, MAX_FOLLOW_UPS, sentFollowUps, templateFollowUp } from "@/lib/followups";
import { getProfile } from "./profile";
import { getPreferences } from "./preferences";
import { resumeText } from "./documents";
import { logActivity } from "./activity";

async function loadApp(store: UserStore, id: string) {
  const app = await store.collection("applications").get(id);
  if (!app) throw new Error("Application not found");
  return app;
}

/**
 * Draft a follow-up or thank-you note. It uses only what you already sent
 * (the attached CV and cover letter), and it is never sent by ApplyMate.
 */
export async function draftFollowUp(store: UserStore, appId: string, kind: FollowUp["kind"]): Promise<{ followUp: FollowUp; aiError?: string }> {
  const app = await loadApp(store, appId);
  if (kind === "follow_up") {
    if (!app.applied_at) throw new Error("Mark the application as applied first. Follow-ups are for applications you've already sent.");
    if (sentFollowUps(app) >= MAX_FOLLOW_UPS) throw new Error("You've already followed up twice. A third message usually hurts more than it helps, so ApplyMate stops here.");
  }
  const [job, profile, resume, letter] = await Promise.all([
    store.collection("jobs").get(app.job_id),
    getProfile(store),
    app.tailored_resume_id ? store.collection("tailored_resumes").get(app.tailored_resume_id) : null,
    app.cover_letter_id ? store.collection("cover_letters").get(app.cover_letter_id) : null,
  ]);
  const previous = sentFollowUps(app);
  const highlight = resume?.content.experience[0]?.bullets[0] ?? profile?.experience[0]?.bullets[0] ?? null;
  const lastInterviewNote = [...app.status_history].reverse().find((h) => h.status === "interview")?.note ?? "";
  const out = await withFallback(
    () => aiFollowUp({
      kind,
      job: { title: job?.title ?? "", company: job?.company ?? "" },
      submitted_cv: resume ? resumeText(resume.content) : "",
      submitted_letter: letter?.body ?? "",
      candidate_name: profile?.full_name ?? "",
      applied_on: app.applied_at ?? null,
      days_since: daysSince(app.applied_at),
      previous_follow_ups: previous,
      interview_note: lastInterviewNote,
    }),
    () => templateFollowUp({ kind, title: job?.title ?? "", company: job?.company ?? "", name: profile?.full_name ?? "", appliedOn: app.applied_at ?? null, previous, highlight }),
  );
  const followUp: FollowUp = { id: randomUUID(), kind, body: out.value, method: out.method === "ai" ? "ai" : "template", created_at: new Date().toISOString(), sent_at: null };
  // Keep one unsent draft per kind: a new draft replaces the old one.
  const list = (app.follow_ups ?? []).filter((f) => f.sent_at || f.kind !== kind);
  await store.collection("applications").update(appId, { follow_ups: [...list, followUp] });
  await logActivity(store, "follow_up", `Drafted a ${kind === "thank_you" ? "thank-you note" : "follow-up"} for ${job?.title ?? "an application"}`, `/applications/${appId}`);
  return { followUp, aiError: out.error };
}

export async function saveFollowUpBody(store: UserStore, appId: string, followUpId: string, body: string) {
  if (body.length > 5000) throw new Error("The message is too long.");
  const app = await loadApp(store, appId);
  const list = (app.follow_ups ?? []).map((f) => (f.id === followUpId ? { ...f, body } : f));
  if (!list.some((f) => f.id === followUpId)) throw new Error("Draft not found");
  return store.collection("applications").update(appId, { follow_ups: list });
}

/** You sent it yourself: record that, and schedule the next reminder (if any are left). */
export async function markFollowUpSent(store: UserStore, appId: string, followUpId: string) {
  const app = await loadApp(store, appId);
  const f = (app.follow_ups ?? []).find((x) => x.id === followUpId);
  if (!f) throw new Error("Draft not found");
  if (f.sent_at) return app;
  const now = new Date().toISOString();
  const list = (app.follow_ups ?? []).map((x) => (x.id === followUpId ? { ...x, sent_at: now } : x));
  const patch: Partial<Application> = { follow_ups: list };
  if (f.kind === "follow_up") {
    const prefs = await getPreferences(store);
    const sent = sentFollowUps({ follow_ups: list });
    patch.follow_up_due_at = sent < MAX_FOLLOW_UPS && app.status === "applied" ? addDays(now, prefs.follow_up_days || 10) : null;
  }
  const label = f.kind === "thank_you" ? "thank-you note" : "follow-up";
  patch.status_history = [...app.status_history, { status: app.status, at: now, note: `You sent a ${label}` }];
  const saved = await store.collection("applications").update(appId, patch);
  await logActivity(store, "follow_up", `Sent a ${label}`, `/applications/${appId}`);
  return saved;
}

/** Snooze the reminder by `days`, or turn it off with null. */
export async function setFollowUpReminder(store: UserStore, appId: string, days: number | null) {
  const app = await loadApp(store, appId);
  if (days !== null && app.status !== "applied") throw new Error("Reminders are only for applications waiting on a reply.");
  return store.collection("applications").update(appId, { follow_up_due_at: days === null ? null : addDays(new Date().toISOString(), days) });
}

export interface DueFollowUp {
  app: Application;
  title: string;
  company: string;
  days_since_applied: number | null;
}

export async function listDueFollowUps(store: UserStore): Promise<DueFollowUp[]> {
  const [apps, jobs] = await Promise.all([store.collection("applications").list({ where: { status: "applied" } }), store.collection("jobs").list()]);
  return apps
    .filter((a) => isFollowUpDue(a))
    .map((a) => {
      const j = jobs.find((x) => x.id === a.job_id);
      return { app: a, title: j?.title ?? "Application", company: j?.company ?? "", days_since_applied: daysSince(a.applied_at) };
    })
    .sort((a, b) => (a.app.follow_up_due_at ?? "").localeCompare(b.app.follow_up_due_at ?? ""));
}
