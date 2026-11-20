begin;

create or replace function public.mambo_submit_verified(
  p_user uuid, p_slug text, p_language text, p_source text, p_request uuid, p_contest uuid default null
)
returns uuid language plpgsql security definer
set search_path=''
set "request.jwt.claim.sub"=''
as $$
begin
  if p_user is null then raise exception 'Cần đăng nhập' using errcode='42501'; end if;
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  return public.mambo_submit(p_slug, p_language, p_source, p_request, p_contest);
end $$;

revoke all on function public.mambo_submit_verified(uuid,text,text,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.mambo_submit_verified(uuid,text,text,text,uuid,uuid) to service_role;
revoke all on function public.mambo_submit(text,text,text,uuid,uuid) from public,anon,authenticated;

commit;
