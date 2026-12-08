import Link from "next/link";
import { Plus, RefreshCw, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { ActionButton } from "@/components/shared/action-button";
import { getStore } from "@/lib/data";
import { listJobsWithMatches } from "@/lib/services/jobs";
import { getPreferences } from "@/lib/services/preferences";
import { recomputeAllAction } from "@/app/actions/jobs";
import { JobsTable, type JobRow } from "./jobs-table";

export const metadata = { title: "Matched Jobs" };

export default async function JobsPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter = "all" } = await searchParams;
  const store = await getStore();
  const [jobs, prefs, apps] = await Promise.all([listJobsWithMatches(store), getPreferences(store), store.collection("applications").list()]);
  const rows: JobRow[] = jobs.map((j) => ({
    id: j.id, title: j.title, company: j.company, location: j.location, work_mode: j.work_mode, source: j.source, created_at: j.created_at, is_demo: j.is_demo,
    score: j.match?.score ?? null, recommendation: j.match?.recommendation ?? null, missing: j.match?.missing_required_skills.length ?? 0,
    status: apps.find((a) => a.job_id === j.id)?.status ?? null, salary: j.salary ?? null, posted_at: j.posted_at ?? null,
  }));
  return (
    <div>
      <PageHeader
        title="Matched Jobs"
        description="Every saved job with ApplyMate's match score. Scores are ApplyMate's own estimate — not an employer's ATS score."
        actions={<>
          {jobs.length > 0 && <ActionButton variant="outline" size="sm" action={recomputeAllAction} pendingText="Recalculating…"><RefreshCw /> Recalculate all</ActionButton>}
          <Button asChild variant="brand" size="sm"><Link href="/find-jobs"><Plus /> Add job</Link></Button>
        </>}
      />
      {jobs.length === 0 ? (
        <EmptyState icon={Sparkles} title="No jobs yet" description="Paste a job description, import a link or discover jobs from permitted sources.">
          <Button asChild variant="brand"><Link href="/find-jobs">Add your first job</Link></Button>
        </EmptyState>
      ) : (
        <JobsTable rows={rows} threshold={prefs.strong_match_threshold} initialFilter={filter} />
      )}
    </div>
  );
}
