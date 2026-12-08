import { CheckCircle2, CircleAlert, CircleX, Info, Lightbulb, ThumbsUp, FolderGit2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ScoreRing } from "@/components/shared/score";
import { MethodBadge, RecommendationBadge } from "@/components/shared/badges";
import type { JobMatch } from "@/lib/types";

function List({ icon: Icon, title, items, tone }: { icon: React.ElementType; title: string; items: string[]; tone: string }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Icon className={`size-4 ${tone}`} />{title}</h4>
      <ul className="space-y-1.5 text-sm">{items.map((s, i) => <li key={i} className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground/60" />{s}</li>)}</ul>
    </div>
  );
}

export function MatchPanel({ match }: { match: JobMatch }) {
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-1">
        <CardContent className="flex flex-col items-center p-6 text-center">
          <ScoreRing score={match.score} size={120} />
          <div className="mt-3 flex items-center gap-2"><RecommendationBadge rec={match.recommendation} /><MethodBadge method={match.narrative_method} /></div>
          <p className="mt-3 text-sm text-muted-foreground">{match.summary}</p>
          <p className="mt-4 flex items-start gap-1.5 rounded-lg bg-muted/60 p-2.5 text-left text-xs text-muted-foreground"><Info className="mt-0.5 size-3.5 shrink-0" />This is ApplyMate&apos;s own transparent estimate of fit, calculated from the breakdown on the right. It is not an employer&apos;s ATS score.</p>
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>How the score is calculated</CardTitle>
          <CardDescription>Weighted sum of five dimensions. Every number below is reproducible.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {match.breakdown.map((b) => (
            <div key={b.key}>
              <div className="mb-1 flex items-center justify-between text-sm">
                <span className="font-medium">{b.label} <span className="text-xs font-normal text-muted-foreground">· weight {Math.round(b.weight * 100)}%</span></span>
                <span className="tabular-nums font-semibold">{b.score}<span className="text-xs font-normal text-muted-foreground"> / 100 → {Math.round(b.score * b.weight)} pts</span></span>
              </div>
              <Progress value={b.score} />
              <p className="mt-1 text-xs text-muted-foreground">{b.explanation}</p>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card className="lg:col-span-3">
        <CardContent className="grid gap-6 p-6 md:grid-cols-3">
          <div>
            <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold"><CheckCircle2 className="size-4 text-emerald-600" />Skills you match</h4>
            <div className="flex flex-wrap gap-1.5">{match.matched_skills.length ? match.matched_skills.map((s) => <Badge key={s} variant="success">{s}</Badge>) : <span className="text-sm text-muted-foreground">None detected</span>}</div>
          </div>
          <div>
            <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold"><CircleX className="size-4 text-red-600" />Missing required</h4>
            <div className="flex flex-wrap gap-1.5">{match.missing_required_skills.length ? match.missing_required_skills.map((s) => <Badge key={s} variant="danger">{s}</Badge>) : <span className="text-sm text-muted-foreground">None 🎉</span>}</div>
          </div>
          <div>
            <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold"><CircleAlert className="size-4 text-amber-600" />Missing nice-to-have</h4>
            <div className="flex flex-wrap gap-1.5">{match.missing_preferred_skills.length ? match.missing_preferred_skills.map((s) => <Badge key={s} variant="warning">{s}</Badge>) : <span className="text-sm text-muted-foreground">None</span>}</div>
          </div>
        </CardContent>
      </Card>
      <Card className="lg:col-span-3">
        <CardContent className="grid gap-6 p-6 md:grid-cols-2">
          <List icon={ThumbsUp} title="Strong matches" items={match.strengths} tone="text-emerald-600" />
          <List icon={CircleAlert} title="Potential concerns" items={match.concerns} tone="text-amber-600" />
          <List icon={Lightbulb} title="Reasons to apply" items={match.reasons_to_apply} tone="text-violet-600" />
          <List icon={FolderGit2} title="Relevant projects" items={match.relevant_projects} tone="text-blue-600" />
        </CardContent>
      </Card>
    </div>
  );
}
