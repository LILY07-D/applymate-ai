"use server";
import { cookies, headers } from "next/headers";
import { isEmailAllowed } from "@/lib/deploy-config";
import { redirect } from "next/navigation";
import { env, isSupabaseConfigured } from "@/lib/env";
import { LOCAL_AUTH_COOKIE, localAuthToken } from "@/lib/local-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { z } from "zod";

const Creds = z.object({ email: z.email(), password: z.string().min(8, "Password must be at least 8 characters") });

function safeNext(next: unknown) {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

export async function signInAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    if (!isSupabaseConfigured()) {
      if (form.get("password") !== env.localPassword || !env.localPassword) return { ok: false, error: "Incorrect password." };
      (await cookies()).set(LOCAL_AUTH_COOKIE, localAuthToken(env.localPassword), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
      return ok(undefined, { redirectTo: safeNext(form.get("next")) });
    }
    const { email, password } = Creds.parse({ email: form.get("email"), password: form.get("password") });
    if (!isEmailAllowed(email)) return { ok: false, error: "This email isn't allowed to use this ApplyMate workspace." };
    const sb = await createSupabaseServerClient();
    const mode = form.get("mode");
    if (mode === "signup") {
      const h = await headers();
      const origin = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
      const { error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${origin}/auth/callback` } });
      if (error) return { ok: false, error: error.message };
      return ok("Account created. Check your inbox if email confirmation is enabled, then sign in.");
    }
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return { ok: false, error: error.message };
    return ok(undefined, { redirectTo: safeNext(form.get("next")) });
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Invalid input" };
    return fail(e);
  }
}

export async function signOutAction() {
  if (isSupabaseConfigured()) {
    const sb = await createSupabaseServerClient();
    await sb.auth.signOut();
  } else {
    (await cookies()).delete(LOCAL_AUTH_COOKIE);
  }
  redirect("/login");
}
