"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, Check, CheckCircle2, ClipboardCopy, Download, ExternalLink, Loader2, Lock, Save, Send, ShieldCheck, Wand2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { NativeSelect } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { handleResult } from "@/components/shared/action-button";
import { approveApplicationAction, confirmSubmittedAction, updateAnswerAction, updateApplicationMetaAction } from "@/app/actions/applications";
import type { Application, ApplicationAnswer, CoverLetter, TailoredResume } from "@/lib/types";

function copy(text: string) {
  navigator.clipboard.writeText(text).then(() => toast.success("Copied"), () => toast.error("Copy failed"));
}

function AnswerRow({ a, locked }: { a: ApplicationAnswer; locked: boolean }) {
  const [v, setV] = useState(a.answer);
  const [pending, start] = useTransition();
  const router = useRouter();
  const long = v.length > 80 || a.source === "ai" || a.source === "template";
  const dirty = v !== a.answer;
  return (
    <div className={`rounded-lg border p-3 ${a.needs_review ? "border-amber-300 bg-amber-50/40" : ""}`}>
      <div className="mb-1.5 flex items-center gap-2">
        <Label className="flex-1">{a.question}</Label>
        {a.needs_review && <Badge variant="warning"><AlertTriangle /> Needs review</Badge>}
        <Badge variant="secondary">{a.source === "profile" ? "From profile" : a.source === "ai" ? "AI draft" : a.source === "template" ? "Template" : "Edited by you"}</Badge>
        <Button size="icon" variant="ghost" className="size-7" aria-label={`Copy ${a.question}`} onClick={() => copy(v)}><ClipboardCopy className="size-3.5" /></Button>
      </div>
      {long ? <Textarea rows={3} value={v} disabled={locked} onChange={(e) => setV(e.target.value)} /> : <Input value={v} disabled={locked} onChange={(e) => setV(e.target.value)} />}
      {(dirty || a.needs_review) && !locked && (
        <div className="mt-2 flex justify-end">
          <Button size="sm" variant={dirty ? "brand" : "outline"} disabled={pending || /\[please fill in\]/i.test(v)} onClick={() => start(async () => handleResult(await updateAnswerAction(a.id, v), router))}>
            {pending ? <Loader2 className="animate-spin" /> : dirty ? <Save /> : <Check />} {dirty ? "Save" : "Looks good"}
          </Button>
        </div>
      )}
    </div>
  );
}

function Bookmarklet({ href }: { href: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  // React blocks javascript: URLs in JSX, so the href is set directly on the element.
  useEffect(() => { ref.current?.setAttribute("href", href); }, [href]);
  return (
    <a ref={ref} onClick={(e) => { e.preventDefault(); toast.info("Drag this button to your bookmarks bar, then click it on the employer's application page."); }}
      className="inline-flex cursor-grab items-center gap-2 rounded-lg border-2 border-dashed border-violet-300 bg-violet-50 px-3 py-1.5 text-sm font-medium text-violet-800">
      <Wand2 className="size-4" /> ApplyMate Autofill
    </a>
  );
}

export function ApplicationReview({ app, answers, resumes, letters, autofillHref, jobUrl }: {
  app: Application; answers: ApplicationAnswer[]; resumes: TailoredResume[]; letters: CoverLetter[]; autofillHref: string | null; jobUrl: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [confirmChecked, setConfirmChecked] = useState(false);
  const approved = app.review_state === "approved";
  const submitted = !!app.applied_at;
  const pendingReview = answers.filter((a) => a.needs_review).length;
  const fields = answers.filter((a) => a.source === "profile" || a.field_key);
  const screening = answers.filter((a) => !(a.source === "profile" || a.field_key));
  const resume = resumes.find((r) => r.id === app.tailored_resume_id);
  const letter = letters.find((l) => l.id === app.cover_letter_id);

  const setMeta = (patch: Record<string, string | null>) => start(async () => handleResult(await updateApplicationMetaAction(app.id, patch), router));

  const steps = [
    { label: "Documents attached", done: !!resume },
    { label: "Answers reviewed", done: pendingReview === 0 },
    { label: "You approved the package", done: approved },
    { label: "You submitted on the employer's site", done: submitted },
  ];

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle>1. Documents</CardTitle><CardDescription>Choose which tailored CV and cover letter to send.</CardDescription></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>CV version</Label>
              <NativeSelect value={app.tailored_resume_id ?? ""} disabled={submitted || pending} onChange={(e) => setMeta({ tailored_resume_id: e.target.value || null })} aria-label="CV version">
                <option value="">— none —</option>
                {resumes.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </NativeSelect>
              {resume ? (
                <div className="flex gap-2"><Button asChild size="sm" variant="outline"><a href={`/api/tailored/${resume.id}/pdf`}><Download /> PDF</a></Button><Button asChild size="sm" variant="outline"><a href={`/api/tailored/${resume.id}/docx`}><Download /> DOCX</a></Button></div>
              ) : <p className="text-xs text-amber-700">Generate a tailored CV from the job page first.</p>}
            </div>
            <div className="space-y-2">
              <Label>Cover letter</Label>
              <NativeSelect value={app.cover_letter_id ?? ""} disabled={submitted || pending} onChange={(e) => setMeta({ cover_letter_id: e.target.value || null })} aria-label="Cover letter version">
                <option value="">— none —</option>
                {letters.map((l) => <option key={l.id} value={l.id}>Version {l.version} ({l.tone})</option>)}
              </NativeSelect>
              {letter && <div className="flex gap-2"><Button asChild size="sm" variant="outline"><a href={`/api/letters/${letter.id}/pdf`}><Download /> PDF</a></Button><Button size="sm" variant="outline" onClick={() => copy(letter.body)}><ClipboardCopy /> Copy text</Button></div>}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>2. Application form fields</CardTitle><CardDescription>Filled from your profile. Empty fields are flagged.</CardDescription></CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">{fields.map((a) => <AnswerRow key={a.id + a.updated_at} a={a} locked={submitted} />)}</CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>3. Screening questions</CardTitle><CardDescription>Drafted from your profile only. Anything ApplyMate couldn&apos;t know is marked “[Please fill in]”.</CardDescription></CardHeader>
          <CardContent className="space-y-3">{screening.length ? screening.map((a) => <AnswerRow key={a.id + a.updated_at} a={a} locked={submitted} />) : <p className="text-sm text-muted-foreground">No screening questions.</p>}</CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        <Card className="xl:sticky xl:top-20">
          <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4 text-violet-600" />Review & approve</CardTitle><CardDescription>ApplyMate never submits for you.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <ol className="space-y-2">
              {steps.map((s, i) => (
                <li key={s.label} className="flex items-center gap-2 text-sm">
                  {s.done ? <CheckCircle2 className="size-4 text-emerald-600" /> : <span className="flex size-4 items-center justify-center rounded-full border text-[10px] text-muted-foreground">{i + 1}</span>}
                  <span className={s.done ? "" : "text-muted-foreground"}>{s.label}</span>
                </li>
              ))}
            </ol>
            {!approved && !submitted && (
              <>
                {pendingReview > 0 && <Alert variant="warning"><AlertTriangle /><span>{pendingReview} answer(s) need your review.</span></Alert>}
                {jobUrl && <Button asChild className="w-full" variant="outline"><a href={jobUrl} target="_blank" rel="noopener noreferrer" data-testid="open-job-site"><ExternalLink /> Open the job site</a></Button>}
                <Button className="w-full" variant="brand" disabled={pending || pendingReview > 0 || !resume} onClick={() => start(async () => handleResult(await approveApplicationAction(app.id), router))} data-testid="approve-application">
                  {pending ? <Loader2 className="animate-spin" /> : <Lock />} Approve application package
                </Button>
              </>
            )}
            {approved && !submitted && (
              <div className="space-y-3">
                <Alert variant="success"><CheckCircle2 /><span>Approved. Now submit it yourself on the employer&apos;s site.</span></Alert>
                {jobUrl && <Button asChild className="w-full" variant="outline"><a href={jobUrl} target="_blank" rel="noopener noreferrer"><ExternalLink /> Open application page</a></Button>}
                <div className="rounded-lg border border-violet-200 bg-violet-50/50 p-3 text-xs text-muted-foreground" data-testid="extension-hint">
                  <p><b className="text-foreground">Fill the form with the ApplyMate extension:</b> click the extension icon here and choose <b>Load from this ApplyMate page</b>. Then open the job&apos;s form and click <b>Fill this form</b>. It fills your details, attaches your CV and letter, and leaves Submit to you. <a href="/settings#extension" className="font-medium text-primary underline">Get the extension</a></p>
                </div>
                {autofillHref && (
                  <div className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
                    <p className="mb-2"><b className="text-foreground">No extension? Bookmark autofill:</b> drag this button to your bookmarks bar. On the application page, click it to fill matching empty fields with your approved answers. It never submits and can&apos;t attach files.</p>
                    <Bookmarklet href={autofillHref} />
                  </div>
                )}
                <Button className="w-full" variant="brand" onClick={() => setConfirmOpen(true)} data-testid="mark-submitted"><Send /> I&apos;ve submitted it</Button>
              </div>
            )}
            {submitted && <Alert variant="success"><CheckCircle2 /><span>Submitted by you on {new Date(app.applied_at!).toLocaleDateString()}. {app.submission_confirmation && <>Confirmation: {app.submission_confirmation}</>}</span></Alert>}
          </CardContent>
        </Card>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm you submitted this application</DialogTitle>
            <DialogDescription>ApplyMate only records an application as “Applied” when you confirm it. Add a reference if the employer gave you one.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label htmlFor="conf">Confirmation / reference (optional)</Label><Input id="conf" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} placeholder="e.g. Confirmation email received, ref #12345" /></div>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={confirmChecked} onChange={(e) => setConfirmChecked(e.target.checked)} /> I confirm I submitted this application on the employer&apos;s website.</label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>Cancel</Button>
            <Button variant="brand" disabled={!confirmChecked || pending} onClick={() => start(async () => { const r = await confirmSubmittedAction(app.id, confirmation); handleResult(r, router); if (r.ok) setConfirmOpen(false); })}>{pending && <Loader2 className="animate-spin" />} Mark as applied</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
