import Link from "next/link";
import { MessagesSquare, RefreshCw, Sparkles, CalendarClock } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { ActionButton } from "@/components/shared/action-button";
import { MethodBadge } from "@/components/shared/badges";
import { getStore } from "@/lib/data";
import { generatePrepAction } from "@/app/actions/interview";
import { JobPicker } from "./job-picker";

export const metadata = { title: "Interview Preparation" };

export default async function InterviewPrepPage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const sp = await searchParams;
  const store = await getStore();
  const [jobs, apps] = await Promise.all([store.collection("jobs").list(), store.collection("applications").list()]);
  if (jobs.length === 0) {
    return (
      <div>
        <PageHeader title="Interview Preparation" description="Likely questions and talking points for each job, built from your real experience." />
        <EmptyState icon={MessagesSquare} title="No jobs yet" description="Add a job first."><Button asChild variant="brand"><Link href="/find-jobs">Add a job</Link></Button></EmptyState>
      </div>
    );
  }
  // Interview-stage jobs first
  const stageOf = (id: string) => apps.find((a) => a.job_id === id)?.status;
  const ordered = [...jobs].sort((a, b) => Number(stageOf(b.id) === "interview") - Number(stageOf(a.id) === "interview"));
  const jobId = sp.job && jobs.some((j) => j.id === sp.job) ? sp.job : ordered[0].id;
  const job = jobs.find((j) => j.id === jobId)!;
  const prep = await store.collection("interview_preps").findOne({ job_id: jobId });
  const app = apps.find((a) => a.job_id === jobId);
  const upcoming = apps.filter((a) => a.status === "interview" && a.interview_at).sort((a, b) => a.interview_at!.localeCompare(b.interview_at!));
  const grouped = new Map<string, NonNullable<typeof prep>["questions"]>();
  for (const q of prep?.questions ?? []) grouped.set(q.category, [...(grouped.get(q.category) ?? []), q]);

  return (
    <div>
      <PageHeader title="Interview Preparation" description="Likely questions and talking points for each job, built from your real experience." />
      {upcoming.length > 0 && (
        <Card className="mb-6">
          <CardHeader><CardTitle className="flex items-center gap-2"><CalendarClock className="size-4 text-primary" />Upcoming interviews</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {upcoming.map((a) => { const j = jobs.find((x) => x.id === a.job_id); return <Button key={a.id} asChild size="sm" variant="outline"><Link href={`/interview-prep?job=${a.job_id}`}>{j?.title} · {new Date(a.interview_at!).toLocaleString()}</Link></Button>; })}
          </CardContent>
        </Card>
      )}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <JobPicker value={jobId} jobs={ordered.map((j) => ({ id: j.id, label: `${stageOf(j.id) === "interview" ? "🗓 " : ""}${j.title || "Untitled"}${j.company ? ` — ${j.company}` : ""}` }))} />
        {app?.status === "interview" && <Badge variant="warning">Interview stage</Badge>}
        {prep && <MethodBadge method={prep.method} />}
        <ActionButton variant={prep ? "outline" : "brand"} size="sm" action={generatePrepAction.bind(null, jobId)} pendingText="Preparing…">{prep ? <><RefreshCw /> Regenerate</> : <><Sparkles /> Prepare for this interview</>}</ActionButton>
      </div>
      {!prep ? (
        <EmptyState icon={MessagesSquare} title={`Get ready for ${job.title || "this role"}`} description="Generate likely questions with guidance that points to your own experience, plus questions to ask the interviewer." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {[...grouped.entries()].map(([cat, qs]) => (
              <Card key={cat}>
                <CardHeader><CardTitle>{cat}</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  {qs.map((q, i) => (
                    <details key={i} className="group rounded-lg border p-3 open:bg-muted/30">
                      <summary className="cursor-pointer list-none text-sm font-medium">{q.question}</summary>
                      <p className="mt-2 text-sm text-muted-foreground">{q.guidance}</p>
                    </details>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="space-y-6">
            <Card><CardHeader><CardTitle>Your talking points</CardTitle><CardDescription>From your profile</CardDescription></CardHeader><CardContent><ul className="list-disc space-y-1.5 pl-5 text-sm">{prep.talking_points.map((t, i) => <li key={i}>{t}</li>)}</ul></CardContent></Card>
            <Card><CardHeader><CardTitle>Questions to ask them</CardTitle></CardHeader><CardContent><ul className="list-disc space-y-1.5 pl-5 text-sm">{prep.questions_to_ask.map((t, i) => <li key={i}>{t}</li>)}</ul></CardContent></Card>
          </div>
        </div>
      )}
    </div>
  );
}
