"use server";
import { z } from "zod";
import { getStore } from "@/lib/data";
import { generateCoverLetter, generateTailoredResume, saveCoverLetter, saveTailoredResume } from "@/lib/services/documents";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import type { TailoredResumeContent } from "@/lib/types";

export async function generateResumeAction(jobId: string): Promise<ActionResult> {
  try {
    const { resume, aiError } = await generateTailoredResume(await getStore(), jobId);
    const w = resume.guard_warnings.length ? `Accuracy guard adjusted ${resume.guard_warnings.length} item(s) — see notes.` : undefined;
    return ok(`Tailored CV v${resume.version} created (${resume.method === "ai" ? "Claude AI" : "offline engine"}).`, {
      redirectTo: `/jobs/${jobId}?tab=cv&v=${resume.id}`,
      warning: aiError ? `AI failed, offline engine used: ${aiError}` : w,
    });
  } catch (e) {
    return fail(e);
  }
}

const s = (max: number) => z.string().max(max);
const Content = z.object({
  full_name: s(200), headline: s(200),
  contact: z.object({ email: s(200), phone: s(60), location: s(200), linkedin_url: s(300).optional(), portfolio_url: s(300).optional() }),
  summary: s(4000), skills: z.array(s(100)).max(120),
  experience: z.array(z.object({ company: s(200), title: s(200), location: s(200).optional(), start_date: s(40).optional(), end_date: s(40).optional(), bullets: z.array(s(1200)).max(40) })).max(40),
  projects: z.array(z.object({ name: s(200), description: s(3000).optional(), technologies: z.array(s(100)).max(40) })).max(40),
  education: z.array(z.object({ institution: s(200), degree: s(200).optional(), field: s(200).optional(), start_date: s(40).optional(), end_date: s(40).optional(), grade: s(60).optional() })).max(20),
  certifications: z.array(s(300)).max(60), achievements: z.array(s(600)).max(60),
});

export async function saveResumeAction(id: string, content: unknown): Promise<ActionResult> {
  try {
    const c = Content.parse(content) as TailoredResumeContent;
    c.experience = c.experience.map((e) => ({ ...e, bullets: e.bullets.map((b) => b.trim()).filter(Boolean) }));
    const saved = await saveTailoredResume(await getStore(), id, c);
    return ok("Tailored CV saved.", saved.guard_warnings.length ? { warning: `Some edits aren't backed by your profile: ${saved.guard_warnings.length} note(s). Make sure everything is accurate.` } : {});
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Invalid content" };
    return fail(e);
  }
}

export async function generateLetterAction(jobId: string, tone: "professional" | "warm" | "concise"): Promise<ActionResult> {
  try {
    const t = z.enum(["professional", "warm", "concise"]).parse(tone);
    const { letter, aiError } = await generateCoverLetter(await getStore(), jobId, t);
    return ok(`Cover letter v${letter.version} created.`, { redirectTo: `/jobs/${jobId}?tab=letter&v=${letter.id}`, warning: aiError ? `AI failed, template used: ${aiError}` : undefined });
  } catch (e) {
    return fail(e);
  }
}

export async function saveLetterAction(id: string, body: string): Promise<ActionResult> {
  try {
    await saveCoverLetter(await getStore(), id, z.string().min(20, "Letter is too short").max(20000).parse(body));
    return ok("Cover letter saved.");
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Invalid" };
    return fail(e);
  }
}
