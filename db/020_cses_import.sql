begin;

do $$
begin
  if to_regprocedure('public.mambo_save_rated_problem(jsonb,jsonb,jsonb,boolean)') is null then
    raise exception 'Cần chạy migration 019 trước khi nhập CSES';
  end if;
end $$;

create or replace function public.mambo_import_cses_problem(p_info jsonb,p_tests jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare task_id text:=p_info->>'cses_id'; slug_ text:=p_info->>'slug';
begin
  perform mambo_private.require_admin();
  if task_id is null or task_id !~ '^[1-9][0-9]{0,6}$'
    or slug_ is distinct from ('CSES' || task_id) or nullif(p_info->>'cses_group','') is null then
    raise exception 'Mã bài CSES không hợp lệ';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(slug_,733));
  if exists(select 1 from public.mambo_problems where slug=slug_ or info->>'cses_id'=task_id) then
    return false;
  end if;
  perform mambo_private.save_problem(p_info,p_tests,'{"1":100}'::jsonb,true);
  return true;
end $$;

revoke all on function public.mambo_import_cses_problem(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.mambo_import_cses_problem(jsonb,jsonb) to authenticated;

commit;
