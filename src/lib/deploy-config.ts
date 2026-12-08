/**
 * Small config helpers that are safe to use from proxy.ts (edge-style runtime) as
 * well as server code. They only read environment variables.
 */

const KEY_VARS = ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY"] as const;

// NEXT_PUBLIC_* values must be read with literal names so Next.js can inline them.
function rawKeyValues(): { name: (typeof KEY_VARS)[number]; value: string }[] {
  return [
    { name: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" as const, value: (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "").trim() },
    { name: "NEXT_PUBLIC_SUPABASE_ANON_KEY" as const, value: (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim() },
  ].filter((k) => k.value);
}

/** Why a key value looks unusable, or null if it looks fine. */
function keyProblem(value: string): string | null {
  const bad = [...value].findIndex((ch) => ch.charCodeAt(0) < 0x21 || ch.charCodeAt(0) > 0x7e);
  if (bad >= 0) {
    const ch = value[bad];
    const what = ch === "\u2026" ? "a \"…\"" : ch === " " ? "a space" : `an unexpected character (code ${ch.charCodeAt(0)})`;
    return `contains ${what} at position ${bad + 1} of ${value.length}. It was probably copied in shortened form or with extra text. Use the copy button next to the key in Supabase and paste it again.`;
  }
  if (value.includes("...")) return "ends with \"...\", so it was copied in shortened form. Use the copy button next to the key in Supabase.";
  if (/^["']|["']$/.test(value)) return "has quote marks around it. Remove them.";
  if (value.startsWith("sb_secret_")) return "is the secret key. Use the publishable key (sb_publishable_…) instead, and keep the secret key private.";
  if (value.length < 30) return `looks too short (${value.length} characters). Copy the whole key with the copy button and paste it again.`;
  return null;
}

/**
 * Supabase browser-safe key: the newer "publishable" key or the legacy "anon" key.
 * If both are set, the first one that looks valid wins.
 */
export function supabaseKeyFromEnv(): string {
  const keys = rawKeyValues();
  return (keys.find((k) => !keyProblem(k.value)) ?? keys[0])?.value ?? "";
}

export function supabaseUrlFromEnv(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "");
}

/**
 * Plain-English description of what's wrong with the Supabase settings, or null if they
 * look usable. Catches the common copy-paste mistakes (a shortened key ending in "…",
 * quotes, spaces, the wrong URL).
 */
export function supabaseConfigProblem(): string | null {
  const url = supabaseUrlFromEnv();
  const key = supabaseKeyFromEnv();
  if (!url && !key) return null; // not configured at all: handled separately
  if (!url) return "NEXT_PUBLIC_SUPABASE_URL is missing.";
  if (!key) return "The Supabase key is missing. Add NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY).";
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url)) {
    return "NEXT_PUBLIC_SUPABASE_URL should look like https://abcdefgh.supabase.co (no extra text or slashes).";
  }
  const keys = rawKeyValues();
  if (keys.some((k) => !keyProblem(k.value))) return null;
  const first = keys[0];
  return `${first.name} ${keyProblem(first.value)} (Current value starts with "${first.value.slice(0, 18)}" and is ${first.value.length} characters long; a full publishable key is about 46.)`;
}

/** True when running on a hosting platform (Vercel), where local file storage can't persist. */
export function isHostedDeployment(): boolean {
  return Boolean(process.env.VERCEL);
}

/**
 * ALLOWED_EMAILS: comma-separated list of emails that may use the app. Empty means anyone
 * who can sign up. Strongly recommended for a public deployment, so strangers can't use
 * your Claude credits.
 */
export function allowedEmails(): string[] {
  return (process.env.ALLOWED_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

export function isEmailAllowed(email: string | null | undefined): boolean {
  const list = allowedEmails();
  if (!list.length) return true;
  return Boolean(email && list.includes(email.trim().toLowerCase()));
}
