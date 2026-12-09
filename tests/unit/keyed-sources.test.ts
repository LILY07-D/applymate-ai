import { afterEach, describe, expect, it, vi } from "vitest";
import { jooble, keyedSourcesConfigured, matchesKeywords, remotive, type DiscoveredJob } from "@/lib/jobs/sources";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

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

describe("Jooble fallbacks", () => {
  it("falls back to jooble.org when the country host rejects the request", async () => {
    vi.stubEnv("JOOBLE_API_KEY", "jk4"); vi.stubEnv("JOOBLE_HOST", "");
    const fetchMock = vi.fn(async (url: string) => String(url).startsWith("https://in.") ? new Response("", { status: 400 }) : json({ jobs: [{ id: 1, title: "Zoho Dev", location: "Pune", snippet: "Zoho", link: "https://jooble.org/desc/1" }] }));
    vi.stubGlobal("fetch", fetchMock);
    const jobs = await jooble.search({ keywords: "retry-test", location: "Pune" });
    expect(jobs).toHaveLength(1);
    expect(fetchMock.mock.calls.map((c) => String(c[0]))).toEqual(["https://in.jooble.org/api/jk4", "https://jooble.org/api/jk4"]);
  });
  it("widens the search (no location) when nothing is found", async () => {
    vi.stubEnv("JOOBLE_API_KEY", "jk5"); vi.stubEnv("JOOBLE_HOST", "");
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const b = JSON.parse(String(init?.body));
      return json({ jobs: b.location ? [] : [{ id: 2, title: "Zoho Dev", location: "India", snippet: "Zoho", link: "https://in.jooble.org/desc/2" }] });
    });
    vi.stubGlobal("fetch", fetchMock);
    const jobs = await jooble.search({ keywords: "widen-test", location: "Smalltown" });
    expect(jobs).toHaveLength(1);
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(4);
  });
  it("reports a rejected key clearly", async () => {
    vi.stubEnv("JOOBLE_API_KEY", "jk6");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 403 })));
    await expect(jooble.search({ keywords: "key-test" })).rejects.toThrow(/rejected the key/);
  });
});

describe("search diagnostics", () => {
  it("explains what Jooble answered, without the key", async () => {
    vi.stubEnv("JOOBLE_API_KEY", "secretkey77"); vi.stubEnv("JOOBLE_HOST", "");
    vi.stubGlobal("fetch", vi.fn(async () => json({ totalCount: 0, jobs: [] })));
    const { searchAllSources } = await import("@/lib/jobs/sources");
    const out = await searchAllSources({ keywords: "diag-test", location: "Pune" }, ["jooble"]);
    expect(out.jobs).toHaveLength(0);
    expect(out.diagnostics[0]).toMatch(/^Jooble: in\.jooble\.org · "diag-test" in "Pune": 0 jobs/);
    expect(out.diagnostics.join(" ")).not.toMatch(/secretkey77/);
  });
  it("suggests searches from the CV", async () => {
    const { searchSuggestions } = await import("@/lib/jobs/search-defaults");
    expect(searchSuggestions({ experience: [{ title: "Zoho Developer" } as never, { title: "zoho developer" } as never], technical_skills: ["Deluge", "Zoho CRM"] })).toEqual(["Zoho Developer", "Deluge", "Zoho CRM"]);
  });
});

describe("suggestions are clean search terms", () => {
  it("drops bracketed details and stray brackets", async () => {
    const { searchSuggestions } = await import("@/lib/jobs/search-defaults");
    expect(searchSuggestions({ experience: [], technical_skills: ["Python (FastAPI", "Flask)", "SQL"] })).toEqual(["Python", "Flask", "SQL"]);
  });
});
