"use server";
import { z } from "zod";
import { getStore } from "@/lib/data";
import { saveProfile } from "@/lib/services/profile";
import { recomputeAllMatches } from "@/lib/services/jobs";
import { ProfileInput } from "@/lib/validation";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import type { CandidateProfileData } from "@/lib/types";

export async function saveProfileAction(input: unknown): Promise<ActionResult> {
  try {
    const data = ProfileInput.parse(input) as CandidateProfileData;
    const store = await getStore();
    await saveProfile(store, data);
    const n = await recomputeAllMatches(store);
    return ok(`Profile saved${n ? ` and ${n} job match${n === 1 ? "" : "es"} updated` : ""}.`);
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: `${e.issues[0]?.path.join(".")}: ${e.issues[0]?.message}` };
    return fail(e);
  }
}
