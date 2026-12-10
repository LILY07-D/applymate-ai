# Put ApplyMate online (free): Supabase + Vercel

This guide takes about 30 minutes. Everything here uses free plans, and you don't need a credit card or a domain. Your app gets a free web address like `applymate-ai-yourname.vercel.app`.

> **Keep your keys private.** Paste keys only into your own `.env.local` file or into Vercel's settings. Never paste them into chat, email or GitHub.

---

## Part A: Supabase (your database)

### Step 1: Create the project
1. Go to https://supabase.com and click **Start your project**. Sign in with GitHub (easiest).
2. Click **New project**.
3. Fill in:
   - **Name:** `applymate`
   - **Database password:** click **Generate a password**, then save it somewhere safe (you won't need it for ApplyMate, but keep it).
   - **Region:** pick the one closest to you.
   - Plan: **Free**.
4. Click **Create new project** and wait 1 to 2 minutes until it's ready.

### Step 2: Create the tables (one copy-paste)
1. In the left menu click **SQL Editor**, then **+ New query**.
2. Open the file `supabase/migrations/20261208000000_initial_schema.sql` from the project, either on GitHub or in VS Code or Notepad. Select all of it (Ctrl+A) and copy it (Ctrl+C).
3. Paste it into the SQL editor and click **Run** (bottom right).
4. You should see **"Success. No rows returned"**. Running it twice is harmless.

This one file creates every table, turns on the security rules so each user sees only their own data, and creates a **private** storage bucket called `resumes` for CV files.

### Step 3: Check storage
In the left menu click **Storage**. You should see a bucket named **resumes**, without a "Public" label. Nothing else to do.

### Step 4: Copy your two keys
1. Click the **Connect** button at the top of the dashboard, or go to **Project Settings → API Keys**.
2. Copy these two values into a Notepad file for now:
   - **Project URL**, which looks like `https://abcdefgh.supabase.co`
   - The **anon** key (starts with `eyJ`) **or** the **publishable** key (starts with `sb_publishable_`). Either works.
3. **Do not** use the `service_role` or `secret` key. ApplyMate never needs it.

### Step 5 (optional): Test Supabase on your computer first
Open the `.env.local` file in your project folder and fill in:
```
NEXT_PUBLIC_SUPABASE_URL=https://abcdefgh.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
ALLOWED_EMAILS=your@email.com
```
If you copied the publishable key, use `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=` instead of the `ANON_KEY` line.

Stop the app (Ctrl+C in the terminal) and run `npm run dev` again. Open http://localhost:3000. You'll see a sign-in page. Click **Create an account**, then confirm the email Supabase sends you. Your old local data stays in the `.data` folder; the Supabase version starts empty, so upload your CV again.

---

## Part B: Vercel (puts the app online)

### Step 6: Import the project
1. Go to https://vercel.com/signup, choose **Hobby** (free), and **Continue with GitHub**.
2. Click **Add New… → Project**.
3. Find **applymate-ai** in the list. If it isn't there, click **Adjust GitHub App Permissions** and give Vercel access to that repository. Then click **Import**.
4. Leave Framework (Next.js) and the build settings as they are.

### Step 7: Add the environment variables
Still on the import screen, open **Environment Variables** and add these one by one (Key on the left, Value on the right):

| Key | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | your Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) | your anon or publishable key |
| `ALLOWED_EMAILS` | your email address (only this email can use the app) |
| `ANTHROPIC_API_KEY` | optional: your Claude key, if you have one |

Click **Deploy** and wait about 2 minutes. When you see the confetti, click the preview and copy your address (for example `https://applymate-ai-abc.vercel.app`).

### Step 8: Tell Supabase your web address
Back in Supabase, go to **Authentication → URL Configuration**:
1. **Site URL:** paste your Vercel address, for example `https://applymate-ai-abc.vercel.app`.
2. **Redirect URLs → Add URL**, add both:
   - `https://applymate-ai-abc.vercel.app/auth/callback`
   - `http://localhost:3000/auth/callback`
3. Click **Save**.

### Step 9: Create your account and lock the door
1. Open your Vercel address, click **Create an account**, and use the same email you put in `ALLOWED_EMAILS`.
2. Open the confirmation email from Supabase and click the link. It brings you back to the app.
3. Optional but recommended: in Supabase go to **Authentication → Sign In / Providers** and turn **off** "Allow new users to sign up", then save. Now nobody else can even create an account.

You're live.

---

## Job sources (free)

LinkedIn, Naukri and Indeed don't offer a public API for this, and their terms forbid scraping, so ApplyMate doesn't connect to them. You can still paste any job from them on **Find Jobs → Paste description**.

These official sources are free. (Adzuna was tried and removed: without a paid plan it allows only 25 test searches.)

Under the search box, **Also search this on: Google Jobs · LinkedIn · Naukri · Indeed** opens the same search in your own browser; paste any job you like on the **Paste description** tab.

| Source | Coverage | Free limit | What to add in Vercel |
| --- | --- | --- | --- |
| **Jooble** | One country per key; aggregates many job sites | 100 searches/day | `JOOBLE_API_KEY` (optional `JOOBLE_HOST`, default `in.jooble.org`) |
| Remotive, Arbeitnow | Remote / Europe jobs | No key needed | nothing |
| Greenhouse, Lever | Specific companies you add in Settings | No key needed | nothing |

**Get a Jooble key:** go to https://in.jooble.org/api/about, fill in the short form, and the key arrives by email (check spam).

**Add it in Vercel:** go to **Settings → Environment Variables**, add `JOOBLE_API_KEY`, then **Deployments → ⋯ → Redeploy**.

Jooble returns only a short summary of each job. When you save one, ApplyMate tries to read the full posting. If it can't, it scores the summary and tells you to paste the full description for a more accurate score.

## Database updates

When an update adds a file to `supabase/migrations/`, open it on GitHub, copy it, and run it in the Supabase **SQL Editor**. Every file is safe to run more than once.

Latest: `supabase/migrations/20261210000000_gates_reviewer_followups.sql` (eligibility and language checks, reviewer notes, follow-up reminders). Run it before using the new version, otherwise saving matches and applications fails with a "missing column" message.

## Later changes
Every time new code is pushed to GitHub's `main` branch, Vercel redeploys automatically.

If you change an environment variable in Vercel, go to **Deployments**, click the **⋯** menu on the latest deployment, and click **Redeploy**.

## Troubleshooting
| You see | Fix |
| --- | --- |
| "Almost there: connect Supabase" page | The Supabase variables are missing or misspelt in Vercel. Fix them, then Redeploy. |
| "This email isn't allowed…" | The email you used doesn't match `ALLOWED_EMAILS` exactly. |
| Confirmation link opens localhost or fails | Check Step 8: Site URL and Redirect URLs. |
| "Email rate limit exceeded" | Supabase's free email sender allows only a few emails per hour. Wait, or in **Authentication → Sign In / Providers → Email** turn off "Confirm email" while you set up. |
| "This page couldn't load" right after signing in, or "permission denied" in Vercel logs | The database is missing table permissions. Run `supabase/migrations/20261208000000_initial_schema.sql` again in the SQL Editor; it's safe to re-run. |
| CV upload says the file is too large | Online uploads are limited to 4 MB. Save the CV as a smaller PDF or as DOCX. |

## Free plan notes
- **Supabase Free** pauses a project after about a week with no activity. Open the Supabase dashboard and click **Restore** if that happens; your data is kept.
- **Vercel Hobby** is for personal, non-commercial use, which fits a personal job-search assistant.
- **Custom domain:** optional. If you buy one later (from any registrar), add it in Vercel under **Settings → Domains**, then update the Site URL in Step 8.
