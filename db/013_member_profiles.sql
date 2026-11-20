begin;

alter table public.mambo_profiles add column if not exists username text;
update public.mambo_profiles p set username=a.username
from mambo_private.account_logins a where p.id=a.user_id and p.username is distinct from a.username;
create unique index if not exists mambo_profile_username on public.mambo_profiles (lower(username))
  where username is not null;

-- Auth creates the login mapping before creating a profile for a new user.
create or replace function mambo_private.new_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.mambo_profiles(id,handle,username)
  values(new.id,coalesce(nullif(left(new.raw_user_meta_data->>'display_name',60),''),'Mambo-'||left(new.id::text,8)),
    (select username from mambo_private.account_logins where user_id=new.id))
  on conflict do nothing;
  return new;
end $$;

create or replace function mambo_private.sync_profile_username() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='DELETE' then
    update public.mambo_profiles set username=null where id=old.user_id;
    return old;
  end if;
  update public.mambo_profiles set username=new.username where id=new.user_id and username is distinct from new.username;
  return new;
end $$;
create or replace trigger mambo_sync_profile_username
after insert or delete or update of username on mambo_private.account_logins
for each row execute function mambo_private.sync_profile_username();

create table if not exists mambo_private.profile_avatars (
  user_id uuid primary key references public.mambo_profiles(id) on delete cascade,
  image text not null check (octet_length(image)<=65560)
);
alter table mambo_private.profile_avatars enable row level security;
revoke all on mambo_private.profile_avatars from public,anon,authenticated;

create or replace function public.mambo_profile_by_name(p_name text)
returns table(id uuid,username text,handle text,created_at timestamptz,enabled boolean,is_admin boolean)
language sql stable security invoker set search_path='' as $$
  select p.id,p.username,p.handle,p.created_at,p.enabled,p.is_admin
  from public.mambo_profiles p
  where p.id=(case when p_name ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then p_name::uuid end)
     or lower(p.username)=lower(p_name)
  limit 1
$$;

create or replace function mambo_private.profile_avatar(p_user uuid) returns text
language sql stable security definer set search_path='' as $$
  select a.image from mambo_private.profile_avatars a join public.mambo_profiles p on p.id=a.user_id
  where a.user_id=p_user and (a.user_id=auth.uid() or public.mambo_admin() or (p.enabled and public.mambo_member()))
$$;
create or replace function public.mambo_profile_avatar(p_user uuid) returns text
language sql stable security invoker set search_path='' as $$
  select mambo_private.profile_avatar(p_user)
$$;

create or replace function mambo_private.set_profile_avatar(p_image text) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); payload bytea;
begin
  if not public.mambo_member() then
    raise exception 'Cần tài khoản đã duyệt' using errcode='42501';
  end if;
  if p_image is null then
    delete from mambo_private.profile_avatars where user_id=u;
    return;
  end if;
  if octet_length(p_image)>65560 or p_image !~ '^data:image/(webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'Ảnh đại diện không hợp lệ';
  end if;
  payload:=decode(split_part(p_image,',',2),'base64');
  if (p_image like 'data:image/webp;%' and
        (substring(payload from 1 for 4)<>decode('52494646','hex') or substring(payload from 9 for 4)<>decode('57454250','hex')))
    or (p_image like 'data:image/png;%' and substring(payload from 1 for 8)<>decode('89504e470d0a1a0a','hex'))
    or (p_image like 'data:image/jpeg;%' and substring(payload from 1 for 3)<>decode('ffd8ff','hex')) then
    raise exception 'Ảnh đại diện không hợp lệ';
  end if;
  insert into mambo_private.profile_avatars(user_id,image) values (u,p_image)
  on conflict(user_id) do update set image=excluded.image;
end $$;
create or replace function public.mambo_update_profile(p_handle text,p_avatar_changed boolean,p_image text)
returns void language plpgsql security invoker set search_path='' as $$
begin
  if p_avatar_changed then perform mambo_private.set_profile_avatar(p_image); end if;
  perform public.mambo_rename(p_handle);
end $$;

create or replace function public.mambo_profile_activity(p_user uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
  with clock as (select (now() at time zone 'Asia/Ho_Chi_Minh')::date today),
  eligible as (
    select slug,verdict,state,score,created_at from public.mambo_submissions where user_id=p_user
  ), per_problem as (
    select slug,bool_or(verdict='AC') is_solved,max(score) best_score,count(*) attempts
    from eligible group by slug
  ), daily as (
    select (created_at at time zone 'Asia/Ho_Chi_Minh')::date as activity_date,count(*) as submissions
    from eligible,clock where created_at>=((date_trunc('week',today::timestamp)::date-357)::timestamp at time zone 'Asia/Ho_Chi_Minh')
    group by 1
  ), verdicts as (
    select coalesce(verdict,state) result,count(*) total from eligible group by 1
  )
  select jsonb_build_object(
    'today', (select today from clock),
    'total', (select count(*) from eligible),
    'points', coalesce((select sum(a.best_score*coalesce((p.info->>'points')::numeric,100)/100)
      from per_problem a join public.mambo_problems p on p.slug=a.slug
      where p.published and not p.archived),0),
    'problems', coalesce((select jsonb_object_agg(slug,jsonb_build_object(
      'solved',coalesce(is_solved,false),'bestScore',best_score,'attempts',attempts)) from per_problem),'{}'::jsonb),
    'days',coalesce((select jsonb_object_agg(activity_date,submissions) from daily),'{}'::jsonb),
    'verdicts',coalesce((select jsonb_object_agg(result,total) from verdicts),'{}'::jsonb)
  )
$$;

create or replace function public.mambo_standings_with_usernames(p_contest uuid default null)
returns table(user_id uuid,username text,handle text,solved int,points numeric,penalty int,place bigint)
language sql stable security invoker set search_path='' as $$
  select s.user_id,p.username,s.handle,s.solved,s.points,s.penalty,s.place
  from public.mambo_standings(p_contest) s left join public.mambo_profiles p on p.id=s.user_id
  order by s.place,s.handle,s.user_id
$$;

revoke all on function mambo_private.sync_profile_username() from public,anon,authenticated;
revoke all on function public.mambo_profile_by_name(text), public.mambo_profile_avatar(uuid),
  public.mambo_update_profile(text,boolean,text), public.mambo_profile_activity(uuid),
  public.mambo_standings_with_usernames(uuid), mambo_private.profile_avatar(uuid),
  mambo_private.set_profile_avatar(text) from public,anon,authenticated;
grant execute on function public.mambo_profile_by_name(text), public.mambo_profile_avatar(uuid),
  public.mambo_update_profile(text,boolean,text), public.mambo_profile_activity(uuid),
  public.mambo_standings_with_usernames(uuid), mambo_private.profile_avatar(uuid),
  mambo_private.set_profile_avatar(text) to authenticated;

commit;
