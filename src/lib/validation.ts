import { z } from "zod";

const str = (max = 300) => z.string().trim().max(max).default("");
const list = (max = 200, itemMax = 120) => z.array(z.string().trim().max(itemMax)).max(max).default([]);

export const ProfileInput = z.object({
  full_name: str(120), email: z.union([z.email(), z.literal("")]).default(""), phone: str(40), location: str(120), headline: str(160),
  summary: str(3000), linkedin_url: str(300), portfolio_url: str(300),
  technical_skills: list(), soft_skills: list(), certifications: list(100, 300), achievements: list(100, 500), languages: list(30, 60),
  years_experience: z.coerce.number().min(0).max(60).default(0),
  experience: z.array(z.object({
    id: z.string().max(60).default(""), company: str(160), title: str(160), location: str(120), start_date: str(30), end_date: str(30),
    is_current: z.boolean().default(false), bullets: list(40, 1000),
  })).max(40).default([]),
  education: z.array(z.object({
    id: z.string().max(60).default(""), institution: str(200), degree: str(160), field: str(160), start_date: str(30), end_date: str(30), grade: str(40),
  })).max(20).default([]),
  projects: z.array(z.object({
    id: z.string().max(60).default(""), name: str(160), description: str(2000), technologies: list(40), url: str(300),
  })).max(40).default([]),
});

export const PreferencesInput = z.object({
  preferred_titles: list(30), preferred_locations: list(30), work_modes: z.array(z.enum(["remote", "hybrid", "onsite"])).default([]),
  min_experience_years: z.coerce.number().min(0).max(60).nullable().default(null),
  salary_min: z.coerce.number().min(0).nullable().default(null), salary_currency: z.string().max(5).default("INR"),
  preferred_industries: list(30), priority_skills: list(50), excluded_keywords: list(50),
  strong_match_threshold: z.coerce.number().min(40).max(95).default(75),
  share_contact_details_with_ai: z.boolean().default(false),
  greenhouse_boards: z.array(z.string().trim().regex(/^[a-z0-9-]{1,60}$/i, "Board tokens may contain letters, digits and dashes")).max(30).default([]),
  lever_companies: z.array(z.string().trim().regex(/^[a-z0-9-]{1,60}$/i, "Company handles may contain letters, digits and dashes")).max(30).default([]),
  citizen_countries: list(20, 60), work_permit_countries: list(20, 60),
  follow_up_days: z.coerce.number().int().min(3).max(60).default(10),
});

export const JobInput = z.object({
  description: z.string().trim().min(50, "Paste the full job description (at least 50 characters).").max(60000),
  title: str(200), company: str(200), location: str(200), application_url: z.union([z.url(), z.literal("")]).default(""),
});
