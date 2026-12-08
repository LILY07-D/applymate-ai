"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/select";
import { StatusBadge } from "@/components/shared/badges";
import { handleResult } from "@/components/shared/action-button";
import { setStatusAction, updateApplicationMetaAction } from "@/app/actions/applications";
import { APPLICATION_STATUSES, STATUS_LABELS, type Application, type ApplicationStatus } from "@/lib/types";

function toLocalInput(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function StatusCard({ app }: { app: Application }) {
  const [status, setStatus] = useState<ApplicationStatus>(app.status);
  const [note, setNote] = useState("");
  const [interviewAt, setInterviewAt] = useState(toLocalInput(app.interview_at));
  const [notes, setNotes] = useState(app.notes);
  const [pending, start] = useTransition();
  const router = useRouter();
  const needsConfirm = status === "applied" && !app.applied_at;
  return (
    <Card>
      <CardHeader><CardTitle>Status & notes</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="status">Status</Label>
          <NativeSelect id="status" value={status} onChange={(e) => setStatus(e.target.value as ApplicationStatus)}>
            {APPLICATION_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </NativeSelect>
          {needsConfirm && <p className="text-xs text-amber-700">Only choose “Applied” if you already submitted this application yourself (e.g. outside ApplyMate).</p>}
        </div>
        {status === "interview" && <div className="space-y-1.5"><Label htmlFor="iat">Interview date & time</Label><Input id="iat" type="datetime-local" value={interviewAt} onChange={(e) => setInterviewAt(e.target.value)} /></div>}
        <div className="space-y-1.5"><Label htmlFor="snote">Note for this change (optional)</Label><Input id="snote" value={note} onChange={(e) => setNote(e.target.value)} /></div>
        <Button size="sm" variant="outline" disabled={pending || (status === app.status && toLocalInput(app.interview_at) === interviewAt)} onClick={() => start(async () => handleResult(await setStatusAction(app.id, { status, note: note || undefined, interview_at: status === "interview" ? interviewAt || null : undefined }), router))}>
          {pending ? <Loader2 className="animate-spin" /> : null} Update status
        </Button>
        <div className="space-y-1.5 border-t pt-4">
          <Label htmlFor="notes">Notes</Label>
          <Textarea id="notes" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Recruiter name, follow-up dates, salary discussions…" />
          <Button size="sm" variant="outline" disabled={pending || notes === app.notes} onClick={() => start(async () => handleResult(await updateApplicationMetaAction(app.id, { notes }), router))}><Save /> Save notes</Button>
        </div>
        <div className="border-t pt-4">
          <div className="mb-2 text-sm font-medium">History</div>
          <ol className="space-y-2">
            {[...app.status_history].reverse().map((h, i) => (
              <li key={i} className="flex items-start gap-2 text-xs">
                <StatusBadge status={h.status} />
                <span className="text-muted-foreground">{new Date(h.at).toLocaleString()}{h.note ? ` — ${h.note}` : ""}</span>
              </li>
            ))}
          </ol>
        </div>
      </CardContent>
    </Card>
  );
}
