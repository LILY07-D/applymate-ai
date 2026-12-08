import { describe, expect, it, vi, afterEach } from "vitest";
import { assertPublicUrl, parseJobHtml } from "@/lib/jobs/fetch-url";
import { buildAutofillScript } from "@/lib/autofill";
import { htmlToText, greenhouse, lever, remotive, searchAllSources } from "@/lib/jobs/sources";
import { redactContactDetails } from "@/lib/ai/claude";

describe("URL import safety (SSRF)", () => {
  it("blocks internal and non-http URLs", async () => {
    for (const u of ["http://localhost:3000", "http://127.0.0.1/admin", "http://10.0.0.5", "http://192.168.1.1", "http://169.254.169.254/latest/meta-data", "file:///etc/passwd", "ftp://x.com", "http://user:pw@example.com", "not a url"]) {
      await expect(assertPublicUrl(u)).rejects.toThrow();
    }
  });
});

describe("job page parsing", () => {
  it("prefers JSON-LD JobPosting data", () => {
    const desc = "<p>We need a React engineer.</p><ul><li>5+ years experience</li><li>TypeScript</li></ul>" + "<p>Lorem ipsum dolor sit amet. </p>".repeat(10);
    const html = `<html><head><title>Job</title><script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", title: "Frontend Engineer", hiringOrganization: { name: "Acme" }, jobLocation: { address: { addressLocality: "Berlin", addressCountry: "DE" } }, description: desc, datePosted: "2026-12-01" })}</script></head><body><nav>menu</nav><main>short</main></body></html>`;
    const page = parseJobHtml(html, "https://acme.com/jobs/1");
    expect(page.structured).toMatchObject({ title: "Frontend Engineer", company: "Acme", location: "Berlin, DE" });
    expect(page.text).toMatch(/5\+ years experience/);
  });
  it("explains when a page has no readable description", () => {
    expect(() => parseJobHtml("<html><body>Please sign in</body></html>", "https://linkedin.com/jobs/1", "LinkedIn")).toThrow(/LinkedIn/);
  });
});

describe("privacy", () => {
  it("redacts contact details before text is sent to the AI", () => {
    const r = redactContactDetails("Priya | priya@x.com | +91 98765 43210 | linkedin.com/in/priya | 2018 - 2022");
    expect(r).not.toMatch(/priya@x\.com|98765|linkedin\.com/);
    expect(r).toMatch(/2018 - 2022/);
  });
});

describe("autofill bookmarklet", () => {
  it("contains only approved values and never submits", () => {
    const js = decodeURIComponent(buildAutofillScript([{ key: "email", value: "a@b.com" }, { key: "phone", value: "" }]).slice("javascript:".length));
    expect(js).toContain("a@b.com");
    expect(js).not.toMatch(/\.submit\(|\.click\(/);
    expect(js).toMatch(/'file'/); // file inputs are skipped
  });
});

describe("job source adapters (mocked HTTP)", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("normalises Greenhouse, Lever and Remotive responses and de-duplicates", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const u = String(url);
      const body = u.includes("greenhouse")
        ? { jobs: [{ id: 1, title: "Backend Engineer", updated_at: "2026-12-01T00:00:00Z", absolute_url: "https://boards.greenhouse.io/acme/jobs/1", location: { name: "Remote - India" }, content: "&lt;p&gt;Requirements&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Python and Django&lt;/li&gt;&lt;/ul&gt;" }] }
        : u.includes("lever")
          ? [{ id: "abc", text: "Backend Engineer", hostedUrl: "https://jobs.lever.co/acme/abc", workplaceType: "remote", categories: { location: "Remote - India", team: "Eng" }, descriptionPlain: "Python, Django", lists: [], createdAt: 1764547200000 }]
          : { jobs: [{ id: 9, url: "https://remotive.com/x", title: "Data Engineer", company_name: "Zeta", publication_date: "2026-12-02", candidate_required_location: "Worldwide", salary: "$90k", description: "<p>Spark</p>" }] };
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    }));
    const gh = await greenhouse.search({ greenhouseBoards: ["acme"] });
    expect(gh[0]).toMatchObject({ source: "greenhouse", external_id: "acme:1", title: "Backend Engineer", work_mode: "remote" });
    expect(gh[0].description).toMatch(/Python and Django/);
    const lv = await lever.search({ leverCompanies: ["acme"] });
    expect(lv[0]).toMatchObject({ source: "lever", work_mode: "remote", url: "https://jobs.lever.co/acme/abc" });
    const rm = await remotive.search({ keywords: "data" });
    expect(rm[0]).toMatchObject({ source: "remotive", salary: "$90k", work_mode: "remote" });
    const all = await searchAllSources({ greenhouseBoards: ["acme"], leverCompanies: ["acme"] }, ["greenhouse", "lever"]);
    expect(all.jobs).toHaveLength(1); // same company+title+location across sources
  });
  it("reports a failing source without breaking the search", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 503 })));
    const out = await searchAllSources({ keywords: "zzz-unique-query" }, ["arbeitnow"]);
    expect(out.jobs).toHaveLength(0);
    expect(out.errors[0].message).toMatch(/503/);
  });
  it("converts HTML to readable text", () => {
    expect(htmlToText("<h2>Role</h2><ul><li>One</li><li>Two</li></ul>")).toMatch(/Role\n• One\n• Two/);
  });
});
