# ApplyMate AI

Your personal AI job-application assistant. Upload your CV once, then for each job:

**analyse the job → see an honest match score → tailor your CV → write a cover letter → draft application answers → review and approve → apply yourself → track it.**

ApplyMate **never submits an application for you** and **never invents experience**. You stay in control of every step.

---

## 1. Run it on your computer (5 minutes, no accounts needed)

You need [Node.js 20 or newer](https://nodejs.org) installed.

```bash
git clone https://github.com/LILY07-D/applymate-ai.git
cd applymate-ai
npm install
cp .env.example .env.local     # optional: everything works with it empty
npm run dev
```

Open **http://localhost:3000**. That's it.

With no keys set, the app runs in **local mode**:

- Your data (profile, jobs, CVs) is saved in the `.data/` folder on your computer. It is never committed to git.
- CV parsing, job analysis, tailoring and letters use a **built-in offline engine** (rule-based). Every result shows a badge saying which method produced it ("Offline engine" or "Claude AI").

Tip: on the Dashboard, click **Load demo data** to explore with sample jobs. Demo items are clearly labelled and can be removed with one click.

## 2. Optional: turn on Claude AI (better results)

1. Go to https://console.anthropic.com, sign in, open **API Keys**, and create a key. This is a paid API (pay-as-you-go); ApplyMate never subscribes you to anything.
2. Put it in `.env.local`:
   ```
   ANTHROPIC_API_KEY=sk-ant-...
   ```
3. Restart `npm run dev`. Settings → "AI" should now say Claude is connected.

What is sent to Claude: CV text and job descriptions, with **your email, phone number and links removed first**. If an AI call fails, the app falls back to the offline engine and tells you.

## 3. Optional: use Supabase (login, cloud database, file storage)

Use this if you want sign-in and your data in a cloud database instead of local files. The free tier is enough.

1. Create a free project at https://supabase.com.
2. In the Supabase dashboard open **SQL Editor**, paste the whole file `supabase/migrations/20261208000000_initial_schema.sql`, and click **Run**. This creates all tables, security rules (Row Level Security) and a private storage bucket for CVs.
3. Open **Project Settings → API** and copy the **Project URL** and the **anon public** key into `.env.local`:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
   ```
4. In **Authentication → URL Configuration**, add `http://localhost:3000/auth/callback` to the redirect URLs (used by the confirmation email).
5. Restart the app. You'll now see a login page where you create an account or sign in with email and password.

Every table is protected so each user can only see their own rows. The app only ever uses the anon key plus your login, never the service-role key.

## Put it online for free

Follow [DEPLOY.md](DEPLOY.md) for click-by-click steps covering Supabase and Vercel. It's free and no domain is needed. Set `ALLOWED_EMAILS` so only you can use your online copy.

## 4. Using the app

| Page | What it does |
| --- | --- |
| **Dashboard** | Stats, recent matches, application pipeline, profile completeness, activity, quick actions |
| **My CV** | Upload PDF, DOCX or TXT (max 8 MB). The file type is checked by its contents, not just its name |
| **My Profile** | Review and edit everything extracted from your CV, plus job preferences |
| **Find Jobs** | Search Jooble (free API key; covers India), Greenhouse and Lever company job boards (add company names in Settings) and the public Remotive/Arbeitnow feeds. Filters and duplicate detection included. You can also paste a job URL or the job text |
| **Matched Jobs** | Every saved job with its match score. Open one to see the score breakdown, tailor a CV, write a letter, and prepare an application |
| **Applications** | Tracker with 8 statuses: Saved, Preparing, Ready for review, Applied, Interview, Offer, Rejected, Withdrawn |
| **Interview Preparation** | Likely questions and talking points based on your real experience |
| **Settings** | Job preferences, job-board companies, AI and storage status, demo data |

### The match score (0–100)

It is **not** an "ATS score". It is a transparent weighted score you can check:

| Part | Weight |
| --- | --- |
| Skills (required and nice-to-have, only skills your CV evidences) | 40% |
| Experience (years vs. required) | 25% |
| Education | 10% |
| Projects that use the job's skills | 10% |
| Your preferences (location, work mode, salary) | 15% |

The job page explains every part and lists matched and missing skills.

### Checks before and after writing

- **Eligibility and language checks.** Every match checks the posting for citizenship, permanent-residency or security-clearance requirements and "no visa sponsorship" statements, against the countries you set in Settings → Work authorisation. It also checks languages the role requires against the languages on your profile. A clear mismatch is a **Hard stop** (marked Skip, with the posting's sentence quoted); anything uncertain is flagged for you to judge.
- **Writing rules.** CVs, letters, answers and follow-ups follow writing rules: no cliches, no em-dashes, no hedging, and no sentences copied from the posting (keywords are kept, copied sentences are not). A live **Writing check** shows anything that slipped through.
- **Reviewer pass.** With Claude AI on, a second AI that didn't write the draft reviews each CV and cover letter against the job and your profile, and the draft is revised before you see it. Its notes are shown next to the document.
- **Follow-up reminders.** When you mark an application as applied, ApplyMate reminds you to follow up after 10 days without a reply (change it in Settings), drafts the message from what you already sent, and offers a thank-you note at the interview stage. Drafts only; at most two follow-ups per application.

These are adapted from the MIT-licensed [ai-job-search](https://github.com/ai-job-search-dev/ai-job-search) project. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

### Honesty rules built in

- A tailored CV can only reorder, emphasise and rephrase what is already in your profile. A safety check removes any skill, employer or qualification that isn't in your profile, and shows you what it removed.
- A missing skill is shown as a gap. It is never added to your CV.
- Application answers that need your personal judgement (salary, notice period, visa, etc.) are marked **Needs your review** and can't be approved until you've checked them.
- **Approval is mandatory.** Editing anything after approval puts it back to draft.
- The app never submits anything. An application is marked **Applied** only when you confirm that you submitted it yourself.

### Filling application forms

**Recommended: the ApplyMate browser extension** (Settings → Browser extension). On an approved application, click the extension icon and choose **Load from this ApplyMate page**. Then open the job's form and click **Fill this form**. It fills your details and approved answers, **attaches your tailored CV and cover letter**, and highlights everything in purple. It never presses Submit, and it is switched off on LinkedIn, Naukri and Indeed. The source is in `extension/`, and `npm run build:extension` creates the zip.

**Without the extension:**

On a prepared application, ApplyMate gives you a **bookmarklet** (a browser button). On the employer's form, click it to fill your name, email, phone, links and approved answers. It **only fills fields**. It never clicks submit, never solves CAPTCHAs, and can't attach files (browsers don't allow that), so upload your downloaded CV yourself.

LinkedIn, Indeed and Naukri are intentionally **not** scraped or automated, because their terms don't allow it. You can still paste a job from them as text or by URL.

## 5. Tests

```bash
npm run check      # TypeScript + lint + unit and integration tests
npm run test:e2e   # builds the app, then runs browser tests (Playwright)
npm run test:db    # applies the migration to a local Postgres and tests RLS (needs psql)
```

For browser tests, run `npx playwright install chromium` once, or point `PLAYWRIGHT_CHROME_PATH` at an installed Chrome.

## 6. Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · shadcn-style components · Lucide icons · Supabase (Postgres, Auth, Storage) · Anthropic Claude (structured JSON via zod) · unpdf and mammoth (parsing) · pdf-lib and docx (generation) · Vitest · Playwright.

## 7. Project layout

```
src/app/            pages, server actions, API routes
src/components/     UI kit, layout, shared components
src/lib/ai/         Claude calls + offline heuristic engine
src/lib/matching/   match score
src/lib/tailoring/  tailoring + factual-accuracy guard
src/lib/documents/  PDF/DOCX parsing and generation
src/lib/jobs/       job sources and URL import (with SSRF protection)
src/lib/data/       storage: local JSON or Supabase
src/lib/services/   business logic (profile, jobs, applications…)
supabase/           migration and database tests
tests/              unit, integration and e2e tests
```

See [PROJECT_STATUS.md](PROJECT_STATUS.md) for what's done, what's tested and known limitations.
