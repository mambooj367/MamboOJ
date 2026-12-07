begin;
drop policy if exists public_cses_read on public.mambo_problems;
drop function if exists public.mambo_import_cses_problem(jsonb,jsonb);

-- Lock problem rows before removing their dependants so new submissions
-- cannot reference a test revision while it is being removed.
create temporary table removed_cses_slugs (slug text primary key) on commit drop;
insert into removed_cses_slugs
select slug from public.mambo_problems
where slug ~* '^CSES[0-9]+$'
   or coalesce(info->>'source','') ~* '^https?://(www\.)?cses\.fi(/|$)'
for update;

delete from public.mambo_contest_problems where slug in (select slug from removed_cses_slugs);
-- Removing submissions cascades to judge jobs, including submitted source.
delete from public.mambo_submissions where slug in (select slug from removed_cses_slugs);
delete from mambo_private.testsets where slug in (select slug from removed_cses_slugs);
delete from public.mambo_problems where slug in (select slug from removed_cses_slugs);

-- Standings are calculated from the remaining submissions at read time.
notify pgrst, 'reload schema';
commit;
