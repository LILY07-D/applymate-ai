"use server";
import { z } from "zod";
import { getStore } from "@/lib/data";
import { approveApplication, confirmSubmitted, ensureApplication, prepareApplication, setStatus, updateAnswer, updateApplicationMeta } from "@/lib/services/applications";
import { draftFollowUp, markFollowUpSent, saveFollowUpBody, setFollowUpReminder } from "@/lib/services/followups";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { APPLICATION_STATUSES } from "@/lib/types";

export async function prepareApplicationAction(jobId: string): Promise<ActionResult> {
  try {
    const { application, aiError } = await prepareApplication(await getStore(), jobId);
    return ok("Application prepared — please review it.", { redirectTo: `/applications/${application.id}`, warning: aiError ? `AI failed, templates used: ${aiError}` : undefined });
  } catch (e) {
    return fail(e);
  }
}

export async function trackJobAction(jobId: string): Promise<ActionResult> {
  try {
    const app = await ensureApplication(await getStore(), jobId);
    return ok("Added to your tracker.", { redirectTo: `/applications/${app.id}` });
  } catch (e) {
    return fail(e);
  }
}

export async function updateAnswerAction(id: string, answer: string): Promise<ActionResult> {
  try {
    await updateAnswer(await getStore(), id, z.string().max(10000).parse(answer));
    return ok("Answer saved.");
  } catch (e) {
    return fail(e);
  }
}

export async function approveApplicationAction(id: string): Promise<ActionResult> {
  try {
    await approveApplication(await getStore(), id);
    return ok("Approved. Open the application page, submit it yourself, then confirm here.");
  } catch (e) {
    return fail(e);
  }
}

export async function confirmSubmittedAction(id: string, confirmation: string): Promise<ActionResult> {
  try {
    await confirmSubmitted(await getStore(), id, z.string().max(500).parse(confirmation));
    return ok("Marked as applied. Good luck! 🍀");
  } catch (e) {
    return fail(e);
  }
}

const StatusInput = z.object({ status: z.enum(APPLICATION_STATUSES), note: z.string().max(500).optional(), interview_at: z.string().max(40).nullable().optional() });

export async function setStatusAction(id: string, input: unknown): Promise<ActionResult> {
  try {
    const s = StatusInput.parse(input);
    await setStatus(await getStore(), id, s.status, s.note, s.interview_at === undefined ? undefined : s.interview_at ? new Date(s.interview_at).toISOString() : null);
    return ok("Status updated.");
  } catch (e) {
    return fail(e);
  }
}

const MetaInput = z.object({
  notes: z.string().max(10000).optional(),
  tailored_resume_id: z.string().max(60).nullable().optional(),
  cover_letter_id: z.string().max(60).nullable().optional(),
  application_url: z.string().max(1000).nullable().optional(),
});

export async function updateApplicationMetaAction(id: string, input: unknown): Promise<ActionResult> {
  try {
    await updateApplicationMeta(await getStore(), id, MetaInput.parse(input));
    return ok("Saved.");
  } catch (e) {
    return fail(e);
  }
}

/* ---------- Follow-ups (drafts only; ApplyMate never sends them) ---------- */

export async function draftFollowUpAction(appId: string, kind: "follow_up" | "thank_you"): Promise<ActionResult> {
  try {
    const { followUp, aiError } = await draftFollowUp(await getStore(), appId, z.enum(["follow_up", "thank_you"]).parse(kind));
    return ok(`${followUp.kind === "thank_you" ? "Thank-you note" : "Follow-up"} drafted. Review it, send it yourself, then mark it as sent.`, { warning: aiError ? `AI failed, template used: ${aiError}` : undefined });
  } catch (e) {
    return fail(e);
  }
}

export async function saveFollowUpAction(appId: string, followUpId: string, body: string): Promise<ActionResult> {
  try {
    await saveFollowUpBody(await getStore(), appId, z.string().max(60).parse(followUpId), z.string().trim().min(10, "The message is too short").max(5000).parse(body));
    return ok("Draft saved.");
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Invalid" };
    return fail(e);
  }
}

export async function markFollowUpSentAction(appId: string, followUpId: string): Promise<ActionResult> {
  try {
    await markFollowUpSent(await getStore(), appId, z.string().max(60).parse(followUpId));
    return ok("Marked as sent.");
  } catch (e) {
    return fail(e);
  }
}

export async function setFollowUpReminderAction(appId: string, days: number | null): Promise<ActionResult> {
  try {
    await setFollowUpReminder(await getStore(), appId, z.number().int().min(1).max(60).nullable().parse(days));
    return ok(days === null ? "Reminders turned off for this application." : `Reminder moved ${days} day${days === 1 ? "" : "s"} ahead.`);
  } catch (e) {
    return fail(e);
  }
}
