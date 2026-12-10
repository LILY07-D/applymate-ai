/**
 * Transparent, deterministic job-match scoring.
 *
 * The score is calculated by this code (not by an LLM) so it is reproducible
 * and every point can be explained. It is ApplyMate's own estimate of fit — it
 * is NOT an employer's ATS score.
 */
import type { CandidateProfileData, JobAnalysis, JobPreferences, MatchBreakdownItem, Recommendation } from "@/lib/types";
import type { GateResult } from "@/lib/types";
import { canonicalSkill, findSkillsInText, normaliseKey, sameSkill, uniqueSkills } from "@/lib/ai/heuristics/skills";
import { runGates, worstVerdict } from "./gates";

export const WEIGHTS = { skills: 0.4, experience: 0.25, education: 0.1, projects: 0.1, preferences: 0.15 } as const;

export interface MatchResult {
  score: number;
  breakdown: MatchBreakdownItem[];
  matched_skills: string[];
  missing_required_skills: string[];
  missing_preferred_skills: string[];
  strengths: string[];
  concerns: string[];
  reasons_to_apply: string[];
  relevant_projects: string[];
  recommendation: Recommendation;
  summary: string;
  gates: GateResult[];
}

/** Skills the candidate can evidence: listed skills + project tech + skills named in experience bullets. */
export function evidencedSkills(p: CandidateProfileData): string[] {
  const fromExperience = findSkillsInText(p.experience.flatMap((e) => [e.title, ...e.bullets]).join("\n"));
  return uniqueSkills([...p.technical_skills, ...p.soft_skills, ...p.projects.flatMap((x) => x.technologies), ...fromExperience]);
}

function has(list: string[], skill: string) {
  return list.some((s) => sameSkill(s, skill));
}

const LEVELS: [number, RegExp][] = [
  [4, /\b(ph\.?d|doctorate)\b/i],
  [3, /\b(master'?s?|m\.?\s?tech|m\.?\s?sc|m\.?\s?e\b|mba|mca|m\.?com|pgdm|post\s*graduate|ms\b)/i],
  [2, /\b(bachelor'?s?|b\.?\s?tech|b\.?\s?sc|b\.?\s?e\b|bca|bba|b\.?com|b\.?a\b|undergraduate|graduate|degree|bs\b)/i],
  [1, /\b(diploma|associate|certificate)\b/i],
];

export function degreeLevel(text: string): number {
  for (const [lvl, re] of LEVELS) if (re.test(text)) return lvl;
  return 0;
}

const STOP = new Set(["and", "the", "of", "for", "with", "a", "an", "in", "to", "at", "senior", "junior", "lead", "sr", "jr", "i", "ii", "iii"]);
function tokens(s: string) {
  return new Set(normaliseKey(s).split(/[^a-z0-9+#.]+/).filter((t) => t.length > 1 && !STOP.has(t)));
}
function overlap(a: Set<string>, b: Set<string>) {
  let n = 0;
  for (const t of a) if (b.has(t)) n++;
  return n;
}

const round = (n: number) => Math.round(Math.max(0, Math.min(100, n)));

export function scoreMatch(profile: CandidateProfileData, job: JobAnalysis & { description?: string }, prefs?: Partial<JobPreferences> | null): MatchResult {
  const candidateSkills = evidencedSkills(profile);
  const required = uniqueSkills(job.required_skills);
  const preferred = uniqueSkills(job.preferred_skills).filter((s) => !has(required, s));

  const matchedReq = required.filter((s) => has(candidateSkills, s));
  const matchedPref = preferred.filter((s) => has(candidateSkills, s));
  const missingReq = required.filter((s) => !has(candidateSkills, s));
  const missingPref = preferred.filter((s) => !has(candidateSkills, s));

  /* ---- Skills ---- */
  let skillsScore: number;
  let skillsExpl: string;
  if (required.length + preferred.length === 0) {
    skillsScore = 60;
    skillsExpl = "The job lists no recognisable skills, so skills were scored neutrally (60).";
  } else {
    const reqCov = required.length ? matchedReq.length / required.length : 1;
    const prefCov = preferred.length ? matchedPref.length / preferred.length : reqCov;
    skillsScore = round(100 * (0.8 * reqCov + 0.2 * prefCov));
    skillsExpl = `You match ${matchedReq.length} of ${required.length} required skills` + (preferred.length ? ` and ${matchedPref.length} of ${preferred.length} preferred skills.` : ".");
  }

  /* ---- Experience ---- */
  const years = profile.years_experience ?? 0;
  const min = job.min_years_experience ?? null;
  const max = job.max_years_experience ?? null;
  let yearsScore: number;
  let yearsExpl: string;
  if (min == null) {
    yearsScore = years > 0 ? 75 : 55;
    yearsExpl = `No minimum experience stated; you have about ${years} years.`;
  } else if (years >= min) {
    yearsScore = max != null && years > max + 3 ? 80 : 100;
    yearsExpl = `Requires ${min}${max ? `–${max}` : "+"} years; you have about ${years}.`;
  } else if (years >= min - 1) {
    yearsScore = 75;
    yearsExpl = `Requires ${min}+ years; you have about ${years} — slightly below.`;
  } else {
    yearsScore = round((100 * years) / Math.max(min, 1) - 10);
    yearsExpl = `Requires ${min}+ years; you have about ${years}.`;
  }
  const jobTitleTokens = tokens(job.title);
  const careerTokens = tokens([profile.headline, ...profile.experience.map((e) => e.title)].join(" "));
  const titleOverlap = jobTitleTokens.size ? overlap(jobTitleTokens, careerTokens) / jobTitleTokens.size : 0.5;
  const titleScore = round(titleOverlap * 100);
  const experienceScore = round(0.75 * yearsScore + 0.25 * titleScore);
  const experienceExpl = `${yearsExpl} Role-title similarity to your past roles: ${titleScore}%.`;

  /* ---- Education ---- */
  const eduReqText = job.education_requirements.join(" ");
  const reqLevel = degreeLevel(eduReqText);
  const candLevel = Math.max(0, ...profile.education.map((e) => degreeLevel(`${e.degree ?? ""} ${e.field ?? ""}`)));
  let educationScore: number;
  let educationExpl: string;
  if (!reqLevel) {
    educationScore = profile.education.length ? 85 : 70;
    educationExpl = "No specific degree requirement detected.";
  } else if (candLevel >= reqLevel) {
    educationScore = 100;
    educationExpl = "Your highest qualification meets the stated degree level.";
  } else if (candLevel === 0) {
    educationScore = 50;
    educationExpl = "A degree is requested but none could be matched in your profile — check your Education section.";
  } else {
    educationScore = 45;
    educationExpl = "Your highest qualification appears below the requested level.";
  }
  if (reqLevel && profile.education.some((e) => e.field && overlap(tokens(e.field), tokens(eduReqText)) > 0)) {
    educationScore = round(educationScore + 5);
    educationExpl += " Your field of study is mentioned.";
  }

  /* ---- Projects ---- */
  const jobSkills = [...required, ...preferred];
  const jobTokens = tokens([job.title, ...job.responsibilities].join(" "));
  const relevantProjects = profile.projects
    .map((p) => {
      const techHits = p.technologies.filter((t) => has(jobSkills, t)).length;
      const textHits = findSkillsInText(`${p.name} ${p.description ?? ""}`).filter((t) => has(jobSkills, t)).length;
      const topical = overlap(tokens(`${p.name} ${p.description ?? ""}`), jobTokens);
      return { name: p.name, weight: techHits * 2 + textHits + Math.min(topical, 3) };
    })
    .filter((p) => p.weight >= 2)
    .sort((a, b) => b.weight - a.weight);
  const projectsScore = profile.projects.length === 0 ? 40 : round(40 + relevantProjects.reduce((s, p) => s + Math.min(p.weight, 6) * 5, 0));
  const projectsExpl = profile.projects.length === 0
    ? "No projects in your profile; experience bullets are used instead."
    : `${relevantProjects.length} of your ${profile.projects.length} projects use skills or topics from this job.`;

  /* ---- Preferences ---- */
  const prefNotes: string[] = [];
  let prefScore = 70;
  let prefsApplied = false;
  if (prefs) {
    let points = 0;
    let possible = 0;
    if (prefs.work_modes?.length && job.work_mode !== "unknown") {
      possible += 30;
      if (prefs.work_modes.includes(job.work_mode)) points += 30;
      else prefNotes.push(`Work mode is ${job.work_mode}, which is not in your preferences.`);
    }
    if (prefs.preferred_locations?.length && job.location) {
      possible += 25;
      const ok = job.work_mode === "remote" || prefs.preferred_locations.some((l) => normaliseKey(job.location).includes(normaliseKey(l)) || normaliseKey(l).includes(normaliseKey(job.location)));
      if (ok) points += 25;
      else prefNotes.push(`Location "${job.location}" is outside your preferred locations.`);
    }
    if (prefs.salary_min && job.salary_max) {
      possible += 25;
      if (job.salary_max >= prefs.salary_min) points += 25;
      else prefNotes.push(`Advertised salary (max ${job.salary_max.toLocaleString()}) is below your minimum.`);
    }
    if (prefs.preferred_titles?.length) {
      possible += 20;
      if (prefs.preferred_titles.some((t) => overlap(tokens(t), jobTitleTokens) > 0)) points += 20;
      else prefNotes.push("Job title doesn't match your preferred titles.");
    }
    const excluded = (prefs.excluded_keywords ?? []).filter((k) => k && normaliseKey(`${job.title} ${job.description ?? ""}`).includes(normaliseKey(k)));
    if (excluded.length) prefNotes.push(`Contains excluded keyword(s): ${excluded.join(", ")}.`);
    prefScore = possible ? round((points / possible) * 100) : 70;
    if (excluded.length) prefScore = round(prefScore - 30);
    if (!possible && !excluded.length) prefNotes.length = 0;
    prefsApplied = possible > 0 || excluded.length > 0;
  }
  const prefExpl = !prefsApplied
    ? "No applicable preferences set yet, so this is scored neutrally (70). Add them in Settings."
    : prefNotes.length ? prefNotes.join(" ") : "Matches the job-search preferences you set.";

  const breakdown: MatchBreakdownItem[] = [
    { key: "skills", label: "Skills compatibility", score: skillsScore, weight: WEIGHTS.skills, explanation: skillsExpl },
    { key: "experience", label: "Experience compatibility", score: experienceScore, weight: WEIGHTS.experience, explanation: experienceExpl },
    { key: "education", label: "Education compatibility", score: educationScore, weight: WEIGHTS.education, explanation: educationExpl },
    { key: "projects", label: "Relevant project experience", score: projectsScore, weight: WEIGHTS.projects, explanation: projectsExpl },
    { key: "preferences", label: "Your preferences", score: prefScore, weight: WEIGHTS.preferences, explanation: prefExpl },
  ];
  let score = round(breakdown.reduce((s, b) => s + b.score * b.weight, 0));
  // Missing most required skills caps the score: it can't be a strong match.
  if (required.length >= 3 && missingReq.length / required.length > 0.5) score = Math.min(score, 54);

  /* ---- Narrative (deterministic) ---- */
  const strengths: string[] = [];
  if (matchedReq.length) strengths.push(`Matches required skills: ${matchedReq.slice(0, 8).join(", ")}.`);
  if (matchedPref.length) strengths.push(`Also brings preferred skills: ${matchedPref.slice(0, 6).join(", ")}.`);
  if (min != null && years >= min) strengths.push(`Meets the experience requirement (${years} yrs vs ${min}+).`);
  if (titleScore >= 50) strengths.push("Past role titles closely match this position.");
  if (relevantProjects.length) strengths.push(`Relevant projects: ${relevantProjects.slice(0, 3).map((p) => p.name).join(", ")}.`);
  if (educationScore >= 100) strengths.push("Education meets the stated requirement.");

  const concerns: string[] = [];
  if (missingReq.length) concerns.push(`Missing required skills: ${missingReq.join(", ")}.`);
  if (min != null && years < min) concerns.push(`Below the requested experience (${years} yrs vs ${min}+).`);
  if (max != null && years > max + 3) concerns.push("You may be considered over-qualified for the stated range.");
  if (educationScore < 60) concerns.push(educationExpl);
  concerns.push(...prefNotes);

  const reasons: string[] = [];
  if (skillsScore >= 70) reasons.push("Strong overlap between your skills and the core requirements.");
  if (matchedReq.length && missingReq.length && missingReq.length <= 2) reasons.push("Only a small number of requirements are missing — worth applying and addressing them in your cover letter.");
  if (relevantProjects.length) reasons.push("You have project work you can point to as evidence.");
  if (titleScore >= 50) reasons.push("It is a natural next step from your current role.");
  if (prefs && prefScore >= 80) reasons.push("It fits the location, work-mode and salary preferences you set.");

  let recommendation: Recommendation = score >= 75 ? "strong_apply" : score >= 60 ? "apply" : score >= 40 ? "consider" : "skip";
  if (recommendation === "strong_apply" && missingReq.length > 2) recommendation = "apply";

  /* ---- Gates: eligibility and language can rule a job out whatever the score ---- */
  const gates = runGates({ description: job.description ?? "", location: job.location, work_mode: job.work_mode }, profile, prefs);
  const gateVerdict = worstVerdict(gates);
  for (const g of gates.filter((x) => x.verdict !== "pass").reverse()) concerns.unshift(`${g.title}: ${g.detail}`);
  if (gateVerdict === "fail") recommendation = "skip";

  const recText = { strong_apply: "Strong match — apply", apply: "Good match — worth applying", consider: "Partial match — consider carefully", skip: "Weak match — probably skip" }[recommendation];
  const summary = `${gateVerdict === "fail" ? "Hard stop: this job fails a work-eligibility or language check (see below), so it's marked Skip. " : ""}${recText}. Score ${score}/100 from skills (${skillsScore}), experience (${experienceScore}), education (${educationScore}), projects (${projectsScore}) and preferences (${prefScore}).`;

  return {
    score,
    breakdown,
    matched_skills: uniqueSkills([...matchedReq, ...matchedPref]),
    missing_required_skills: missingReq,
    missing_preferred_skills: missingPref,
    strengths,
    concerns,
    reasons_to_apply: reasons,
    relevant_projects: relevantProjects.map((p) => p.name),
    recommendation,
    summary,
    gates,
  };
}

export { canonicalSkill };
