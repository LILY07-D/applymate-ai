import "server-only";
import type { UserStore } from "@/lib/data";
import type { JobPreferences } from "@/lib/types";

export const DEFAULT_PREFERENCES: Omit<JobPreferences, "id" | "user_id" | "created_at" | "updated_at"> = {
  preferred_titles: [],
  preferred_locations: [],
  work_modes: [],
  min_experience_years: null,
  salary_min: null,
  salary_currency: "INR",
  preferred_industries: [],
  priority_skills: [],
  excluded_keywords: [],
  strong_match_threshold: 75,
  share_contact_details_with_ai: false,
  greenhouse_boards: [],
  lever_companies: [],
  citizen_countries: [],
  work_permit_countries: [],
  follow_up_days: 10,
};

export async function getPreferences(store: UserStore): Promise<JobPreferences> {
  const existing = (await store.collection("job_preferences").list({ limit: 1 }))[0];
  if (existing) return { ...DEFAULT_PREFERENCES, ...existing };
  return store.collection("job_preferences").insert({ ...DEFAULT_PREFERENCES });
}

export async function savePreferences(store: UserStore, patch: Partial<JobPreferences>) {
  const current = await getPreferences(store);
  return store.collection("job_preferences").update(current.id, patch);
}
