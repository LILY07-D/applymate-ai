/**
 * End-to-end service workflow against the local file store (no network, no AI key):
 * upload CV → profile → job → match → tailored CV → cover letter → application
 * review → approval → user-confirmed submission → tracking.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "applymate-test-"));
process.env.APPLYMATE_DATA_DIR = dir;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.NEXT_PUBLIC_SUPABASE_URL;

type Mods = {
  store: import("@/lib/data/types").UserStore;
  profile: typeof import("@/lib/services/profile");
  jobs: typeof import("@/lib/services/jobs");
  docs: typeof import("@/lib/services/documents");
  apps: typeof import("@/lib/services/applications");
  demo: typeof import("@/lib/services/demo");
  interview: typeof import("@/lib/services/interview");
};
let m: Mods;

beforeAll(async () => {
  const { createLocalStore } = await import("@/lib/data/local-store");
  m = {
    store: createLocalStore(dir, "user-1"),
    profile: await import("@/lib/services/profile"),
    jobs: await import("@/lib/services/jobs"),
    docs: await import("@/lib/services/documents"),
    apps: await import("@/lib/services/applications"),
    demo: await import("@/lib/services/demo"),
    interview: await import("@/lib/services/interview"),
  };
});

const JD = `Senior Frontend Engineer
Company: Orbit Payments
Location: Bengaluru, India (Hybrid)

Responsibilities
- Build customer-facing dashboards with React and Next.js
- Collaborate with backend engineers on GraphQL APIs

Requirements
- 5+ years of experience
- TypeScript, React, Next.js, GraphQL
- Experience with Jest or Cypress
- Bachelor's degree in Computer Science

Nice to have
- Kubernetes, Storybook`;

describe("full application workflow (local mode, offline engine)", () => {
  let jobId = "";
  let appId = "";

  it("uploads a DOCX CV, preserves the original and builds a profile", async () => {
    const bytes = new Uint8Array(readFileSync("tests/fixtures/sample-cv.docx"));
    const r = await m.profile.uploadMasterCV(m.store, "Priya CV.docx", bytes, { replaceProfile: true });
    expect(r.method).toBe("heuristic");
    expect(r.profile.full_name).toBe("Priya Sharma");
    expect(r.profile.experience).toHaveLength(2);
    const stored = await m.store.files.get(r.resume.storage_path);
    expect(stored && Buffer.from(stored).equals(Buffer.from(bytes))).toBe(true);
    expect(m.profile.profileCompleteness(r.profile).percent).toBeGreaterThanOrEqual(90);
  });

  it("rejects an invalid upload", async () => {
    await expect(m.profile.uploadMasterCV(m.store, "virus.pdf", new TextEncoder().encode("MZ not a pdf"), { replaceProfile: false })).rejects.toThrow();
  });

  it("creates a job, analyses it and computes a match", async () => {
    const { job } = await m.jobs.createJob(m.store, { description: JD, source: "manual" });
    jobId = job.id;
    expect(job.company).toBe("Orbit Payments");
    expect(job.required_skills).toEqual(expect.arrayContaining(["TypeScript", "React", "Next.js", "GraphQL"]));
    const match = await m.jobs.getMatch(m.store, jobId);
    expect(match?.score).toBeGreaterThanOrEqual(70);
    expect(match?.missing_preferred_skills).toContain("Kubernetes");
  });

  it("detects duplicates", async () => {
    const again = await m.jobs.createJob(m.store, { description: JD + "\n", source: "manual" });
    expect(again.duplicateOf?.id).toBe(jobId);
    expect(await m.store.collection("jobs").list()).toHaveLength(1);
  });

  it("generates versioned tailored CVs and cover letters", async () => {
    const v1 = await m.docs.generateTailoredResume(m.store, jobId);
    const v2 = await m.docs.generateTailoredResume(m.store, jobId);
    expect(v1.resume.version).toBe(1);
    expect(v2.resume.version).toBe(2);
    expect(v1.resume.content.skills).not.toContain("Kubernetes");
    const { letter } = await m.docs.generateCoverLetter(m.store, jobId, "professional");
    expect(letter.method).toBe("template");
    expect(letter.body).toMatch(/Dear Hiring Manager/);
    expect(letter.body).toMatch(/Orbit Payments/);
    expect(letter.body).toMatch(/Priya Sharma/);
  });

  it("prepares an application that needs review before approval", async () => {
    const { application } = await m.apps.prepareApplication(m.store, jobId);
    appId = application.id;
    expect(application.status).toBe("matched");
    expect(application.tailored_resume_id).toBeTruthy();
    const answers = await m.store.collection("application_answers").list({ where: { application_id: appId } });
    expect(answers.find((a) => a.field_key === "email")?.answer).toBe("priya.sharma@example.com");
    expect(answers.some((a) => a.needs_review)).toBe(true);
    await expect(m.apps.approveApplication(m.store, appId)).rejects.toThrow(/needs review/);
    await expect(m.apps.confirmSubmitted(m.store, appId, "")).rejects.toThrow(/Approve/);
  });

  it("approves only after every flagged answer is reviewed", async () => {
    for (const a of (await m.store.collection("application_answers").list({ where: { application_id: appId } })).filter((x) => x.needs_review)) {
      await m.apps.updateAnswer(m.store, a.id, a.answer.includes("[") ? "Immediately available" : a.answer || "N/A");
    }
    const approved = await m.apps.approveApplication(m.store, appId);
    expect(approved.review_state).toBe("approved");
    expect(approved.status).toBe("ready_to_apply");
    expect(approved.applied_at ?? null).toBeNull();
  });

  it("resets approval when the package changes", async () => {
    const a = (await m.store.collection("application_answers").list({ where: { application_id: appId } }))[0];
    await m.apps.updateAnswer(m.store, a.id, a.answer + " ");
    expect((await m.store.collection("applications").get(appId))?.review_state).toBe("draft");
    await m.apps.approveApplication(m.store, appId);
  });

  it("records submission only on the user's confirmation and tracks statuses", async () => {
    const done = await m.apps.confirmSubmitted(m.store, appId, "ref #123");
    expect(done.status).toBe("applied");
    expect(done.submission_confirmation).toBe("ref #123");

    // Follow-up reminder: due 10 days after applying (default), drafts only, at most two.
    const fu = await import("@/lib/services/followups");
    const { isFollowUpDue } = await import("@/lib/followups");
    expect(new Date(done.follow_up_due_at!).getTime() - new Date(done.applied_at!).getTime()).toBe(10 * 86_400_000);
    expect(isFollowUpDue(done)).toBe(false);
    expect(isFollowUpDue(done, new Date(Date.now() + 11 * 86_400_000))).toBe(true);
    const { followUp } = await fu.draftFollowUp(m.store, appId, "follow_up");
    expect(followUp.method).toBe("template");
    expect(followUp.body).toMatch(/^Subject: Following up/);
    expect(followUp.body).toMatch(/Senior Frontend Engineer/);
    expect(followUp.body).not.toMatch(/—/);
    expect(followUp.sent_at).toBeNull();
    const afterSend = await fu.markFollowUpSent(m.store, appId, followUp.id);
    expect(afterSend.follow_ups?.[0].sent_at).toBeTruthy();
    expect(new Date(afterSend.follow_up_due_at!).getTime()).toBeGreaterThan(Date.now() + 9 * 86_400_000);
    const second = await fu.draftFollowUp(m.store, appId, "follow_up");
    const afterSecond = await fu.markFollowUpSent(m.store, appId, second.followUp.id);
    expect(afterSecond.follow_up_due_at).toBeNull();
    await expect(fu.draftFollowUp(m.store, appId, "follow_up")).rejects.toThrow(/twice/);

    const iv = await m.apps.setStatus(m.store, appId, "interview", "Recruiter call", "2026-12-20T10:00:00.000Z");
    expect(iv.interview_at).toBe("2026-12-20T10:00:00.000Z");
    expect(iv.status_history.map((h) => h.status)).toEqual(["matched", "ready_to_apply", "matched", "ready_to_apply", "applied", "applied", "applied", "interview"]);
    expect(iv.follow_up_due_at).toBeNull();
    const thanks = await fu.draftFollowUp(m.store, appId, "thank_you");
    expect(thanks.followUp.body).toMatch(/Thank you/);
    const notes = await m.store.collection("notifications").list();
    expect(notes.some((n) => n.kind === "interview")).toBe(true);
    const rows = await m.apps.listApplications(m.store);
    expect(rows[0].score).toBeGreaterThan(0);
  });

  it("generates interview preparation", async () => {
    const { prep } = await m.interview.generateInterviewPrep(m.store, jobId);
    expect(prep.questions.length).toBeGreaterThan(5);
    expect(prep.questions.some((q) => q.category === "Gaps to address")).toBe(false); // no missing required skills
  });

  it("isolates users in the local store", async () => {
    const { createLocalStore } = await import("@/lib/data/local-store");
    const other = createLocalStore(dir, "user-2");
    expect(await other.collection("jobs").list()).toHaveLength(0);
    expect(await other.collection("jobs").get(jobId)).toBeNull();
    await expect(other.collection("jobs").update(jobId, { title: "x" })).rejects.toThrow();
  });

  it("loads and clears demo data without touching real records", async () => {
    await m.demo.loadDemoData(m.store);
    const jobs = await m.store.collection("jobs").list();
    expect(jobs.filter((j) => j.is_demo)).toHaveLength(3);
    expect((await m.profile.getProfile(m.store))?.is_demo).toBeFalsy(); // real profile kept
    await m.demo.clearDemoData(m.store);
    const after = await m.store.collection("jobs").list();
    expect(after).toHaveLength(1);
    expect(after[0].id).toBe(jobId);
  });

  it("deletes a job with all dependent records", async () => {
    await m.jobs.deleteJob(m.store, jobId);
    for (const c of ["jobs", "job_matches", "tailored_resumes", "cover_letters", "applications", "application_answers", "interview_preps"] as const) {
      expect(await m.store.collection(c).list()).toHaveLength(0);
    }
  });
});
