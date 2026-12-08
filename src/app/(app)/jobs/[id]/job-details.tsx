import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MethodBadge } from "@/components/shared/badges";
import type { Job } from "@/lib/types";
import { formatDate } from "@/lib/utils";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="grid grid-cols-[140px_1fr] gap-3 py-2 text-sm"><span className="text-muted-foreground">{label}</span><span>{children}</span></div>;
}

export function JobDetails({ job }: { job: Job }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex-row items-center justify-between"><CardTitle>Extracted details</CardTitle><MethodBadge method={job.analysis_method} /></CardHeader>
        <CardContent className="divide-y">
          <Row label="Company">{job.company || "—"}</Row>
          <Row label="Job title">{job.title || "—"}</Row>
          <Row label="Location">{job.location || "—"} {job.work_mode !== "unknown" && <Badge variant="secondary" className="ml-1 capitalize">{job.work_mode}</Badge>}</Row>
          <Row label="Experience">{job.min_years_experience != null ? `${job.min_years_experience}${job.max_years_experience ? `–${job.max_years_experience}` : "+"} years` : "Not stated"}</Row>
          <Row label="Salary">{job.salary || "Not stated"}</Row>
          <Row label="Employment">{job.employment_type || "—"}</Row>
          <Row label="Seniority">{job.seniority || "—"}</Row>
          <Row label="Apply at">{job.application_url ? <a className="break-all text-primary hover:underline" href={job.application_url} target="_blank" rel="noopener noreferrer">{job.application_url}</a> : "—"}</Row>
          <Row label="Source">{job.source}{job.posted_at ? ` · posted ${formatDate(job.posted_at)}` : ""}</Row>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Requirements</CardTitle></CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div><div className="mb-1.5 font-medium">Required skills</div><div className="flex flex-wrap gap-1.5">{job.required_skills.length ? job.required_skills.map((s) => <Badge key={s} variant="outline">{s}</Badge>) : <span className="text-muted-foreground">None detected</span>}</div></div>
          <div><div className="mb-1.5 font-medium">Preferred skills</div><div className="flex flex-wrap gap-1.5">{job.preferred_skills.length ? job.preferred_skills.map((s) => <Badge key={s} variant="secondary">{s}</Badge>) : <span className="text-muted-foreground">None detected</span>}</div></div>
          <div><div className="mb-1.5 font-medium">Education</div>{job.education_requirements.length ? <ul className="list-disc space-y-1 pl-5">{job.education_requirements.map((s, i) => <li key={i}>{s}</li>)}</ul> : <span className="text-muted-foreground">Not stated</span>}</div>
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Responsibilities</CardTitle></CardHeader>
        <CardContent>{job.responsibilities.length ? <ul className="list-disc space-y-1 pl-5 text-sm">{job.responsibilities.map((s, i) => <li key={i}>{s}</li>)}</ul> : <p className="text-sm text-muted-foreground">Not detected.</p>}</CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Full job description</CardTitle></CardHeader>
        <CardContent><pre className="max-h-[480px] overflow-auto whitespace-pre-wrap font-sans text-sm leading-relaxed text-foreground/90">{job.description}</pre></CardContent>
      </Card>
    </div>
  );
}
