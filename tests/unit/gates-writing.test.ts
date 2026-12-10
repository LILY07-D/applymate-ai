import { describe, expect, it } from "vitest";
import { countryOf, eligibilityGate, languageGate, requiredLanguages } from "@/lib/matching/gates";
import { checkWriting, findEchoes } from "@/lib/writing/rules";
import { scoreMatch } from "@/lib/matching/score";
import { heuristicAnalyseJob } from "@/lib/ai/heuristics/job";
import { heuristicParseCV } from "@/lib/ai/heuristics/cv";
import { DEMO_JOBS } from "@/lib/services/demo";
import { readFileSync } from "node:fs";

const job = (description: string, location = "Bengaluru, India") => ({ description, location });

describe("countryOf", () => {
  it("maps cities and aliases to countries", () => {
    expect(countryOf("Bengaluru, Karnataka")).toBe("India");
    expect(countryOf("Remote - US")).toBe("United States");
    expect(countryOf("London, UK")).toBe("United Kingdom");
    expect(countryOf("Dubai")).toBe("United Arab Emirates");
    expect(countryOf("Indianapolis")).toBeNull();
    expect(countryOf("work with us")).toBeNull();
  });
});

describe("eligibility gate", () => {
  const citizenship = "Requirements: React. Applicants must be a US citizen due to government contracts.";
  it("fails a citizenship requirement when you aren't a citizen there", () => {
    const g = eligibilityGate(job(citizenship, "Austin, TX, United States"), { citizen_countries: ["India"] });
    expect(g.verdict).toBe("fail");
    expect(g.quotes[0]).toMatch(/must be a US citizen/);
  });
  it("passes it for a citizen and flags it when work authorisation isn't set", () => {
    expect(eligibilityGate(job(citizenship, "Austin, United States"), { citizen_countries: ["USA"] }).verdict).toBe("pass");
    expect(eligibilityGate(job(citizenship, "Austin, United States"), {}).verdict).toBe("flag");
  });
  it("fails 'no sponsorship' only when you would need a visa", () => {
    const d = "We are unable to sponsor visas for this role.";
    expect(eligibilityGate(job(d, "London, UK"), { citizen_countries: ["India"] }).verdict).toBe("fail");
    expect(eligibilityGate(job(d, "London, UK"), { citizen_countries: ["India"], work_permit_countries: ["United Kingdom"] }).verdict).toBe("pass");
  });
  it("treats silence as unverified when you'd need a visa", () => {
    expect(eligibilityGate(job("Build React apps.", "Berlin, Germany"), { citizen_countries: ["India"] }).verdict).toBe("flag");
    expect(eligibilityGate(job("Build React apps.", "Pune"), { citizen_countries: ["India"] }).verdict).toBe("pass");
  });
  it("recognises security clearance and sponsorship offers", () => {
    expect(eligibilityGate(job("Active SC clearance required.", "London"), { citizen_countries: ["India"] }).verdict).toBe("fail");
    expect(eligibilityGate(job("Visa sponsorship is available for the right candidate.", "Berlin"), { citizen_countries: ["India"] }).detail).toMatch(/sponsors/);
  });
});

describe("language gate", () => {
  it("finds languages the role requires, not the ad's language or optional ones", () => {
    const reqs = requiredLanguages("You will build APIs in Python. Fluent German is required. Basic French is a plus. Excellent communication skills.");
    expect(reqs.map((r) => r.language)).toEqual(["German"]);
    expect(reqs[0].high_bar).toBe(true);
    expect(requiredLanguages("A German company building React apps for clients.")).toEqual([]);
  });
  it("fails a language you don't list, flags a higher bar than you declared", () => {
    expect(languageGate(job("Fluent German is required."), { languages: ["English", "Hindi"] }).verdict).toBe("fail");
    expect(languageGate(job("Fluent German is required."), { languages: ["English", "German (B1)"] }).verdict).toBe("flag");
    expect(languageGate(job("Fluent German is required."), { languages: ["German (C1)"] }).verdict).toBe("pass");
  });
  it("only flags when your profile lists no languages, and never hard-stops on English", () => {
    expect(languageGate(job("Fluent German is required."), { languages: [] }).verdict).toBe("flag");
    expect(languageGate(job("Excellent written and spoken English required."), { languages: ["Hindi"] }).verdict).toBe("flag");
  });
});

describe("gates in the match score", () => {
  const profile = heuristicParseCV(readFileSync("tests/fixtures/sample-cv.txt", "utf8"));
  it("marks a hard stop as Skip whatever the score", () => {
    const a = heuristicAnalyseJob(DEMO_JOBS[0].description, DEMO_JOBS[0].hints);
    const base = scoreMatch(profile, { ...a, description: DEMO_JOBS[0].description }, { citizen_countries: ["India"] });
    const blocked = scoreMatch(profile, { ...a, location: "Austin, United States", description: `${DEMO_JOBS[0].description}\nYou must be a US citizen.` }, { citizen_countries: ["India"] });
    expect(blocked.recommendation).toBe("skip");
    expect(blocked.concerns[0]).toMatch(/^Work eligibility: Hard stop/);
    expect(base.gates.every((g) => g.verdict !== "fail")).toBe(true);
  });
  it("doesn't hard-stop any demo job for the sample profile", () => {
    for (const d of DEMO_JOBS) {
      const a = heuristicAnalyseJob(d.description, d.hints);
      const r = scoreMatch(profile, { ...a, description: d.description }, { citizen_countries: ["India"] });
      expect(r.gates.filter((g) => g.verdict === "fail")).toEqual([]);
    }
  });
});

describe("writing check", () => {
  const posting = "We are looking for a self-motivated engineer who thrives in a fast-paced environment and loves building delightful customer experiences at scale.";
  it("flags cliches, em-dashes and hedging", () => {
    const issues = checkWriting("I am passionate about React — and I think I could be a team player.");
    expect(issues.map((i) => i.kind).sort()).toEqual(["cliche", "cliche", "em_dash", "humble"]);
  });
  it("flags sentences copied from the posting but not shared keywords", () => {
    expect(findEchoes("I love building delightful customer experiences at scale with React.", posting)).toEqual([]); // 6 words: fine
    expect(findEchoes("My team loves building delightful customer experiences at scale.", posting)).toEqual(["loves building delightful customer experiences at scale"]);
    expect(checkWriting("I thrives in a fast-paced environment and loves building delightful customer experiences daily.", posting).some((i) => i.kind === "echo")).toBe(true);
    expect(checkWriting("Built React and TypeScript dashboards for customers.", posting).some((i) => i.kind === "echo")).toBe(false);
  });
  it("is quiet on clean text", () => {
    expect(checkWriting("I built the payments dashboard in React, which cut support tickets by 30%.")).toEqual([]);
  });
});
