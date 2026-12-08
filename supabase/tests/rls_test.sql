-- Verifies triggers, normalised child tables and Row Level Security isolation.
\set ON_ERROR_STOP on
insert into auth.users values ('11111111-1111-1111-1111-111111111111','a@example.com'), ('22222222-2222-2222-2222-222222222222','b@example.com');
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select, insert, update, delete on storage.objects to authenticated;

set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into public.candidate_profiles (full_name, technical_skills, soft_skills, experience, education, projects)
values ('User A', '{React,Node.js}', '{Mentoring}',
  '[{"company":"Acme","title":"Engineer","start_date":"Jan 2020","end_date":"Present","is_current":true,"bullets":["Built X","Led Y"]}]',
  '[{"institution":"Uni","degree":"B.Tech"}]',
  '[{"name":"ShipTrack","technologies":["React"]}]');
insert into public.jobs (source, title, company, description, dedupe_key, required_skills, preferred_skills)
values ('manual','Engineer','Northwind','A long description of the job that is long enough.','northwind|engineer|', '{React,TypeScript}', '{Docker}');

do $$ begin
  assert (select count(*) from public.candidate_skills) = 3, 'skills not synced';
  assert (select count(*) from public.work_experience) = 1, 'experience not synced';
  assert (select array_length(bullets,1) from public.work_experience limit 1) = 2, 'bullets not synced';
  assert (select count(*) from public.education) = 1, 'education not synced';
  assert (select count(*) from public.projects) = 1, 'projects not synced';
  assert (select count(*) from public.job_requirements) = 3, 'requirements not synced';
end $$;

insert into public.job_matches (job_id, profile_id, score, recommendation)
select j.id, p.id, 72, 'apply' from public.jobs j, public.candidate_profiles p;
insert into public.applications (job_id, status) select id, 'matched' from public.jobs;

-- User B must not see or modify user A's data.
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$ begin
  assert (select count(*) from public.candidate_profiles) = 0, 'RLS leak: profiles';
  assert (select count(*) from public.jobs) = 0, 'RLS leak: jobs';
  assert (select count(*) from public.job_matches) = 0, 'RLS leak: matches';
  assert (select count(*) from public.candidate_skills) = 0, 'RLS leak: skills';
  assert (select count(*) from public.applications) = 0, 'RLS leak: applications';
end $$;
update public.jobs set title = 'hacked';
do $$ declare ok boolean; begin
  begin
    insert into public.jobs (user_id, source, description, dedupe_key) values ('11111111-1111-1111-1111-111111111111','manual','x','x');
    ok := false;
  exception when insufficient_privilege or check_violation then ok := true;
  when others then ok := sqlstate = '42501';
  end;
  assert ok, 'RLS: user B could insert rows owned by user A';
end $$;
insert into storage.objects (bucket_id, name) values ('resumes', '22222222-2222-2222-2222-222222222222/resumes/x.pdf');
do $$ declare ok boolean; begin
  begin
    insert into storage.objects (bucket_id, name) values ('resumes', '11111111-1111-1111-1111-111111111111/resumes/x.pdf');
    ok := false;
  exception when others then ok := true;
  end;
  assert ok, 'Storage policy allowed writing into another user folder';
end $$;

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  assert (select title from public.jobs limit 1) = 'Engineer', 'RLS: user B modified user A job';
end $$;
-- Updating skills re-syncs children
update public.candidate_profiles set technical_skills = '{React}';
do $$ begin assert (select count(*) from public.candidate_skills) = 2, 'resync failed'; end $$;
-- Deleting a profile keeps matches (profile_id set null)
delete from public.candidate_profiles;
do $$ begin assert (select count(*) from public.job_matches where profile_id is null) = 1, 'match should survive profile delete'; end $$;
reset role;
select 'ALL DATABASE TESTS PASSED' as result;
