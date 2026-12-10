import Link from "next/link";
import { ArrowRight, BellRing, Briefcase, CalendarCheck, FileUp, ScanSearch, Search, Send, Sparkles, Star, Wand2, Activity as ActivityIcon, FlaskConical } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/shared/empty-state";
import { ScorePill } from "@/components/shared/score";
import { DemoBadge, RecommendationBadge } from "@/components/shared/badges";
import { ActionButton } from "@/components/shared/action-button";
import { getStore } from "@/lib/data";
import { getProfile, profileCompleteness } from "@/lib/services/profile";
import { getPreferences } from "@/lib/services/preferences";
import { listJobsWithMatches } from "@/lib/services/jobs";
import { hasDemoData } from "@/lib/services/demo";
import { listDueFollowUps } from "@/lib/services/followups";
import { loadDemoAction, clearDemoAction } from "@/app/actions/demo";
import { APPLICATION_STATUSES, STATUS_LABELS } from "@/lib/types";
import { timeAgo } from "@/lib/utils";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const store = await getStore();
  const [profile, prefs, jobs, apps, activities, demo, dueFollowUps] = await Promise.all([
    getProfile(store), getPreferences(store), listJobsWithMatches(store), store.collection("applications").list(), store.collection("activities").list({ limit: 8 }), hasDemoData(store), listDueFollowUps(store),
  ]);
  const completeness = profileCompleteness(profile);
  const strong = jobs.filter((j) => (j.match?.score ?? 0) >= prefs.strong_match_threshold);
  const applied = apps.filter((a) => ["applied", "interview", "rejected", "selected"].includes(a.status) && a.applied_at);
  const interviews = apps.filter((a) => a.status === "interview");
  const recent = [...jobs].filter((j) => j.match).sort((a, b) => (b.match!.score - a.match!.score) || b.created_at.localeCompare(a.created_at)).slice(0, 5);
  const pipeline = APPLICATION_STATUSES.map((s) => ({ status: s, count: apps.filter((a) => a.status === s).length }));
  const maxPipe = Math.max(1, ...pipeline.map((p) => p.count));
  const isNew = !profile && jobs.length === 0;

  const stats = [
    { label: "Jobs discovered", value: jobs.length, icon: Briefcase, href: "/jobs" },
    { label: "Strong matches", value: strong.length, icon: Star, href: "/jobs?filter=strong", hint: `score ≥ ${prefs.strong_match_threshold}` },
    { label: "Applications submitted", value: applied.length, icon: Send, href: "/applications" },
    { label: "Interviews", value: interviews.length, icon: CalendarCheck, href: "/applications?status=interview" },
  ];

  return (
    <div>
      <PageHeader
        title={profile?.full_name ? `Welcome back, ${profile.full_name.split(" ")[0]}` : "Welcome to ApplyMate AI"}
        description="Your job search at a glance."
        actions={
          demo ? (
            <ActionButton variant="outline" size="sm" action={clearDemoAction} pendingText="Clearing…" confirm="Remove all demo records?">Clear demo data</ActionButton>
          ) : isNew ? (
            <ActionButton variant="outline" size="sm" action={loadDemoAction} pendingText="Loading…"><FlaskConical /> Explore with demo data</ActionButton>
          ) : null
        }
      />

      {isNew && (
        <Card className="mb-6 overflow-hidden border-0 bg-gradient-to-br from-blue-600 to-violet-600 text-white">
          <CardContent className="flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Start by uploading your CV</h2>
              <p className="mt-1 max-w-xl text-sm text-white/85">ApplyMate reads it once and builds your candidate profile. Then paste any job description to get a transparent match score, a tailored CV and a cover letter.</p>
            </div>
            <Button asChild variant="secondary" className="bg-white text-blue-700 hover:bg-white/90"><Link href="/cv"><FileUp /> Upload CV</Link></Button>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href}>
            <Card className="h-full transition-shadow hover:shadow-md">
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span className="text-xs font-medium uppercase tracking-wide">{s.label}</span>
                  <s.icon className="size-4" />
                </div>
                <div className="mt-2 text-3xl font-semibold tracking-tight">{s.value}</div>
                {s.hint && <div className="mt-0.5 text-xs text-muted-foreground">{s.hint}</div>}
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {dueFollowUps.length > 0 && (
        <Card className="mt-6 border-amber-200 bg-amber-50/40" data-testid="due-follow-ups">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><BellRing className="size-4 text-amber-600" />Time to follow up</CardTitle>
            <CardDescription>No reply yet on {dueFollowUps.length} application{dueFollowUps.length === 1 ? "" : "s"}. ApplyMate drafts the message; you send it.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {dueFollowUps.slice(0, 6).map((d) => (
                <li key={d.app.id} className="flex items-center gap-3 py-2 text-sm">
                  <div className="min-w-0 flex-1 truncate"><span className="font-medium">{d.title}</span>{d.company ? <span className="text-muted-foreground"> · {d.company}</span> : null}</div>
                  <span className="shrink-0 text-xs text-muted-foreground">applied {d.days_since_applied ?? "?"} days ago</span>
                  <Button asChild size="sm" variant="outline"><Link href={`/applications/${d.app.id}#follow-up`}>Draft follow-up</Link></Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Recent matching jobs</CardTitle>
              <CardDescription>Ranked by ApplyMate&apos;s match score</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm"><Link href="/jobs">View all <ArrowRight /></Link></Button>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <EmptyState icon={ScanSearch} title="No analysed jobs yet" description={profile ? "Paste a job description to see how well you match." : "Upload your CV first, then analyse a job."}>
                <Button asChild size="sm" variant="brand"><Link href="/find-jobs">Analyse a job</Link></Button>
              </EmptyState>
            ) : (
              <ul className="divide-y">
                {recent.map((j) => (
                  <li key={j.id}>
                    <Link href={`/jobs/${j.id}`} className="flex items-center gap-4 py-3 hover:bg-muted/40 -mx-2 px-2 rounded-lg">
                      <ScorePill score={j.match?.score} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 truncate text-sm font-medium">{j.title || "Untitled role"} <DemoBadge show={j.is_demo} /></div>
                        <div className="truncate text-xs text-muted-foreground">{[j.company, j.location, j.work_mode !== "unknown" ? j.work_mode : ""].filter(Boolean).join(" · ")}</div>
                      </div>
                      {j.match && <RecommendationBadge rec={j.match.recommendation} />}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Profile completion</CardTitle>
            <CardDescription>Better profiles give better matches</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between">
              <span className="text-3xl font-semibold">{completeness.percent}%</span>
              <Button asChild variant="ghost" size="sm"><Link href={profile ? "/profile" : "/cv"}>{profile ? "Edit profile" : "Upload CV"}</Link></Button>
            </div>
            <Progress value={completeness.percent} className="mt-2" />
            {completeness.missing.length > 0 && (
              <ul className="mt-4 space-y-1.5 text-sm text-muted-foreground">
                {completeness.missing.slice(0, 5).map((m) => <li key={m} className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-amber-400" />{m}</li>)}
              </ul>
            )}
            {profile?.is_demo && <p className="mt-3 text-xs text-amber-700">You&apos;re viewing a demo profile. Upload your CV to replace it.</p>}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Application pipeline</CardTitle>
              <CardDescription>{apps.length} application{apps.length === 1 ? "" : "s"} tracked</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm"><Link href="/applications">Open tracker <ArrowRight /></Link></Button>
          </CardHeader>
          <CardContent>
            <div className="space-y-2.5">
              {pipeline.map((p) => (
                <Link key={p.status} href={`/applications?status=${p.status}`} className="flex items-center gap-3 text-sm group">
                  <span className="w-28 shrink-0 text-muted-foreground group-hover:text-foreground">{STATUS_LABELS[p.status]}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500" style={{ width: `${(p.count / maxPipe) * 100}%` }} />
                  </div>
                  <span className="w-6 text-right font-medium tabular-nums">{p.count}</span>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Quick actions</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            <Button asChild variant="outline" className="justify-start"><Link href="/cv"><FileUp /> Upload CV</Link></Button>
            <Button asChild variant="outline" className="justify-start"><Link href="/find-jobs"><Sparkles /> Analyse a job</Link></Button>
            <Button asChild variant="outline" className="justify-start"><Link href="/find-jobs?tab=discover"><Search /> Find jobs</Link></Button>
            <Button asChild variant="outline" className="justify-start"><Link href={recent[0] ? `/jobs/${recent[0].id}?tab=cv` : "/jobs"}><Wand2 /> Generate tailored CV</Link></Button>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          <CardContent>
            {activities.length === 0 ? (
              <EmptyState icon={ActivityIcon} title="Nothing yet" description="Your uploads, analyses and application updates will appear here." />
            ) : (
              <ul className="space-y-3">
                {activities.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 text-sm">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-gradient-to-br from-blue-500 to-violet-500" />
                    <div className="flex-1">{a.link ? <Link href={a.link} className="hover:underline">{a.message}</Link> : a.message}</div>
                    <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(a.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
