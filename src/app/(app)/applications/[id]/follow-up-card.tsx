"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BellOff, BellRing, Check, Copy, MailPlus, Save } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { MethodBadge } from "@/components/shared/badges";
import { ActionButton, handleResult } from "@/components/shared/action-button";
import { draftFollowUpAction, markFollowUpSentAction, saveFollowUpAction, setFollowUpReminderAction } from "@/app/actions/applications";
import { daysSince, isFollowUpDue, MAX_FOLLOW_UPS, sentFollowUps } from "@/lib/followups";
import type { Application, FollowUp } from "@/lib/types";
import { formatDate } from "@/lib/utils";

function DraftEditor({ appId, f }: { appId: string; f: FollowUp }) {
  const [body, setBody] = useState(f.body);
  const [synced, setSynced] = useState(f.body);
  if (synced !== f.body) {
    setSynced(f.body);
    setBody(f.body);
  }
  const [pending, start] = useTransition();
  const router = useRouter();
  const label = f.kind === "thank_you" ? "Thank-you note" : "Follow-up";
  return (
    <div className="space-y-2 rounded-lg border p-3" data-testid={`followup-draft-${f.kind}`}>
      <div className="flex items-center gap-2 text-sm font-medium">{label} draft <MethodBadge method={f.method} /></div>
      <Textarea rows={9} value={body} onChange={(e) => setBody(e.target.value)} aria-label={`${label} text`} className="text-sm" />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={async () => { await navigator.clipboard.writeText(body); toast.success("Copied. Paste it into your email or LinkedIn message."); }}><Copy /> Copy</Button>
        <Button size="sm" variant="outline" disabled={pending || body === f.body} onClick={() => start(async () => handleResult(await saveFollowUpAction(appId, f.id, body), router))}><Save /> Save</Button>
        <ActionButton size="sm" variant="brand" action={markFollowUpSentAction.bind(null, appId, f.id)} confirm={`Only confirm once you've sent this ${label.toLowerCase()} yourself. ApplyMate never sends messages.`}><Check /> I sent it</ActionButton>
      </div>
    </div>
  );
}

export function FollowUpCard({ app }: { app: Application }) {
  const list = app.follow_ups ?? [];
  const sent = sentFollowUps(app);
  const due = isFollowUpDue(app);
  const draft = [...list].reverse().find((f) => f.kind === "follow_up" && !f.sent_at);
  const thanks = [...list].reverse().find((f) => f.kind === "thank_you" && !f.sent_at);
  const history = list.filter((f) => f.sent_at);
  const waiting = app.status === "applied";
  const interviewing = app.status === "interview";
  if (!waiting && !interviewing && !list.length) return null;

  return (
    <Card id="follow-up">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><BellRing className="size-4 text-violet-600" />Follow-up</CardTitle>
        <CardDescription>ApplyMate drafts the message from what you already sent. You send it yourself.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {waiting && (
          due ? <Badge variant="warning">Follow-up due: no reply for {daysSince(app.applied_at) ?? "?"} days</Badge>
          : app.follow_up_due_at ? <p className="text-muted-foreground">Next reminder: {formatDate(app.follow_up_due_at)}</p>
          : sent >= MAX_FOLLOW_UPS ? <p className="text-muted-foreground">You&apos;ve followed up twice, so reminders have stopped. A third message usually hurts more than it helps.</p>
          : <p className="text-muted-foreground">Reminders are off for this application.</p>
        )}
        {waiting && sent < MAX_FOLLOW_UPS && !draft && (
          <ActionButton size="sm" variant={due ? "brand" : "outline"} action={draftFollowUpAction.bind(null, app.id, "follow_up")} pendingText="Drafting…" data-testid="draft-follow-up"><MailPlus /> Draft {sent ? "second " : ""}follow-up</ActionButton>
        )}
        {interviewing && !thanks && (
          <ActionButton size="sm" variant="brand" action={draftFollowUpAction.bind(null, app.id, "thank_you")} pendingText="Drafting…" data-testid="draft-thank-you"><MailPlus /> Draft thank-you note</ActionButton>
        )}
        {draft && <DraftEditor appId={app.id} f={draft} />}
        {thanks && <DraftEditor appId={app.id} f={thanks} />}
        {waiting && (
          <div className="flex flex-wrap gap-2">
            {app.follow_up_due_at && <ActionButton size="sm" variant="ghost" action={setFollowUpReminderAction.bind(null, app.id, 3)}>Remind me in 3 days</ActionButton>}
            {app.follow_up_due_at
              ? <ActionButton size="sm" variant="ghost" action={setFollowUpReminderAction.bind(null, app.id, null)}><BellOff /> Stop reminders</ActionButton>
              : sent < MAX_FOLLOW_UPS && <ActionButton size="sm" variant="ghost" action={setFollowUpReminderAction.bind(null, app.id, 7)}><BellRing /> Remind me in 7 days</ActionButton>}
          </div>
        )}
        {history.length > 0 && (
          <ul className="space-y-1 border-t pt-3 text-xs text-muted-foreground">
            {history.map((f) => <li key={f.id}>{f.kind === "thank_you" ? "Thank-you note" : "Follow-up"} sent {formatDate(f.sent_at)}</li>)}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
