"use client";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Loader2, Search, Bookmark, CheckCircle2, Send } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { NativeSelect } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { ScorePill } from "@/components/shared/score";
import { EmptyState } from "@/components/shared/empty-state";
import { handleResult } from "@/components/shared/action-button";
import { getReadyToApplyFromSearchAction, saveDiscoveredJobAction, searchJobsAction, type DiscoveryResult } from "@/app/actions/jobs";
import { timeAgo } from "@/lib/utils";
import { externalSearchLinks } from "@/lib/jobs/search-defaults";

type Src = "greenhouse" | "lever" | "remotive" | "arbeitnow" | "jooble";
const SOURCES: { id: Src; label: string; hint: string }[] = [
  { id: "jooble", label: "Jooble", hint: "Job aggregator, official free API" },
  { id: "greenhouse", label: "Greenhouse boards", hint: "Companies you add in Settings" },
  { id: "lever", label: "Lever boards", hint: "Companies you add in Settings" },
  { id: "remotive", label: "Remotive", hint: "Remote jobs, public API" },
  { id: "arbeitnow", label: "Arbeitnow", hint: "Europe-focused, public API" },
];

export function Discover({ boards, leverCompanies, feedsEnabled, keyed, suggestions = [], defaultKeywords, defaultLocation }: { boards: string[]; leverCompanies: string[]; feedsEnabled: boolean; keyed: { jooble: boolean }; suggestions?: string[]; defaultKeywords: string; defaultLocation: string }) {
  const [keywords, setKeywords] = useState(defaultKeywords);
  const [location, setLocation] = useState(defaultLocation);
  const [sources, setSources] = useState<Src[]>([...(keyed.jooble ? ["jooble" as const] : []), ...(boards.length ? ["greenhouse" as const] : []), ...(leverCompanies.length ? ["lever" as const] : []), ...(feedsEnabled && !keyed.jooble ? ["remotive" as const] : [])]);
  const [results, setResults] = useState<DiscoveryResult[] | null>(null);
  const [searchedAt, setSearchedAt] = useState(0);
  const [errors, setErrors] = useState<{ source: string; message: string }[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [diagnostics, setDiagnostics] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const [saving, setSaving] = useState<string | null>(null);
  const router = useRouter();
  // client-side filters
  const [mode, setMode] = useState("any");
  const [maxYears, setMaxYears] = useState("");
  const [days, setDays] = useState("any");
  const [skill, setSkill] = useState("");
  const [salaryOnly, setSalaryOnly] = useState(false);

  const filtered = useMemo(() => (results ?? []).filter((r) => {
    if (mode !== "any" && r.work_mode !== mode) return false;
    if (maxYears && r.min_years != null && r.min_years > Number(maxYears)) return false;
    if (days !== "any" && r.posted_at && searchedAt - new Date(r.posted_at).getTime() > Number(days) * 86400000) return false;
    if (skill && !`${r.skills.join(" ")} ${r.description}`.toLowerCase().includes(skill.toLowerCase())) return false;
    if (salaryOnly && !r.salary) return false;
    return true;
  }), [results, searchedAt, mode, maxYears, days, skill, salaryOnly]);

  const search = () => start(async () => {
    if (!keywords.trim() && sources.some((s) => s !== "greenhouse" && s !== "lever")) { toast.error("Type a job title or keywords first, e.g. Zoho developer."); return; }
    const res = await searchJobsAction({ keywords, location, sources });
    if (!res.ok) { toast.error(res.error); return; }
    setSearchedAt(Date.now());
    setResults(res.results);
    setErrors(res.errors);
    setCounts(res.counts);
    setDiagnostics(res.diagnostics);
  });

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-[1fr_220px_auto] md:items-end">
        <div className="space-y-1.5"><Label htmlFor="kw">Job title or keywords</Label><Input id="kw" value={keywords} onChange={(e) => setKeywords(e.target.value)} onKeyDown={(e) => e.key === "Enter" && search()} placeholder="e.g. Zoho developer" /></div>
        <div className="space-y-1.5"><Label htmlFor="loc">Location</Label><Input id="loc" value={location} onChange={(e) => setLocation(e.target.value)} onKeyDown={(e) => e.key === "Enter" && search()} placeholder="e.g. Bengaluru, India, Remote" /></div>
        <Button variant="brand" onClick={search} disabled={pending || sources.length === 0}>{pending ? <Loader2 className="animate-spin" /> : <Search />} Search</Button>
      </div>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">From your CV:</span>
          {suggestions.map((s) => (
            <button key={s} type="button" onClick={() => setKeywords(s)} className={`cursor-pointer rounded-full border px-2.5 py-1 hover:border-primary hover:text-primary ${keywords === s ? "border-primary bg-primary/5 text-primary" : ""}`}>{s}</button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {SOURCES.map((s) => {
          const disabled = (s.id === "jooble" && !keyed.jooble) || (s.id === "greenhouse" && !boards.length) || (s.id === "lever" && !leverCompanies.length) || ((s.id === "remotive" || s.id === "arbeitnow") && !feedsEnabled);
          const on = sources.includes(s.id);
          return (
            <button key={s.id} type="button" disabled={disabled} onClick={() => setSources(on ? sources.filter((x) => x !== s.id) : [...sources, s.id])}
              className={`rounded-lg border px-3 py-1.5 text-left text-xs transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${on ? "border-primary bg-blue-50 text-primary" : "bg-white hover:bg-muted"}`}
              title={disabled ? (s.id === "greenhouse" || s.id === "lever" ? "Add companies in Settings → Job sources" : s.id === "jooble" ? "Add the free API key in your hosting settings (see DEPLOY.md → Job sources)" : "Public feeds disabled") : s.hint}>
              <span className="font-medium">{s.label}</span>
              <span className="block text-[11px] text-muted-foreground">{s.id === "greenhouse" ? (boards.length ? boards.join(", ") : "none configured") : s.id === "lever" ? (leverCompanies.length ? leverCompanies.join(", ") : "none configured") : s.id === "jooble" && !keyed.jooble ? "free key not added yet" : s.hint}</span>
            </button>
          );
        })}
        <Link href="/settings" className="self-center text-xs text-primary hover:underline">Manage sources</Link>
      </div>
      {externalSearchLinks(keywords, location).length > 0 && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>Also search this on:</span>
          {externalSearchLinks(keywords, location).map((l) => (
            <a key={l.label} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">{l.label} <ExternalLink className="size-3" /></a>
          ))}
          <span>then paste a job you like on the &quot;Paste description&quot; tab.</span>
        </p>
      )}
      {!keyed.jooble && (
        <p className="text-xs text-muted-foreground">For jobs in India, add a free Jooble API key. The steps are in DEPLOY.md under &quot;Job sources&quot;.</p>
      )}

      {results && (
        <div className="grid gap-3 rounded-xl border bg-muted/30 p-3 sm:grid-cols-5">
          <NativeSelect value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Work mode filter"><option value="any">Any work mode</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option></NativeSelect>
          <Input value={skill} onChange={(e) => setSkill(e.target.value)} placeholder="Skill, e.g. Python" aria-label="Skill filter" />
          <Input type="number" min={0} value={maxYears} onChange={(e) => setMaxYears(e.target.value)} placeholder="Max years required" aria-label="Experience filter" />
          <NativeSelect value={days} onChange={(e) => setDays(e.target.value)} aria-label="Date posted filter"><option value="any">Any date</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></NativeSelect>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={salaryOnly} onChange={(e) => setSalaryOnly(e.target.checked)} className="accent-[var(--primary)]" /> Salary listed</label>
        </div>
      )}

      {errors.map((e) => <Alert key={e.source} variant="warning"><span><b>{e.source}:</b> {e.message}</span></Alert>)}

      {results === null ? (
        <EmptyState icon={Search} title="Search permitted job sources" description="Results come from official public job APIs. Estimated scores use the offline engine; saving a job runs the full analysis." />
      ) : filtered.length === 0 ? (
        <div className="space-y-3">
          <EmptyState icon={Search} title="No jobs found" description={`${Object.entries(counts).map(([s, n]) => `${s}: ${n} jobs`).join(" · ") || "No source answered"}. Try a shorter job title (e.g. "Zoho"), a wider location such as "India", or use the Google Jobs / Naukri links above.`} />
          {diagnostics.length > 0 && (
            <details className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground" open>
              <summary className="cursor-pointer font-medium text-foreground">What each source answered</summary>
              <ul className="mt-2 space-y-1 font-mono" data-testid="search-diagnostics">{diagnostics.map((d, i) => <li key={i}>{d}</li>)}</ul>
            </details>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          <li className="text-xs text-muted-foreground">{filtered.length} of {results.length} result(s), sorted by estimated match · duplicates across sources removed</li>
          {filtered.map((r) => (
            <li key={`${r.source}:${r.external_id}`} className="rounded-xl border bg-white p-4">
              <div className="flex items-start gap-4">
                <ScorePill score={r.estimated_score} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{r.title}</span>
                    <Badge variant="secondary" className="capitalize">{r.work_mode === "unknown" ? "Mode not stated" : r.work_mode}</Badge>
                    {r.salary && <Badge variant="success">{r.salary}</Badge>}
                  </div>
                  <div className="mt-0.5 text-sm text-muted-foreground">{[r.company, r.location, r.posted_at ? timeAgo(r.posted_at) : null].filter(Boolean).join(" · ")}</div>
                  {r.skills.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{r.skills.map((s) => <Badge key={s} variant="outline">{s}</Badge>)}</div>}
                  <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{r.description}</p>
                  {r.attribution && <p className="mt-1 text-[11px] text-muted-foreground">{r.attribution}</p>}
                </div>
                <div className="flex shrink-0 flex-col gap-2">
                  {r.already_saved_job_id ? (
                    <Button asChild size="sm" variant="outline"><Link href={`/jobs/${r.already_saved_job_id}`}><CheckCircle2 /> Saved</Link></Button>
                  ) : (
                    <>
                      <Button size="sm" variant="brand" disabled={saving !== null} data-testid="ready-to-apply" title="Saves the job and prepares a tailored CV, cover letter and answers. You review and submit yourself." onClick={async () => {
                        setSaving(`apply:${r.external_id}`);
                        const res = await getReadyToApplyFromSearchAction({ source: r.source, external_id: r.external_id, url: r.url, title: r.title, company: r.company, location: r.location, work_mode: r.work_mode, posted_at: r.posted_at, keywords, snippet: r.description, salary: r.salary ?? null });
                        setSaving(null);
                        handleResult(res, router);
                      }}>{saving === `apply:${r.external_id}` ? <Loader2 className="animate-spin" /> : <Send />} {saving === `apply:${r.external_id}` ? "Preparing…" : "Get ready to apply"}</Button>
                      <Button size="sm" variant="outline" disabled={saving !== null} onClick={async () => {
                        setSaving(r.external_id);
                        const res = await saveDiscoveredJobAction({ source: r.source, external_id: r.external_id, url: r.url, title: r.title, company: r.company, location: r.location, work_mode: r.work_mode, posted_at: r.posted_at, keywords, snippet: r.description, salary: r.salary ?? null });
                        setSaving(null);
                        handleResult(res, router);
                      }}>{saving === r.external_id ? <Loader2 className="animate-spin" /> : <Bookmark />} Save only</Button>
                    </>
                  )}
                  <Button asChild size="sm" variant="ghost"><a href={r.url} target="_blank" rel="noopener noreferrer"><ExternalLink /> View</a></Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
