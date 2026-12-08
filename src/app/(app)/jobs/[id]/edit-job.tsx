"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { TagInput } from "@/components/shared/tag-input";
import { handleResult } from "@/components/shared/action-button";
import { updateJobAction } from "@/app/actions/jobs";
import type { Job, WorkMode } from "@/lib/types";

export function EditJobDialog({ job }: { job: Job }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({
    title: job.title, company: job.company, location: job.location, work_mode: job.work_mode, min_years_experience: job.min_years_experience ?? null,
    required_skills: job.required_skills, preferred_skills: job.preferred_skills, salary: job.salary ?? "", application_url: job.application_url ?? "",
  });
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><Pencil /> Edit details</Button></DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Correct job details</DialogTitle><DialogDescription>Fix anything the analysis got wrong. The match is recalculated on save.</DialogDescription></DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5"><Label>Title</Label><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Company</Label><Input value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Location</Label><Input value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Work mode</Label><NativeSelect value={f.work_mode} onChange={(e) => setF({ ...f, work_mode: e.target.value as WorkMode })}><option value="unknown">Not stated</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option></NativeSelect></div>
          <div className="space-y-1.5"><Label>Minimum years of experience</Label><Input type="number" min={0} value={f.min_years_experience ?? ""} onChange={(e) => setF({ ...f, min_years_experience: e.target.value === "" ? null : Number(e.target.value) })} /></div>
          <div className="space-y-1.5"><Label>Salary</Label><Input value={f.salary} onChange={(e) => setF({ ...f, salary: e.target.value })} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label>Application URL</Label><Input value={f.application_url} onChange={(e) => setF({ ...f, application_url: e.target.value })} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label>Required skills</Label><TagInput value={f.required_skills} onChange={(v) => setF({ ...f, required_skills: v })} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label>Preferred skills</Label><TagInput value={f.preferred_skills} onChange={(v) => setF({ ...f, preferred_skills: v })} /></div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="brand" disabled={pending} onClick={() => start(async () => { const r = await updateJobAction(job.id, { ...f, salary: f.salary || null, application_url: f.application_url || null }); handleResult(r, router); if (r.ok) setOpen(false); })}>{pending && <Loader2 className="animate-spin" />} Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
