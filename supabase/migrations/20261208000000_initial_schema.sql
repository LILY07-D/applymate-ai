-- ApplyMate AI — initial schema
-- Every user-owned table has user_id + Row Level Security so the same schema
-- works for one personal user today and many users (SaaS) later.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Applies the standard owner-only RLS policy + updated_at trigger to a table.
create or replace function public.applymate_secure_table(tbl text) returns void
language plpgsql as $$
begin
  -- Supabase no longer exposes new public tables to the Data API automatically
  -- (changelog 45329): grant explicitly. RLS below still limits rows to the owner.
  -- anon gets nothing: every ApplyMate table requires a signed-in user.
  execute format('revoke all on public.%I from anon', tbl);
  execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', tbl);
  execute format('alter table public.%I enable row level security', tbl);
  execute format('drop policy if exists "owner_all" on public.%I', tbl);
  execute format('create policy "owner_all" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', tbl);
  execute format('drop trigger if exists set_updated_at on public.%I', tbl);
  execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', tbl);
  execute format('create index if not exists %I on public.%I (user_id)', tbl || '_user_id_idx', tbl);
end $$;

-- ---------------------------------------------------------------------------
-- profiles (one row per auth user — account-level data)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  user_id uuid generated always as (id) stored,
  email text,
  display_name text,
  plan text not null default 'personal',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select public.applymate_secure_table('profiles');

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email) on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Master CV files (originals are kept in the private "resumes" storage bucket)
-- ---------------------------------------------------------------------------
create table if not exists public.master_resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  file_name text not null,
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0),
  storage_path text not null,
  extracted_text text not null default '',
  is_active boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select public.applymate_secure_table('master_resumes');

-- ---------------------------------------------------------------------------
-- Candidate profile. Nested sections are stored as JSONB for atomic edits and
-- mirrored into normalised tables (candidate_skills, work_experience,
-- education, projects) by a trigger for querying / analytics.
-- ---------------------------------------------------------------------------
create table if not exists public.candidate_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  phone text not null default '',
  location text not null default '',
  headline text not null default '',
  summary text not null default '',
  linkedin_url text default '',
  portfolio_url text default '',
  technical_skills text[] not null default '{}',
  soft_skills text[] not null default '{}',
  experience jsonb not null default '[]',
  education jsonb not null default '[]',
  projects jsonb not null default '[]',
  certifications text[] not null default '{}',
  achievements text[] not null default '{}',
  languages text[] not null default '{}',
  years_experience numeric(4,1) default 0,
  source_resume_id uuid references public.master_resumes (id) on delete set null,
  extraction_method text check (extraction_method in ('ai','heuristic','manual')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select public.applymate_secure_table('candidate_profiles');

create table if not exists public.candidate_skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  profile_id uuid not null references public.candidate_profiles (id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('technical','soft')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select public.applymate_secure_table('candidate_skills');
create index if not exists candidate_skills_profile_idx on public.candidate_skills (profile_id);
create index if not exists candidate_skills_name_idx on public.candidate_skills (user_id, lower(name));

create table if not exists public.work_experience (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  profile_id uuid not null references public.candidate_profiles (id) on delete cascade,
  position integer not null default 0,
  company text not null default '',
  title text not null default '',
  location text,
  start_date text,
  end_date text,
  is_current boolean not null default false,
  bullets text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select public.applymate_secure_table('work_experience');
create index if not exists work_experience_profile_idx on public.work_experience (profile_id);

create table if not exists public.education (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  profile_id uuid not null references public.candidate_profiles (id) on delete cascade,
  institution text not null default '',
  degree text,
  field text,
  start_date text,
  end_date text,
  grade text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select public.applymate_secure_table('education');
create index if not exists education_profile_idx on public.education (profile_id);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  profile_id uuid not null references public.candidate_profiles (id) on delete cascade,
  name text not null,
  description text,
  technologies text[] not null default '{}',
  url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select public.applymate_secure_table('projects');
create index if not exists projects_profile_idx on public.projects (profile_id);

create or replace function public.sync_candidate_children() returns trigger
language plpgsql as $$
begin
  delete from public.candidate_skills where profile_id = new.id;
  delete from public.work_experience where profile_id = new.id;
  delete from public.education where profile_id = new.id;
  delete from public.projects where profile_id = new.id;

  insert into public.candidate_skills (user_id, profile_id, name, kind)
    select new.user_id, new.id, s, 'technical' from unnest(new.technical_skills) s
    union all
    select new.user_id, new.id, s, 'soft' from unnest(new.soft_skills) s;

  insert into public.work_experience (user_id, profile_id, position, company, title, location, start_date, end_date, is_current, bullets)
    select new.user_id, new.id, (e.ord - 1)::int,
           coalesce(e.value->>'company',''), coalesce(e.value->>'title',''), e.value->>'location',
           e.value->>'start_date', e.value->>'end_date', coalesce((e.value->>'is_current')::boolean, false),
           coalesce(array(select jsonb_array_elements_text(e.value->'bullets')), '{}')
    from jsonb_array_elements(new.experience) with ordinality as e(value, ord);

  insert into public.education (user_id, profile_id, institution, degree, field, start_date, end_date, grade)
    select new.user_id, new.id, coalesce(e->>'institution',''), e->>'degree', e->>'field', e->>'start_date', e->>'end_date', e->>'grade'
    from jsonb_array_elements(new.education) e;

  insert into public.projects (user_id, profile_id, name, description, technologies, url)
    select new.user_id, new.id, coalesce(p->>'name',''), p->>'description',
           coalesce(array(select jsonb_array_elements_text(p->'technologies')), '{}'), p->>'url'
    from jsonb_array_elements(new.projects) p;
  return new;
end $$;
drop trigger if exists sync_candidate_children on public.candidate_profiles;
create trigger sync_candidate_children after insert or update of technical_skills, soft_skills, experience, education, projects
  on public.candidate_profiles for each row execute function public.sync_candidate_children();

-- ---------------------------------------------------------------------------
-- Jobs + normalised requirements
-- ---------------------------------------------------------------------------
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source text not null check (source in ('manual','url','greenhouse','lever','remotive','arbeitnow','demo')),
  source_url text,
  external_id text,
  company text not null default '',
  title text not null default '',
  location text not null default '',
  work_mode text not null default 'unknown' check (work_mode in ('remote','hybrid','onsite','unknown')),
  employment_type text,
  min_years_experience numeric(4,1),
  max_years_experience numeric(4,1),
  required_skills text[] not null default '{}',
  preferred_skills text[] not null default '{}',
  responsibilities text[] not null default '{}',
  education_requirements text[] not null default '{}',
  salary text,
  salary_min numeric,
  salary_max numeric,
  salary_currency text,
  application_url text,
  seniority text,
  industry text,
  company_summary text,
  description text not null,
  posted_at timestamptz,
  dedupe_key text not null,
  analysis_method text check (analysis_method in ('ai','heuristic')),
  form_questions jsonb not null default '[]',
  saved boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select public.applymate_secure_table('jobs');
create index if not exists jobs_dedupe_idx on public.jobs (user_id, dedupe_key);
create unique index if not exists jobs_external_uidx on public.jobs (user_id, source, external_id) where external_id is not null;
create index if not exists jobs_created_idx on public.jobs (user_id, created_at desc);

create table if not exists public.job_requirements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  kind text not null check (kind in ('required_skill','preferred_skill','responsibility','education')),
  value text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select public.applymate_secure_table('job_requirements');
create index if not exists job_requirements_job_idx on public.job_requirements (job_id);

create or replace function public.sync_job_requirements() returns trigger
language plpgsql as $$
begin
  delete from public.job_requirements where job_id = new.id;
  insert into public.job_requirements (user_id, job_id, kind, value)
    select new.user_id, new.id, 'required_skill', v from unnest(new.required_skills) v
    union all select new.user_id, new.id, 'preferred_skill', v from unnest(new.preferred_skills) v
    union all select new.user_id, new.id, 'responsibility', v from unnest(new.responsibilities) v
    union all select new.user_id, new.id, 'education', v from unnest(new.education_requirements) v;
  return new;
end $$;
drop trigger if exists sync_job_requirements on public.jobs;
create trigger sync_job_requirements after insert or update of required_skills, preferred_skills, responsibilities, education_requirements
  on public.jobs for each row execute function public.sync_job_requirements();

-- ---------------------------------------------------------------------------
-- Matching, tailored documents
-- ---------------------------------------------------------------------------
create table if not exists public.job_matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  profile_id uuid references public.candidate_profiles (id) on delete set null,
  score integer not null check (score between 0 and 100),
  breakdown jsonb not null default '[]',
  matched_skills text[] not null default '{}',
  missing_required_skills text[] not null default '{}',
  missing_preferred_skills text[] not null default '{}',
  strengths text[] not null default '{}',
  concerns text[] not null default '{}',
  reasons_to_apply text[] not null default '{}',
  relevant_projects text[] not null default '{}',
  recommendation text not null check (recommendation in ('strong_apply','apply','consider','skip')),
  summary text not null default '',
  narrative_method text not null default 'heuristic',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, job_id)
);
select public.applymate_secure_table('job_matches');
create index if not exists job_matches_score_idx on public.job_matches (user_id, score desc);

create table if not exists public.tailored_resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  profile_id uuid references public.candidate_profiles (id) on delete set null,
  version integer not null default 1,
  label text not null default '',
  content jsonb not null,
  change_notes text[] not null default '{}',
  guard_warnings text[] not null default '{}',
  method text not null check (method in ('ai','heuristic')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (job_id, version)
);
select public.applymate_secure_table('tailored_resumes');
create index if not exists tailored_resumes_job_idx on public.tailored_resumes (job_id);

create table if not exists public.cover_letters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  profile_id uuid references public.candidate_profiles (id) on delete set null,
  version integer not null default 1,
  tone text not null default 'professional' check (tone in ('professional','warm','concise')),
  body text not null,
  method text not null check (method in ('ai','template')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (job_id, version)
);
select public.applymate_secure_table('cover_letters');
create index if not exists cover_letters_job_idx on public.cover_letters (job_id);

-- ---------------------------------------------------------------------------
-- Applications
-- ---------------------------------------------------------------------------
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  status text not null default 'saved' check (status in ('saved','matched','ready_to_apply','applied','interview','rejected','selected','withdrawn')),
  review_state text not null default 'draft' check (review_state in ('draft','approved')),
  approved_at timestamptz,
  applied_at timestamptz,
  submission_confirmation text,
  tailored_resume_id uuid references public.tailored_resumes (id) on delete set null,
  cover_letter_id uuid references public.cover_letters (id) on delete set null,
  application_url text,
  notes text not null default '',
  interview_at timestamptz,
  status_history jsonb not null default '[]',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, job_id)
);
select public.applymate_secure_table('applications');
create index if not exists applications_status_idx on public.applications (user_id, status);

create table if not exists public.application_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  application_id uuid not null references public.applications (id) on delete cascade,
  question text not null,
  answer text not null default '',
  field_key text,
  source text not null check (source in ('profile','ai','user','template')),
  needs_review boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select public.applymate_secure_table('application_answers');
create index if not exists application_answers_app_idx on public.application_answers (application_id);

-- ---------------------------------------------------------------------------
-- Preferences, notifications, interview prep, activity log
-- ---------------------------------------------------------------------------
create table if not exists public.job_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade unique,
  preferred_titles text[] not null default '{}',
  preferred_locations text[] not null default '{}',
  work_modes text[] not null default '{}',
  min_experience_years numeric(4,1),
  salary_min numeric,
  salary_currency text not null default 'INR',
  preferred_industries text[] not null default '{}',
  priority_skills text[] not null default '{}',
  excluded_keywords text[] not null default '{}',
  strong_match_threshold integer not null default 75 check (strong_match_threshold between 40 and 95),
  share_contact_details_with_ai boolean not null default false,
  greenhouse_boards text[] not null default '{}',
  lever_companies text[] not null default '{}',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select public.applymate_secure_table('job_preferences');

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('match','application','system','interview')),
  title text not null,
  body text not null default '',
  link text,
  read boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select public.applymate_secure_table('notifications');
create index if not exists notifications_unread_idx on public.notifications (user_id, read, created_at desc);

create table if not exists public.interview_preps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  application_id uuid references public.applications (id) on delete set null,
  questions jsonb not null default '[]',
  talking_points text[] not null default '{}',
  questions_to_ask text[] not null default '{}',
  method text not null check (method in ('ai','heuristic')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select public.applymate_secure_table('interview_preps');
create index if not exists interview_preps_job_idx on public.interview_preps (job_id);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null,
  message text not null,
  link text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select public.applymate_secure_table('activities');
create index if not exists activities_recent_idx on public.activities (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Private storage for CV files: objects live under "<user_id>/..."
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 10485760, array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain'])
on conflict (id) do update set public = false;

drop policy if exists "resumes_owner_select" on storage.objects;
drop policy if exists "resumes_owner_insert" on storage.objects;
drop policy if exists "resumes_owner_update" on storage.objects;
drop policy if exists "resumes_owner_delete" on storage.objects;
create policy "resumes_owner_select" on storage.objects for select to authenticated using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "resumes_owner_insert" on storage.objects for insert to authenticated with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "resumes_owner_update" on storage.objects for update to authenticated using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "resumes_owner_delete" on storage.objects for delete to authenticated using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);
