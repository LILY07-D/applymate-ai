/**
 * Small config helpers that are safe to use from proxy.ts (edge-style runtime) as
 * well as server code. They only read environment variables.
 */

/** Supabase anon key: either the legacy "anon" key or the newer "publishable" key. */
export function supabaseKeyFromEnv(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
}

export function supabaseUrlFromEnv(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_URL || "";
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
