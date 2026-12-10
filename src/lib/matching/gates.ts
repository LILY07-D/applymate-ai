/**
 * Pre-score gates: checks that can rule a job out no matter how well the
 * skills match.
 *
 *  - Eligibility gate: citizenship / permanent-residency / security-clearance
 *    requirements and "no visa sponsorship" statements, compared with the
 *    work authorisation you set in Settings.
 *  - Language gate: languages the role itself requires, compared with the
 *    languages on your profile.
 *
 * The approach (hard FAIL vs FLAG-and-let-the-human-decide, "silence is not
 * permission", quote the posting back) is adapted from the ai-job-search
 * project's 04-job-evaluation.md (MIT License, Copyright (c) 2026 Mads
 * Lorentzen). See THIRD_PARTY_NOTICES.md.
 *
 * Deterministic on purpose: the result is reproducible and every verdict
 * quotes the sentence it is based on.
 */
import type { GateResult, GateVerdict } from "@/lib/types";

export interface GateInput {
  description: string;
  location: string;
  work_mode?: string;
}
export interface GateCandidate {
  languages?: string[];
}
export interface GatePrefs {
  citizen_countries?: string[];
  work_permit_countries?: string[];
}

/* ---------------- Countries ---------------- */

const COUNTRIES: Record<string, string[]> = {
  India: ["india", "bengaluru", "bangalore", "mumbai", "delhi", "new delhi", "hyderabad", "pune", "chennai", "gurgaon", "gurugram", "noida", "kolkata", "ahmedabad", "kochi", "jaipur", "chandigarh", "coimbatore", "indore", "thiruvananthapuram", "trivandrum"],
  "United States": ["united states", "usa", "u.s.", "u.s.a.", "us", "new york", "san francisco", "seattle", "austin", "boston", "chicago", "los angeles", "denver", "atlanta"],
  "United Kingdom": ["united kingdom", "uk", "u.k.", "england", "scotland", "wales", "britain", "great britain", "london", "manchester", "edinburgh", "birmingham", "bristol", "cambridge", "oxford"],
  Canada: ["canada", "toronto", "vancouver", "montreal", "ottawa", "calgary"],
  Australia: ["australia", "sydney", "melbourne", "brisbane", "perth", "canberra"],
  "New Zealand": ["new zealand", "auckland", "wellington"],
  Germany: ["germany", "deutschland", "berlin", "munich", "münchen", "hamburg", "frankfurt", "cologne", "stuttgart"],
  Netherlands: ["netherlands", "holland", "amsterdam", "rotterdam", "utrecht", "eindhoven", "the hague"],
  Ireland: ["ireland", "dublin", "cork"],
  France: ["france", "paris", "lyon"],
  Spain: ["spain", "madrid", "barcelona"],
  Portugal: ["portugal", "lisbon", "porto"],
  Italy: ["italy", "milan", "rome"],
  Switzerland: ["switzerland", "zurich", "zürich", "geneva", "basel"],
  Denmark: ["denmark", "copenhagen", "aarhus"],
  Sweden: ["sweden", "stockholm", "gothenburg"],
  Norway: ["norway", "oslo"],
  Finland: ["finland", "helsinki"],
  Poland: ["poland", "warsaw", "krakow", "kraków"],
  Singapore: ["singapore"],
  "United Arab Emirates": ["united arab emirates", "uae", "dubai", "abu dhabi", "sharjah"],
  "Saudi Arabia": ["saudi arabia", "riyadh", "jeddah"],
  Qatar: ["qatar", "doha"],
  Japan: ["japan", "tokyo", "osaka"],
  Malaysia: ["malaysia", "kuala lumpur"],
  "Hong Kong": ["hong kong"],
};

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Canonical country name for free text ("Bengaluru, India" → "India"), or null. */
export function countryOf(text: string): string | null {
  const t = ` ${text.toLowerCase()} `;
  for (const [country, aliases] of Object.entries(COUNTRIES)) {
    for (const a of aliases) {
      // "us"/"uk" must be standalone words and upper-case in the original to avoid matching the pronoun "us".
      if (a === "us") {
        if (/\bUS\b/.test(text)) return country;
        continue;
      }
      if (new RegExp(`(^|[^a-z])${escapeRe(a)}($|[^a-z])`).test(t)) return country;
    }
  }
  return null;
}

function sameCountry(a: string, b: string) {
  const ca = countryOf(a) ?? a.trim().toLowerCase();
  const cb = countryOf(b) ?? b.trim().toLowerCase();
  return ca.toLowerCase() === cb.toLowerCase();
}

/* ---------------- Helpers ---------------- */

function sentences(text: string) {
  return text.replace(/\r/g, "").split(/(?<=[.!?])\s+|\n+/).map((s) => s.replace(/^[\s\-*•·]+/, "").trim()).filter(Boolean);
}

function quote(s: string) {
  return s.length > 240 ? `${s.slice(0, 237)}...` : s;
}

const RANK: Record<GateVerdict, number> = { pass: 0, flag: 1, fail: 2 };
export function worstVerdict(gates: GateResult[]): GateVerdict {
  return gates.reduce<GateVerdict>((w, g) => (RANK[g.verdict] > RANK[w] ? g.verdict : w), "pass");
}

/* ---------------- Eligibility gate ---------------- */

const CITIZENSHIP = [
  /\bmust be an? (?:[A-Z][\w.]* )*citizens?\b/i,
  /\b(?:citizens?|nationals?)\s+only\b/i,
  /\bonly (?:open to )?(?:[A-Z][\w.]* )*(?:citizens|nationals|permanent residents)\b/i,
  /\b(?:citizenship|permanent residen(?:cy|t status)|PR status)\s+(?:is\s+)?(?:required|mandatory|essential|a must)\b/i,
  /\brequires? (?:[A-Z][\w.]* )*(?:citizenship|permanent residency)\b/i,
  /\bmust (?:hold|have) (?:[A-Z][\w.]* )*(?:citizenship|permanent residency|a green card)\b/i,
  /\b(?:citizens? or permanent residents?|green card holders?)\b/i,
];
const CLEARANCE = [/\bsecurity clearance\b/i, /\b(?:SC|DV|NV1|NV2|baseline|secret|top secret)\s+clearance\b/i, /\bTS\/SCI\b/, /\bclearance (?:is )?required\b/i];
const NO_SPONSOR = [
  /\b(?:unable|not able|cannot|can't|can not|won't|will not|do not|don't|does not|doesn't|are not able) (?:to )?(?:provide |offer |support )?(?:visa |work permit |immigration )?sponsor/i,
  /\bwithout (?:the need for |requiring |needing )?(?:current or future )?(?:visa |employer )?sponsorship\b/i,
  /\bno (?:visa |work permit )?sponsorship\b/i,
  /\bsponsorship (?:is )?not (?:available|provided|offered|possible)\b/i,
  /\bmust (?:already )?(?:have|hold) (?:the )?(?:right|authori[sz]ation|legal right) to work\b/i,
  /\b(?:legally )?authori[sz]ed to work in [^.]{2,40} without\b/i,
];
const SPONSOR_OK = [
  /\b(?:visa|work permit) sponsorship (?:is )?(?:available|provided|offered|possible)\b/i,
  /\bwe (?:will |can |do |are able to |offer to )?sponsor\b/i,
  /\bsponsorship (?:is )?available\b/i,
  /\binternational (?:applicants|candidates) (?:are )?(?:welcome|encouraged)\b/i,
  /\b(?:relocation|visa) (?:and|&) (?:visa|relocation) (?:support|assistance)\b/i,
];

function findAll(sents: string[], patterns: RegExp[]) {
  return sents.filter((s) => patterns.some((re) => re.test(s)));
}

type AuthStatus = "citizen" | "permit" | "needs_sponsorship" | "unknown";

export function eligibilityGate(job: GateInput, prefs: GatePrefs | null | undefined): GateResult {
  const sents = sentences(job.description);
  const citizenship = findAll(sents, CITIZENSHIP);
  const clearance = findAll(sents, CLEARANCE);
  const noSponsor = findAll(sents, NO_SPONSOR);
  const sponsorOk = findAll(sents, SPONSOR_OK);

  // The country the requirement applies to: the job location, or a country named in the requirement itself.
  const country = countryOf(job.location) ?? [...citizenship, ...noSponsor].map(countryOf).find(Boolean) ?? null;
  const citizenOf = prefs?.citizen_countries ?? [];
  const permitFor = prefs?.work_permit_countries ?? [];
  const configured = citizenOf.length + permitFor.length > 0;
  const status: AuthStatus = !configured || !country
    ? "unknown"
    : citizenOf.some((c) => sameCountry(c, country)) ? "citizen"
    : permitFor.some((c) => sameCountry(c, country)) ? "permit"
    : "needs_sponsorship";

  const setupHint = configured ? "" : " Add the countries where you can work in Settings → Work authorisation so ApplyMate can check this for you.";
  const where = country ? ` in ${country}` : "";
  const base = { key: "eligibility" as const, title: "Work eligibility" };

  if (citizenship.length || clearance.length) {
    const quotes = [...citizenship, ...clearance].slice(0, 3).map(quote);
    const what = citizenship.length && clearance.length ? "citizenship or residency and a security clearance" : citizenship.length ? "citizenship or permanent residency" : "a security clearance";
    if (status === "citizen") return { ...base, verdict: "pass", detail: `The posting requires ${what}${where}. Your Settings say you are a citizen or permanent resident there.${clearance.length ? " Check that you can get the named clearance." : ""}`, quotes };
    if (status === "unknown") return { ...base, verdict: "flag", detail: `The posting requires ${what}${where || ""}. Check this before you spend time on the application.${setupHint}`, quotes };
    return { ...base, verdict: "fail", detail: `Hard stop: the posting requires ${what}${where}, and your Settings don't list you as a citizen or permanent resident there. If you know something the profile doesn't, you can still go ahead.`, quotes };
  }
  if (noSponsor.length) {
    const quotes = noSponsor.slice(0, 3).map(quote);
    if (status === "citizen" || status === "permit") return { ...base, verdict: "pass", detail: `The posting won't sponsor a visa, but your Settings say you can already work${where}.`, quotes };
    if (status === "unknown") return { ...base, verdict: "flag", detail: `The posting says it won't sponsor a visa${where}. Only apply if you can already work there.${setupHint}`, quotes };
    return { ...base, verdict: "fail", detail: `Hard stop: the posting won't sponsor a visa, and your Settings don't list a right to work${where}.`, quotes };
  }
  if (sponsorOk.length) {
    return { ...base, verdict: "pass", detail: "The posting says it sponsors visas or welcomes international applicants. Worth mentioning that you noticed.", quotes: sponsorOk.slice(0, 2).map(quote) };
  }
  if (status === "needs_sponsorship") {
    return { ...base, verdict: "flag", detail: `You'd need a visa to work${where}, and the posting says nothing about sponsorship. Silence is not permission: check the employer's careers page before you apply.`, quotes: [] };
  }
  return { ...base, verdict: "pass", detail: "No citizenship, clearance or visa-sponsorship limits found in the posting.", quotes: [] };
}

/* ---------------- Language gate ---------------- */

const LANGUAGES: Record<string, string[]> = {
  English: ["english"], Hindi: ["hindi"], Tamil: ["tamil"], Telugu: ["telugu"], Kannada: ["kannada"], Malayalam: ["malayalam"],
  Marathi: ["marathi"], Bengali: ["bengali", "bangla"], Gujarati: ["gujarati"], Punjabi: ["punjabi"], Urdu: ["urdu"], Odia: ["odia", "oriya"],
  Arabic: ["arabic"], French: ["french"], German: ["german"], Spanish: ["spanish"], Portuguese: ["portuguese"], Italian: ["italian"],
  Dutch: ["dutch"], Danish: ["danish"], Swedish: ["swedish"], Norwegian: ["norwegian"], Finnish: ["finnish"], Polish: ["polish"],
  Russian: ["russian"], Ukrainian: ["ukrainian"], Turkish: ["turkish"], Greek: ["greek"], Czech: ["czech"], Hungarian: ["hungarian"],
  Romanian: ["romanian"], Japanese: ["japanese"], Korean: ["korean"], Mandarin: ["mandarin"], Chinese: ["chinese"], Cantonese: ["cantonese"],
  Vietnamese: ["vietnamese"], Thai: ["thai"], Indonesian: ["indonesian", "bahasa"], Malay: ["malay"], Hebrew: ["hebrew"], Persian: ["persian", "farsi"], Tagalog: ["tagalog", "filipino"],
};
const CHINESE = new Set(["Chinese", "Mandarin"]);

const HIGH_BAR = /\b(fluent|fluency|native|mother tongue|business[- ]level|business fluent|C1|C2|excellent|advanced|full professional|professional working)\b/i;
const OPTIONAL = /\b(nice to have|a plus|is a plus|an advantage|advantageous|bonus|preferred|desirable|beneficial|would be great|helpful|optional)\b/i;
const LOW_LEVEL = /\b(A1|A2|B1|B2|basic|beginner|elementary|intermediate|conversational|limited|learning)\b/i;

function langPatterns(alias: string) {
  const L = escapeRe(alias);
  return [
    new RegExp(`\\b(fluent|fluency|native|proficien\\w*|business[- ]level|working|professional|conversational|excellent|strong|good|advanced|full)\\s+(?:\\w+\\s+){0,3}?(?:in\\s+)?${L}\\b`, "i"),
    new RegExp(`\\b${L}\\s+(?:language\\s+)?(skills|proficiency|fluency|is (?:required|mandatory|essential|a must)|required|mandatory|speaker|speaking|\\(?[ABC][12]\\)?|at (?:a )?[ABC][12]|level)\\b`, "i"),
    new RegExp(`\\b(speak|read|write|communicate|fluent)\\w*\\s+(?:\\w+\\s+){0,4}?(?:in\\s+)?${L}\\b`, "i"),
    new RegExp(`\\b${L}[- ]speaking\\b`, "i"),
    new RegExp(`\\b(command|knowledge) of (?:the )?${L}\\b`, "i"),
  ];
}

export interface LanguageRequirement {
  language: string;
  high_bar: boolean;
  quote: string;
}

/** Languages the role requires as a job condition (not just the language the ad is written in). */
export function requiredLanguages(description: string): LanguageRequirement[] {
  const out: LanguageRequirement[] = [];
  for (const s of sentences(description)) {
    if (OPTIONAL.test(s)) continue;
    for (const [lang, aliases] of Object.entries(LANGUAGES)) {
      if (out.some((r) => r.language === lang)) continue;
      if (aliases.some((a) => langPatterns(a).some((re) => re.test(s)))) {
        out.push({ language: lang, high_bar: HIGH_BAR.test(s), quote: quote(s) });
      }
    }
  }
  return out;
}

function declared(languages: string[], lang: string) {
  const aliases = LANGUAGES[lang] ?? [lang.toLowerCase()];
  return languages.find((l) => {
    const low = l.toLowerCase();
    if (aliases.some((a) => new RegExp(`\\b${escapeRe(a)}\\b`).test(low))) return true;
    return CHINESE.has(lang) && /\b(chinese|mandarin)\b/.test(low);
  });
}

export function languageGate(job: GateInput, candidate: GateCandidate): GateResult {
  const reqs = requiredLanguages(job.description);
  const base = { key: "language" as const, title: "Language requirements" };
  if (!reqs.length) return { ...base, verdict: "pass", detail: "No language requirement found beyond the language the posting is written in.", quotes: [] };
  const mine = (candidate.languages ?? []).filter((l) => l.trim());
  const fails: string[] = [];
  const flags: string[] = [];
  const passes: string[] = [];
  for (const r of reqs) {
    const d = declared(mine, r.language);
    if (!d) {
      if (!mine.length || r.language === "English") flags.push(`${r.language} is required, but it isn't on your profile.${mine.length ? "" : " Add the languages you speak on My Profile."}`);
      else fails.push(`${r.language} is required, and it isn't one of the languages on your profile (${mine.join(", ")}).`);
    } else if (r.high_bar && LOW_LEVEL.test(d)) {
      flags.push(`The posting asks for a high level of ${r.language}; your profile says "${d}". Bars like "fluent" vary a lot, so this is your call.`);
    } else passes.push(r.language);
  }
  const quotes = reqs.map((r) => r.quote).filter((q, i, a) => a.indexOf(q) === i).slice(0, 3);
  if (fails.length) return { ...base, verdict: "fail", detail: `Hard stop: ${[...fails, ...flags].join(" ")}`, quotes };
  if (flags.length) return { ...base, verdict: "flag", detail: flags.join(" "), quotes };
  return { ...base, verdict: "pass", detail: `You list every required language (${passes.join(", ")}).`, quotes };
}

export function runGates(job: GateInput, candidate: GateCandidate, prefs: GatePrefs | null | undefined): GateResult[] {
  return [eligibilityGate(job, prefs), languageGate(job, candidate)];
}
