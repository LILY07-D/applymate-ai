import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { heuristicParseCV } from "@/lib/ai/heuristics/cv";
import { extractText, detectFileKind } from "@/lib/documents/parse";

const text = readFileSync("tests/fixtures/sample-cv.txt", "utf8");

describe("heuristic CV parser", () => {
  const p = heuristicParseCV(text);

  it("extracts contact details", () => {
    expect(p.full_name).toBe("Priya Sharma");
    expect(p.email).toBe("priya.sharma@example.com");
    expect(p.phone).toContain("98765");
    expect(p.location).toBe("Bengaluru, India");
    expect(p.linkedin_url).toContain("linkedin.com/in/priya-sharma-dev");
    expect(p.headline).toBe("Senior Software Engineer");
  });

  it("extracts summary and skills", () => {
    expect(p.summary).toMatch(/6 years of experience/);
    for (const s of ["TypeScript", "React", "Next.js", "Node.js", "PostgreSQL", "AWS", "Docker", "GraphQL", "Jest"]) expect(p.technical_skills).toContain(s);
    expect(p.soft_skills).toEqual(expect.arrayContaining(["Communication", "Mentoring"]));
  });

  it("extracts work experience with dates and bullets", () => {
    expect(p.experience).toHaveLength(2);
    expect(p.experience[0]).toMatchObject({ title: "Senior Software Engineer", company: "Finlytics Pvt Ltd", start_date: "Mar 2022", end_date: "Present", is_current: true });
    expect(p.experience[0].bullets).toHaveLength(4);
    expect(p.experience[1]).toMatchObject({ title: "Software Engineer", company: "CloudNest Technologies", start_date: "Jul 2018", end_date: "Feb 2022" });
    expect(p.experience[1].bullets[1]).toMatch(/PostgreSQL/);
  });

  it("computes total years of experience from dates", () => {
    expect(p.years_experience).toBeGreaterThan(8);
    expect(p.years_experience).toBeLessThan(9.5);
  });

  it("extracts education, projects, certifications and achievements", () => {
    expect(p.education[0]).toMatchObject({ degree: "B.Tech", field: "Computer Science", start_date: "2014", end_date: "2018" });
    expect(p.education[0].institution).toMatch(/Vellore/);
    expect(p.education[0].grade).toMatch(/8.4/);
    expect(p.projects.map((x) => x.name)).toEqual(["ExpenseTrail", "DevMetrics"]);
    expect(p.projects[1].technologies).toEqual(expect.arrayContaining(["Next.js", "PostgreSQL"]));
    expect(p.certifications).toHaveLength(2);
    expect(p.achievements[0]).toMatch(/Hackathon/);
  });

  it("never invents skills that are not in the CV", () => {
    for (const s of ["Kubernetes", "Java", "Rust", "Angular"]) expect(p.technical_skills).not.toContain(s);
  });
});

describe("document text extraction", () => {
  it("reads PDF and DOCX files", async () => {
    const pdf = new Uint8Array(readFileSync("tests/fixtures/sample-cv.pdf"));
    const docx = new Uint8Array(readFileSync("tests/fixtures/sample-cv.docx"));
    expect(detectFileKind("cv.pdf", pdf, 8)).toBe("pdf");
    expect(detectFileKind("cv.docx", docx, 8)).toBe("docx");
    const pdfText = await extractText("pdf", pdf);
    const docxText = await extractText("docx", docx);
    expect(pdfText).toMatch(/Finlytics/);
    expect(docxText).toMatch(/CloudNest Technologies/);
    expect(heuristicParseCV(docxText).experience).toHaveLength(2);
    expect(heuristicParseCV(pdfText).experience.length).toBeGreaterThanOrEqual(2);
  });

  it("rejects files whose content does not match the extension", () => {
    const pdf = new Uint8Array(readFileSync("tests/fixtures/sample-cv.pdf"));
    expect(() => detectFileKind("cv.docx", pdf, 8)).toThrow();
    expect(() => detectFileKind("cv.exe", pdf, 8)).toThrow();
    expect(() => detectFileKind("cv.doc", pdf, 8)).toThrow(/\.doc/);
    expect(() => detectFileKind("cv.pdf", pdf, 0.001)).toThrow(/larger/);
    expect(() => detectFileKind("cv.pdf", new Uint8Array(), 8)).toThrow(/empty/);
  });
});

import { splitOutsideParens } from "@/lib/ai/heuristics/cv";
describe("skills splitting", () => {
  it("keeps parenthesised groups together", () => {
    expect(splitOutsideParens("Python (FastAPI, Flask), SQL, JavaScript").map((s) => s.trim())).toEqual(["Python (FastAPI, Flask)", "SQL", "JavaScript"]);
  });
});
