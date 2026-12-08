import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { heuristicAnalyseJob, parseSalary, parseYears, detectWorkMode } from "@/lib/ai/heuristics/job";
import { heuristicParseCV } from "@/lib/ai/heuristics/cv";
import { scoreMatch, WEIGHTS } from "@/lib/matching/score";
import { DEMO_JOBS } from "@/lib/services/demo";
import { dedupeKey, canonicalUrl } from "@/lib/services/jobs";

const profile = heuristicParseCV(readFileSync("tests/fixtures/sample-cv.txt", "utf8"));
const fullStack = heuristicAnalyseJob(DEMO_JOBS[0].description, DEMO_JOBS[0].hints);
const ml = heuristicAnalyseJob(DEMO_JOBS[2].description, DEMO_JOBS[2].hints);

describe("job analysis (offline)", () => {
  it("separates required and preferred skills", () => {
    expect(fullStack.required_skills).toEqual(expect.arrayContaining(["TypeScript", "React", "Node.js", "PostgreSQL", "REST APIs", "Docker", "AWS"]));
    expect(fullStack.preferred_skills).toEqual(expect.arrayContaining(["Next.js", "GraphQL", "Kubernetes"]));
    expect(fullStack.required_skills).not.toContain("Kubernetes");
  });
  it("extracts experience, salary, work mode and responsibilities", () => {
    expect(fullStack.min_years_experience).toBe(4);
    expect(fullStack.salary_currency).toBe("INR");
    expect(fullStack.salary_min).toBe(2800000);
    expect(fullStack.work_mode).toBe("hybrid");
    expect(fullStack.responsibilities.length).toBeGreaterThanOrEqual(3);
    expect(fullStack.education_requirements.join(" ")).toMatch(/Bachelor/);
  });
  it("parses common salary and experience formats", () => {
    expect(parseYears("3-5 years of experience")).toEqual({ min: 3, max: 5 });
    expect(parseYears("at least 7+ years of professional experience").min).toBe(7);
    expect(parseSalary("$120k - $150k").salary_max).toBe(150000);
    expect(parseSalary("€60,000 – €75,000").salary_currency).toBe("EUR");
    expect(detectWorkMode("This is a fully remote position")).toBe("remote");
    expect(detectWorkMode("Work from office 5 days")).toBe("onsite");
  });
});

describe("match scoring", () => {
  const good = scoreMatch(profile, fullStack, null);
  const poor = scoreMatch(profile, ml, null);

  it("weights sum to 1 and breakdown is consistent with the score", () => {
    expect(Object.values(WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    const recomputed = Math.round(good.breakdown.reduce((s, b) => s + b.score * b.weight, 0));
    expect(good.score).toBe(recomputed);
    for (const b of good.breakdown) expect(b.explanation.length).toBeGreaterThan(10);
  });
  it("scores a well-matched job higher than a poorly matched one", () => {
    expect(good.score).toBeGreaterThanOrEqual(70);
    expect(poor.score).toBeLessThan(55);
    expect(good.recommendation === "strong_apply" || good.recommendation === "apply").toBe(true);
    expect(["consider", "skip"]).toContain(poor.recommendation);
  });
  it("lists matched and missing requirements transparently", () => {
    expect(good.matched_skills).toEqual(expect.arrayContaining(["TypeScript", "React", "Node.js", "PostgreSQL"]));
    expect(good.missing_preferred_skills).toContain("Kubernetes");
    expect(poor.missing_required_skills).toEqual(expect.arrayContaining(["PyTorch", "Spark", "Airflow"]));
    expect(poor.concerns.join(" ")).toMatch(/Missing required skills/);
  });
  it("is deterministic", () => {
    expect(scoreMatch(profile, fullStack, null)).toEqual(good);
  });
  it("applies preferences", () => {
    const remoteOnly = scoreMatch(profile, fullStack, { work_modes: ["remote"], preferred_locations: ["Mumbai"], preferred_titles: [], excluded_keywords: [] });
    const pref = remoteOnly.breakdown.find((b) => b.key === "preferences")!;
    expect(pref.score).toBe(0);
    expect(remoteOnly.score).toBeLessThan(good.score);
    expect(remoteOnly.concerns.join(" ")).toMatch(/Work mode/);
  });
});

describe("duplicate detection", () => {
  it("normalises company suffixes and tracking params", () => {
    expect(dedupeKey({ company: "Acme Pvt. Ltd.", title: "Senior Engineer", location: "Pune, India" })).toBe(dedupeKey({ company: "ACME", title: "senior engineer", location: "Pune" }));
    expect(canonicalUrl("https://www.x.com/jobs/1/?utm_source=li&gh_src=abc#apply")).toBe(canonicalUrl("https://x.com/jobs/1"));
  });
});
