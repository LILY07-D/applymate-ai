import { afterEach, describe, expect, it, vi } from "vitest";
import { adzuna, jooble, keyedSourcesConfigured, matchesKeywords, remotive, type DiscoveredJob } from "@/lib/jobs/sources";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("Adzuna adapter", () => {
  it("calls the India endpoint with keywords and location, and normalises results", async () => {
    vi.stubEnv("ADZUNA_APP_ID", "id1"); vi.stubEnv("ADZUNA_APP_KEY", "key1"); vi.stubEnv("ADZUNA_COUNTRY", "");
    const fetchMock = vi.fn(async () => json({ results: [
      { id: "42", title: "<strong>Zoho</strong> Developer", description: "Build Deluge scripts and Zoho CRM workflows. Hybrid role.", redirect_url: "https://www.adzuna.in/land/ad/42", created: "2026-12-07T10:00:00Z", company: { display_name: "Acme" }, location: { display_name: "Bengaluru, Karnataka" }, salary_min: 600000, salary_max: 900000, salary_is_predicted: "0", category: { label: "IT Jobs" } },
      { id: "43", title: "Analyst", description: "Excel", redirect_url: "https://www.adzuna.in/land/ad/43", salary_min: 500000, salary_is_predicted: "1" },
    ] }));
    vi.stubGlobal("fetch", fetchMock);
    const jobs = await adzuna.search({ keywords: "zoho developer", location: "Bengaluru" });
    const url = new URL(String((fetchMock.mock.calls[0] as unknown[])[0]));
    expect(url.pathname).toBe("/v1/api/jobs/in/search/1");
    expect(url.searchParams.get("what")).toBe("zoho developer");
    expect(url.searchParams.get("where")).toBe("Bengaluru");
    expect(jobs[0]).toMatchObject({ source: "adzuna", external_id: "42", title: "Zoho Developer", company: "Acme", location: "Bengaluru, Karnataka", work_mode: "hybrid", attribution: "Jobs by Adzuna" });
    expect(jobs[0].salary).toMatch(/6,00,000/);
    expect(jobs[1].salary).toBeNull(); // predicted salaries are not shown as facts
  });
  it("gives a clear error without leaking keys", async () => {
    vi.stubEnv("ADZUNA_APP_ID", "id1"); vi.stubEnv("ADZUNA_APP_KEY", "secret-key-123");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 401 })));
    await expect(adzuna.search({ keywords: "unique-401-test" })).rejects.toThrow(/rejected the keys/);
    await adzuna.search({ keywords: "unique-401-test-2" }).catch((e: Error) => expect(e.message).not.toMatch(/secret-key-123/));
  });
  it("reports when keys are missing", async () => {
    vi.stubEnv("ADZUNA_APP_ID", ""); vi.stubEnv("ADZUNA_APP_KEY", "");
    await expect(adzuna.search({})).rejects.toThrow(/not set/);
    expect(keyedSourcesConfigured().adzuna).toBe(false);
  });
});

describe("Jooble adapter", () => {
  it("POSTs to the country host and normalises results", async () => {
    vi.stubEnv("JOOBLE_API_KEY", "jk"); vi.stubEnv("JOOBLE_HOST", "");
    const fetchMock = vi.fn(async () => json({ totalCount: 1, jobs: [{ id: 7, title: "Zoho CRM Consultant", location: "Pune", snippet: "&nbsp;Zoho CRM, Deluge. Remote.", salary: "₹8L - ₹12L", source: "foundit", type: "Full-time", link: "https://in.jooble.org/desc/7", company: "Beta", updated: "2026-12-06T00:00:00" }] }));
    vi.stubGlobal("fetch", fetchMock);
    const jobs = await jooble.search({ keywords: "zoho", location: "Pune" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://in.jooble.org/api/jk");
    expect(JSON.parse(String(init.body))).toMatchObject({ keywords: "zoho", location: "Pune" });
    expect(jobs[0]).toMatchObject({ source: "jooble", external_id: "7", company: "Beta", salary: "₹8L - ₹12L", work_mode: "remote" });
  });
  it("explains the daily limit", async () => {
    vi.stubEnv("JOOBLE_API_KEY", "jk2");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 429 })));
    await expect(jooble.search({ keywords: "limit-test" })).rejects.toThrow(/daily limit/);
  });
  it("rejects a non-Jooble host", async () => {
    vi.stubEnv("JOOBLE_API_KEY", "jk3"); vi.stubEnv("JOOBLE_HOST", "evil.example.com");
    await expect(jooble.search({ keywords: "x" })).rejects.toThrow(/JOOBLE_HOST/);
  });
});

describe("location and keyword filtering for public feeds", () => {
  const job = (location: string, work_mode: DiscoveredJob["work_mode"] = "remote"): DiscoveredJob => ({ source: "remotive", external_id: "1", title: "Zoho Developer", company: "X", location, work_mode, url: "https://x", posted_at: null, description: "Deluge scripting", tags: [] });
  it("keeps worldwide remote jobs when searching for an Indian city", () => {
    expect(matchesKeywords(job("Worldwide"), { location: "Bengaluru" })).toBe(true);
    expect(matchesKeywords(job("USA only"), { location: "Bengaluru" })).toBe(false);
  });
  it("matches most keywords rather than requiring all", () => {
    expect(matchesKeywords(job("India"), { keywords: "zoho deluge developer crm automation" })).toBe(true);
    expect(matchesKeywords(job("India"), { keywords: "java spring kafka" })).toBe(false);
  });
  it("Remotive no longer drops worldwide jobs for a city search", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ jobs: [{ id: 1, url: "https://remotive.com/1", title: "Zoho Dev", company_name: "Z", publication_date: "2026-12-01", candidate_required_location: "Worldwide", salary: "", description: "Zoho" }] })));
    expect(await remotive.search({ keywords: "zoho-unique", location: "Bengaluru" })).toHaveLength(1);
  });
});

describe("search defaults and external links", () => {
  it("derives keywords and city from preferences, then the CV", async () => {
    const { defaultSearchTerms } = await import("@/lib/jobs/search-defaults");
    expect(defaultSearchTerms({ preferred_titles: [], preferred_locations: [] }, { headline: "Zoho Developer | CRM", location: "Bengaluru, India", experience: [] })).toEqual({ keywords: "Zoho Developer", location: "Bengaluru" });
    expect(defaultSearchTerms({ preferred_titles: ["Zoho Consultant"], preferred_locations: ["Remote"] }, null)).toEqual({ keywords: "Zoho Consultant", location: "Remote" });
  });
  it("builds browser links only (no fetching)", async () => {
    const { externalSearchLinks } = await import("@/lib/jobs/search-defaults");
    const links = externalSearchLinks("Zoho developer", "Bengaluru");
    expect(links.map((l) => l.label)).toEqual(["Google Jobs", "LinkedIn", "Naukri", "Indeed"]);
    expect(links[2].url).toBe("https://www.naukri.com/zoho-developer-jobs-in-bengaluru");
    expect(externalSearchLinks("", "x")).toEqual([]);
  });
});

describe("Jooble retries the main host on 400", () => {
  it("falls back to jooble.org", async () => {
    vi.stubEnv("JOOBLE_API_KEY", "jk4"); vi.stubEnv("JOOBLE_HOST", "");
    const fetchMock = vi.fn(async (url: string) => String(url).startsWith("https://in.") ? new Response("", { status: 400 }) : json({ jobs: [] }));
    vi.stubGlobal("fetch", fetchMock);
    await jooble.search({ keywords: "retry-test" });
    expect(fetchMock.mock.calls.map((c) => String(c[0]))).toEqual(["https://in.jooble.org/api/jk4", "https://jooble.org/api/jk4"]);
  });
});
