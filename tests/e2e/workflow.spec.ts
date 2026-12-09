import { test, expect } from "@playwright/test";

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

Nice to have
- Kubernetes, Storybook`;

test.describe.configure({ mode: "serial" });

test("every sidebar page loads without errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Welcome to ApplyMate AI" })).toBeVisible();
  for (const [label, heading] of [["My Profile", "My Profile"], ["My CV", "My CV"], ["Find Jobs", "Find Jobs"], ["Matched Jobs", "Matched Jobs"], ["Applications", "Applications"], ["Interview Preparation", "Interview Preparation"], ["Settings", "Settings"], ["Dashboard", "Welcome to ApplyMate AI"]]) {
    await page.locator("aside").getByRole("link", { name: label, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("upload CV → analyse job → tailor → letter → review → approve → confirm", async ({ page }) => {
  await page.goto("/cv");
  await page.getByTestId("cv-file-input").setInputFiles("tests/fixtures/sample-cv.pdf");
  await page.waitForURL(/\/profile\?fresh=1/);
  await expect(page.getByLabel("Full name")).toHaveValue("Priya Sharma");
  await expect(page.getByText("Please review what was extracted")).toBeVisible();
  await page.getByLabel("Phone").fill("+91 98765 43210");
  await page.getByTestId("save-profile").click();
  await expect(page.getByText(/Profile saved/)).toBeVisible();

  await page.goto("/find-jobs");
  await page.getByLabel("Job description").fill(JD);
  await page.getByRole("button", { name: "Save & analyse job" }).click();
  await page.waitForURL(/\/jobs\/[\w-]+$/);
  await expect(page.getByRole("heading", { level: 1, name: "Senior Frontend Engineer" })).toBeVisible();
  await expect(page.getByText("How the score is calculated")).toBeVisible();
  await expect(page.getByText("not an employer's ATS score")).toBeVisible();

  await page.getByRole("tab", { name: /Tailored CV/ }).click();
  await page.getByTestId("generate-cv").click();
  await expect(page.getByTestId("resume-preview")).toContainText("Priya Sharma");
  await expect(page.getByText("No unsupported skills, roles, dates or figures found.")).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-cv-pdf").click()]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);

  await page.getByRole("tab", { name: /Cover letter/ }).click();
  await page.getByTestId("generate-letter").click();
  await expect(page.getByTestId("letter-preview")).toContainText("Dear Hiring Manager");

  await page.getByTestId("get-ready-to-apply").click();
  await page.waitForURL(/\/applications\/[\w-]+$/);
  await expect(page.getByTestId("approve-application")).toBeDisabled();

  // Review every flagged answer
  for (let i = 0; i < 12; i++) {
    const flagged = page.locator("div.border-amber-300").first();
    if ((await flagged.count()) === 0) break;
    const field = flagged.locator("textarea, input").first();
    const value = await field.inputValue();
    if (!value || value.includes("[")) await field.fill("Available to start in 30 days");
    await flagged.getByRole("button", { name: /Save|Looks good/ }).click();
    await expect(page.getByText(/Answer saved/).last()).toBeVisible();
    await page.waitForTimeout(300);
  }
  await expect(page.getByTestId("approve-application")).toBeEnabled();
  await page.getByTestId("approve-application").click();
  await expect(page.getByText(/Approved\. Now submit it yourself/)).toBeVisible();
  await expect(page.getByText("ApplyMate Autofill")).toBeVisible();

  await page.getByTestId("mark-submitted").click();
  const markBtn = page.getByRole("button", { name: "Mark as applied" });
  await expect(markBtn).toBeDisabled();
  await page.getByLabel(/I confirm I submitted/).check();
  await markBtn.click();
  await expect(page.getByText(/Submitted by you on/)).toBeVisible();

  await page.goto("/applications");
  await expect(page.getByRole("cell", { name: "Orbit Payments", exact: true })).toBeVisible();
  await expect(page.getByLabel(/Status for Senior Frontend Engineer/)).toHaveValue("applied");

  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Welcome back, Priya" })).toBeVisible();
});

test("one click: get ready to apply prepares CV, letter and answers", async ({ page }) => {
  await page.goto("/find-jobs");
  await page.getByLabel("Job description").fill(JD.replace("Senior Frontend Engineer", "Frontend Engineer II").replace("Orbit Payments", "Nova Labs") + "\nApply: https://jobs.example.com/nova/123");
  await page.getByRole("button", { name: "Save & analyse job" }).click();
  await page.waitForURL(/\/jobs\/[\w-]+$/);
  await page.getByTestId("get-ready-to-apply").click();
  await page.waitForURL(/\/applications\/[\w-]+$/);
  await expect(page.getByText(/tailored CV, cover letter and answers are ready/)).toBeVisible();
  await expect(page.getByTestId("approve-application")).toBeVisible();
  await expect(page.getByLabel("CV version")).not.toHaveValue("");
  await expect(page.getByLabel("Cover letter version")).not.toHaveValue("");
});

test("rejects unsupported files and shows helpful errors", async ({ page }) => {
  await page.goto("/cv");
  await page.locator('[data-testid="cv-file-input"]').first().setInputFiles({ name: "cv.pdf", mimeType: "application/pdf", buffer: Buffer.from("this is not really a pdf") });
  await expect(page.getByText(/Only PDF, DOCX or TXT/)).toBeVisible();
  await page.goto("/find-jobs?tab=url");
  await page.getByLabel("Job posting URL").fill("http://127.0.0.1:3100/dashboard");
  await page.getByRole("button", { name: "Import & analyse" }).click();
  await expect(page.getByText(/Internal addresses are not allowed/)).toBeVisible();
});

test("demo data is clearly labelled and removable", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Load demo data" }).click();
  await expect(page.getByText(/Loaded 3 demo job/)).toBeVisible();
  await page.goto("/jobs");
  await expect(page.getByText("Demo", { exact: true }).first()).toBeVisible();
  page.on("dialog", (d) => d.accept());
  await page.goto("/settings");
  await page.getByRole("button", { name: "Clear demo data" }).click();
  await expect(page.getByText("Demo data removed.")).toBeVisible();
  await page.goto("/jobs");
  await expect(page.getByText("Demo", { exact: true })).toHaveCount(0);
});
