import Link from "next/link";
import { KanbanSquare } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { getStore } from "@/lib/data";
import { listApplications } from "@/lib/services/applications";
import { computeAnalytics } from "@/lib/services/analytics";
import { Tracker, type TrackerRow } from "./tracker";
import { isFollowUpDue } from "@/lib/followups";

export const metadata = { title: "Applications" };

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return <Card><CardContent className="p-4"><div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div><div className="mt-1 text-2xl font-semibold">{value}</div>{hint && <div className="text-xs text-muted-foreground">{hint}</div>}</CardContent></Card>;
}

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "all" } = await searchParams;
  const store = await getStore();
  const apps = await listApplications(store);
  const a = computeAnalytics(apps);
  const rows: TrackerRow[] = apps.map((x) => ({
    id: x.id, company: x.job?.company ?? "", title: x.job?.title ?? "", score: x.score, applied_at: x.applied_at ?? null, resume_label: x.resume_label,
    letter_version: x.letter_version, url: x.application_url ?? x.job?.application_url ?? null, status: x.status, notes: x.notes, is_demo: x.is_demo, job_id: x.job_id, review_state: x.review_state,
    follow_up_due: isFollowUpDue(x),
  }));
  const maxWeek = Math.max(1, ...a.weekly.map((w) => w.count));
  return (
    <div>
      <PageHeader title="Applications" description="Track every application from saved to offer. Status changes are always yours to make." actions={<Button asChild size="sm" variant="brand"><Link href="/jobs">Pick a job to apply</Link></Button>} />
      {apps.length === 0 ? (
        <EmptyState icon={KanbanSquare} title="No applications yet" description="Open a matched job and click “Prepare application” to start your first one.">
          <Button asChild variant="brand"><Link href="/jobs">Go to matched jobs</Link></Button>
        </EmptyState>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <Stat label="Tracked" value={a.total} />
            <Stat label="Submitted" value={a.submitted} />
            <Stat label="Response rate" value={a.responseRate == null ? "—" : `${a.responseRate}%`} hint="interview, rejection or offer" />
            <Stat label="Interview rate" value={a.interviewRate == null ? "—" : `${a.interviewRate}%`} />
            <Stat label="Avg. match when applying" value={a.avgScoreApplied ?? "—"} />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Applications submitted per week</CardTitle><CardDescription>Last 8 weeks</CardDescription></CardHeader>
              <CardContent>
                <div className="flex h-36 items-end gap-2">
                  {a.weekly.map((w) => (
                    <div key={w.label} className="flex flex-1 flex-col items-center gap-1">
                      <span className="text-xs tabular-nums text-muted-foreground">{w.count || ""}</span>
                      <div className="w-full rounded-t-md bg-gradient-to-t from-blue-600 to-violet-500" style={{ height: `${(w.count / maxWeek) * 100}px`, minHeight: w.count ? 4 : 2, opacity: w.count ? 1 : 0.2 }} />
                      <span className="text-[10px] text-muted-foreground">{w.label}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Do higher matches get more interviews?</CardTitle><CardDescription>Interviews by match-score band</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                {a.scoreBands.map((b) => (
                  <div key={b.band} className="flex items-center gap-3 text-sm">
                    <span className="w-16 shrink-0 text-muted-foreground">{b.band}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500" style={{ width: `${b.applied ? (b.interviews / b.applied) * 100 : 0}%` }} /></div>
                    <span className="w-28 shrink-0 text-right text-xs text-muted-foreground">{b.interviews} of {b.applied} applied</span>
                  </div>
                ))}
                <div className="pt-2 text-xs text-muted-foreground">By source: {a.bySource.map((s) => `${s.source} (${s.count})`).join(" · ")}</div>
              </CardContent>
            </Card>
          </div>
          <Tracker rows={rows} initialStatus={status} />
        </div>
      )}
    </div>
  );
}
