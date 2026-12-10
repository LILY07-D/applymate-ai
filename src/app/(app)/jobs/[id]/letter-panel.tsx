"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Loader2, Mail, Save, FileText } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { MethodBadge } from "@/components/shared/badges";
import { ReviewerCard, WritingCheckCard } from "@/components/shared/writing-check";
import { handleResult } from "@/components/shared/action-button";
import { generateLetterAction, saveLetterAction } from "@/app/actions/documents";
import type { CoverLetter } from "@/lib/types";
import { formatDate } from "@/lib/utils";

export function LetterPanel({ jobId, versions, selectedId, hasProfile, posting = "" }: { jobId: string; versions: CoverLetter[]; selectedId?: string; hasProfile: boolean; posting?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const current = versions.find((v) => v.id === selectedId) ?? versions[0];
  const [tone, setTone] = useState<CoverLetter["tone"]>(current?.tone ?? "professional");
  const [body, setBody] = useState(current?.body ?? "");
  const sourceKey = `${current?.id ?? ""}:${current?.body ?? ""}`;
  const [syncedKey, setSyncedKey] = useState(sourceKey);
  if (syncedKey !== sourceKey) {
    // A different version was selected or the saved text changed: reset the editor.
    setSyncedKey(sourceKey);
    setBody(current?.body ?? "");
  }
  const dirty = current && body !== current.body;
  const words = body.trim() ? body.trim().split(/\s+/).length : 0;

  const generate = () => start(async () => handleResult(await generateLetterAction(jobId, tone), router));
  const toneSelect = (
    <NativeSelect className="w-auto" value={tone} onChange={(e) => setTone(e.target.value as CoverLetter["tone"])} aria-label="Tone">
      <option value="professional">Professional tone</option><option value="warm">Warm tone</option><option value="concise">Concise tone</option>
    </NativeSelect>
  );

  if (!hasProfile) return <EmptyState icon={FileText} title="Upload your CV first" description="Cover letters are written from your profile."><Button asChild variant="brand"><Link href="/cv">Upload CV</Link></Button></EmptyState>;
  if (!current) {
    return (
      <EmptyState icon={Mail} title="No cover letter yet" description="A specific letter connecting your real experience to this job. No clichés, no invented claims.">
        {toneSelect}
        <Button variant="brand" onClick={generate} disabled={pending} data-testid="generate-letter">{pending ? <Loader2 className="animate-spin" /> : <Mail />} {pending ? "Writing…" : "Generate cover letter"}</Button>
      </EmptyState>
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect className="w-auto" value={current.id} onChange={(e) => router.push(`/jobs/${jobId}?tab=letter&v=${e.target.value}`)} aria-label="Letter version">
          {versions.map((v) => <option key={v.id} value={v.id}>Version {v.version} · {v.tone} · {formatDate(v.created_at)}</option>)}
        </NativeSelect>
        <MethodBadge method={current.method} />
        <div className="ml-auto flex flex-wrap gap-2">
          {toneSelect}
          <Button size="sm" variant="outline" onClick={generate} disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Mail />} New version</Button>
          <Button asChild size="sm" variant="outline"><a href={`/api/letters/${current.id}/pdf`}><Download /> PDF</a></Button>
          <Button asChild size="sm" variant="outline"><a href={`/api/letters/${current.id}/docx`}><Download /> DOCX</a></Button>
        </div>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardContent className="space-y-3 p-5">
            <div className="flex items-center justify-between text-sm"><span className="font-medium">Edit</span><span className="text-xs text-muted-foreground">{words} words</span></div>
            <Textarea rows={22} value={body} onChange={(e) => setBody(e.target.value)} aria-label="Cover letter text" className="leading-relaxed" />
            <div className="flex justify-end"><Button variant="brand" size="sm" disabled={!dirty || pending} onClick={() => start(async () => handleResult(await saveLetterAction(current.id, body), router))}><Save /> Save changes</Button></div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-8">
            <div className="doc-preview mx-auto max-w-[620px] whitespace-pre-wrap text-[15px] leading-7 text-[#0f1b3d]" data-testid="letter-preview">{body}</div>
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <ReviewerCard notes={current.review_notes} method={current.method} />
        <WritingCheckCard text={body} posting={posting} />
      </div>
    </div>
  );
}
