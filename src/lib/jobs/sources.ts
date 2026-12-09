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
 *  - Adzuna official API (free developer key; covers India and ~20 countries)
 *  - Jooble official REST API (free key, one country per key)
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

const ANYWHERE = /\b(worldwide|anywhere|global|international)\b/i;

/**
 * Client-side filter for feeds that don't support server-side search.
 * Keywords: most (not necessarily all) words must appear. Location: the job's location
 * mentions it, or it's a remote job open worldwide.
 */
export function matchesKeywords(j: DiscoveredJob, q: SearchQuery) {
  const kw = (q.keywords ?? "").toLowerCase().split(/[,\s]+/).filter((w) => w.length > 1);
  const hay = `${j.title} ${j.tags.join(" ")} ${j.description.slice(0, 4000)}`.toLowerCase();
  const hits = kw.filter((w) => hay.includes(w)).length;
  const kwOk = kw.length === 0 || hits >= Math.ceil(kw.length * 0.6);
  const loc = (q.location ?? "").toLowerCase().trim();
  const jl = j.location.toLowerCase();
  const locOk = !loc || jl.includes(loc) || (j.work_mode === "remote" && (loc === "remote" || ANYWHERE.test(jl)));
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
      .filter((j) => matchesKeywords(j, { ...q, keywords: "" }));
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

/* ---------------- Adzuna (official API, free developer key) ---------------- */

interface AdzunaJob {
  id: string; title: string; description: string; redirect_url: string; created?: string;
  company?: { display_name?: string }; location?: { display_name?: string };
  salary_min?: number; salary_max?: number; salary_is_predicted?: string | number; contract_time?: string; category?: { label?: string };
}

function adzunaSalary(j: AdzunaJob): string | null {
  if (!j.salary_min && !j.salary_max) return null;
  if (String(j.salary_is_predicted) === "1") return null; // Adzuna's estimate, not stated by the employer
  const f = (n?: number) => (n ? Math.round(n).toLocaleString("en-IN") : "");
  return j.salary_min && j.salary_max && j.salary_min !== j.salary_max ? `${f(j.salary_min)} – ${f(j.salary_max)}` : f(j.salary_min || j.salary_max);
}

export const adzuna: JobSourceAdapter = {
  id: "adzuna",
  label: "Adzuna",
  async search(q) {
    const appId = process.env.ADZUNA_APP_ID?.trim();
    const appKey = process.env.ADZUNA_APP_KEY?.trim();
    if (!appId || !appKey) throw new Error("Adzuna keys are not set (ADZUNA_APP_ID, ADZUNA_APP_KEY).");
    const country = (process.env.ADZUNA_COUNTRY || "in").trim().toLowerCase();
    const params = new URLSearchParams({ app_id: appId, app_key: appKey, results_per_page: "50", "content-type": "application/json", sort_by: "date" });
    if (q.keywords) params.set("what", q.keywords);
    if (q.location && q.location.toLowerCase() !== "remote") params.set("where", q.location);
    if (q.location?.toLowerCase() === "remote") params.set("what_or", "remote");
    let data: { results?: AdzunaJob[] };
    try {
      data = await getJSON<{ results?: AdzunaJob[] }>(`https://api.adzuna.com/v1/api/jobs/${encodeURIComponent(country)}/search/1?${params}`);
    } catch (e) {
      // Never echo the URL (it contains the key).
      const status = e instanceof Error ? e.message.match(/HTTP (\d+)/)?.[1] : undefined;
      throw new Error(status === "401" || status === "403" ? "Adzuna rejected the keys. Check ADZUNA_APP_ID and ADZUNA_APP_KEY." : `Adzuna is unavailable${status ? ` (HTTP ${status})` : ""}.`);
    }
    return (data.results ?? []).map((j) => {
      const description = htmlToText(j.description ?? "");
      return {
        source: "adzuna" as const, external_id: String(j.id), title: htmlToText(j.title ?? ""), company: j.company?.display_name || "Unknown company",
        location: j.location?.display_name || "", work_mode: detectWorkMode(`${j.title} ${description}`), url: j.redirect_url,
        posted_at: j.created ?? null, description, salary: adzunaSalary(j), tags: j.category?.label ? [j.category.label] : [],
        attribution: "Jobs by Adzuna",
      };
    });
  },
};

/* ---------------- Jooble (official REST API, free key per country) ---------------- */

interface JoobleJob { id: number | string; title: string; location: string; snippet: string; salary?: string; source?: string; type?: string; link: string; company?: string; updated?: string }

export const jooble: JobSourceAdapter = {
  id: "jooble",
  label: "Jooble",
  async search(q) {
    const key = process.env.JOOBLE_API_KEY?.trim();
    if (!key) throw new Error("Jooble key is not set (JOOBLE_API_KEY).");
    const host = (process.env.JOOBLE_HOST || "in.jooble.org").trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!/^([a-z]{2}\.)?jooble\.org$/i.test(host)) throw new Error("JOOBLE_HOST must look like in.jooble.org");
    const body = JSON.stringify({ keywords: q.keywords ?? "", location: q.location && q.location.toLowerCase() !== "remote" ? q.location : "", page: 1, ResultOnPage: 50 });
    const cacheKey = `jooble:${host}:${body}`;
    const hit = cache.get(cacheKey);
    let data: { jobs?: JoobleJob[] };
    if (hit && Date.now() - hit.at < TTL) data = hit.data as { jobs?: JoobleJob[] };
    else {
      if (!q.keywords?.trim()) throw new Error("Jooble needs a job title or keywords.");
      const post = (h: string) => fetch(`https://${h}/api/${encodeURIComponent(key)}`, { method: "POST", headers: { ...UA, "Content-Type": "application/json" }, body, signal: AbortSignal.timeout(15000) });
      let res = await post(host);
      // Keys are issued per country site; if the country host rejects the request, try the main host once.
      if ((res.status === 400 || res.status === 404) && host !== "jooble.org") res = await post("jooble.org");
      if (res.status === 400) throw new Error("Jooble couldn't read the search (HTTP 400). Check JOOBLE_API_KEY was pasted exactly as emailed, with no spaces.");
      if (res.status === 403) throw new Error("Jooble rejected the key. Check JOOBLE_API_KEY (keys are tied to one country site).");
      if (res.status === 429) throw new Error("Jooble's free daily limit (100 searches) is used up. It resets at 05:30 India time.");
      if (!res.ok) throw new Error(`Jooble is unavailable (HTTP ${res.status}).`);
      data = (await res.json()) as { jobs?: JoobleJob[] };
      cache.set(cacheKey, { at: Date.now(), data });
    }
    return (data.jobs ?? []).map((j) => {
      const description = htmlToText(j.snippet ?? "");
      return {
        source: "jooble" as const, external_id: String(j.id), title: htmlToText(j.title ?? ""), company: j.company || j.source || "Unknown company",
        location: j.location || "", work_mode: detectWorkMode(`${j.title} ${j.location} ${description}`), url: j.link,
        posted_at: j.updated ?? null, description, salary: j.salary || null, tags: j.type ? [j.type] : [], attribution: "Jobs via Jooble",
      };
    });
  },
};

/** Which keyed sources have their keys configured (server-side check). */
export function keyedSourcesConfigured() {
  return {
    adzuna: Boolean(process.env.ADZUNA_APP_ID?.trim() && process.env.ADZUNA_APP_KEY?.trim()),
    jooble: Boolean(process.env.JOOBLE_API_KEY?.trim()),
  };
}

export const ADAPTERS: JobSourceAdapter[] = [greenhouse, lever, remotive, arbeitnow, adzuna, jooble];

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
