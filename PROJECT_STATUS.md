# ApplyMate AI: Project status

Last updated: 2026-12-08

## Summary

All six phases are built and working end to end in **local mode** (no accounts needed). Claude AI and Supabase are fully wired up and switch on when you add their keys.

| Phase | Scope | Status |
| --- | --- | --- |
| 1. Foundation | Next.js 16, TypeScript, Tailwind v4, UI kit, sidebar navigation (8 pages), login, storage layer (local JSON or Supabase) | Done |
| 2. CV and profile | Upload PDF/DOCX/TXT, contents-based file check, text extraction, profile extraction (Claude or offline), profile editor, preferences | Done |
| 3. Job analysis and documents | Add a job by URL or text, requirement extraction, transparent 0–100 match score, tailored CV with factual-accuracy guard, cover letters (3 tones), PDF and DOCX export, version history | Done |
| 4. Job discovery | Jooble official API (free key, India coverage), one-click searches on Google Jobs/LinkedIn/Naukri/Indeed in your browser, Greenhouse and Lever official board APIs, Remotive and Arbeitnow public APIs, filters, duplicate detection, 1-hour cache | Done (live APIs untested from the build sandbox, see below) |
| 5. Applications | Prepare application, screening answers, "needs review" flags, mandatory approval, one-click "Get ready to apply", Chrome/Edge extension that fills forms and attaches the CV and letter (never submits; off on LinkedIn/Naukri/Indeed), autofill bookmarklet, confirm-submitted, 8-status tracker, notes, interview prep, notifications, dashboard analytics | Done |
| 6. Database, security and QA | Supabase migration (all tables, UUIDs, foreign keys, indexes, timestamps, RLS on every table, private storage bucket), tests, docs | Done |

## Tests (latest run, 2026-12-08)

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `npm run typecheck` | Pass |
| Lint | `npm run lint` | Pass (0 problems) |
| Unit and integration tests | `npm test` | 44 / 44 pass |
| Browser end-to-end (Playwright) | `npm run test:e2e` | 4 / 4 pass |
| Database RLS and triggers (real Postgres 16) | `npm run test:db` | Pass |
| Production build | `npm run build` | Pass |

The browser tests cover:

- Every sidebar page loads.
- The full flow: upload CV → profile filled → add job → match score → tailored CV downloaded as PDF → cover letter → prepare application → review answers → approve → confirm submitted → tracker → dashboard.
- Rejection of a fake PDF and of a private-network URL.
- Demo data loads labelled and clears.

Unit tests cover:

- CV parsing (TXT, PDF, DOCX fixtures).
- Job analysis and the scoring maths.
- The tailoring guard, including that it never adds unevidenced skills.
- Contact-detail redaction before AI calls.
- SSRF protection, file-type detection, and the job source adapters (mocked).
- Approval rules: can't approve with unreviewed answers, editing resets approval, "Applied" only after confirmation.

The database tests check that one user can't read or change another user's rows or files.

## Credentials needed (all optional)

| What | Variables | Where to get it | Without it |
| --- | --- | --- | --- |
| Claude AI | `ANTHROPIC_API_KEY` (optional `ANTHROPIC_MODEL`, default `claude-opus-5-5`) | console.anthropic.com → API Keys (paid, pay-as-you-go) | Offline rule-based engine, labelled in the UI |
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, then run the migration in the SQL editor | supabase.com (free tier) | Local mode: data in `.data/`, single user, optional `LOCAL_APP_PASSWORD` |

No paid service is subscribed to automatically. No keys are committed.

## Known limitations and outstanding issues

- **Live job APIs not verified from here.** The build sandbox can't reach Greenhouse, Lever, Remotive or Arbeitnow, so the adapters are tested against recorded response shapes. They should work on a normal internet connection. If a source fails, the Find Jobs page shows which one and why.
- **Claude paths not run live.** No API key was available during development. The Claude code follows the current SDK (structured output with zod) and falls back to the offline engine on any error, but the first real run should be checked.
- **Offline engine is simpler.** Without Claude, CV parsing and job analysis use pattern matching and a skills dictionary. It works well on conventional CVs but can miss unusual layouts or niche skills. You can fix anything on the My Profile page.
- **Extension is installed with Developer mode** ("Load unpacked") because it isn't published on the Chrome Web Store. Some sites with unusual custom upload widgets may still need the CV attached by hand, and fields with unusual labels may need manual filling. The bookmarklet fallback can't attach files.
- **LinkedIn, Indeed and Naukri** are not searched or automated, by design, because their terms forbid scraping. You can paste their jobs as text or URL. URL import may fail on pages behind a login. Paste the text instead.
- **Scanned (image-only) PDFs** have no text to extract. Upload a DOCX or text-based PDF instead.
- **No "delete my account" button yet.** In local mode, delete the `.data/` folder. In Supabase, delete the user under Authentication.
- **Local mode is single-user** and meant for your own computer.

## Suggested next steps

1. Add your `ANTHROPIC_API_KEY` and try a real CV and job to compare AI and offline results.
2. Add companies you like under Settings → Job sources (Greenhouse or Lever board names).
3. Optional: set up Supabase if you want sign-in and cloud storage, or plan to deploy (for example on Vercel's free tier).
4. Possible future work: a "delete all my data" button, an ATS text check on the exported PDF, a mock-interview mode and a skill-gap learning plan.

## 2026-12-10 update

Added eligibility and language gates, writing-style and echo-trap rules with a live writing check, a second-pass AI reviewer for CVs and letters, and follow-up reminders with drafted follow-ups and thank-you notes. Supabase users must run `supabase/migrations/20261210000000_gates_reviewer_followups.sql`. The reviewer and AI follow-ups have not been run against the live Claude API from here (no key); they fall back to the first draft or a template on any error.
