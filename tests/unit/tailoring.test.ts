import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { heuristicParseCV } from "@/lib/ai/heuristics/cv";
import { heuristicAnalyseJob } from "@/lib/ai/heuristics/job";
import { baseContent, guardTailoredContent, heuristicTailor } from "@/lib/tailoring/tailor";
import { DEMO_JOBS } from "@/lib/services/demo";
import { resumeToDocx, resumeToPdf, letterToPdf, toWinAnsi } from "@/lib/documents/generate";

const profile = heuristicParseCV(readFileSync("tests/fixtures/sample-cv.txt", "utf8"));
const job = heuristicAnalyseJob(DEMO_JOBS[0].description, DEMO_JOBS[0].hints);

describe("offline tailoring", () => {
  const { content, notes } = heuristicTailor(profile, job);
  it("puts job-relevant skills first without adding any", () => {
    expect(content.skills.slice(0, 3)).toEqual(expect.arrayContaining(["TypeScript", "React"]));
    expect(content.skills).not.toContain("Kubernetes");
    expect(notes.length).toBeGreaterThan(0);
  });
  it("keeps every role, date and bullet", () => {
    expect(content.experience).toHaveLength(profile.experience.length);
    content.experience.forEach((e, i) => {
      expect(e.start_date).toBe(profile.experience[i].start_date);
      expect([...e.bullets].sort()).toEqual([...profile.experience[i].bullets].sort());
    });
  });
});

describe("factual-accuracy guard", () => {
  it("removes invented skills, roles, figures and certifications", () => {
    const base = baseContent(profile);
    const draft = {
      ...base,
      summary: "Engineer with 15 years of experience in Kubernetes and React.",
      skills: ["React", "Kubernetes", "TypeScript", "Rust"],
      experience: [
        { ...base.experience[0], bullets: ["Cut page load time by 45% with Next.js", "Scaled Kubernetes clusters to 900 nodes"] },
        base.experience[1],
        { company: "Google", title: "Staff Engineer", bullets: ["Did amazing things"] },
      ],
      certifications: [...base.certifications, "Certified Kubernetes Administrator"],
      achievements: ["Increased revenue by 300%"],
    };
    const { content, warnings } = guardTailoredContent(profile, draft);
    expect(content.skills).toEqual(["React", "TypeScript"]);
    expect(content.experience.map((e) => e.company)).not.toContain("Google");
    expect(content.experience).toHaveLength(2);
    expect(content.experience[0].bullets.join(" ")).not.toMatch(/Kubernetes|900/);
    expect(content.experience[0].bullets[0]).toMatch(/45%/);
    expect(content.certifications).not.toContain("Certified Kubernetes Administrator");
    expect(content.achievements).toHaveLength(0);
    expect(content.summary).toBe(profile.summary);
    expect(content.contact.email).toBe(profile.email);
    expect(warnings.length).toBeGreaterThanOrEqual(5);
  });
  it("accepts a faithful rewrite unchanged", () => {
    const base = baseContent(profile);
    const faithful = { ...base, skills: ["React", "Node.js"], experience: base.experience.map((e) => ({ ...e, bullets: [...e.bullets].reverse() })) };
    const { warnings, content } = guardTailoredContent(profile, faithful);
    expect(warnings).toEqual([]);
    expect(content.experience[0].bullets[0]).toBe(base.experience[0].bullets.at(-1));
  });
});

describe("document generation", () => {
  it("produces valid PDF and DOCX files", async () => {
    const c = heuristicTailor(profile, job).content;
    const pdf = await resumeToPdf(c);
    const docx = await resumeToDocx(c);
    const letter = await letterToPdf("Dear Hiring Manager,\n\nHello – “quotes” and ₹ symbols…\n\nKind regards,\nPriya", "Letter");
    expect(Buffer.from(pdf.slice(0, 4)).toString()).toBe("%PDF");
    expect(Buffer.from(letter.slice(0, 4)).toString()).toBe("%PDF");
    expect(docx[0]).toBe(0x50); // PK zip
    expect(pdf.byteLength).toBeGreaterThan(1500);
  });
  it("maps unicode punctuation to PDF-safe text", () => {
    expect(toWinAnsi("“Hi” – ₹5 • ok…")).toBe('"Hi" - Rs.5 - ok...');
  });
});
