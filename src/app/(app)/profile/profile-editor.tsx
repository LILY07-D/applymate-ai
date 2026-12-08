"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Save, Loader2, Briefcase, GraduationCap, FolderGit2, Award, Trophy, UserRound, Wrench } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { TagInput } from "@/components/shared/tag-input";
import { handleResult } from "@/components/shared/action-button";
import { saveProfileAction } from "@/app/actions/profile";
import type { CandidateProfileData } from "@/lib/types";

const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()));

function Field({ label, children, hint, htmlFor }: { label: string; children: React.ReactNode; hint?: string; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Section({ icon: Icon, title, description, children, action }: { icon: React.ElementType; title: string; description?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between">
        <div>
          <CardTitle className="flex items-center gap-2"><Icon className="size-4 text-primary" />{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {action}
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

export function ProfileEditor({ initial }: { initial: CandidateProfileData }) {
  const [p, setP] = useState<CandidateProfileData>(initial);
  const [pending, start] = useTransition();
  const router = useRouter();
  const set = <K extends keyof CandidateProfileData>(k: K, v: CandidateProfileData[K]) => setP((prev) => ({ ...prev, [k]: v }));

  const save = () => start(async () => handleResult(await saveProfileAction(p), router));

  return (
    <div className="space-y-6 pb-24">
      <Section icon={UserRound} title="Basics">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="full_name"><Input id="full_name" value={p.full_name} onChange={(e) => set("full_name", e.target.value)} /></Field>
          <Field label="Headline" htmlFor="headline"><Input id="headline" value={p.headline} onChange={(e) => set("headline", e.target.value)} placeholder="e.g. Full-Stack Engineer" /></Field>
          <Field label="Email" htmlFor="email"><Input id="email" type="email" value={p.email} onChange={(e) => set("email", e.target.value)} /></Field>
          <Field label="Phone" htmlFor="phone"><Input id="phone" value={p.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
          <Field label="Location" htmlFor="location"><Input id="location" value={p.location} onChange={(e) => set("location", e.target.value)} /></Field>
          <Field label="Total experience (years)" htmlFor="years" hint="Calculated from your experience dates when you save; edit if needed.">
            <Input id="years" type="number" step="0.5" min={0} value={p.years_experience ?? 0} onChange={(e) => set("years_experience", Number(e.target.value))} />
          </Field>
          <Field label="LinkedIn URL" htmlFor="li"><Input id="li" value={p.linkedin_url ?? ""} onChange={(e) => set("linkedin_url", e.target.value)} /></Field>
          <Field label="Portfolio / GitHub URL" htmlFor="pf"><Input id="pf" value={p.portfolio_url ?? ""} onChange={(e) => set("portfolio_url", e.target.value)} /></Field>
        </div>
        <Field label="Professional summary" htmlFor="summary"><Textarea id="summary" rows={5} value={p.summary} onChange={(e) => set("summary", e.target.value)} /></Field>
      </Section>

      <Section icon={Wrench} title="Skills" description="Only list skills you genuinely have — ApplyMate never adds skills on your behalf.">
        <Field label="Technical skills" htmlFor="tech"><TagInput id="tech" value={p.technical_skills} onChange={(v) => set("technical_skills", v)} placeholder="Type a skill and press Enter" /></Field>
        <Field label="Soft skills" htmlFor="soft"><TagInput id="soft" value={p.soft_skills} onChange={(v) => set("soft_skills", v)} placeholder="e.g. Mentoring" /></Field>
        <Field label="Languages" htmlFor="lang"><TagInput id="lang" value={p.languages ?? []} onChange={(v) => set("languages", v)} placeholder="e.g. English" /></Field>
      </Section>

      <Section icon={Briefcase} title="Work experience" description="Most recent first. One bullet point per line."
        action={<Button type="button" size="sm" variant="outline" onClick={() => set("experience", [{ id: uid(), company: "", title: "", location: "", start_date: "", end_date: "", is_current: false, bullets: [] }, ...p.experience])}><Plus /> Add role</Button>}>
        {p.experience.length === 0 && <p className="text-sm text-muted-foreground">No roles yet.</p>}
        {p.experience.map((e, i) => {
          const upd = (patch: Partial<typeof e>) => set("experience", p.experience.map((x, j) => (j === i ? { ...x, ...patch } : x)));
          return (
            <div key={e.id} className="rounded-lg border p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Job title"><Input value={e.title} onChange={(ev) => upd({ title: ev.target.value })} /></Field>
                <Field label="Company"><Input value={e.company} onChange={(ev) => upd({ company: ev.target.value })} /></Field>
                <Field label="Start date"><Input value={e.start_date ?? ""} placeholder="Jan 2021" onChange={(ev) => upd({ start_date: ev.target.value })} /></Field>
                <Field label="End date"><Input value={e.end_date ?? ""} placeholder="Present" onChange={(ev) => upd({ end_date: ev.target.value, is_current: /present|current/i.test(ev.target.value) })} /></Field>
                <Field label="Location"><Input value={e.location ?? ""} onChange={(ev) => upd({ location: ev.target.value })} /></Field>
              </div>
              <div className="mt-3">
                <Field label="Achievements / responsibilities (one per line)">
                  <Textarea rows={Math.max(3, e.bullets.length + 1)} value={e.bullets.join("\n")} onChange={(ev) => upd({ bullets: ev.target.value.split("\n") })} />
                </Field>
              </div>
              <div className="mt-2 flex justify-end">
                <Button type="button" size="sm" variant="ghost" className="text-red-600" onClick={() => set("experience", p.experience.filter((_, j) => j !== i))}><Trash2 /> Remove</Button>
              </div>
            </div>
          );
        })}
      </Section>

      <Section icon={GraduationCap} title="Education"
        action={<Button type="button" size="sm" variant="outline" onClick={() => set("education", [...p.education, { id: uid(), institution: "", degree: "", field: "", start_date: "", end_date: "", grade: "" }])}><Plus /> Add</Button>}>
        {p.education.length === 0 && <p className="text-sm text-muted-foreground">No education entries yet.</p>}
        {p.education.map((e, i) => {
          const upd = (patch: Partial<typeof e>) => set("education", p.education.map((x, j) => (j === i ? { ...x, ...patch } : x)));
          return (
            <div key={e.id} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-3">
              <Field label="Institution"><Input value={e.institution} onChange={(ev) => upd({ institution: ev.target.value })} /></Field>
              <Field label="Degree"><Input value={e.degree ?? ""} onChange={(ev) => upd({ degree: ev.target.value })} /></Field>
              <Field label="Field of study"><Input value={e.field ?? ""} onChange={(ev) => upd({ field: ev.target.value })} /></Field>
              <Field label="Start"><Input value={e.start_date ?? ""} onChange={(ev) => upd({ start_date: ev.target.value })} /></Field>
              <Field label="End"><Input value={e.end_date ?? ""} onChange={(ev) => upd({ end_date: ev.target.value })} /></Field>
              <div className="flex items-end gap-2">
                <Field label="Grade"><Input value={e.grade ?? ""} onChange={(ev) => upd({ grade: ev.target.value })} /></Field>
                <Button type="button" size="icon" variant="ghost" aria-label="Remove education" className="text-red-600" onClick={() => set("education", p.education.filter((_, j) => j !== i))}><Trash2 /></Button>
              </div>
            </div>
          );
        })}
      </Section>

      <Section icon={FolderGit2} title="Projects"
        action={<Button type="button" size="sm" variant="outline" onClick={() => set("projects", [...p.projects, { id: uid(), name: "", description: "", technologies: [], url: "" }])}><Plus /> Add</Button>}>
        {p.projects.length === 0 && <p className="text-sm text-muted-foreground">No projects yet.</p>}
        {p.projects.map((x, i) => {
          const upd = (patch: Partial<typeof x>) => set("projects", p.projects.map((y, j) => (j === i ? { ...y, ...patch } : y)));
          return (
            <div key={x.id} className="space-y-3 rounded-lg border p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Project name"><Input value={x.name} onChange={(ev) => upd({ name: ev.target.value })} /></Field>
                <Field label="Link"><Input value={x.url ?? ""} onChange={(ev) => upd({ url: ev.target.value })} /></Field>
              </div>
              <Field label="Description"><Textarea rows={2} value={x.description ?? ""} onChange={(ev) => upd({ description: ev.target.value })} /></Field>
              <Field label="Technologies"><TagInput value={x.technologies} onChange={(v) => upd({ technologies: v })} /></Field>
              <div className="flex justify-end"><Button type="button" size="sm" variant="ghost" className="text-red-600" onClick={() => set("projects", p.projects.filter((_, j) => j !== i))}><Trash2 /> Remove</Button></div>
            </div>
          );
        })}
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section icon={Award} title="Certifications" description="One per line.">
          <Textarea rows={4} aria-label="Certifications" value={p.certifications.join("\n")} onChange={(e) => set("certifications", e.target.value.split("\n"))} />
        </Section>
        <Section icon={Trophy} title="Achievements" description="One per line.">
          <Textarea rows={4} aria-label="Achievements" value={p.achievements.join("\n")} onChange={(e) => set("achievements", e.target.value.split("\n"))} />
        </Section>
      </div>

      <div className="fixed right-0 bottom-0 left-0 z-20 border-t bg-white/90 px-4 py-3 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 md:px-4">
          <p className="hidden text-xs text-muted-foreground sm:block">Saving recalculates all your job matches.</p>
          <Button variant="brand" onClick={save} disabled={pending} data-testid="save-profile">{pending ? <Loader2 className="animate-spin" /> : <Save />} Save profile</Button>
        </div>
      </div>
    </div>
  );
}
