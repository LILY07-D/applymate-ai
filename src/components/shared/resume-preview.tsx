import type { TailoredResumeContent } from "@/lib/types";

function H({ children }: { children: React.ReactNode }) {
  return <h3 className="mt-5 mb-2 border-b border-slate-200 pb-1 text-[11px] font-bold tracking-[0.12em] text-[#2c4bd9] uppercase">{children}</h3>;
}

export function ResumePreview({ c }: { c: TailoredResumeContent }) {
  const dr = (a?: string, b?: string) => [a, b].filter(Boolean).join(" – ");
  return (
    <div className="mx-auto max-w-[800px] rounded-lg border bg-white p-8 text-[13px] leading-relaxed text-[#0f1b3d] shadow-sm" data-testid="resume-preview">
      <h2 className="text-2xl font-bold">{c.full_name || "Your Name"}</h2>
      {c.headline && <p className="text-sm text-[#2c4bd9]">{c.headline}</p>}
      <p className="mt-1 text-xs text-slate-500">{[c.contact.email, c.contact.phone, c.contact.location, c.contact.linkedin_url, c.contact.portfolio_url].filter(Boolean).join("  |  ")}</p>
      {c.summary && <><H>Professional Summary</H><p>{c.summary}</p></>}
      {c.skills.length > 0 && <><H>Skills</H><p>{c.skills.join("  |  ")}</p></>}
      {c.experience.length > 0 && <><H>Experience</H>{c.experience.map((e, i) => (
        <div key={i} className="mb-3">
          <div className="flex justify-between gap-4"><b>{[e.title, e.company].filter(Boolean).join(" — ")}</b><span className="shrink-0 text-xs text-slate-500">{dr(e.start_date, e.end_date)}</span></div>
          {e.location && <div className="text-xs italic text-slate-500">{e.location}</div>}
          <ul className="mt-1 list-disc space-y-0.5 pl-5">{e.bullets.map((b, j) => <li key={j}>{b}</li>)}</ul>
        </div>
      ))}</>}
      {c.projects.length > 0 && <><H>Projects</H>{c.projects.map((p, i) => (
        <div key={i} className="mb-2"><b>{p.name}</b>{p.description && <p>{p.description}</p>}{p.technologies.length > 0 && <p className="text-xs text-slate-500">Technologies: {p.technologies.join(", ")}</p>}</div>
      ))}</>}
      {c.education.length > 0 && <><H>Education</H>{c.education.map((e, i) => (
        <div key={i} className="mb-1.5"><div className="flex justify-between gap-4"><b>{[e.degree, e.field].filter(Boolean).join(", ") || e.institution}</b><span className="text-xs text-slate-500">{dr(e.start_date, e.end_date)}</span></div><div className="text-xs text-slate-500">{[e.degree || e.field ? e.institution : "", e.grade ? `Grade: ${e.grade}` : ""].filter(Boolean).join("  |  ")}</div></div>
      ))}</>}
      {c.certifications.length > 0 && <><H>Certifications</H><ul className="list-disc pl-5">{c.certifications.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
      {c.achievements.length > 0 && <><H>Achievements</H><ul className="list-disc pl-5">{c.achievements.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
    </div>
  );
}
