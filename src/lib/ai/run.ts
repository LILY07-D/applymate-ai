import "server-only";
import { isAIConfigured } from "@/lib/env";

export interface AIOutcome<T> {
  value: T;
  method: "ai" | "fallback";
  /** set when AI was configured but failed and the fallback was used */
  error?: string;
}

/** Run an AI call when a key is configured; otherwise (or on failure) use the offline fallback. */
export async function withFallback<T>(ai: () => Promise<T>, fallback: () => T | Promise<T>): Promise<AIOutcome<T>> {
  if (!isAIConfigured()) return { value: await fallback(), method: "fallback" };
  try {
    return { value: await ai(), method: "ai" };
  } catch (e) {
    console.error("[ApplyMate AI] AI call failed, using offline fallback:", e instanceof Error ? e.message : e);
    return { value: await fallback(), method: "fallback", error: e instanceof Error ? e.message : String(e) };
  }
}
