"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Link2, Loader2, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { handleResult } from "@/components/shared/action-button";
import { createJobAction, importJobUrlAction } from "@/app/actions/jobs";

export function PasteJobForm() {
  const [f, setF] = useState({ description: "", title: "", company: "", location: "", application_url: "" });
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => handleResult(await createJobAction(f), router));
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="jd">Job description</Label>
        <Textarea id="jd" required minLength={50} rows={12} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Paste the full job description here — title, requirements, responsibilities…" />
        <p className="text-xs text-muted-foreground">{f.description.length.toLocaleString()} characters · treated as untrusted text</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="t">Job title <span className="text-muted-foreground">(optional)</span></Label><Input id="t" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="c">Company <span className="text-muted-foreground">(optional)</span></Label><Input id="c" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="l">Location <span className="text-muted-foreground">(optional)</span></Label><Input id="l" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="u">Application URL <span className="text-muted-foreground">(optional)</span></Label><Input id="u" type="url" value={f.application_url} onChange={(e) => setF({ ...f, application_url: e.target.value })} placeholder="https://…" /></div>
      </div>
      <Button type="submit" variant="brand" disabled={pending || f.description.trim().length < 50}>
        {pending ? <Loader2 className="animate-spin" /> : <Sparkles />} {pending ? "Analysing…" : "Save & analyse job"}
      </Button>
    </form>
  );
}

export function UrlJobForm() {
  const [url, setUrl] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); start(async () => handleResult(await importJobUrlAction(url), router)); }}>
      <div className="space-y-1.5">
        <Label htmlFor="url">Job posting URL</Label>
        <Input id="url" type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://company.com/careers/senior-engineer" />
      </div>
      <Alert variant="info">
        <Link2 />
        <div>
          ApplyMate makes one normal request to the page you paste. It works well with company career sites, Greenhouse, Lever, Workable and most ATS pages.
          Sites that require a login or block automated access (LinkedIn, Naukri, Indeed) are <b>not</b> bypassed — paste the description text instead.
        </div>
      </Alert>
      <Button type="submit" variant="brand" disabled={pending || !url}>{pending ? <Loader2 className="animate-spin" /> : <Link2 />} {pending ? "Importing…" : "Import & analyse"}</Button>
    </form>
  );
}
