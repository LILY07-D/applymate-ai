"use server";
import { getStore } from "@/lib/data";
import { deleteResume, setActiveResume, parseCVText, getProfile } from "@/lib/services/profile";
import { recomputeAllMatches } from "@/lib/services/jobs";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { logActivity } from "@/lib/services/activity";

export async function deleteResumeAction(id: string): Promise<ActionResult> {
  try {
    await deleteResume(await getStore(), id);
    return ok("CV deleted.");
  } catch (e) {
    return fail(e);
  }
}

export async function setActiveResumeAction(id: string): Promise<ActionResult> {
  try {
    await setActiveResume(await getStore(), id);
    return ok("Master CV updated.");
  } catch (e) {
    return fail(e);
  }
}

/** Re-run extraction on a stored CV and overwrite the profile (used after replacing a CV or enabling AI). */
export async function reextractProfileAction(resumeId: string): Promise<ActionResult> {
  try {
    const store = await getStore();
    const r = await store.collection("master_resumes").get(resumeId);
    if (!r) return { ok: false, error: "CV not found" };
    const parsed = await parseCVText(r.extracted_text);
    const existing = await getProfile(store);
    const data = { ...parsed.profile, source_resume_id: r.id, extraction_method: parsed.method, is_demo: false };
    if (existing) await store.collection("candidate_profiles").update(existing.id, data);
    else await store.collection("candidate_profiles").insert(data);
    await recomputeAllMatches(store);
    await logActivity(store, "profile", "Re-extracted your profile from your CV", "/profile");
    return ok(`Profile re-extracted (${parsed.method === "ai" ? "Claude AI" : "offline engine"}).`, parsed.error ? { warning: `AI failed, offline engine used: ${parsed.error}` } : {});
  } catch (e) {
    return fail(e);
  }
}
