import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, RefreshCw, Trash2, ClipboardCheck, Calculator, FileUp, MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/shared/empty-state";
import { ActionButton } from "@/components/shared/action-button";
import { DemoBadge, StatusBadge } from "@/components/shared/badges";
import { getStore } from "@/lib/data";
import { getMatch } from "@/lib/services/jobs";
import { getProfile } from "@/lib/services/profile";
import { deleteJobAction, getReadyToApplyAction, reanalyseJobAction, rematchJobAction } from "@/app/actions/jobs";
import { MatchPanel } from "./match-panel";
import { JobDetails } from "./job-details";
import { ResumePanel } from "./resume-panel";
import { LetterPanel } from "./letter-panel";
import { EditJobDialog } from "./edit-job";

export default async function JobPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; v?: string }> }) {
  const { id } = await params;
  const { tab = "match", v } = await searchParams;
  const store = await getStore();
  const job = await store.collection("jobs").get(id);
  if (!job) notFound();
  const [match, profile, resumes, letters, app] = await Promise.all([
    getMatch(store, id), getProfile(store),
    store.collection("tailored_resumes").list({ where: { job_id: id }, orderBy: "version" }),
    store.collection("cover_letters").list({ where: { job_id: id }, orderBy: "version" }),
    store.collection("applications").findOne({ job_id: id }),
  ]);

  return (
    <div>
      <Link href="/jobs" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Matched jobs</Link>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">{job.title || "Untitled role"} <DemoBadge show={job.is_demo} /></h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>{job.company || "Unknown company"}</span>
            {job.location && <span>· {job.location}</span>}
            {job.work_mode !== "unknown" && <Badge variant="secondary" className="capitalize">{job.work_mode}</Badge>}
            {job.salary && <Badge variant="success">{job.salary}</Badge>}
            {app && <StatusBadge status={app.status} />}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {(job.application_url || job.source_url) && <Button asChild size="sm" variant="outline"><a href={job.application_url || job.source_url!} target="_blank" rel="noopener noreferrer"><ExternalLink /> Job page</a></Button>}
          <EditJobDialog job={job} />
          <ActionButton size="sm" variant="outline" action={reanalyseJobAction.bind(null, id)} pendingText="Analysing…"><RefreshCw /> Re-analyse</ActionButton>
          <ActionButton size="sm" variant="ghost" className="text-red-600" action={deleteJobAction.bind(null, id)} confirm="Delete this job and its CVs, letters and application?"><Trash2 /> Delete</ActionButton>
          {app ? (
            <Button asChild size="sm" variant="brand"><Link href={`/applications/${app.id}`}><ClipboardCheck /> Open application</Link></Button>
          ) : (
            <ActionButton size="sm" variant="brand" action={getReadyToApplyAction.bind(null, id)} pendingText="Preparing CV, letter and answers…" disabled={!profile} data-testid="get-ready-to-apply"><ClipboardCheck /> Get ready to apply</ActionButton>
          )}
        </div>
      </div>

      <Tabs key={tab} defaultValue={["match", "details", "cv", "letter"].includes(tab) ? tab : "match"}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="match">Match analysis</TabsTrigger>
          <TabsTrigger value="details">Job details</TabsTrigger>
          <TabsTrigger value="cv">Tailored CV{resumes.length ? ` (${resumes.length})` : ""}</TabsTrigger>
          <TabsTrigger value="letter">Cover letter{letters.length ? ` (${letters.length})` : ""}</TabsTrigger>
        </TabsList>
        <TabsContent value="match">
          {match ? (
            <>
              <div className="mb-3 flex justify-end gap-2">
                <Button asChild size="sm" variant="ghost"><Link href={`/interview-prep?job=${id}`}><MessagesSquare /> Interview prep</Link></Button>
                <ActionButton size="sm" variant="ghost" action={rematchJobAction.bind(null, id)} pendingText="Calculating…"><Calculator /> Recalculate</ActionButton>
              </div>
              <MatchPanel match={match} />
            </>
          ) : profile ? (
            <EmptyState icon={Calculator} title="No match calculated yet"><ActionButton variant="brand" action={rematchJobAction.bind(null, id)} pendingText="Calculating…">Calculate match</ActionButton></EmptyState>
          ) : (
            <EmptyState icon={FileUp} title="Upload your CV to see your match" description="The job has been analysed. Add your CV to compare it with your profile."><Button asChild variant="brand"><Link href="/cv">Upload CV</Link></Button></EmptyState>
          )}
        </TabsContent>
        <TabsContent value="details"><JobDetails job={job} /></TabsContent>
        <TabsContent value="cv"><ResumePanel jobId={id} versions={resumes} selectedId={tab === "cv" ? v : undefined} hasProfile={!!profile} posting={job.description} /></TabsContent>
        <TabsContent value="letter"><LetterPanel jobId={id} versions={letters} selectedId={tab === "letter" ? v : undefined} hasProfile={!!profile} posting={job.description} /></TabsContent>
      </Tabs>
    </div>
  );
}
