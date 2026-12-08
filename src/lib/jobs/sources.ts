import "server-only";
import * as cheerio from "cheerio";
import type { FormQuestion, JobSource, WorkMode } from "@/lib/types";
import { detectWorkMode } from "@/lib/ai/heuristics/job";

/**
 * Job discovery adapters. Only official/public APIs that permit programmatic
 * access are used — no scraping of LinkedIn, Naukri, Indeed etc., no logins,
 * no CAPTCHA bypassing. New sources implement `JobSourceAdapter`.
 *
 *  - Greenhouse Job Board API (public, per company): boards-api.greenhouse.io
 *  - Lever Postings API (public, per company): api.lever.co/v0/postings
 *  - Remotive public API (remote jobs; requires attribution + link back)
 *  - Arbeitnow public job board API
 */

export interface DiscoveredJob {
  source: JobSource;
  external_id: string;
  title: string;
  company: string;
  location: string;
  work_mode: WorkMode;
  url: string;
  posted_at: string | null;
  description: string;
  salary?: string | null;
  tags: string[];
  attribution?: string;
}

export interface SearchQuery {
  keywords?: string;
  location?: string;
  greenhouseBoards?: string[];
  leverCompanies?: string[];
  includePublicFeeds?: boolean;
}

export interface JobSourceAdapter {
  id: JobSource;
  label: string;
  search(q: SearchQuery): Promise<DiscoveredJob[]>;
}

const UA = { "User-Agent": "ApplyMateAI/1.0 (personal job search assistant)", Accept: "application/json" };
const cache = new Map<string, { at: number; data: unknown }>();
const TTL = 60 * 60 * 1000; // 1 hour — be polite to free public APIs

async function getJSON<T>(url: string): Promise<T> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL) return hit.data as T;
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`${new URL(url).hostname} returned HTTP ${res.status}`);
  const data = (await res.json()) as T;
  cache.set(url, { at: Date.now(), data });
  return data;
}

export function htmlToText(html: string) {
  const decoded = cheerio.load(`<textarea>${html}</textarea>`)("textarea").text(); // decodes entity-escaped HTML (Greenhouse)
  const $ = cheerio.load(/<[a-z][\s\S]*>/i.test(decoded) ? decoded : html);
  $("br").replaceWith("\n");
  $("li").each((_, el) => { $(el).prepend("\n• "); });
  $("p, div, h1, h2, h3, h4, ul, ol").each((_, el) => { $(el).append("\n"); });
  return $.root().text().replace(/[ \t ]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
}

function matchesKeywords(j: DiscoveredJob, q: SearchQuery) {
  const kw = (q.keywords ?? "").toLowerCase().split(/[,\s]+/).filter((w) => w.length > 1);
  const hay = `${j.title} ${j.tags.join(" ")} ${j.description.slice(0, 4000)}`.toLowerCase();
  const kwOk = kw.length === 0 || kw.every((w) => hay.includes(w));
  const loc = (q.location ?? "").toLowerCase().trim();
  const locOk = !loc || j.location.toLowerCase().includes(loc) || (loc === "remote" && j.work_mode === "remote");
  return kwOk && locOk;
}

/* ---------------- Greenhouse ---------------- */

interface GHJob { id: number; title: string; updated_at: string; absolute_url: string; location?: { name?: string }; content?: string; company_name?: string }
interface GHQuestion { label: string; required: boolean; fields: { name: string; type: string; values?: { label: string }[] }[] }

export const greenhouse: JobSourceAdapter = {
  id: "greenhouse",
  label: "Greenhouse career boards",
  async search(q) {
    const out: DiscoveredJob[] = [];
    for (const board of q.greenhouseBoards ?? []) {
      const data = await getJSON<{ jobs: GHJob[] }>(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs?content=true`);
      for (const j of data.jobs ?? []) {
        const description = htmlToText(j.content ?? "");
        const location = j.location?.name ?? "";
        out.push({
          source: "greenhouse", external_id: `${board}:${j.id}`, title: j.title, company: j.company_name || board,
          location, work_mode: detectWorkMode(`${location} ${description.slice(0, 1500)}`), url: j.absolute_url,
          posted_at: j.updated_at ?? null, description, tags: [],
        });
      }
    }
    return out.filter((j) => matchesKeywords(j, q));
  },
};

/** Official application questions for a Greenhouse job (used by the Application Assistant). */
export async function greenhouseQuestions(externalId: string): Promise<FormQuestion[]> {
  const [board, id] = externalId.split(":");
  if (!board || !id) return [];
  const data = await getJSON<{ questions?: GHQuestion[] }>(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs/${encodeURIComponent(id)}?questions=true`);
  return (data.questions ?? []).map((qq, i) => {
    const f = qq.fields?.[0];
    const type: FormQuestion["type"] =
      f?.type === "input_file" ? "file" : f?.type === "textarea" ? "textarea" : f?.type === "multi_value_single_select" ? "select" : f?.type === "multi_value_multi_select" ? "multi_select" : "text";
    return { id: f?.name ?? `q${i}`, label: qq.label, type, required: !!qq.required, options: f?.values?.map((v) => v.label) };
  });
}

/* ---------------- Lever ---------------- */

interface LeverPosting {
  id: string; text: string; hostedUrl: string; createdAt?: number; workplaceType?: string;
  categories?: { location?: string; commitment?: string; team?: string };
  descriptionPlain?: string; additionalPlain?: string; lists?: { text: string; content: string }[];
  salaryRange?: { min?: number; max?: number; currency?: string };
}

export const lever: JobSourceAdapter = {
  id: "lever",
  label: "Lever career boards",
  async search(q) {
    const out: DiscoveredJob[] = [];
    for (const company of q.leverCompanies ?? []) {
      const data = await getJSON<LeverPosting[]>(`https://api.lever.co/v0/postings/${encodeURIComponent(company)}?mode=json`);
      for (const p of data ?? []) {
        const lists = (p.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content)}`).join("\n\n");
        const description = [p.descriptionPlain, lists, p.additionalPlain].filter(Boolean).join("\n\n");
        const location = p.categories?.location ?? "";
        const wm: WorkMode = p.workplaceType === "remote" ? "remote" : p.workplaceType === "hybrid" ? "hybrid" : p.workplaceType === "onsite" ? "onsite" : detectWorkMode(`${location} ${description.slice(0, 1500)}`);
        out.push({
          source: "lever", external_id: `${company}:${p.id}`, title: p.text, company, location, work_mode: wm, url: p.hostedUrl,
          posted_at: p.createdAt ? new Date(p.createdAt).toISOString() : null, description,
          salary: p.salaryRange?.min ? `${p.salaryRange.currency ?? ""} ${p.salaryRange.min}–${p.salaryRange.max ?? ""}`.trim() : null,
          tags: [p.categories?.team, p.categories?.commitment].filter(Boolean) as string[],
        });
      }
    }
    return out.filter((j) => matchesKeywords(j, q));
  },
};

/* ---------------- Remotive ---------------- */

interface RemotiveJob { id: number; url: string; title: string; company_name: string; publication_date: string; candidate_required_location: string; salary: string; description: string; tags?: string[]; job_type?: string }

export const remotive: JobSourceAdapter = {
  id: "remotive",
  label: "Remotive (remote jobs)",
  async search(q) {
    const params = new URLSearchParams({ limit: "50" });
    if (q.keywords) params.set("search", q.keywords);
    const data = await getJSON<{ jobs: RemotiveJob[] }>(`https://remotive.com/api/remote-jobs?${params}`);
    return (data.jobs ?? [])
      .map((j) => ({
        source: "remotive" as const, external_id: String(j.id), title: j.title, company: j.company_name, location: j.candidate_required_location || "Remote",
        work_mode: "remote" as const, url: j.url, posted_at: j.publication_date ?? null, description: htmlToText(j.description ?? ""),
        salary: j.salary || null, tags: j.tags ?? [], attribution: "Job listing via Remotive.com",
      }))
      .filter((j) => matchesKeywords(j, { ...q, keywords: "" }) );
  },
};

/* ---------------- Arbeitnow ---------------- */

interface ArbeitnowJob { slug: string; company_name: string; title: string; description: string; remote: boolean; url: string; tags: string[]; location: string; created_at: number }

export const arbeitnow: JobSourceAdapter = {
  id: "arbeitnow",
  label: "Arbeitnow (Europe)",
  async search(q) {
    const data = await getJSON<{ data: ArbeitnowJob[] }>("https://www.arbeitnow.com/api/job-board-api");
    return (data.data ?? [])
      .map((j) => ({
        source: "arbeitnow" as const, external_id: j.slug, title: j.title, company: j.company_name, location: j.location,
        work_mode: j.remote ? ("remote" as const) : detectWorkMode(j.description.slice(0, 1500)), url: j.url,
        posted_at: j.created_at ? new Date(j.created_at * 1000).toISOString() : null, description: htmlToText(j.description ?? ""), tags: j.tags ?? [],
        attribution: "Job listing via Arbeitnow.com",
      }))
      .filter((j) => matchesKeywords(j, q));
  },
};

export const ADAPTERS: JobSourceAdapter[] = [greenhouse, lever, remotive, arbeitnow];

export interface SearchOutcome {
  jobs: DiscoveredJob[];
  errors: { source: string; message: string }[];
}

export async function searchAllSources(q: SearchQuery, sources: JobSource[]): Promise<SearchOutcome> {
  const errors: SearchOutcome["errors"] = [];
  const results = await Promise.all(
    ADAPTERS.filter((a) => sources.includes(a.id)).map(async (a) => {
      try {
        return await a.search(q);
      } catch (e) {
        errors.push({ source: a.label, message: e instanceof Error ? e.message : String(e) });
        return [];
      }
    }),
  );
  // De-duplicate across sources (same company + title + first location token).
  const seen = new Set<string>();
  const jobs: DiscoveredJob[] = [];
  for (const j of results.flat()) {
    const key = `${j.company.toLowerCase().replace(/[^a-z0-9]/g, "")}|${j.title.toLowerCase().replace(/[^a-z0-9]/g, "")}|${j.location.toLowerCase().split(/[ ,]/)[0]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    jobs.push(j);
  }
  return { jobs, errors };
}
