import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Collection, CollectionMap, CollectionName, FileStore, UserStore } from "./types";

/**
 * Supabase-backed store. Uses the user's own session (anon key + JWT), so
 * Row Level Security policies in supabase/migrations enforce isolation; we also
 * filter on user_id explicitly as defence in depth.
 */
const BUCKET = "resumes";

function supabaseCollection<K extends CollectionName>(sb: SupabaseClient, userId: string, name: K): Collection<CollectionMap[K]> {
  type T = CollectionMap[K];
  const fail = (op: string, error: { message: string } | null) => {
    if (!error) return;
    const hint = /permission denied/i.test(error.message)
      ? " (The database setup is incomplete: run the latest supabase/migrations SQL file again in the Supabase SQL Editor.)"
      : /column .* (does not exist|schema cache)|Could not find the .* column/i.test(error.message)
        ? " (The database is missing a newer update: run every file in supabase/migrations, newest included, in the Supabase SQL Editor.)"
        : "";
    throw new Error(`${name}.${op}: ${error.message}${hint}`);
  };
  return {
    async list(opts) {
      let q = sb.from(name).select("*").eq("user_id", userId);
      for (const [k, v] of Object.entries(opts?.where ?? {})) q = v === null ? q.is(k, null) : q.eq(k, v as string);
      q = q.order(opts?.orderBy ?? "created_at", { ascending: opts?.ascending ?? false });
      if (opts?.limit) q = q.limit(opts.limit);
      const { data, error } = await q;
      fail("list", error);
      return (data ?? []) as T[];
    },
    async get(id) {
      const { data, error } = await sb.from(name).select("*").eq("user_id", userId).eq("id", id).maybeSingle();
      fail("get", error);
      return (data as T) ?? null;
    },
    async findOne(where) {
      let q = sb.from(name).select("*").eq("user_id", userId);
      for (const [k, v] of Object.entries(where ?? {})) q = v === null ? q.is(k, null) : q.eq(k, v as string);
      const { data, error } = await q.limit(1);
      fail("findOne", error);
      return ((data ?? [])[0] as T) ?? null;
    },
    async insert(data) {
      const { data: row, error } = await sb.from(name).insert({ ...data, user_id: userId }).select("*").single();
      fail("insert", error);
      return row as T;
    },
    async update(id, patch) {
      const { id: _drop, ...rest } = patch as Record<string, unknown>;
      void _drop;
      const { data: row, error } = await sb.from(name).update(rest).eq("user_id", userId).eq("id", id).select("*").single();
      fail("update", error);
      return row as T;
    },
    async remove(id) {
      const { error } = await sb.from(name).delete().eq("user_id", userId).eq("id", id);
      fail("remove", error);
    },
    async removeWhere(where) {
      let q = sb.from(name).delete().eq("user_id", userId);
      for (const [k, v] of Object.entries(where ?? {})) q = v === null ? q.is(k, null) : q.eq(k, v as string);
      const { error } = await q;
      fail("removeWhere", error);
    },
  };
}

function supabaseFiles(sb: SupabaseClient, userId: string): FileStore {
  // Every object lives under "<userId>/" — storage policies only allow that prefix.
  const key = (p: string) => `${userId}/${p}`;
  return {
    async put(p, bytes, mime) {
      const { error } = await sb.storage.from(BUCKET).upload(key(p), bytes, { contentType: mime, upsert: true });
      if (error) throw new Error(`storage.put: ${error.message}`);
    },
    async get(p) {
      const { data, error } = await sb.storage.from(BUCKET).download(key(p));
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },
    async remove(p) {
      await sb.storage.from(BUCKET).remove([key(p)]);
    },
  };
}

export function createSupabaseStore(sb: SupabaseClient, userId: string): UserStore {
  return {
    userId,
    mode: "supabase",
    collection: (name) => supabaseCollection(sb, userId, name),
    files: supabaseFiles(sb, userId),
  };
}
