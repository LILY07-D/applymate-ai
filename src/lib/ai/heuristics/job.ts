/**
 * Offline job-description analyser. Recognises sections ("Requirements",
 * "Nice to have", "Responsibilities"…) and known skills, years of experience,
 * salary and work mode. Used without an API key or as a fallback.
 */
import type { JobAnalysis, WorkMode } from "@/lib/types";
import { findSkillsInText, uniqueSkills } from "./skills";

const BULLET_RE = /^\s*(?:[•●▪◦‣∙·*–-]|\d+[.)])\s+/;

type JobSection = "requirements" | "preferred" | "responsibilities" | "education" | "about" | "benefits" | "other";

const HEADERS: [JobSection, RegExp][] = [
  ["preferred", /(nice to have|preferred|bonus|good to have|plus|desirable|preferred qualifications|additional skills)/i],
  ["requirements", /(requirements|qualifications|what you('| wi)ll need|what we('| a)re looking for|must have|skills( required)?|who you are|you have|your profile|required|what you bring|ideal candidate)/i],
  ["responsibilities", /(responsibilities|what you('| wi)ll do|the role|role description|duties|day to day|your impact|key tasks|job description|in this role)/i],
  ["education", /^(education|educational qualifications?)/i],
  ["about", /(about (us|the company|the team)|who we are|company overview)/i],
  ["benefits", /(benefits|perks|what we offer|compensation|why join)/i],
];

function detectHeader(line: string): JobSection | null {
  const l = line.replace(/[:：]\s*$/, "").trim();
  if (!l || l.length > 60 || BULLET_RE.test(line)) return null;
  if (/[.!?]$/.test(l) && l.split(" ").length > 6) return null;
  for (const [k, re] of HEADERS) if (re.test(l)) return k;
  return null;
}

export function detectWorkMode(text: string): WorkMode {
  const t = text.toLowerCase();
  if (/\bhybrid\b/.test(t)) return "hybrid";
  if (/\b(fully remote|100% remote|remote[- ]first|remote position|work from home|wfh|remote\b)/.test(t) && !/\bno remote\b|not remote/.test(t)) return "remote";
  if (/\b(on-?site|in[- ]office|office[- ]based|work from office|wfo)\b/.test(t)) return "onsite";
  return "unknown";
}

export function parseYears(text: string): { min: number | null; max: number | null } {
  const range = text.match(/(\d{1,2})\s*(?:\+)?\s*(?:-|–|to)\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)/i);
  if (range) return { min: Number(range[1]), max: Number(range[2]) };
  const min = text.match(/(?:minimum|min\.?|at least)?\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)(?:'s)?\s*(?:of)?\s*(?:\w+\s){0,4}?(?:experience|exp)/i);
  if (min) return { min: Number(min[1]), max: null };
  return { min: null, max: null };
}

export function parseSalary(text: string): Pick<JobAnalysis, "salary" | "salary_min" | "salary_max" | "salary_currency"> {
  const lpa = text.match(/(?:₹|inr|rs\.?)?\s*(\d{1,3}(?:\.\d)?)\s*(?:-|–|to)\s*(\d{1,3}(?:\.\d)?)\s*(lpa|lakhs?(?: per annum)?)/i);
  if (lpa) {
    return { salary: lpa[0].trim(), salary_min: Number(lpa[1]) * 100000, salary_max: Number(lpa[2]) * 100000, salary_currency: "INR" };
  }
  const m = text.match(/([$€£₹])\s?(\d{1,3}(?:[,.]\d{3})*(?:\.\d+)?)\s*(k)?\s*(?:-|–|to)\s*[$€£₹]?\s?(\d{1,3}(?:[,.]\d{3})*(?:\.\d+)?)\s*(k)?/i);
  if (m) {
    const cur = { $: "USD", "€": "EUR", "£": "GBP", "₹": "INR" }[m[1]] ?? null;
    const n = (v: string, k?: string) => Number(v.replace(/[,]/g, "")) * (k ? 1000 : 1);
    return { salary: m[0].trim(), salary_min: n(m[2], m[3]), salary_max: n(m[4], m[5] ?? m[3]), salary_currency: cur };
  }
  return { salary: null, salary_min: null, salary_max: null, salary_currency: null };
}

function firstMatch(text: string, re: RegExp) {
  return text.match(re)?.[1]?.trim() ?? "";
}

export function heuristicAnalyseJob(description: string, hints: Partial<JobAnalysis> = {}): JobAnalysis {
  const lines = description.replace(/\r/g, "").split("\n");
  const buckets: Record<JobSection, string[]> = { requirements: [], preferred: [], responsibilities: [], education: [], about: [], benefits: [], other: [] };
  let cur: JobSection = "other";
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const h = detectHeader(line);
    if (h) {
      cur = h;
      continue;
    }
    buckets[cur].push(line.replace(BULLET_RE, "").trim());
  }

  const reqText = buckets.requirements.join("\n");
  const prefText = buckets.preferred.join("\n");
  let required = findSkillsInText(reqText, "technical");
  const preferred = findSkillsInText(prefText, "technical").filter((s) => !required.includes(s));
  if (required.length === 0) {
    // No explicit requirements section: anything mentioned outside "nice to have" counts as required.
    required = findSkillsInText([buckets.other, buckets.responsibilities].flat().join("\n"), "technical").filter((s) => !preferred.includes(s));
  }

  const years = parseYears(reqText || description);
  const titleLine = firstMatch(description, /(?:job title|position|role)\s*[:\-]\s*(.+)/i) || lines.map((l) => l.trim()).find((l) => l.length > 3 && l.length < 80) || "";
  const company = firstMatch(description, /(?:company|employer|organisation|organization)\s*[:\-]\s*(.+)/i) || firstMatch(description, /\babout\s+([A-Z][\w&.\- ]{1,40})\b/);
  const location = firstMatch(description, /(?:location|based in|office)\s*[:\-]\s*(.+)/i);
  const eduLines = [...buckets.education, ...buckets.requirements.filter((l) => /\b(degree|bachelor|master|b\.?tech|b\.?e\b|graduate|phd|diploma|mba)\b/i.test(l))];
  const applyUrl = description.match(/https?:\/\/[^\s)]+(?:apply|careers|jobs)[^\s)]*/i)?.[0] ?? null;

  return {
    company: hints.company || company.replace(/[.,]$/, ""),
    title: hints.title || titleLine.replace(/^(job title|position|role)\s*[:\-]\s*/i, ""),
    location: hints.location || location,
    work_mode: hints.work_mode && hints.work_mode !== "unknown" ? hints.work_mode : detectWorkMode(description),
    employment_type: firstMatch(description, /\b(full[- ]time|part[- ]time|contract|internship|freelance|temporary)\b/i) || undefined,
    min_years_experience: years.min,
    max_years_experience: years.max,
    required_skills: uniqueSkills(required),
    preferred_skills: uniqueSkills(preferred),
    responsibilities: buckets.responsibilities.slice(0, 15),
    education_requirements: [...new Set(eduLines)].slice(0, 5),
    ...parseSalary(description),
    application_url: hints.application_url ?? applyUrl,
    seniority: firstMatch(description, /\b(intern|junior|mid[- ]level|senior|lead|principal|staff|head|director|manager)\b/i) || null,
    industry: null,
    company_summary: buckets.about.join(" ").slice(0, 600) || null,
  };
}
