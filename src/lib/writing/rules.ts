/**
 * Writing-style and "echo trap" rules for CVs, cover letters, screening answers
 * and follow-up messages.
 *
 * The rules are adapted from the ai-job-search project
 * (https://github.com/ai-job-search-dev/ai-job-search, files
 * 03-writing-style.md and 10-echo-traps.md), MIT License,
 * Copyright (c) 2026 Mads Lorentzen. See THIRD_PARTY_NOTICES.md.
 *
 * This module has no server-only imports so the same checker runs in the
 * browser (live "Writing check" while you edit) and on the server.
 */

/** Rules appended to every Claude prompt that writes text the employer will read. */
export const WRITING_RULES = `Writing rules (follow all of them):
1. No em-dashes. Use commas, full stops or restructure the sentence.
2. No cliches or filler: never write "I am writing to express", "I am passionate about", "I believe I would be a great fit", "leverage my skills", "hit the ground running", "drive results", "synergy", "team player", "fast-paced", "dynamic", "results-driven", "self-starter", "proven track record", "think outside the box".
3. No buzzword without a concrete example or fact from the candidate's data behind it. Demonstrate, don't state.
4. No apologetic or overly humble wording ("I think I could contribute", "I hope", "although I lack"). Write "I bring X, shown by Y".
5. Reframe emphasis, never substance. Apply the interview backtrack test: the candidate must be able to explain every sentence in an interview without saying "what I actually meant was". Never describe adjacent work in the posting's exact terminology as if it were the same work.
6. Echo traps: reuse the posting's hard keywords exactly (tools, methods, certifications, the job title, named skills), because applicant-tracking systems match them literally. Never copy the posting's sentences, slogans or informal phrases back. A recruiter who recognises their own wording reads the application as generated from the posting. Describe the candidate's work in the candidate's own words.
7. No unverifiable claims about the company. Only mention company facts that appear in the job description; otherwise keep company references general.
8. Warm but direct, first person, active voice. Confident without arrogance.`;

export type WritingIssueKind = "em_dash" | "cliche" | "humble" | "echo";

export interface WritingIssue {
  kind: WritingIssueKind;
  message: string;
  excerpt?: string;
}

const CLICHES = [
  "i am writing to express",
  "i am writing to apply",
  "passionate about",
  "great fit",
  "perfect fit",
  "leverage my",
  "hit the ground running",
  "drive results",
  "synergy",
  "synergies",
  "team player",
  "fast-paced",
  "fast paced environment",
  "dynamic environment",
  "results-driven",
  "results driven",
  "self-starter",
  "go-getter",
  "proven track record",
  "think outside the box",
  "wear many hats",
];

const HUMBLE = [
  /\bi think i (?:could|can|would|might)\b/i,
  /\bi hope (?:to|that|you)\b/i,
  /\bi feel (?:that )?i (?:could|can|would|might)\b/i,
  /\balthough i (?:lack|don't have|do not have)\b/i,
  /\bi'm not sure\b/i,
];

const ECHO_RUN = 7; // this many consecutive words copied from the posting counts as an echo

function wordsOf(text: string) {
  return text.toLowerCase().replace(/[’']/g, "'").match(/[a-z0-9+#'.]+/g)?.map((w) => w.replace(/\.+$/, "")).filter(Boolean) ?? [];
}

/** Find runs of ECHO_RUN+ words copied verbatim from the job posting. */
export function findEchoes(text: string, posting: string, max = 5): string[] {
  const jd = wordsOf(posting);
  if (jd.length < ECHO_RUN) return [];
  const shingles = new Set<string>();
  for (let i = 0; i + ECHO_RUN <= jd.length; i++) shingles.add(jd.slice(i, i + ECHO_RUN).join(" "));
  const tw = wordsOf(text);
  const out: string[] = [];
  let i = 0;
  while (i + ECHO_RUN <= tw.length && out.length < max) {
    if (shingles.has(tw.slice(i, i + ECHO_RUN).join(" "))) {
      let end = i + ECHO_RUN;
      while (end < tw.length && shingles.has(tw.slice(end - ECHO_RUN + 1, end + 1).join(" "))) end++;
      out.push(tw.slice(i, end).join(" "));
      i = end;
    } else i++;
  }
  return out;
}

/**
 * Deterministic writing check. Flags what the rules above forbid so the user
 * (and the offline engine, which cannot rewrite prose) can see it.
 */
export function checkWriting(text: string, posting = ""): WritingIssue[] {
  if (!text.trim()) return [];
  const issues: WritingIssue[] = [];
  const dashes = (text.match(/—|\s--\s/g) ?? []).length;
  if (dashes) issues.push({ kind: "em_dash", message: `Uses ${dashes} em-dash${dashes === 1 ? "" : "es"}. Recruiters increasingly read them as a sign of AI-written text; use a comma or full stop.` });
  const lower = text.toLowerCase();
  const found = CLICHES.filter((c) => lower.includes(c));
  // Report an overlapping pair ("fast-paced" / "fast paced environment") once.
  for (const c of found.filter((c, _i, all) => !all.some((o) => o !== c && o.includes(c)))) {
    issues.push({ kind: "cliche", message: `Cliche: "${c}". Replace it with a specific example from your experience.`, excerpt: c });
  }
  for (const re of HUMBLE) {
    const m = text.match(re);
    if (m) issues.push({ kind: "humble", message: `Hedging: "${m[0]}". State what you bring and the evidence for it.`, excerpt: m[0] });
  }
  if (posting) {
    for (const e of findEchoes(text, posting)) {
      issues.push({ kind: "echo", message: `Copies the job posting word for word: "${e}". Keep the keywords, but describe it in your own words.`, excerpt: e });
    }
  }
  return issues;
}

/** All employer-facing prose in a tailored CV, for the writing check. */
export function resumeProse(c: { summary: string; experience: { bullets: string[] }[]; projects: { description?: string }[] }) {
  return [c.summary, ...c.experience.flatMap((e) => e.bullets), ...c.projects.map((p) => p.description ?? "")].filter(Boolean).join("\n");
}
