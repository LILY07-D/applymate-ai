import "server-only";
import { isHostedDeployment, supabaseConfigProblem, supabaseKeyFromEnv, supabaseUrlFromEnv } from "@/lib/deploy-config";

/** Central, server-only access to configuration. Never import this from client components. */
export const env = {
  supabaseUrl: supabaseUrlFromEnv(),
  supabaseAnonKey: supabaseKeyFromEnv(),
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? "",
  anthropicModel: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
  dataDir: process.env.APPLYMATE_DATA_DIR || ".data",
  // Vercel rejects request bodies over 4.5 MB, so the hosted default is 4 MB.
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || (isHostedDeployment() ? 4 : 8)),
  enablePublicJobFeeds: (process.env.ENABLE_PUBLIC_JOB_FEEDS ?? "true") !== "false",
  /** Optional password to protect local mode if you expose the app beyond localhost. */
  localPassword: process.env.LOCAL_APP_PASSWORD ?? "",
};

export function isSupabaseConfigured() {
  return Boolean(env.supabaseUrl && env.supabaseAnonKey && !supabaseConfigProblem());
}

export function isAIConfigured() {
  return Boolean(env.anthropicApiKey);
}

export type StorageMode = "supabase" | "local";
export function storageMode(): StorageMode {
  return isSupabaseConfigured() ? "supabase" : "local";
}
