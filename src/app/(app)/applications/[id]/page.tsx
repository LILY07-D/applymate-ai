import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, RefreshCw, Briefcase } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionButton } from "@/components/shared/action-button";
import { DemoBadge, StatusBadge } from "@/components/shared/badges";
import { ScorePill } from "@/components/shared/score";
import { getStore } from "@/lib/data";
import { getMatch } from "@/lib/services/jobs";
import { getProfile } from "@/lib/services/profile";
import { buildAutofillScript } from "@/lib/autofill";
import { buildExtensionPackage, packageJson } from "@/lib/extension-package";
import { prepareApplicationAction } from "@/app/actions/applications";
import { ApplicationReview } from "./review";
import { StatusCard } from "./status-card";
import { FollowUpCard } from "./follow-up-card";

export const metadata = { title: "Application" };

export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = await getStore();
  const app = await store.collection("applications").get(id);
  if (!app) notFound();
  const [job, answers, resumes, letters, match, profile] = await Promise.all([
    store.collection("jobs").get(app.job_id),
    store.collection("application_answers").list({ where: { application_id: id }, orderBy: "created_at", ascending: true }),
    store.collection("tailored_resumes").list({ where: { job_id: app.job_id }, orderBy: "version" }),
    store.collection("cover_letters").list({ where: { job_id: app.job_id }, orderBy: "version" }),
    getMatch(store, app.job_id),
    getProfile(store),
  ]);
  const letter = letters.find((l) => l.id === app.cover_letter_id);
  const autofill = app.review_state === "approved"
    ? buildAutofillScript([
        ...answers.filter((a) => a.field_key).map((a) => ({ key: a.field_key === "location" ? "location" : a.field_key!, value: a.answer })),
        { key: "full_name", value: profile?.full_name ?? "" },
        { key: "cover_letter", value: letter?.body ?? "" },
      ])
    : null;

  const extPkg = buildExtensionPackage(app, job, answers, profile, resumes.find((r) => r.id === app.tailored_resume_id), letter);

  return (
    <div>
      {extPkg && <script type="application/json" id="applymate-extension-package" dangerouslySetInnerHTML={{ __html: packageJson(extPkg) }} />}
      <Link href="/applications" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Applications</Link>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">{job?.title ?? "Application"} <StatusBadge status={app.status} /> <DemoBadge show={app.is_demo} /></h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">{job?.company}{job?.location ? ` · ${job.location}` : ""} · Match <ScorePill score={match?.score} /></p>
        </div>
        <div className="flex gap-2">
          {job && <Button asChild size="sm" variant="outline"><Link href={`/jobs/${job.id}`}><Briefcase /> Job & documents</Link></Button>}
          {!app.applied_at && <ActionButton size="sm" variant="outline" action={prepareApplicationAction.bind(null, app.job_id)} pendingText="Refreshing…" confirm="Re-draft answers from your profile? Answers you edited are kept; approval will be reset."><RefreshCw /> Re-draft answers</ActionButton>}
        </div>
      </div>
      <div className="grid gap-6 2xl:grid-cols-[1fr_340px]">
        <ApplicationReview app={app} answers={answers} resumes={resumes} letters={letters} autofillHref={autofill} jobUrl={app.application_url ?? job?.application_url ?? job?.source_url ?? null} />
        <div className="space-y-6"><FollowUpCard app={app} /><StatusCard app={app} /></div>
      </div>
    </div>
  );
}
