import "server-only";
import type { UserStore } from "@/lib/data";
import type { CollectionName } from "@/lib/data/types";
import { createJob } from "./jobs";
import { getProfile, normaliseProfile } from "./profile";
import { setStatus, prepareApplication } from "./applications";
import { logActivity } from "./activity";
import { randomUUID } from "node:crypto";

/**
 * Sample records so a new user can explore the product. Every record is flagged
 * `is_demo: true`, shown with a "Demo" badge, and removed by "Clear demo data".
 */

export const DEMO_JOBS = [
  {
    hints: { company: "Northwind Labs", title: "Senior Full-Stack Engineer", location: "Bengaluru, India", work_mode: "hybrid" as const },
    description: `Senior Full-Stack Engineer — Northwind Labs (Demo posting)
Location: Bengaluru, India (Hybrid, 3 days in office)

About us
Northwind Labs builds workflow software for logistics companies.

What you'll do
- Build and ship features across our React / Next.js frontend and Node.js services
- Design REST APIs and PostgreSQL data models
- Improve performance, testing and CI/CD pipelines
- Mentor junior engineers and review code

Requirements
- 4+ years of professional software engineering experience
- Strong TypeScript, React and Node.js
- Experience with PostgreSQL and REST APIs
- Familiarity with Docker and AWS
- Bachelor's degree in Computer Science or related field

Nice to have
- Next.js, GraphQL, Kubernetes
- Experience with Playwright or Cypress

Compensation: ₹28 - 40 LPA`,
  },
  {
    hints: { company: "Brightpath Health", title: "Frontend Developer", location: "Remote (India)", work_mode: "remote" as const },
    description: `Frontend Developer — Brightpath Health (Demo posting)
Location: Remote (India)

Responsibilities
- Build accessible, responsive UI with React and Tailwind CSS
- Collaborate with designers in Figma
- Write unit tests with Jest

Requirements
- 2+ years building production React applications
- JavaScript, TypeScript, HTML, CSS
- Experience consuming REST APIs

Preferred
- Next.js, Storybook, accessibility (WCAG) experience`,
  },
  {
    hints: { company: "Quanta Analytics", title: "Machine Learning Engineer", location: "Pune, India", work_mode: "onsite" as const },
    description: `Machine Learning Engineer — Quanta Analytics (Demo posting)
Location: Pune, India (On-site)

What you'll do
- Train and deploy machine learning models for demand forecasting
- Build data pipelines with Spark and Airflow

Requirements
- 5+ years of experience in machine learning
- Python, PyTorch or TensorFlow, scikit-learn
- Spark, Airflow, SQL
- Master's degree in Computer Science, Statistics or related field

Nice to have
- Kubernetes, MLOps, AWS SageMaker`,
  },
];

const DEMO_PROFILE = {
  full_name: "Alex Demo",
  email: "alex.demo@example.com",
  phone: "+91 90000 00000",
  location: "Bengaluru, India",
  headline: "Full-Stack Software Engineer",
  summary: "Full-stack engineer with 5 years of experience building web applications with TypeScript, React and Node.js. (This is a demo profile.)",
  linkedin_url: "",
  portfolio_url: "",
  technical_skills: ["TypeScript", "JavaScript", "React", "Next.js", "Node.js", "PostgreSQL", "REST APIs", "Docker", "AWS", "Jest", "Git", "Tailwind CSS"],
  soft_skills: ["Mentoring", "Communication", "Problem Solving"],
  experience: [
    { id: randomUUID(), company: "Acme Software", title: "Software Engineer II", location: "Bengaluru", start_date: "Jan 2022", end_date: "Present", is_current: true, bullets: [
      "Built a Next.js customer portal used by 40,000 monthly users",
      "Designed REST APIs in Node.js backed by PostgreSQL",
      "Reduced CI build times by 35% by containerising the test suite with Docker",
      "Mentored 3 junior engineers through code reviews and pairing",
    ] },
    { id: randomUUID(), company: "Pixel Works", title: "Frontend Developer", location: "Pune", start_date: "Jun 2019", end_date: "Dec 2021", is_current: false, bullets: [
      "Developed React components and a shared design system with Tailwind CSS",
      "Wrote unit tests with Jest, raising coverage from 40% to 75%",
    ] },
  ],
  education: [{ id: randomUUID(), institution: "Pune Institute of Technology", degree: "B.Tech", field: "Computer Science", start_date: "2015", end_date: "2019", grade: "8.1 CGPA" }],
  projects: [
    { id: randomUUID(), name: "ShipTrack", description: "Real-time shipment tracker built with React, Node.js and PostgreSQL.", technologies: ["React", "Node.js", "PostgreSQL"] },
    { id: randomUUID(), name: "Budget Buddy", description: "Personal finance app with Next.js and AWS Lambda.", technologies: ["Next.js", "AWS Lambda"] },
  ],
  certifications: ["AWS Certified Cloud Practitioner"],
  achievements: ["Won internal hackathon 2023"],
  languages: ["English", "Hindi"],
};

export async function loadDemoData(store: UserStore) {
  const existing = await getProfile(store);
  if (!existing) {
    await store.collection("candidate_profiles").insert({ ...normaliseProfile(DEMO_PROFILE), extraction_method: "manual", is_demo: true });
  }
  const created: string[] = [];
  for (const d of DEMO_JOBS) {
    const { job, duplicateOf } = await createJob(store, { description: d.description, hints: d.hints, source: "demo", is_demo: true });
    if (!duplicateOf) created.push(job.id);
  }
  // Generate documents so demo applications look like real ones (offline engine or AI).
  const { generateTailoredResume, generateCoverLetter } = await import("./documents");
  for (const id of created.slice(0, 2)) {
    await generateTailoredResume(store, id);
    await generateCoverLetter(store, id, "professional");
  }
  if (created[0]) {
    const { application } = await prepareApplication(store, created[0]);
    await setStatus(store, application.id, "matched", "Demo data");
  }
  if (created[1]) {
    const { application } = await prepareApplication(store, created[1]);
    await store.collection("applications").update(application.id, { review_state: "approved", approved_at: new Date().toISOString() });
    await setStatus(store, application.id, "applied", "Demo data");
  }
  await logActivity(store, "demo", "Loaded demo data (clearly marked “Demo”)");
  return { createdProfile: !existing, jobs: created.length };
}

const ORDER: CollectionName[] = ["application_answers", "applications", "interview_preps", "cover_letters", "tailored_resumes", "job_matches", "jobs", "notifications", "candidate_profiles"];

export async function clearDemoData(store: UserStore) {
  // application_answers inherit the demo flag from their application
  for (const name of ORDER) await store.collection(name).removeWhere({ is_demo: true });
  await store.collection("activities").removeWhere({ kind: "demo" });
}

export async function hasDemoData(store: UserStore) {
  return (await store.collection("jobs").findOne({ is_demo: true })) !== null || (await store.collection("candidate_profiles").findOne({ is_demo: true })) !== null;
}
