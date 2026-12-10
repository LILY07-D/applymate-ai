/**
 * Core domain types for ApplyMate AI.
 * Every record carries `user_id` so the same model works for a single local
 * user today and multi-user SaaS (Supabase RLS) later.
 */

export type ID = string;

export interface BaseRecord {
  id: ID;
  user_id: ID;
  created_at: string;
  updated_at: string;
  /** true for sample records created by "Load demo data" — always labelled in the UI. */
  is_demo?: boolean;
}

/* ---------------- Candidate profile ---------------- */

export interface WorkExperience {
  id: ID;
  company: string;
  title: string;
  location?: string;
  start_date?: string; // free text as written on the CV, e.g. "Jan 2021"
  end_date?: string; // "Present" allowed
  is_current?: boolean;
  bullets: string[];
}

export interface Education {
  id: ID;
  institution: string;
  degree?: string;
  field?: string;
  start_date?: string;
  end_date?: string;
  grade?: string;
}

export interface Project {
  id: ID;
  name: string;
  description?: string;
  technologies: string[];
  url?: string;
}

export interface CandidateProfileData {
  full_name: string;
  email: string;
  phone: string;
  location: string;
  headline: string;
  summary: string;
  linkedin_url?: string;
  portfolio_url?: string;
  technical_skills: string[];
  soft_skills: string[];
  experience: WorkExperience[];
  education: Education[];
  projects: Project[];
  certifications: string[];
  achievements: string[];
  languages?: string[];
  /** total professional experience in years, derived from experience dates (editable). */
  years_experience?: number;
}

export interface CandidateProfile extends BaseRecord, CandidateProfileData {
  source_resume_id?: ID | null;
  extraction_method?: "ai" | "heuristic" | "manual";
}

/* ---------------- CV files ---------------- */

export interface MasterResume extends BaseRecord {
  file_name: string;
  mime_type: string;
  size_bytes: number;
  storage_path: string;
  extracted_text: string;
  is_active: boolean;
}

/* ---------------- Jobs ---------------- */

export type WorkMode = "remote" | "hybrid" | "onsite" | "unknown";

export interface JobAnalysis {
  company: string;
  title: string;
  location: string;
  work_mode: WorkMode;
  employment_type?: string;
  min_years_experience?: number | null;
  max_years_experience?: number | null;
  required_skills: string[];
  preferred_skills: string[];
  responsibilities: string[];
  education_requirements: string[];
  salary?: string | null;
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string | null;
  application_url?: string | null;
  seniority?: string | null;
  industry?: string | null;
  company_summary?: string | null;
}

export type JobSource = "manual" | "url" | "greenhouse" | "lever" | "remotive" | "arbeitnow" | "adzuna" | "jooble" | "demo";

export interface Job extends BaseRecord, JobAnalysis {
  source: JobSource;
  source_url?: string | null;
  external_id?: string | null;
  description: string;
  posted_at?: string | null;
  dedupe_key: string;
  analysis_method?: "ai" | "heuristic";
  /** application questions published by an official API (e.g. Greenhouse), if any */
  form_questions?: FormQuestion[];
  saved?: boolean;
}

/* ---------------- Matching ---------------- */

export interface MatchBreakdownItem {
  key: "skills" | "experience" | "education" | "projects" | "preferences";
  label: string;
  score: number; // 0-100 for this dimension
  weight: number; // weight in total (sums to 1)
  explanation: string;
}

export type Recommendation = "strong_apply" | "apply" | "consider" | "skip";

export type GateVerdict = "pass" | "flag" | "fail";

/** A pre-score check (work eligibility, language) that can rule a job out regardless of score. */
export interface GateResult {
  key: "eligibility" | "language";
  title: string;
  verdict: GateVerdict;
  detail: string;
  /** sentences quoted verbatim from the posting */
  quotes: string[];
}

export interface JobMatch extends BaseRecord {
  job_id: ID;
  profile_id: ID;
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
  narrative_method: "ai" | "heuristic";
  /** eligibility and language gates; missing on matches calculated before gates existed */
  gates?: GateResult[];
}

/* ---------------- Tailored documents ---------------- */

export interface TailoredResumeContent {
  full_name: string;
  headline: string;
  contact: { email: string; phone: string; location: string; linkedin_url?: string; portfolio_url?: string };
  summary: string;
  skills: string[];
  experience: { company: string; title: string; location?: string; start_date?: string; end_date?: string; bullets: string[] }[];
  projects: { name: string; description?: string; technologies: string[] }[];
  education: { institution: string; degree?: string; field?: string; start_date?: string; end_date?: string; grade?: string }[];
  certifications: string[];
  achievements: string[];
}

export interface TailoredResume extends BaseRecord {
  job_id: ID;
  profile_id: ID;
  version: number;
  label: string;
  content: TailoredResumeContent;
  change_notes: string[];
  /** items removed by the factual-accuracy guard (e.g. a skill not in the profile) */
  guard_warnings: string[];
  method: "ai" | "heuristic";
  /** what the second-pass AI reviewer asked to change before the final version */
  review_notes?: string[];
}

export interface CoverLetter extends BaseRecord {
  job_id: ID;
  profile_id: ID;
  version: number;
  tone: "professional" | "warm" | "concise";
  body: string;
  method: "ai" | "template";
  /** what the second-pass AI reviewer asked to change before the final version */
  review_notes?: string[];
}

/* ---------------- Applications ---------------- */

export const APPLICATION_STATUSES = [
  "saved",
  "matched",
  "ready_to_apply",
  "applied",
  "interview",
  "rejected",
  "selected",
  "withdrawn",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  saved: "Saved",
  matched: "Matched",
  ready_to_apply: "Ready to apply",
  applied: "Applied",
  interview: "Interview",
  rejected: "Rejected",
  selected: "Selected",
  withdrawn: "Withdrawn",
};

export type ReviewState = "draft" | "approved";

export interface FormQuestion {
  id: string;
  label: string;
  type: "text" | "textarea" | "select" | "file" | "boolean" | "multi_select";
  required: boolean;
  options?: string[];
}

export interface ApplicationAnswer extends BaseRecord {
  application_id: ID;
  question: string;
  answer: string;
  field_key?: string;
  source: "profile" | "ai" | "user" | "template";
  needs_review: boolean;
}

export interface Application extends BaseRecord {
  job_id: ID;
  status: ApplicationStatus;
  review_state: ReviewState;
  approved_at?: string | null;
  applied_at?: string | null;
  submission_confirmation?: string | null;
  tailored_resume_id?: ID | null;
  cover_letter_id?: ID | null;
  application_url?: string | null;
  notes: string;
  interview_at?: string | null;
  status_history: { status: ApplicationStatus; at: string; note?: string }[];
  /** when to nudge you to follow up; null when no reminder is pending */
  follow_up_due_at?: string | null;
  /** drafted follow-ups and thank-you notes. ApplyMate never sends them. */
  follow_ups?: FollowUp[];
}

export interface FollowUp {
  id: string;
  kind: "follow_up" | "thank_you";
  body: string;
  method: "ai" | "template";
  created_at: string;
  /** set when you confirm you sent it yourself */
  sent_at: string | null;
}

/* ---------------- Settings / notifications / activity ---------------- */

export interface JobPreferences extends BaseRecord {
  preferred_titles: string[];
  preferred_locations: string[];
  work_modes: WorkMode[];
  min_experience_years?: number | null;
  salary_min?: number | null;
  salary_currency: string;
  preferred_industries: string[];
  priority_skills: string[];
  excluded_keywords: string[];
  strong_match_threshold: number;
  share_contact_details_with_ai: boolean;
  greenhouse_boards: string[];
  lever_companies: string[];
  /** countries where you are a citizen or permanent resident */
  citizen_countries: string[];
  /** countries where you already hold a work permit (no sponsorship needed) */
  work_permit_countries: string[];
  /** days without a reply before ApplyMate suggests a follow-up */
  follow_up_days: number;
}

export interface Notification extends BaseRecord {
  kind: "match" | "application" | "system" | "interview";
  title: string;
  body: string;
  link?: string;
  read: boolean;
}

export interface InterviewPrep extends BaseRecord {
  job_id: ID;
  application_id?: ID | null;
  questions: { category: string; question: string; guidance: string }[];
  talking_points: string[];
  questions_to_ask: string[];
  method: "ai" | "heuristic";
}

export interface Activity extends BaseRecord {
  kind: string;
  message: string;
  link?: string;
}
