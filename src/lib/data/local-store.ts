import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Collection, CollectionMap, CollectionName, FileStore, ListOptions, NewRecord, UserStore } from "./types";

/**
 * File-backed store used when Supabase is not configured ("local mode").
 * Data lives in <dataDir>/db.json and uploaded files in <dataDir>/files/<userId>/.
 * The folder is git-ignored. Writes are serialised through a promise chain.
 */

type DB = { [K in CollectionName]?: CollectionMap[K][] };

let writeChain: Promise<unknown> = Promise.resolve();
let cache: DB | null = null;
let cacheDir: string | null = null;

function dbFile(dataDir: string) {
  return path.join(dataDir, "db.json");
}

async function readDB(dataDir: string): Promise<DB> {
  if (cache && cacheDir === dataDir) return cache;
  try {
    const raw = await fs.readFile(dbFile(dataDir), "utf8");
    cache = JSON.parse(raw) as DB;
  } catch {
    cache = {};
  }
  cacheDir = dataDir;
  return cache;
}

async function persist(dataDir: string, db: DB) {
  await fs.mkdir(dataDir, { recursive: true });
  const tmp = dbFile(dataDir) + "." + randomUUID() + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(db, null, 2), "utf8");
  await fs.rename(tmp, dbFile(dataDir));
}

function mutate<R>(dataDir: string, fn: (db: DB) => R): Promise<R> {
  const run = writeChain.then(async () => {
    const db = await readDB(dataDir);
    const result = fn(db);
    await persist(dataDir, db);
    return result;
  });
  writeChain = run.catch(() => undefined);
  return run;
}

function matches<T>(row: T, where?: ListOptions<T>["where"]) {
  if (!where) return true;
  return Object.entries(where).every(([k, v]) => {
    const value = (row as Record<string, unknown>)[k];
    if (v === null) return value === null || value === undefined;
    return value === v;
  });
}

function localCollection<K extends CollectionName>(dataDir: string, userId: string, name: K): Collection<CollectionMap[K]> {
  type T = CollectionMap[K];
  const rows = (db: DB) => {
    if (!db[name]) (db as Record<string, unknown[]>)[name] = [];
    return db[name] as T[];
  };
  const mine = (db: DB) => rows(db).filter((r) => (r as { user_id: string }).user_id === userId);

  return {
    async list(opts) {
      const db = await readDB(dataDir);
      let out = mine(db).filter((r) => matches(r, opts?.where));
      const key = opts?.orderBy ?? ("created_at" as keyof T & string);
      const asc = opts?.ascending ?? false;
      out = [...out].sort((a, b) => {
        const av = (a as unknown as Record<string, unknown>)[key] as string | number;
        const bv = (b as unknown as Record<string, unknown>)[key] as string | number;
        if (av === bv) return 0;
        return (av > bv ? 1 : -1) * (asc ? 1 : -1);
      });
      return structuredClone(opts?.limit ? out.slice(0, opts.limit) : out);
    },
    async get(id) {
      const db = await readDB(dataDir);
      const r = mine(db).find((x) => (x as { id: string }).id === id);
      return r ? structuredClone(r) : null;
    },
    async findOne(where) {
      const db = await readDB(dataDir);
      const r = mine(db).find((x) => matches(x, where));
      return r ? structuredClone(r) : null;
    },
    async insert(data: NewRecord<T>) {
      const now = new Date().toISOString();
      const rec = { ...data, id: data.id ?? randomUUID(), user_id: userId, created_at: now, updated_at: now } as unknown as T;
      await mutate(dataDir, (db) => rows(db).push(rec));
      return structuredClone(rec);
    },
    async update(id, patch) {
      return mutate(dataDir, (db) => {
        const list = rows(db);
        const idx = list.findIndex((x) => (x as { id: string; user_id: string }).id === id && (x as { user_id: string }).user_id === userId);
        if (idx < 0) throw new Error(`${name}: record not found`);
        const { id: _ignore, ...rest } = patch as Record<string, unknown>;
        void _ignore;
        list[idx] = { ...list[idx], ...rest, updated_at: new Date().toISOString() } as T;
        return structuredClone(list[idx]);
      });
    },
    async remove(id) {
      await mutate(dataDir, (db) => {
        (db as Record<string, unknown[]>)[name] = rows(db).filter(
          (x) => !((x as { id: string }).id === id && (x as { user_id: string }).user_id === userId),
        );
      });
    },
    async removeWhere(where) {
      await mutate(dataDir, (db) => {
        (db as Record<string, unknown[]>)[name] = rows(db).filter(
          (x) => !((x as { user_id: string }).user_id === userId && matches(x, where)),
        );
      });
    },
  };
}

function safeJoin(base: string, rel: string) {
  const target = path.resolve(base, rel);
  if (!target.startsWith(path.resolve(base) + path.sep)) throw new Error("Invalid file path");
  return target;
}

function localFiles(dataDir: string, userId: string): FileStore {
  const base = path.join(dataDir, "files", userId);
  return {
    async put(rel, bytes) {
      const p = safeJoin(base, rel);
      await fs.mkdir(path.dirname(p), { recursive: true });
      await fs.writeFile(p, bytes);
    },
    async get(rel) {
      try {
        return new Uint8Array(await fs.readFile(safeJoin(base, rel)));
      } catch {
        return null;
      }
    },
    async remove(rel) {
      await fs.rm(safeJoin(base, rel), { force: true });
    },
  };
}

export function createLocalStore(dataDir: string, userId: string): UserStore {
  return {
    userId,
    mode: "local",
    collection: (name) => localCollection(dataDir, userId, name),
    files: localFiles(dataDir, userId),
  };
}

/** Test helper: drop the in-memory cache so a different data dir can be used. */
export function __resetLocalCache() {
  cache = null;
  cacheDir = null;
}
