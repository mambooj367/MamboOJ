begin;

-- Public visitors can read published CSES problems only.
grant select on public.mambo_problems to anon;
alter policy problem_read on public.mambo_problems to authenticated using (
  (select public.mambo_admin()) or (slug !~* '^TDDL(26)?_' and public.mambo_visible(slug))
);
drop policy if exists public_cses_read on public.mambo_problems;
create policy public_cses_read on public.mambo_problems for select to anon
  using (published and not archived and slug ~ '^CSES[1-9][0-9]{0,6}$');

create or replace function public.mambo_visible(p_slug text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.mambo_problems p where p.slug=p_slug and
   (public.mambo_admin() or (auth.uid() is not null and p.slug !~* '^TDDL(26)?_' and
     not p.archived and (p.published or (public.mambo_member() and exists(
       select 1 from public.mambo_contest_problems cp join public.mambo_contests c on c.id=cp.contest_id
       where cp.slug=p.slug and c.starts_at<=now()
     ))))))
$$;

alter policy problem_catalog_read on public.mambo_problem_catalogs
  using ((select public.mambo_admin()));

alter policy lineup_read on public.mambo_contest_problems using (
  public.mambo_admin() or (slug !~* '^TDDL(26)?_' and public.mambo_member() and exists(
    select 1 from public.mambo_contests c where c.id=contest_id and c.starts_at<=now()
  ))
);

commit;
