import type { CandidateProfile, JobPreferences } from "@/lib/types";

/** Sensible default search terms from the user's preferences, falling back to their CV. */
export function defaultSearchTerms(prefs: Pick<JobPreferences, "preferred_titles" | "preferred_locations"> | null, profile: Pick<CandidateProfile, "headline" | "location" | "experience"> | null) {
  const title = prefs?.preferred_titles?.[0] || profile?.experience?.[0]?.title || firstPhrase(profile?.headline) || "";
  const location = prefs?.preferred_locations?.[0] || cityOf(profile?.location) || "";
  return { keywords: title.trim().slice(0, 80), location: location.trim().slice(0, 80) };
}

function firstPhrase(s?: string) {
  return (s ?? "").split(/[|,·•–—-]/)[0]?.trim() ?? "";
}

function cityOf(s?: string) {
  return (s ?? "").split(",")[0]?.trim() ?? "";
}

const slug = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * Links that open the same search on big job sites in the user's own browser. These are
 * ordinary search pages a person visits; ApplyMate does not fetch or scrape them.
 */
export function externalSearchLinks(keywords: string, location: string) {
  const kw = keywords.trim();
  const loc = location.trim();
  if (!kw) return [];
  const q = encodeURIComponent;
  return [
    { label: "Google Jobs", url: `https://www.google.com/search?q=${q(`${kw} jobs${loc ? ` in ${loc}` : ""}`)}&ibp=htl;jobs` },
    { label: "LinkedIn", url: `https://www.linkedin.com/jobs/search/?keywords=${q(kw)}${loc ? `&location=${q(loc)}` : ""}` },
    { label: "Naukri", url: `https://www.naukri.com/${slug(kw)}-jobs${loc ? `-in-${slug(loc)}` : ""}` },
    { label: "Indeed", url: `https://in.indeed.com/jobs?q=${q(kw)}${loc ? `&l=${q(loc)}` : ""}` },
  ];
}
