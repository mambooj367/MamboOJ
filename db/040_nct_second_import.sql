begin;

create or replace function mambo_private.can_access_ranked_problem(p_slug text,p_user uuid)
returns boolean language sql stable security invoker set search_path='' as $$
  select case when p_slug ~* '^NCT2627II?_' then exists (
    select 1 from public.mambo_profiles p
    where p.id=p_user and p.enabled and (p.is_admin or p.banner_rank='orz')
  ) else true end
$$;

alter policy nct_lineup_read on public.mambo_contest_problems
  using (slug !~* '^NCT2627II?_' or public.mambo_visible(slug));
alter policy nct_submission_read on public.mambo_submissions
  using (slug !~* '^NCT2627II?_' or user_id=(select auth.uid()) or public.mambo_visible(slug));

create or replace function public.mambo_import_nct_ii_problem(
  p_info jsonb,p_tests jsonb,p_weights jsonb,p_publish boolean
)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  slug_ text := p_info->>'slug';
  points_ int;
  weights_ jsonb;
begin
  perform mambo_private.require_admin();
  select exam.points,exam.weights into points_,weights_
  from (values
    ('NCT2627II_DIENMT',6,'{"1":40,"2":40,"3":20}'::jsonb),
    ('NCT2627II_DENLONG',5,'{"1":40,"2":30,"3":20,"4":10}'::jsonb),
    ('NCT2627II_THONGTIN',5,'{"1":25,"2":25,"3":25,"4":25}'::jsonb),
    ('NCT2627II_BANGSO',4,'{"1":20,"2":30,"3":30,"4":20}'::jsonb)
  ) as exam(slug,points,weights) where exam.slug=slug_;
  if not found then raise exception 'Mã bài NCT Lần II không hợp lệ'; end if;

  -- Same lock as save_problem. Imported codes are create-only, including archived rows.
  perform pg_advisory_xact_lock(hashtextextended(slug_,733));
  if exists(select 1 from public.mambo_problems where slug=slug_) then return false; end if;

  if p_weights is distinct from weights_ or jsonb_typeof(p_tests) is distinct from 'array'
     or p_publish is null then
    raise exception 'Nhóm điểm, bộ test hoặc trạng thái công bố NCT Lần II không hợp lệ';
  end if;
  if jsonb_array_length(p_tests) <> 40 or exists(
    select 1 from jsonb_each_text(weights_) as g(id,weight)
    where (select count(*) from jsonb_array_elements(p_tests) t where t->>'group_no'=g.id)
          <> g.weight::int * 40 / 100
  ) then raise exception 'Số lượng test theo nhóm NCT Lần II không hợp lệ'; end if;

  perform mambo_private.save_problem(
    (p_info - 'rating') || jsonb_build_object('points',points_),p_tests,weights_,p_publish
  );
  return true;
end $$;
revoke all on function public.mambo_import_nct_ii_problem(jsonb,jsonb,jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function public.mambo_import_nct_ii_problem(jsonb,jsonb,jsonb,boolean) to authenticated;

commit;
