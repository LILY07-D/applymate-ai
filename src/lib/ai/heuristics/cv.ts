/**
 * Offline CV parser used when no Anthropic key is configured (and as a safety
 * net if the AI call fails). It only extracts what is literally present in the
 * text — it never infers or invents content.
 */
import { randomUUID } from "node:crypto";
import type { CandidateProfileData, Education, Project, WorkExperience } from "@/lib/types";
import { DATE_RANGE_RE, isPresent, totalYears } from "./dates";
import { canonicalSkill, findSkillsInText, skillKind, uniqueSkills } from "./skills";

export const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
export const PHONE_RE = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{3,5}/;
const LINKEDIN_RE = /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+\/?/i;
const URL_RE = /(?:https?:\/\/|www\.)[^\s,;|)]+|(?:github\.com|gitlab\.com|behance\.net|dribbble\.com)\/[^\s,;|)]+/i;

type SectionKey =
  | "summary" | "skills" | "experience" | "education" | "projects" | "certifications" | "achievements" | "languages" | "other";

const SECTION_HEADERS: [SectionKey, RegExp][] = [
  ["summary", /^(professional\s+)?(summary|profile|about( me)?|objective|career objective|career summary|professional profile|overview)$/i],
  ["skills", /^((technical|key|core|professional|soft|interpersonal|other|additional)\s+)?(skills|competencies|expertise|skills\s*(&|and)\s*(tools|technologies)|technologies|tech stack|tools)$/i],
  ["experience", /^((professional|work|relevant|employment)\s+)?(experience|history|employment)( history)?$|^career history$/i],
  ["education", /^(education|academic (background|qualifications?)|qualifications?|education\s*(&|and)\s*training)$/i],
  ["projects", /^((key|personal|academic|selected|notable)\s+)?projects$/i],
  ["certifications", /^(certifications?|licen[cs]es?(\s*(&|and)\s*certifications?)?|courses|training|certifications?\s*(&|and)\s*courses)$/i],
  ["achievements", /^(achievements|awards|honou?rs|accomplishments|awards\s*(&|and)\s*achievements)$/i],
  ["languages", /^languages$/i],
  ["other", /^(interests|hobbies|references|declaration|personal details|volunteer(ing)?( experience)?|publications)$/i],
];

const BULLET_RE = /^\s*(?:[•●▪◦‣∙·*–-]|\d+[.)])\s+/;
const DEGREE_RE = /\b(b\.?\s?tech|m\.?\s?tech|b\.?\s?e\b|m\.?\s?e\b|b\.?\s?sc|m\.?\s?sc|bca|mca|mba|bba|b\.?com|m\.?com|ph\.?d|bachelor'?s?|master'?s?|diploma|associate|doctorate|b\.?a\b|m\.?a\b|hsc|ssc|high school|secondary|pgdm|post\s*graduate)/i;
const INSTITUTION_RE = /\b(university|college|institute|school|academy|polytechnic|iit|nit|iiit|iim)\b/i;

function cleanHeader(line: string) {
  return line.replace(/[:：]\s*$/, "").replace(/\s+/g, " ").trim();
}

export function detectSection(line: string): SectionKey | null {
  const l = cleanHeader(line);
  if (l.length === 0 || l.length > 45) return null;
  for (const [key, re] of SECTION_HEADERS) if (re.test(l)) return key;
  return null;
}

export function splitSections(text: string) {
  const lines = text.replace(/\r/g, "").split("\n").map((l) => l.replace(/\t/g, " ").trimEnd());
  const sections: Record<SectionKey | "header", string[]> = {
    header: [], summary: [], skills: [], experience: [], education: [], projects: [], certifications: [], achievements: [], languages: [], other: [],
  };
  let current: SectionKey | "header" = "header";
  for (const raw of lines) {
    const line = raw.trim();
    // "Skills: React, Node" on one line → header + inline content
    const inline = line.match(/^([A-Za-z &]{3,40})[:：]\s*(.+)$/);
    const sec = detectSection(line) ?? (inline ? detectSection(inline[1]) : null);
    if (sec) {
      current = sec;
      if (inline && detectSection(inline[1])) sections[current].push(inline[2]);
      continue;
    }
    sections[current].push(line);
  }
  return sections;
}

function splitList(lines: string[]): string[] {
  return lines
    .flatMap((l) => splitOutsideParens(l.replace(BULLET_RE, "")))
    .map((s) => s.replace(/^[A-Za-z &]{2,30}:\s*/, "").replace(/[.]$/, "").trim())
    .filter((s) => s.length > 0 && s.length <= 40 && !/^(and|etc)$/i.test(s));
}

function nonEmpty(lines: string[]) {
  return lines.map((l) => l.trim()).filter(Boolean);
}

function guessName(headerLines: string[]): string {
  for (const line of headerLines.slice(0, 6)) {
    const l = line.trim();
    if (!l || EMAIL_RE.test(l) || /\d{3}/.test(l) || URL_RE.test(l)) continue;
    const words = l.split(/\s+/);
    if (words.length >= 2 && words.length <= 5 && words.every((w) => /^[A-Za-z][A-Za-z.'-]*$/.test(w))) {
      return words.map((w) => (w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w)).join(" ");
    }
  }
  return "";
}

function guessLocation(headerLines: string[]): string {
  for (const line of headerLines.slice(0, 10)) {
    const explicit = line.match(/(?:location|address|based in)\s*[:\-]\s*(.+)/i);
    if (explicit) return explicit[1].split("|")[0].trim();
    for (const part of line.split(/[|•·]/)) {
      const p = part.trim();
      if (EMAIL_RE.test(p) || PHONE_RE.test(p) || URL_RE.test(p)) continue;
      if (/^[A-Z][A-Za-z .'-]+,\s*[A-Z][A-Za-z .'-]+$/.test(p) && p.length < 50) return p;
    }
  }
  return "";
}

function guessHeadline(headerLines: string[], name: string): string {
  const afterName = headerLines.map((l) => l.trim()).filter(Boolean);
  const idx = afterName.findIndex((l) => name && l.toLowerCase().includes(name.toLowerCase()));
  const candidate = afterName[idx + 1];
  if (candidate && !EMAIL_RE.test(candidate) && !PHONE_RE.test(candidate) && candidate.length < 80 && !URL_RE.test(candidate)) return candidate;
  return "";
}

function parseTitleCompany(line: string): { title: string; company: string; location?: string } {
  const cleaned = line.replace(DATE_RANGE_RE, "").replace(/[|,–—-]\s*$/, "").replace(/\(\s*\)/g, "").trim();
  const at = cleaned.match(/^(.+?)\s+(?:at|@)\s+(.+)$/i);
  if (at) return { title: at[1].trim(), company: at[2].replace(/[|,–—-]\s*$/, "").trim() };
  const parts = cleaned.split(/\s*[|–—]\s*|\s+-\s+|,\s+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 3) return { title: parts[0], company: parts[1], location: parts[2] };
  if (parts.length === 2) return { title: parts[0], company: parts[1] };
  return { title: cleaned, company: "" };
}

export function parseExperience(lines: string[]): WorkExperience[] {
  const out: WorkExperience[] = [];
  const ls = nonEmpty(lines);
  let current: WorkExperience | null = null;
  for (let i = 0; i < ls.length; i++) {
    const line = ls[i];
    const range = line.match(DATE_RANGE_RE);
    if (range && !BULLET_RE.test(line)) {
      // The role header is either on this line or on the previous non-bullet line(s)
      let header = line.replace(DATE_RANGE_RE, "").replace(/[()]/g, "").trim();
      let headerPrev = "";
      if (current && current.bullets.length > 0) {
        const last = current.bullets[current.bullets.length - 1];
        const lastIsHeader = !BULLET_RE.test(ls[i - 1] ?? "") && ls[i - 1] === last;
        if (lastIsHeader) {
          headerPrev = current.bullets.pop()!;
        }
      } else if (!current && i > 0 && !BULLET_RE.test(ls[i - 1])) {
        headerPrev = ls[i - 1];
      }
      if (header.replace(/[|,–—-]/g, "").trim().length < 3) header = "";
      const tc = parseTitleCompany(header || headerPrev);
      let title = tc.title;
      let company = tc.company;
      if (header && headerPrev && !company) {
        // e.g. "Acme Corp" on previous line, "Senior Engineer  Jan 2020 – Present" here
        const prev = parseTitleCompany(headerPrev);
        company = prev.company ? prev.company : prev.title;
        if (prev.company) title = title || prev.title;
      }
      if (current && !current.company && !current.title && current.bullets.length === 0) out.pop();
      current = {
        id: randomUUID(),
        title,
        company,
        location: tc.location,
        start_date: range[1],
        end_date: isPresent(range[2]) ? "Present" : range[2],
        is_current: isPresent(range[2]),
        bullets: [],
      };
      out.push(current);
      continue;
    }
    if (current) {
      const text = line.replace(BULLET_RE, "").trim();
      if (!text) continue;
      // Wrapped continuation lines (no bullet, starts lowercase) are joined to the previous bullet
      if (!BULLET_RE.test(line) && /^[a-z(]/.test(text) && current.bullets.length) {
        current.bullets[current.bullets.length - 1] += " " + text;
      } else {
        current.bullets.push(text);
      }
    }
  }
  return out.filter((e) => e.title || e.company);
}

export function parseEducation(lines: string[]): Education[] {
  const ls = nonEmpty(lines);
  const out: Education[] = [];
  let cur: Education | null = null;
  for (const line of ls) {
    const text = line.replace(BULLET_RE, "").trim();
    const range = text.match(DATE_RANGE_RE);
    const year = text.match(/\b(19|20)\d{2}\b/g);
    const isDegree = DEGREE_RE.test(text);
    const isInst = INSTITUTION_RE.test(text);
    if (isDegree || isInst) {
      const startNew = !cur || (isDegree && cur.degree) || (isInst && cur.institution && !isDegree);
      if (startNew) {
        cur = { id: randomUUID(), institution: "" };
        out.push(cur);
      }
      const stripped = text.replace(DATE_RANGE_RE, "").replace(/\b(19|20)\d{2}\b/g, "").replace(/[()|,–—-]+\s*$/, "").trim();
      const parts = stripped.split(/\s*[|,–—]\s*|\s+-\s+/).filter(Boolean);
      for (const p of parts) {
        if (!cur!.degree && DEGREE_RE.test(p)) {
          const inField = p.match(/^(.*?)\s+(?:in|of)\s+(.+)$/i);
          if (inField && DEGREE_RE.test(inField[1])) {
            cur!.degree = inField[1].trim();
            cur!.field = inField[2].trim();
          } else cur!.degree = p;
        } else if (!cur!.institution && INSTITUTION_RE.test(p)) cur!.institution = p;
      }
      if (!cur!.institution && !isDegree) cur!.institution = stripped;
    }
    if (cur) {
      if (range) {
        cur.start_date = range[1];
        cur.end_date = range[2];
      } else if (year && !cur.end_date) {
        cur.end_date = year[year.length - 1];
        if (year.length > 1) cur.start_date = year[0];
      }
      const grade = text.match(/\b(?:cgpa|gpa|grade|percentage|score)\s*[:\-]?\s*([\d.]+\s*(?:\/\s*[\d.]+)?%?)/i);
      if (grade) cur.grade = grade[1].trim();
    }
  }
  return out.filter((e) => e.institution || e.degree);
}

export function parseProjects(lines: string[]): Project[] {
  const ls = nonEmpty(lines);
  const out: Project[] = [];
  let cur: Project | null = null;
  for (const line of ls) {
    const isBullet = BULLET_RE.test(line);
    const text = line.replace(BULLET_RE, "").trim();
    const techLine = text.match(/^(?:tech(?:nologies|nology| stack)?|tools|stack|built with)\s*[:\-]\s*(.+)$/i);
    if (techLine && cur) {
      cur.technologies = uniqueSkills([...cur.technologies, ...splitList([techLine[1]])]);
      continue;
    }
    if (!isBullet && text.length <= 90 && (!cur || (cur.description && cur.description.length > 0) || /[|–—:]/.test(text))) {
      const [name, ...rest] = text.split(/\s*[|–—:]\s*/);
      cur = { id: randomUUID(), name: name.trim(), description: rest.join(" — ").trim(), technologies: [] };
      out.push(cur);
      continue;
    }
    if (!cur) {
      cur = { id: randomUUID(), name: text.slice(0, 60), description: "", technologies: [] };
      out.push(cur);
      continue;
    }
    cur.description = [cur.description, text].filter(Boolean).join(" ");
  }
  for (const p of out) p.technologies = uniqueSkills([...p.technologies, ...findSkillsInText(`${p.name} ${p.description}`, "technical")]);
  return out.filter((p) => p.name);
}

export function heuristicParseCV(text: string): CandidateProfileData {
  const sections = splitSections(text);
  const header = sections.header;
  const headerText = header.join("\n");
  const full = text;

  const email = (headerText.match(EMAIL_RE) ?? full.match(EMAIL_RE))?.[0] ?? "";
  const linkedin = full.match(LINKEDIN_RE)?.[0] ?? "";
  const phoneLine = header.find((l) => PHONE_RE.test(l.replace(EMAIL_RE, "")) && /\d{6,}/.test(l.replace(/\D/g, "")));
  const phone = phoneLine ? (phoneLine.replace(EMAIL_RE, "").replace(LINKEDIN_RE, "").match(PHONE_RE)?.[0] ?? "").trim() : "";
  const portfolio = (full.match(URL_RE)?.[0] ?? "").replace(LINKEDIN_RE, "");

  const name = guessName(header);
  const experience = parseExperience(sections.experience);
  const education = parseEducation(sections.education);
  const projects = parseProjects(sections.projects);

  const listedSkills = splitList(sections.skills);
  const listedTechnical = listedSkills.filter((s) => skillKind(s) !== "soft");
  const listedSoft = listedSkills.filter((s) => skillKind(s) === "soft");
  // Skills that are literally mentioned in the CV body are also recognised.
  const mentionedTech = findSkillsInText(full, "technical");
  const mentionedSoft = findSkillsInText(full, "soft");

  let summary = nonEmpty(sections.summary).join(" ");
  if (!summary) {
    const para = header.filter((l) => l.length > 80 && !EMAIL_RE.test(l));
    summary = para.join(" ");
  }

  const profile: CandidateProfileData = {
    full_name: name,
    email,
    phone,
    location: guessLocation(header),
    headline: guessHeadline(header, name),
    summary,
    linkedin_url: linkedin,
    portfolio_url: portfolio,
    technical_skills: uniqueSkills([...listedTechnical, ...mentionedTech]).map(canonicalSkill),
    soft_skills: uniqueSkills([...listedSoft, ...mentionedSoft]),
    experience,
    education,
    projects,
    certifications: splitBullets(sections.certifications),
    achievements: splitBullets(sections.achievements),
    languages: splitList(sections.languages),
    years_experience: totalYears(experience.map((e) => ({ start: e.start_date, end: e.end_date }))),
  };
  return profile;
}

function splitBullets(lines: string[]) {
  return nonEmpty(lines).map((l) => l.replace(BULLET_RE, "").trim()).filter((l) => l.length > 2);
}

/** Split a skills line on commas/bullets, but keep "Python (FastAPI, Flask)" together. */
export function splitOutsideParens(line: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "(" || ch === "[") depth++;
    if ((ch === ")" || ch === "]") && depth > 0) depth--;
    const twoSpaces = ch === " " && line[i + 1] === " ";
    const slash = ch === "/" && line[i - 1] === " " && line[i + 1] === " ";
    if (depth === 0 && (/[,;|•●▪]/.test(ch) || twoSpaces || slash)) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out;
}
