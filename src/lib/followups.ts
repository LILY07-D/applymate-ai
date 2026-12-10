/**
 * Follow-up reminders: pure rules shared by the services and the UI.
 *
 * Adapted from the follow-up flow in the ai-job-search project's /outcome
 * command (MIT License, Copyright (c) 2026 Mads Lorentzen; see
 * THIRD_PARTY_NOTICES.md): nudge after a quiet period (default 10 days),
 * draft only, never send, at most two follow-ups per application, and offer a
 * thank-you note once an interview is recorded.
 */
import type { Application, FollowUp } from "@/lib/types";

export const MAX_FOLLOW_UPS = 2;
export const DEFAULT_FOLLOW_UP_DAYS = 10;
const DAY = 86_400_000;

export function addDays(iso: string, days: number) {
  return new Date(new Date(iso).getTime() + days * DAY).toISOString();
}

export function sentFollowUps(app: Pick<Application, "follow_ups">) {
  return (app.follow_ups ?? []).filter((f) => f.kind === "follow_up" && f.sent_at).length;
}

/** A follow-up is due when you applied, heard nothing, the quiet period passed, and you haven't followed up twice. */
export function isFollowUpDue(app: Pick<Application, "status" | "follow_up_due_at" | "follow_ups">, now = new Date()) {
  return app.status === "applied" && !!app.follow_up_due_at && new Date(app.follow_up_due_at) <= now && sentFollowUps(app) < MAX_FOLLOW_UPS;
}

export function daysSince(iso: string | null | undefined, now = new Date()) {
  if (!iso) return null;
  return Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / DAY));
}

export function unsentDraft(app: Pick<Application, "follow_ups">, kind: FollowUp["kind"]) {
  return [...(app.follow_ups ?? [])].reverse().find((f) => f.kind === kind && !f.sent_at) ?? null;
}

/** Offline template used when Claude isn't configured (or fails). */
export function templateFollowUp(input: {
  kind: FollowUp["kind"];
  title: string;
  company: string;
  name: string;
  appliedOn: string | null;
  previous: number;
  highlight: string | null;
}) {
  const role = `the ${input.title || "open"} role${input.company ? ` at ${input.company}` : ""}`;
  const sign = `Kind regards,\n${input.name || "[Your name]"}`;
  if (input.kind === "thank_you") {
    return [
      `Subject: Thank you for the conversation about ${input.title || "the role"}`,
      "Hi [interviewer's name],",
      `Thank you for taking the time to talk with me about ${role}. I enjoyed hearing about [something specific you discussed], and it made me more interested in the position.`,
      input.highlight ? `It also made me think about my own work: ${input.highlight.replace(/\.$/, "")}. I'd bring the same approach to your team.` : "",
      sign,
    ].filter(Boolean).join("\n\n");
  }
  const when = input.appliedOn ? ` on ${new Date(input.appliedOn).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}` : "";
  if (input.previous >= 1) {
    return [
      `Subject: ${input.title || "Application"}: checking in once more`,
      "Hello,",
      `I'm checking in once more on my application for ${role}. I'm still keen on the position and happy to share anything that would help your decision.`,
      sign,
    ].join("\n\n");
  }
  return [
    `Subject: Following up on my application for ${input.title || "the role"}`,
    "Hello,",
    `I applied for ${role}${when} and wanted to ask whether there is an update on the timeline.`,
    input.highlight ? `I'm still very interested. One reason is that it builds on what I've done so far: ${input.highlight.replace(/\.$/, "")}.` : "I'm still very interested in the position.",
    "Happy to share anything else that would help.",
    sign,
  ].join("\n\n");
}
