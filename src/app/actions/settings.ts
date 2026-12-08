"use server";
import { z } from "zod";
import { getStore } from "@/lib/data";
import { savePreferences } from "@/lib/services/preferences";
import { recomputeAllMatches } from "@/lib/services/jobs";
import { PreferencesInput } from "@/lib/validation";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import type { JobPreferences } from "@/lib/types";

export async function savePreferencesAction(input: unknown): Promise<ActionResult> {
  try {
    const data = PreferencesInput.parse(input) as Partial<JobPreferences>;
    const store = await getStore();
    await savePreferences(store, data);
    const n = await recomputeAllMatches(store);
    return ok(`Preferences saved${n ? `; ${n} match score${n === 1 ? "" : "s"} recalculated` : ""}.`);
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: `${e.issues[0]?.path.join(".")}: ${e.issues[0]?.message}` };
    return fail(e);
  }
}
