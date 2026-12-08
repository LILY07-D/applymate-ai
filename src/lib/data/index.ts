import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { env, isSupabaseConfigured } from "@/lib/env";
import { createLocalStore } from "./local-store";
import { createSupabaseStore } from "./supabase-store";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { UserStore } from "./types";
import { isEmailAllowed, isHostedDeployment } from "@/lib/deploy-config";

function assertLocalModeAllowed() {
  if (isHostedDeployment()) throw new Error("Supabase is not configured for this deployment. See /setup.");
}

export const LOCAL_USER_ID = "00000000-0000-4000-8000-000000000001";

export interface SessionUser {
  id: string;
  email: string | null;
  mode: "local" | "supabase";
}

/** Returns the signed-in user, or null. In local mode there is a single implicit owner. */
export async function getSessionUser(): Promise<SessionUser | null> {
  await connection(); // always render per request: data is private and changes constantly
  if (!isSupabaseConfigured()) {
    assertLocalModeAllowed();
    return { id: LOCAL_USER_ID, email: null, mode: "local" };
  }
  const sb = await createSupabaseServerClient();
  const { data } = await sb.auth.getUser();
  if (!data.user || !isEmailAllowed(data.user.email)) return null;
  return { id: data.user.id, email: data.user.email ?? null, mode: "supabase" };
}

/** Store for the current user. Redirects to /login when there is no session (pages / actions). */
export async function getStore(): Promise<UserStore> {
  const store = await tryGetStore();
  if (!store) redirect("/login");
  return store;
}

/** Store for the current user, or null when unauthenticated (route handlers return 401). */
export async function tryGetStore(): Promise<UserStore | null> {
  await connection();
  if (!isSupabaseConfigured()) {
    assertLocalModeAllowed();
    return createLocalStore(env.dataDir, LOCAL_USER_ID);
  }
  const sb = await createSupabaseServerClient();
  const { data } = await sb.auth.getUser();
  if (!data.user || !isEmailAllowed(data.user.email)) return null;
  return createSupabaseStore(sb, data.user.id);
}

export type { UserStore } from "./types";
