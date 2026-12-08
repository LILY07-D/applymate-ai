"use server";
import { getStore } from "@/lib/data";
import { generateInterviewPrep } from "@/lib/services/interview";
import { fail, ok, type ActionResult } from "@/lib/action-result";

export async function generatePrepAction(jobId: string): Promise<ActionResult> {
  try {
    const { aiError } = await generateInterviewPrep(await getStore(), jobId);
    return ok("Interview preparation ready.", { redirectTo: `/interview-prep?job=${jobId}`, warning: aiError ? `AI failed, offline engine used: ${aiError}` : undefined });
  } catch (e) {
    return fail(e);
  }
}
