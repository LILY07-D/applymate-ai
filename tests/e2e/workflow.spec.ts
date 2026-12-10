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
  const zip = await page.request.get("/applymate-extension.zip");
  expect(zip.status()).toBe(200);
  expect((await zip.body()).subarray(0, 2).toString()).toBe("PK");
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
  await expect(page.getByTestId("match-gates")).toContainText("Work eligibility");
  await expect(page.getByTestId("match-gates")).toContainText("Language requirements");

  await page.getByRole("tab", { name: /Tailored CV/ }).click();
  await page.getByTestId("generate-cv").click();
  await expect(page.getByTestId("resume-preview")).toContainText("Priya Sharma");
  await expect(page.getByText("No unsupported skills, roles, dates or figures found.")).toBeVisible();
  await expect(page.getByTestId("reviewer-pass")).toContainText("runs when Claude AI is turned on");
  await expect(page.getByTestId("writing-check")).toBeVisible();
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
  // Before approval the extension package is not on the page.
  await expect(page.locator("#applymate-extension-package")).toHaveCount(0);
  await page.addScriptTag({ path: "extension/reader.js" });
  expect(await page.evaluate(() => (window as unknown as { __applymateRead: () => Promise<{ error?: string }> }).__applymateRead())).toMatchObject({ error: /Approve this application first/ });
  await page.getByTestId("approve-application").click();
  await expect(page.getByText(/Approved\. Now submit it yourself/)).toBeVisible();
  await expect(page.getByText("ApplyMate Autofill")).toBeVisible();

  // The extension can load the approved package, including the CV as a real PDF.
  await page.reload();
  await page.addScriptTag({ path: "extension/reader.js" });
  const loaded = await page.evaluate(() => (window as unknown as { __applymateRead: () => Promise<{ pkg?: { fields: Record<string, string>; files: { resume?: { base64: string; name: string }; cover_letter?: { base64: string } } } }> }).__applymateRead());
  expect(loaded.pkg?.fields.first_name).toBe("Priya");
  expect(loaded.pkg?.fields.email).toMatch(/@/);
  expect(loaded.pkg?.files.resume?.base64.startsWith("JVBER")).toBe(true); // "%PDF"
  expect(loaded.pkg?.files.resume?.name).toMatch(/Orbit Payments\.pdf$/);
  expect(loaded.pkg?.files.cover_letter?.base64.startsWith("JVBER")).toBe(true);

  await page.getByTestId("mark-submitted").click();
  const markBtn = page.getByRole("button", { name: "Mark as applied" });
  await expect(markBtn).toBeDisabled();
  await page.getByLabel(/I confirm I submitted/).check();
  await markBtn.click();
  await expect(page.getByText(/Submitted by you on/)).toBeVisible();

  // Follow-up: drafted from what was sent, never sent by ApplyMate.
  await expect(page.getByText(/Next reminder:/)).toBeVisible();
  await page.getByTestId("draft-follow-up").click();
  await expect(page.getByTestId("followup-draft-follow_up").getByRole("textbox")).toHaveValue(/Following up on my application for Senior Frontend Engineer/);
  if (process.env.E2E_SCREENSHOTS) await page.screenshot({ path: `${process.env.E2E_SCREENSHOTS}/application.png`, fullPage: true });
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "I sent it" }).click();
  await expect(page.getByText(/Follow-up sent/)).toBeVisible();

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

const FORM = `<form id="f" onsubmit="window.__submitted = true; return false;">
  <label for="fn">First name *</label><input id="fn" name="first_name">
  <label for="ln">Last name</label><input id="ln" name="last_name">
  <label>Email address <input type="email" name="email"></label>
  <div><label>Phone</label><input type="tel" name="phone" value="+91 11111 11111"></div>
  <div><label for="li">LinkedIn Profile</label><input id="li" name="urls[LinkedIn]"></div>
  <div><label for="q1">Why are you interested in this role at our company?</label><textarea id="q1"></textarea></div>
  <div><label for="cl">Cover letter</label><textarea id="cl"></textarea></div>
  <div><label for="cv">Resume/CV</label><input type="file" id="cv"></div>
  <div><label for="clf">Cover Letter (file)</label><input type="file" id="clf"></div>
  <input type="password" name="pw">
  <button type="submit">Submit application</button>
</form>`;
const PKG = {
  fields: { first_name: "Priya", last_name: "Sharma", email: "priya@example.com", phone: "+91 98765 43210", linkedin: "https://linkedin.com/in/priya", cover_letter: "Dear Hiring Manager, ..." },
  answers: [{ question: "Why are you interested in this role?", answer: "Because it matches my React work." }],
  files: { resume: { name: "Priya - CV.pdf", type: "application/pdf", base64: Buffer.from("%PDF-1.4 test").toString("base64") }, cover_letter: { name: "Letter.pdf", type: "application/pdf", base64: Buffer.from("%PDF-1.4 letter").toString("base64") } },
};

test("extension filler fills approved values, attaches files and never submits", async ({ page }) => {
  await page.route("https://careers.example-ats.com/**", (r) => r.fulfill({ contentType: "text/html", body: `<!doctype html><html><body>${FORM}</body></html>` }));
  await page.goto("https://careers.example-ats.com/acme/apply");
  await page.addScriptTag({ path: "extension/filler.js" });
  const r = await page.evaluate((pkg) => (window as unknown as { __applymateFill: (p: unknown) => { filled: number; attached: string[]; skipped: number } }).__applymateFill(pkg), PKG);
  expect(r.attached).toEqual(["CV", "cover letter"]);
  await expect(page.locator("#fn")).toHaveValue("Priya");
  await expect(page.locator("#ln")).toHaveValue("Sharma");
  await expect(page.locator('input[name="email"]')).toHaveValue("priya@example.com");
  await expect(page.locator('input[name="phone"]')).toHaveValue("+91 11111 11111"); // already filled: untouched
  await expect(page.locator("#li")).toHaveValue("https://linkedin.com/in/priya");
  await expect(page.locator("#q1")).toHaveValue("Because it matches my React work.");
  await expect(page.locator("#cl")).toHaveValue(/Dear Hiring Manager/);
  await expect(page.locator('input[name="pw"]')).toHaveValue("");
  expect(await page.evaluate(() => (document.getElementById("cv") as HTMLInputElement).files?.[0]?.name)).toBe("Priya - CV.pdf");
  expect(await page.evaluate(() => (document.getElementById("clf") as HTMLInputElement).files?.[0]?.name)).toBe("Letter.pdf");
  expect(await page.evaluate(() => (window as unknown as { __submitted?: boolean }).__submitted)).toBeUndefined();
});

test("extension filler is switched off on LinkedIn and Naukri", async ({ page }) => {
  await page.route("https://www.linkedin.com/**", (r) => r.fulfill({ contentType: "text/html", body: `<!doctype html><html><body>${FORM}</body></html>` }));
  await page.goto("https://www.linkedin.com/jobs/apply/123");
  await page.addScriptTag({ path: "extension/filler.js" });
  const r = await page.evaluate((pkg) => (window as unknown as { __applymateFill: (p: unknown) => { blocked?: boolean; filled: number } }).__applymateFill(pkg), PKG);
  expect(r).toMatchObject({ blocked: true, filled: 0 });
  await expect(page.locator("#fn")).toHaveValue("");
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
