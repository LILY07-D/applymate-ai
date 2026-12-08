"use server";
import { getStore } from "@/lib/data";
import { clearDemoData, loadDemoData } from "@/lib/services/demo";
import { fail, ok, type ActionResult } from "@/lib/action-result";

export async function loadDemoAction(): Promise<ActionResult> {
  try {
    const r = await loadDemoData(await getStore());
    return ok(`Loaded ${r.jobs} demo job(s)${r.createdProfile ? " and a demo profile" : ""}. Demo records are marked “Demo”.`);
  } catch (e) {
    return fail(e);
  }
}

export async function clearDemoAction(): Promise<ActionResult> {
  try {
    await clearDemoData(await getStore());
    return ok("Demo data removed.");
  } catch (e) {
    return fail(e);
  }
}
