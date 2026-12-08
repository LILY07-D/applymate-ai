/**
 * Resume tailoring: an offline (rule-based) tailor and a factual-accuracy guard
 * that every AI-generated CV passes through before it is saved.
 *
 * Rule: the tailored CV may re-order, select and re-phrase — it may never add
 * a skill, employer, title, date, qualification, number or achievement that is
 * not in the candidate's profile.
 */
import type { CandidateProfileData, JobAnalysis, TailoredResumeContent } from "@/lib/types";
import { findSkillsInText, normaliseKey, sameSkill, uniqueSkills } from "@/lib/ai/heuristics/skills";
import { evidencedSkills } from "@/lib/matching/score";

const STOP = new Set(["and", "the", "of", "for", "with", "a", "an", "in", "to", "on", "by", "using", "our", "we", "you", "will", "is", "are"]);
function words(s: string) {
  return new Set(normaliseKey(s).split(/[^a-z0-9+#.]+/).filter((w) => w.length > 2 && !STOP.has(w)));
}

function relevance(text: string, jobSkills: string[], jobWords: Set<string>) {
  const skillHits = findSkillsInText(text).filter((s) => jobSkills.some((j) => sameSkill(j, s))).length;
  let wordHits = 0;
  for (const w of words(text)) if (jobWords.has(w)) wordHits++;
  return skillHits * 3 + Math.min(wordHits, 5);
}

export function baseContent(p: CandidateProfileData): TailoredResumeContent {
  return {
    full_name: p.full_name,
    headline: p.headline,
    contact: { email: p.email, phone: p.phone, location: p.location, linkedin_url: p.linkedin_url, portfolio_url: p.portfolio_url },
    summary: p.summary,
    skills: uniqueSkills([...p.technical_skills, ...p.soft_skills]),
    experience: p.experience.map((e) => ({ company: e.company, title: e.title, location: e.location, start_date: e.start_date, end_date: e.end_date, bullets: [...e.bullets] })),
    projects: p.projects.map((x) => ({ name: x.name, description: x.description, technologies: [...x.technologies] })),
    education: p.education.map((e) => ({ institution: e.institution, degree: e.degree, field: e.field, start_date: e.start_date, end_date: e.end_date, grade: e.grade })),
    certifications: [...p.certifications],
    achievements: [...p.achievements],
  };
}

export function heuristicTailor(p: CandidateProfileData, job: JobAnalysis): { content: TailoredResumeContent; notes: string[] } {
  const jobSkills = uniqueSkills([...job.required_skills, ...job.preferred_skills]);
  const jobWords = words([job.title, ...job.responsibilities, ...job.required_skills].join(" "));
  const content = baseContent(p);
  const notes: string[] = [];

  // Skills: job-relevant skills the candidate HAS go first (in job order); nothing is added.
  const own = uniqueSkills(p.technical_skills);
  const evidence = evidencedSkills(p);
  const relevantOwn = jobSkills.filter((s) => evidence.some((e) => sameSkill(e, s)));
  const rest = own.filter((s) => !relevantOwn.some((r) => sameSkill(r, s)));
  const soft = uniqueSkills(p.soft_skills).slice(0, 5);
  content.skills = uniqueSkills([...relevantOwn, ...rest, ...soft]);
  if (relevantOwn.length) notes.push(`Moved ${relevantOwn.length} job-relevant skills to the top: ${relevantOwn.slice(0, 6).join(", ")}.`);

  // Experience: keep roles in chronological order, put the most relevant bullets first.
  let reordered = 0;
  content.experience = content.experience.map((e) => {
    const ranked = e.bullets.map((b, i) => ({ b, i, r: relevance(b, jobSkills, jobWords) })).sort((a, b) => b.r - a.r || a.i - b.i);
    if (ranked.some((x, idx) => x.i !== idx)) reordered++;
    return { ...e, bullets: ranked.map((x) => x.b) };
  });
  if (reordered) notes.push(`Re-ordered bullet points in ${reordered} role(s) so the most relevant achievements appear first.`);

  // Projects: most relevant first, keep at most 4.
  const projects = content.projects
    .map((x, i) => ({ x, i, r: relevance(`${x.name} ${x.description ?? ""} ${x.technologies.join(" ")}`, jobSkills, jobWords) }))
    .sort((a, b) => b.r - a.r || a.i - b.i);
  content.projects = projects.slice(0, 4).map((x) => x.x);
  if (projects.length > 4) notes.push(`Kept the ${4} most relevant projects (of ${projects.length}).`);
  else if (projects.length > 1) notes.push("Ordered projects by relevance to this job.");

  // Summary: reuse the candidate's own summary; if absent, compose one only from profile facts.
  if (!p.summary.trim()) {
    const years = p.years_experience ? `${Math.floor(p.years_experience)}+ years of experience` : "hands-on experience";
    const top = (relevantOwn.length ? relevantOwn : own).slice(0, 4);
    content.summary = `${p.headline || (p.experience[0]?.title ?? "Professional")} with ${years}${top.length ? `, skilled in ${top.join(", ")}` : ""}.`;
    notes.push("Composed a short summary from your profile (you had none).");
  }
  if (job.title && !content.headline) content.headline = p.experience[0]?.title ?? "";
  return { content, notes };
}

const NUM_RE = /\d+(?:[.,]\d+)?\s*(?:%|x|k|m|\+)?/gi;
function numbers(s: string) {
  return new Set((s.match(NUM_RE) ?? []).map((n) => n.replace(/\s+/g, "").toLowerCase()));
}

/**
 * Validate AI output against the profile. Unsupported content is reverted to
 * the original wording; every intervention is reported in `warnings`.
 */
export function guardTailoredContent(p: CandidateProfileData, draft: TailoredResumeContent): { content: TailoredResumeContent; warnings: string[] } {
  const warnings: string[] = [];
  const base = baseContent(p);
  const evidence = evidencedSkills(p);
  const allProfileText = JSON.stringify(p);
  const profileNumbers = numbers(allProfileText);
  const isEvidenced = (s: string) => evidence.some((e) => sameSkill(e, s));

  // Identity, contact, education, certifications are never rewritten by AI.
  const content: TailoredResumeContent = {
    ...draft,
    full_name: base.full_name,
    contact: base.contact,
    education: base.education,
    certifications: (draft.certifications ?? []).filter((c) => base.certifications.includes(c)),
  };
  if ((draft.certifications ?? []).length !== content.certifications.length) warnings.push("Removed certification(s) not present in your profile.");
  if (content.certifications.length === 0) content.certifications = base.certifications;

  content.achievements = (draft.achievements ?? []).filter((a) => {
    const ok = base.achievements.some((b) => normaliseKey(b) === normaliseKey(a)) || [...numbers(a)].every((n) => profileNumbers.has(n));
    if (!ok) warnings.push(`Removed achievement with unsupported figures: "${a.slice(0, 80)}"`);
    return ok;
  });

  // Skills
  const removedSkills = (draft.skills ?? []).filter((s) => !isEvidenced(s));
  if (removedSkills.length) warnings.push(`Removed skills not supported by your profile: ${removedSkills.join(", ")}.`);
  content.skills = uniqueSkills((draft.skills ?? []).filter(isEvidenced));
  if (content.skills.length === 0) content.skills = base.skills;

  // Summary
  const summarySkills = findSkillsInText(draft.summary ?? "").filter((s) => !isEvidenced(s));
  const summaryNums = [...numbers(draft.summary ?? "")].filter((n) => !profileNumbers.has(n) && !/^\d\+?$/.test(n) || (/^(\d+)\+?$/.test(n) && Number(n.replace("+", "")) > Math.ceil(p.years_experience ?? 0) && /year/i.test(draft.summary ?? "")));
  if (summarySkills.length || summaryNums.length) {
    warnings.push(`Summary mentioned unsupported ${summarySkills.length ? `skills (${summarySkills.join(", ")})` : "figures"}; reverted to your original summary.`);
    content.summary = base.summary || draft.summary.replace(new RegExp(summarySkills.join("|") || "$^", "gi"), "").trim();
  }

  // Experience: each role must exist in the profile; dates/company/title are taken from the profile.
  content.experience = [];
  for (const role of draft.experience ?? []) {
    const orig = p.experience.find((e) => normaliseKey(e.company) === normaliseKey(role.company) && (normaliseKey(e.title) === normaliseKey(role.title) || !role.title))
      ?? p.experience.find((e) => normaliseKey(e.company) === normaliseKey(role.company));
    if (!orig) {
      warnings.push(`Removed a role not found in your profile: ${role.title} at ${role.company}.`);
      continue;
    }
    const origNums = numbers(orig.bullets.join(" ") + " " + allProfileText);
    const bullets = role.bullets.map((b, i) => {
      const badSkills = findSkillsInText(b).filter((s) => !isEvidenced(s));
      const badNums = [...numbers(b)].filter((n) => !origNums.has(n));
      if (badSkills.length || badNums.length) {
        warnings.push(`Reverted a bullet at ${orig.company} that added ${badSkills.length ? `unsupported skills (${badSkills.join(", ")})` : `unsupported figures (${badNums.join(", ")})`}.`);
        return orig.bullets[i] ?? null;
      }
      return b;
    }).filter((b): b is string => !!b && b.trim().length > 0);
    content.experience.push({ company: orig.company, title: orig.title, location: orig.location, start_date: orig.start_date, end_date: orig.end_date, bullets: bullets.length ? bullets : orig.bullets });
  }
  // Never silently drop a role from the employment history.
  for (const e of p.experience) {
    if (!content.experience.some((c) => normaliseKey(c.company) === normaliseKey(e.company) && normaliseKey(c.title) === normaliseKey(e.title))) {
      content.experience.push({ company: e.company, title: e.title, location: e.location, start_date: e.start_date, end_date: e.end_date, bullets: e.bullets });
    }
  }
  const order = (c: { company: string; title: string }) => p.experience.findIndex((e) => normaliseKey(e.company) === normaliseKey(c.company) && normaliseKey(e.title) === normaliseKey(c.title));
  content.experience.sort((a, b) => order(a) - order(b));

  // Projects must exist in the profile; technologies limited to the project's own list + evidenced skills.
  content.projects = (draft.projects ?? []).flatMap((pr) => {
    const orig = p.projects.find((x) => normaliseKey(x.name) === normaliseKey(pr.name));
    if (!orig) {
      warnings.push(`Removed a project not in your profile: ${pr.name}.`);
      return [];
    }
    const tech = pr.technologies.filter((t) => orig.technologies.some((o) => sameSkill(o, t)) || isEvidenced(t));
    const descSkills = findSkillsInText(pr.description ?? "").filter((s) => !isEvidenced(s));
    return [{ name: orig.name, technologies: tech.length ? tech : orig.technologies, description: descSkills.length ? orig.description : pr.description }];
  });

  return { content, warnings };
}
