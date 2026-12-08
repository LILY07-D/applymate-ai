import "server-only";
import { randomUUID } from "node:crypto";
import type { UserStore } from "@/lib/data";
import type { CandidateProfile, CandidateProfileData, MasterResume } from "@/lib/types";
import { env } from "@/lib/env";
import { detectFileKind, extractText, ALLOWED_TYPES } from "@/lib/documents/parse";
import { heuristicParseCV } from "@/lib/ai/heuristics/cv";
import { aiExtractProfile } from "@/lib/ai/claude";
import { withFallback } from "@/lib/ai/run";
import { totalYears } from "@/lib/ai/heuristics/dates";
import { uniqueSkills } from "@/lib/ai/heuristics/skills";
import { logActivity } from "./activity";

export const EMPTY_PROFILE: CandidateProfileData = {
  full_name: "", email: "", phone: "", location: "", headline: "", summary: "", linkedin_url: "", portfolio_url: "",
  technical_skills: [], soft_skills: [], experience: [], education: [], projects: [], certifications: [], achievements: [], languages: [],
  years_experience: 0,
};

export async function getProfile(store: UserStore): Promise<CandidateProfile | null> {
  return (await store.collection("candidate_profiles").list({ limit: 1, orderBy: "updated_at" }))[0] ?? null;
}

export async function getActiveResume(store: UserStore): Promise<MasterResume | null> {
  return store.collection("master_resumes").findOne({ is_active: true });
}

/** Percentage of key profile fields that are filled in (drives the dashboard widget). */
export function profileCompleteness(p: CandidateProfileData | null): { percent: number; missing: string[] } {
  if (!p) return { percent: 0, missing: ["Upload your CV"] };
  const checks: [boolean, string][] = [
    [!!p.full_name, "Full name"], [!!p.email, "Email"], [!!p.phone, "Phone"], [!!p.location, "Location"],
    [!!p.headline, "Headline"], [p.summary.length > 40, "Professional summary"], [p.technical_skills.length >= 5, "At least 5 technical skills"],
    [p.experience.length > 0, "Work experience"], [p.experience.some((e) => e.bullets.length > 0), "Experience bullet points"],
    [p.education.length > 0, "Education"], [p.projects.length > 0, "Projects"], [p.soft_skills.length > 0, "Soft skills"],
  ];
  const done = checks.filter(([ok]) => ok).length;
  return { percent: Math.round((done / checks.length) * 100), missing: checks.filter(([ok]) => !ok).map(([, l]) => l) };
}

/** Clean and normalise a profile coming from AI, heuristics or the edit form. */
export function normaliseProfile(p: CandidateProfileData): CandidateProfileData {
  const experience = (p.experience ?? []).map((e) => ({
    ...e,
    id: e.id || randomUUID(),
    company: e.company?.trim() ?? "",
    title: e.title?.trim() ?? "",
    bullets: (e.bullets ?? []).map((b) => b.trim()).filter(Boolean),
  })).filter((e) => e.company || e.title);
  const computedYears = totalYears(experience.map((e) => ({ start: e.start_date, end: e.end_date || (e.is_current ? "Present" : undefined) })));
  return {
    ...EMPTY_PROFILE,
    ...p,
    full_name: p.full_name?.trim() ?? "",
    technical_skills: uniqueSkills(p.technical_skills ?? []),
    soft_skills: uniqueSkills(p.soft_skills ?? []),
    experience,
    education: (p.education ?? []).map((e) => ({ ...e, id: e.id || randomUUID() })).filter((e) => e.institution || e.degree),
    projects: (p.projects ?? []).map((x) => ({ ...x, id: x.id || randomUUID(), technologies: uniqueSkills(x.technologies ?? []) })).filter((x) => x.name),
    certifications: (p.certifications ?? []).map((s) => s.trim()).filter(Boolean),
    achievements: (p.achievements ?? []).map((s) => s.trim()).filter(Boolean),
    languages: (p.languages ?? []).map((s) => s.trim()).filter(Boolean),
    years_experience: p.years_experience && p.years_experience > 0 && experience.length === 0 ? p.years_experience : computedYears || p.years_experience || 0,
  };
}

export async function parseCVText(text: string): Promise<{ profile: CandidateProfileData; method: "ai" | "heuristic"; error?: string }> {
  const heuristic = heuristicParseCV(text);
  const out = await withFallback(
    async () => {
      const ai = await aiExtractProfile(text);
      // Contact details are extracted locally (they were redacted before the AI call).
      const merged: CandidateProfileData = {
        ...ai,
        email: heuristic.email,
        phone: heuristic.phone,
        linkedin_url: heuristic.linkedin_url,
        portfolio_url: heuristic.portfolio_url,
        full_name: ai.full_name || heuristic.full_name,
        location: ai.location || heuristic.location,
        experience: ai.experience.map((e) => ({ ...e, id: randomUUID() })),
        education: ai.education.map((e) => ({ ...e, id: randomUUID() })),
        projects: ai.projects.map((x) => ({ ...x, id: randomUUID() })),
      };
      return merged;
    },
    () => heuristic,
  );
  return { profile: normaliseProfile(out.value), method: out.method === "ai" ? "ai" : "heuristic", error: out.error };
}

export interface UploadResult {
  resume: MasterResume;
  profile: CandidateProfile;
  method: "ai" | "heuristic";
  aiError?: string;
}

/**
 * Store an uploaded CV (original file preserved), extract its text and build or
 * refresh the candidate profile. The previous master CV is kept but marked inactive.
 */
export async function uploadMasterCV(store: UserStore, fileName: string, bytes: Uint8Array, opts: { replaceProfile: boolean }): Promise<UploadResult> {
  const kind = detectFileKind(fileName, bytes, env.maxUploadMb);
  const text = await extractText(kind, bytes);
  if (text.length < 80) {
    throw new Error("We couldn't read enough text from this file. If it's a scanned image PDF, please upload a text-based PDF or DOCX.");
  }
  const safeName = fileName.replace(/[^\w.\- ]+/g, "_").slice(0, 120);
  const storagePath = `resumes/${randomUUID()}.${kind}`;
  await store.files.put(storagePath, bytes, ALLOWED_TYPES[kind]);

  const resumes = store.collection("master_resumes");
  for (const r of await resumes.list({ where: { is_active: true } })) await resumes.update(r.id, { is_active: false });
  const resume = await resumes.insert({
    file_name: safeName, mime_type: ALLOWED_TYPES[kind], size_bytes: bytes.byteLength, storage_path: storagePath, extracted_text: text, is_active: true,
  });

  const existing = await getProfile(store);
  let profile: CandidateProfile;
  let method: "ai" | "heuristic" = "heuristic";
  let aiError: string | undefined;
  // A demo profile is always replaced by your real CV.
  if (!existing || opts.replaceProfile || existing.is_demo) {
    const parsed = await parseCVText(text);
    method = parsed.method;
    aiError = parsed.error;
    const data = { ...parsed.profile, source_resume_id: resume.id, extraction_method: parsed.method, is_demo: false };
    profile = existing
      ? await store.collection("candidate_profiles").update(existing.id, data)
      : await store.collection("candidate_profiles").insert(data);
  } else {
    profile = await store.collection("candidate_profiles").update(existing.id, { source_resume_id: resume.id });
  }
  await logActivity(store, "cv", `Uploaded master CV “${safeName}”${!existing || opts.replaceProfile || existing.is_demo ? " and extracted your profile" : ""}`, "/cv");
  return { resume, profile, method, aiError };
}

export async function saveProfile(store: UserStore, data: CandidateProfileData) {
  const clean = normaliseProfile(data);
  const existing = await getProfile(store);
  const saved = existing
    ? await store.collection("candidate_profiles").update(existing.id, { ...clean, extraction_method: existing.extraction_method ?? "manual", is_demo: false })
    : await store.collection("candidate_profiles").insert({ ...clean, extraction_method: "manual" });
  await logActivity(store, "profile", "Updated your candidate profile", "/profile");
  return saved;
}

export async function deleteResume(store: UserStore, id: string) {
  const r = await store.collection("master_resumes").get(id);
  if (!r) return;
  await store.files.remove(r.storage_path);
  await store.collection("master_resumes").remove(id);
  if (r.is_active) {
    const next = (await store.collection("master_resumes").list({ limit: 1 }))[0];
    if (next) await store.collection("master_resumes").update(next.id, { is_active: true });
  }
}

export async function setActiveResume(store: UserStore, id: string) {
  const resumes = store.collection("master_resumes");
  for (const r of await resumes.list()) {
    if (r.is_active !== (r.id === id)) await resumes.update(r.id, { is_active: r.id === id });
  }
}
