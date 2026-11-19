begin;

alter table public.mambo_profiles
  add column rejected boolean not null default false,
  add constraint mambo_profiles_rejection_check
    check (not rejected or (not enabled and not is_admin));

create or replace function mambo_private.mambo_set_member(p_id uuid, p_enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform mambo_private.require_admin();
  update public.mambo_profiles
  set enabled = p_enabled, rejected = false
  where id = p_id and not is_admin;
  if not found then
    raise exception 'Chỉ có thể đổi quyền truy cập của thành viên';
  end if;
end $$;

create function mambo_private.reject_member(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform mambo_private.require_admin();
  update public.mambo_profiles set rejected = true
  where id = p_id and not is_admin and not enabled;
  if not found then
    raise exception 'Chỉ có thể từ chối thành viên chưa được duyệt';
  end if;
end $$;

create function public.mambo_reject_member(p_id uuid)
returns void language sql security invoker set search_path = '' as $$
  select mambo_private.reject_member(p_id)
$$;

revoke all on function mambo_private.reject_member(uuid), public.mambo_reject_member(uuid)
  from public, anon, authenticated;
grant execute on function mambo_private.reject_member(uuid), public.mambo_reject_member(uuid)
  to authenticated;

commit;
