-- Eligibility and language gates, reviewer pass notes, and follow-up reminders.
-- Safe to run more than once.

alter table public.job_matches add column if not exists gates jsonb not null default '[]';

alter table public.tailored_resumes add column if not exists review_notes text[] not null default '{}';
alter table public.cover_letters add column if not exists review_notes text[] not null default '{}';

alter table public.applications add column if not exists follow_up_due_at timestamptz;
alter table public.applications add column if not exists follow_ups jsonb not null default '[]';
create index if not exists applications_follow_up_idx on public.applications (user_id, follow_up_due_at) where follow_up_due_at is not null;

alter table public.job_preferences add column if not exists citizen_countries text[] not null default '{}';
alter table public.job_preferences add column if not exists work_permit_countries text[] not null default '{}';
alter table public.job_preferences add column if not exists follow_up_days integer not null default 10;
alter table public.job_preferences drop constraint if exists job_preferences_follow_up_days_check;
alter table public.job_preferences add constraint job_preferences_follow_up_days_check check (follow_up_days between 3 and 60);

-- Tell the Supabase Data API about the new columns straight away.
notify pgrst, 'reload schema';
