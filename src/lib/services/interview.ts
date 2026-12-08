import "server-only";
import type { UserStore } from "@/lib/data";
import type { CandidateProfileData, InterviewPrep, Job, JobMatch } from "@/lib/types";
import { aiInterviewPrep, profileForAI } from "@/lib/ai/claude";
import { withFallback } from "@/lib/ai/run";
import { findSkillsInText, sameSkill } from "@/lib/ai/heuristics/skills";
import { getProfile } from "./profile";
import { getMatch } from "./jobs";
import { logActivity } from "./activity";

export function heuristicPrep(p: CandidateProfileData, job: Job, match: JobMatch | null): Omit<InterviewPrep, "id" | "user_id" | "created_at" | "updated_at" | "job_id" | "method"> {
  const matched = match?.matched_skills ?? [];
  const missing = match?.missing_required_skills ?? [];
  const bulletFor = (skill: string) => p.experience.flatMap((e) => e.bullets.map((b) => ({ b, e }))).find(({ b }) => findSkillsInText(b).some((s) => sameSkill(s, skill)));
  const questions: InterviewPrep["questions"] = [];
  for (const s of matched.slice(0, 5)) {
    const ev = bulletFor(s);
    questions.push({ category: "Technical", question: `Tell us about a project where you used ${s}. What decisions did you make and why?`, guidance: ev ? `Use your work at ${ev.e.company}: “${ev.b}”. Explain the situation, your actions and the result (STAR).` : `Pick a concrete example from your experience or projects that used ${s}.` });
  }
  for (const r of job.responsibilities.slice(0, 3)) {
    questions.push({ category: "Role-specific", question: `This role involves: “${r.replace(/\.$/, "")}”. How have you done something similar?`, guidance: "Connect it to a specific past situation, then describe how you'd approach it here." });
  }
  questions.push(
    { category: "Behavioural", question: "Describe a time you disagreed with a teammate on a technical decision.", guidance: "Show how you listened, used evidence and reached an outcome." },
    { category: "Behavioural", question: "Tell me about a mistake you made at work and what you learned.", guidance: "Pick a real, recoverable mistake; focus on what you changed afterwards." },
    { category: "Behavioural", question: `Why do you want to join ${job.company || "this company"}?`, guidance: "Research the company's product and mention something specific." },
  );
  for (const s of missing.slice(0, 3)) {
    questions.push({ category: "Gaps to address", question: `The role asks for ${s}. What's your experience with it?`, guidance: `Be honest — your profile doesn't list ${s}. Mention related skills you do have and how you'd ramp up quickly.` });
  }
  const talking = [
    ...(p.experience[0] ? [`Current/most recent role: ${p.experience[0].title} at ${p.experience[0].company}.`] : []),
    ...(match?.strengths ?? []).slice(0, 4),
    ...(match?.relevant_projects ?? []).slice(0, 2).map((x) => `Project to mention: ${x}.`),
    ...p.achievements.slice(0, 2),
  ];
  return {
    questions,
    talking_points: talking,
    questions_to_ask: [
      "What does success look like in the first 90 days for this role?",
      "What are the biggest challenges the team is facing right now?",
      "How does the team review code and share knowledge?",
      "How is performance measured and how do people grow here?",
      "What are the next steps in the interview process?",
    ],
  };
}

export async function generateInterviewPrep(store: UserStore, jobId: string) {
  const [job, profile] = await Promise.all([store.collection("jobs").get(jobId), getProfile(store)]);
  if (!job) throw new Error("Job not found");
  if (!profile) throw new Error("Upload your CV first.");
  const match = await getMatch(store, jobId);
  const out = await withFallback(() => aiInterviewPrep(profileForAI(profile, false), job), () => heuristicPrep(profile, job, match));
  const app = await store.collection("applications").findOne({ job_id: jobId });
  await store.collection("interview_preps").removeWhere({ job_id: jobId });
  const prep = await store.collection("interview_preps").insert({ ...out.value, job_id: jobId, application_id: app?.id ?? null, method: out.method === "ai" ? "ai" : "heuristic", is_demo: job.is_demo ?? false });
  await logActivity(store, "interview", `Prepared interview questions for ${job.title}`, `/interview-prep?job=${jobId}`);
  return { prep, aiError: out.error };
}
