/**
 * Small config helpers that are safe to use from proxy.ts (edge-style runtime) as
 * well as server code. They only read environment variables.
 */

/** Supabase anon key: either the legacy "anon" key or the newer "publishable" key. */
export function supabaseKeyFromEnv(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "").trim();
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
  if (/[^\x21-\x7e]/.test(key) || key.includes("...")) {
    return "The Supabase key contains a \"…\", a space or another unexpected character. It was probably copied in shortened form. Use the copy button next to the key in Supabase and paste it again.";
  }
  if (/^["']|["']$/.test(key)) return "Remove the quote marks around the Supabase key.";
  if (key.startsWith("sb_secret_")) return "That's the secret key. Use the publishable key (sb_publishable_…) instead, and keep the secret key private.";
  if (key.length < 30) return "The Supabase key looks too short. Copy the whole key with the copy button and paste it again.";
  return null;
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
