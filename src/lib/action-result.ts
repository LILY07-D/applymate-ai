export type ActionResult = { ok: boolean; message?: string; error?: string; redirectTo?: string; warning?: string };

export function ok(message?: string, extra: Partial<ActionResult> = {}): ActionResult {
  return { ok: true, message, ...extra };
}

export function fail(e: unknown): ActionResult {
  const msg = e instanceof Error ? e.message : typeof e === "string" ? e : "Something went wrong.";
  // Next.js redirect()/notFound() throw special errors — let them propagate.
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
  return { ok: false, error: msg };
}
