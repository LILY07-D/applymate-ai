-- Allow jobs discovered through the Adzuna and Jooble official APIs.
alter table public.jobs drop constraint if exists jobs_source_check;
alter table public.jobs add constraint jobs_source_check
  check (source in ('manual','url','greenhouse','lever','remotive','arbeitnow','adzuna','jooble','demo'));
