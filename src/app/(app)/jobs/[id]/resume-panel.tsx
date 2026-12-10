"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Loader2, Pencil, Save, ShieldCheck, Wand2, X, FileText } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { NativeSelect } from "@/components/ui/select";
import { TagInput } from "@/components/shared/tag-input";
import { ResumePreview } from "@/components/shared/resume-preview";
import { EmptyState } from "@/components/shared/empty-state";
import { MethodBadge } from "@/components/shared/badges";
import { ReviewerCard, WritingCheckCard } from "@/components/shared/writing-check";
import { resumeProse } from "@/lib/writing/rules";
import { handleResult } from "@/components/shared/action-button";
import { generateResumeAction, saveResumeAction } from "@/app/actions/documents";
import type { TailoredResume, TailoredResumeContent } from "@/lib/types";
import { formatDate } from "@/lib/utils";

export function ResumePanel({ jobId, versions, selectedId, hasProfile, posting = "" }: { jobId: string; versions: TailoredResume[]; selectedId?: string; hasProfile: boolean; posting?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const current = versions.find((v) => v.id === selectedId) ?? versions[0];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<TailoredResumeContent | null>(null);

  const generate = () => start(async () => handleResult(await generateResumeAction(jobId), router));

  if (!hasProfile) return <EmptyState icon={FileText} title="Upload your CV first" description="Tailoring needs your candidate profile."><Button asChild variant="brand"><Link href="/cv">Upload CV</Link></Button></EmptyState>;
  if (!current) {
    return (
      <EmptyState icon={Wand2} title="No tailored CV yet" description="ApplyMate will prioritise your most relevant skills, experience and projects for this job — without inventing anything.">
        <Button variant="brand" onClick={generate} disabled={pending} data-testid="generate-cv">{pending ? <Loader2 className="animate-spin" /> : <Wand2 />} {pending ? "Tailoring…" : "Generate tailored CV"}</Button>
      </EmptyState>
    );
  }
  const c = editing && draft ? draft : current.content;
  const upd = (patch: Partial<TailoredResumeContent>) => setDraft((d) => ({ ...(d ?? current.content), ...patch }));

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect className="w-auto" value={current.id} onChange={(e) => router.push(`/jobs/${jobId}?tab=cv&v=${e.target.value}`)} aria-label="CV version">
            {versions.map((v) => <option key={v.id} value={v.id}>Version {v.version} · {formatDate(v.created_at)}</option>)}
          </NativeSelect>
          <MethodBadge method={current.method} />
          <div className="ml-auto flex flex-wrap gap-2">
            {!editing ? (
              <Button size="sm" variant="outline" onClick={() => { setDraft(structuredClone(current.content)); setEditing(true); }}><Pencil /> Edit</Button>
            ) : (
              <>
                <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setDraft(null); }}><X /> Cancel</Button>
                <Button size="sm" variant="brand" disabled={pending} onClick={() => start(async () => { const r = await saveResumeAction(current.id, draft); handleResult(r, router); if (r.ok) setEditing(false); })}>{pending ? <Loader2 className="animate-spin" /> : <Save />} Save</Button>
              </>
            )}
            <Button asChild size="sm" variant="outline"><a href={`/api/tailored/${current.id}/pdf`} data-testid="download-cv-pdf"><Download /> PDF</a></Button>
            <Button asChild size="sm" variant="outline"><a href={`/api/tailored/${current.id}/docx`}><Download /> DOCX</a></Button>
            <Button size="sm" variant="brand" onClick={generate} disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Wand2 />} New version</Button>
          </div>
        </div>
        {editing && draft ? (
          <Card>
            <CardContent className="space-y-4 p-5">
              <Alert variant="warning"><ShieldCheck /><span>You can edit freely — it&apos;s your CV — but keep it truthful. After saving, ApplyMate flags anything not backed by your profile.</span></Alert>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5"><Label>Headline</Label><Input value={draft.headline} onChange={(e) => upd({ headline: e.target.value })} /></div>
              </div>
              <div className="space-y-1.5"><Label>Professional summary</Label><Textarea rows={4} value={draft.summary} onChange={(e) => upd({ summary: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>Skills (order matters)</Label><TagInput value={draft.skills} onChange={(v) => upd({ skills: v })} /></div>
              {draft.experience.map((e, i) => (
                <div key={i} className="space-y-1.5">
                  <Label>{e.title} — {e.company} (one bullet per line)</Label>
                  <Textarea rows={Math.max(3, e.bullets.length + 1)} value={e.bullets.join("\n")} onChange={(ev) => upd({ experience: draft.experience.map((x, j) => (j === i ? { ...x, bullets: ev.target.value.split("\n") } : x)) })} />
                </div>
              ))}
              {draft.projects.map((p, i) => (
                <div key={i} className="space-y-1.5">
                  <Label>Project: {p.name}</Label>
                  <Textarea rows={2} value={p.description ?? ""} onChange={(ev) => upd({ projects: draft.projects.map((x, j) => (j === i ? { ...x, description: ev.target.value } : x)) })} />
                </div>
              ))}
            </CardContent>
          </Card>
        ) : (
          <ResumePreview c={c} />
        )}
      </div>
      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle>What changed</CardTitle><CardDescription>{current.label}</CardDescription></CardHeader>
          <CardContent>
            {current.change_notes.length ? <ul className="list-disc space-y-1.5 pl-5 text-sm">{current.change_notes.map((n, i) => <li key={i}>{n}</li>)}</ul> : <p className="text-sm text-muted-foreground">No notes.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4 text-emerald-600" />Accuracy guard</CardTitle><CardDescription>Every generated CV is checked against your profile.</CardDescription></CardHeader>
          <CardContent>
            {current.guard_warnings.length ? <ul className="list-disc space-y-1.5 pl-5 text-sm text-amber-800">{current.guard_warnings.map((n, i) => <li key={i}>{n}</li>)}</ul> : <p className="text-sm text-emerald-700">No unsupported skills, roles, dates or figures found.</p>}
          </CardContent>
        </Card>
        <ReviewerCard notes={current.review_notes} method={current.method} />
        <WritingCheckCard text={resumeProse(c)} posting={posting} />
      </div>
    </div>
  );
}
