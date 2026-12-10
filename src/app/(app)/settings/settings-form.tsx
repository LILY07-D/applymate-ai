"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { NativeSelect } from "@/components/ui/select";
import { TagInput } from "@/components/shared/tag-input";
import { handleResult } from "@/components/shared/action-button";
import { savePreferencesAction } from "@/app/actions/settings";
import type { JobPreferences, WorkMode } from "@/lib/types";

type Prefs = Omit<JobPreferences, "id" | "user_id" | "created_at" | "updated_at" | "is_demo">;

export function SettingsForm({ initial }: { initial: Prefs }) {
  const [p, setP] = useState<Prefs>(initial);
  const [pending, start] = useTransition();
  const router = useRouter();
  const set = <K extends keyof Prefs>(k: K, v: Prefs[K]) => setP((x) => ({ ...x, [k]: v }));
  const toggleMode = (m: WorkMode) => set("work_modes", p.work_modes.includes(m) ? p.work_modes.filter((x) => x !== m) : [...p.work_modes, m]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Job search preferences</CardTitle>
          <CardDescription>Used in the “Your preferences” part of every match score (15% weight) and to pre-fill job discovery.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 md:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="titles">Preferred job titles</Label><TagInput id="titles" value={p.preferred_titles} onChange={(v) => set("preferred_titles", v)} placeholder="e.g. Full-Stack Engineer" /></div>
          <div className="space-y-1.5"><Label htmlFor="locs">Preferred locations</Label><TagInput id="locs" value={p.preferred_locations} onChange={(v) => set("preferred_locations", v)} placeholder="e.g. Bengaluru" /></div>
          <div className="space-y-1.5">
            <Label>Work mode</Label>
            <div className="flex gap-2">
              {(["remote", "hybrid", "onsite"] as const).map((m) => (
                <Button key={m} type="button" size="sm" variant={p.work_modes.includes(m) ? "default" : "outline"} onClick={() => toggleMode(m)} aria-pressed={p.work_modes.includes(m)} className="capitalize">{m}</Button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="minexp">Minimum experience level of roles (years)</Label><Input id="minexp" type="number" min={0} value={p.min_experience_years ?? ""} onChange={(e) => set("min_experience_years", e.target.value === "" ? null : Number(e.target.value))} /></div>
          <div className="space-y-1.5">
            <Label htmlFor="salary">Minimum salary (yearly)</Label>
            <div className="flex gap-2">
              <NativeSelect className="w-24" value={p.salary_currency} onChange={(e) => set("salary_currency", e.target.value)} aria-label="Currency">
                {["INR", "USD", "EUR", "GBP", "AED", "SGD"].map((c) => <option key={c}>{c}</option>)}
              </NativeSelect>
              <Input id="salary" type="number" min={0} value={p.salary_min ?? ""} onChange={(e) => set("salary_min", e.target.value === "" ? null : Number(e.target.value))} placeholder="e.g. 2500000" />
            </div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="ind">Preferred industries</Label><TagInput id="ind" value={p.preferred_industries} onChange={(v) => set("preferred_industries", v)} placeholder="e.g. Fintech" /></div>
          <div className="space-y-1.5"><Label htmlFor="pskills">Skills you want to use most</Label><TagInput id="pskills" value={p.priority_skills} onChange={(v) => set("priority_skills", v)} placeholder="e.g. React" /></div>
          <div className="space-y-1.5"><Label htmlFor="excl">Exclude jobs mentioning</Label><TagInput id="excl" value={p.excluded_keywords} onChange={(v) => set("excluded_keywords", v)} placeholder="e.g. night shift" /></div>
          <div className="space-y-1.5"><Label htmlFor="thr">“Strong match” threshold: {p.strong_match_threshold}</Label><input id="thr" type="range" min={50} max={95} step={5} value={p.strong_match_threshold} onChange={(e) => set("strong_match_threshold", Number(e.target.value))} className="w-full accent-[var(--primary)]" /></div>
        </CardContent>
      </Card>

      <Card id="work-authorisation">
        <CardHeader>
          <CardTitle>Work authorisation and languages</CardTitle>
          <CardDescription>Used by the eligibility check on every job. A posting that requires citizenship, a security clearance or no visa sponsorship is marked as a hard stop when these lists say you can&apos;t meet it. Languages are checked against the Languages on My Profile.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 md:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="citizen">Citizen or permanent resident of</Label><TagInput id="citizen" value={p.citizen_countries} onChange={(v) => set("citizen_countries", v)} placeholder="e.g. India" /></div>
          <div className="space-y-1.5"><Label htmlFor="permit">Already allowed to work in (no sponsorship needed)</Label><TagInput id="permit" value={p.work_permit_countries} onChange={(v) => set("work_permit_countries", v)} placeholder="e.g. United Arab Emirates" /></div>
          <p className="text-xs text-muted-foreground md:col-span-2">Anywhere not listed is treated as needing visa sponsorship. Leave both empty to skip this check: postings with such requirements are then flagged for you to judge, not ruled out.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Follow-up reminders</CardTitle>
          <CardDescription>After you mark an application as applied, ApplyMate reminds you to follow up if you haven&apos;t heard back. At most two follow-ups per application. Messages are drafts; you send them yourself.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 md:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="fud">Days without a reply before reminding</Label><Input id="fud" type="number" min={3} max={60} value={p.follow_up_days} onChange={(e) => set("follow_up_days", Number(e.target.value) || 10)} /></div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Job sources</CardTitle>
          <CardDescription>Company career boards with official public APIs. Find a company&apos;s board token in its careers URL, e.g. boards.greenhouse.io/<b>stripe</b> or jobs.lever.co/<b>netflix</b>.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 md:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="gh">Greenhouse boards</Label><TagInput id="gh" value={p.greenhouse_boards} onChange={(v) => set("greenhouse_boards", v.map((x) => x.toLowerCase()))} placeholder="e.g. stripe" /></div>
          <div className="space-y-1.5"><Label htmlFor="lv">Lever companies</Label><TagInput id="lv" value={p.lever_companies} onChange={(v) => set("lever_companies", v.map((x) => x.toLowerCase()))} placeholder="e.g. netflix" /></div>
        </CardContent>
      </Card>

      <Card id="privacy">
        <CardHeader>
          <CardTitle>Privacy</CardTitle>
          <CardDescription>What is shared with the AI provider (Anthropic) when AI features run.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <label className="flex items-start gap-3">
            <Switch checked={p.share_contact_details_with_ai} onCheckedChange={(v) => set("share_contact_details_with_ai", v)} aria-label="Share contact details with AI" />
            <span>Share my email, phone and links with the AI for cover letters and application answers.<br /><span className="text-muted-foreground">Off by default. CV parsing and tailoring never send contact details — they are extracted locally and added back afterwards.</span></span>
          </label>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button variant="brand" disabled={pending} onClick={() => start(async () => handleResult(await savePreferencesAction(p), router))}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />} Save settings
        </Button>
      </div>
    </div>
  );
}
