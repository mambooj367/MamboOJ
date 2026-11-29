begin;

-- Server-side anti-abuse guard for submissions. The web client cannot bypass
-- these checks because they run inside mambo_private.submit_as.
create table if not exists mambo_private.submission_policy (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default true,
  min_interval_seconds integer not null default 15
    check (min_interval_seconds between 0 and 3600),
  duplicate_window_seconds integer not null default 300
    check (duplicate_window_seconds between 0 and 86400),
  max_per_minute integer not null default 6
    check (max_per_minute between 1 and 600),
  max_per_hour integer not null default 60
    check (max_per_hour between 1 and 10000),
  strike_window_seconds integer not null default 3600
    check (strike_window_seconds between 60 and 86400),
  strike_limit integer not null default 3
    check (strike_limit between 1 and 100),
  lock_minutes integer not null default 15
    check (lock_minutes between 1 and 10080),
  updated_at timestamptz not null default now()
);
alter table mambo_private.submission_policy enable row level security;
revoke all on mambo_private.submission_policy from public, anon, authenticated, service_role;
insert into mambo_private.submission_policy (singleton) values (true)
  on conflict (singleton) do nothing;

create table if not exists mambo_private.submission_guard (
  user_id uuid primary key references public.mambo_profiles(id) on delete cascade,
  last_submitted_at timestamptz,
  last_source_hash bytea,
  last_slug text,
  last_language text,
  strikes integer not null default 0,
  strike_window_start timestamptz,
  locked_until timestamptz,
  retry_until timestamptz,
  blocked_count integer not null default 0,
  last_reason text,
  updated_at timestamptz not null default now()
);
alter table mambo_private.submission_guard enable row level security;
revoke all on mambo_private.submission_guard from public, anon, authenticated, service_role;
create index if not exists mambo_submission_guard_locked
  on mambo_private.submission_guard (locked_until) where locked_until is not null;

-- The return value is JSON so a rejected attempt can persist its strike in the
-- same transaction. Raising here would roll the strike back.
create or replace function mambo_private.check_submission_guard(
  p_user uuid, p_slug text, p_language text, p_source text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  policy mambo_private.submission_policy%rowtype;
  guard mambo_private.submission_guard%rowtype;
  source_hash bytea := sha256(convert_to(p_source,'UTF8'));
  minute_count integer;
  hour_count integer;
  minute_oldest timestamptz;
  hour_oldest timestamptz;
  retry_seconds integer := 0;
  next_strikes integer;
  lock_until timestamptz;
  violation text;
  violation_kind text := '';
begin
  select * into policy from mambo_private.submission_policy where singleton;
  if not found then return '{}'::jsonb; end if;

  insert into mambo_private.submission_guard(user_id) values(p_user)
    on conflict (user_id) do nothing;
  select * into guard from mambo_private.submission_guard where user_id=p_user for update;

  if policy.enabled and guard.locked_until is not null and guard.locked_until > now() then
    retry_seconds := greatest(1, ceil(extract(epoch from (guard.locked_until-now())))::integer);
    update mambo_private.submission_guard
      set blocked_count=blocked_count+1, last_reason='locked', retry_until=guard.locked_until, updated_at=now()
      where user_id=p_user;
    return jsonb_build_object(
      'error', format('Tài khoản đang tạm khoá nộp bài. Hãy thử lại sau %s phút.',
        greatest(1, ceil(retry_seconds/60.0)::integer)),
      'retry_after', retry_seconds, 'locked_until', guard.locked_until, 'kind', 'locked');
  end if;

  if guard.locked_until is not null and guard.locked_until <= now() then
    update mambo_private.submission_guard
      set locked_until=null, retry_until=null, strikes=0, strike_window_start=null, updated_at=now()
      where user_id=p_user;
    guard.locked_until := null;
    guard.retry_until := null;
    guard.strikes := 0;
    guard.strike_window_start := null;
  end if;

  select count(*), min(created_at) into minute_count, minute_oldest
    from public.mambo_submissions
    where user_id=p_user and created_at > now() - interval '1 minute';
  select count(*), min(created_at) into hour_count, hour_oldest
    from public.mambo_submissions
    where user_id=p_user and created_at > now() - interval '1 hour';

  if minute_count >= policy.max_per_minute then
    violation_kind := 'rate';
    retry_seconds := greatest(1, ceil(extract(epoch from
      (minute_oldest + interval '1 minute' - now())))::integer);
    violation := format('Đã đạt giới hạn %s bài mỗi phút. Hãy thử lại sau.', policy.max_per_minute);
  elsif hour_count >= policy.max_per_hour then
    violation_kind := 'rate';
    retry_seconds := greatest(1, ceil(extract(epoch from
      (hour_oldest + interval '1 hour' - now())))::integer);
    violation := format('Đã đạt giới hạn %s bài mỗi giờ. Hãy thử lại sau.', policy.max_per_hour);
  elsif policy.enabled and guard.last_submitted_at is not null
    and guard.last_submitted_at + make_interval(secs => policy.min_interval_seconds) > now() then
    violation_kind := 'cooldown';
    retry_seconds := greatest(1, ceil(extract(epoch from
      (guard.last_submitted_at + make_interval(secs => policy.min_interval_seconds) - now())))::integer);
    violation := format('Vui lòng chờ %s giây trước khi nộp bài tiếp theo.', retry_seconds);
  elsif policy.enabled and policy.duplicate_window_seconds > 0
    and guard.last_source_hash = source_hash
    and guard.last_slug = p_slug
    and guard.last_language = p_language
    and guard.last_submitted_at > now() - make_interval(secs => policy.duplicate_window_seconds) then
    violation_kind := 'duplicate';
    -- Editing the source is the fix, so only the normal cooldown is reported.
    retry_seconds := greatest(1, ceil(extract(epoch from
      (guard.last_submitted_at + make_interval(secs => policy.min_interval_seconds) - now())))::integer);
    violation := 'Mã nguồn này vừa được nộp cho cùng bài. Hãy sửa mã trước khi nộp lại.';
  end if;

  if violation is not null then
    if not policy.enabled then
      return jsonb_build_object('error', violation, 'retry_after', retry_seconds, 'kind', violation_kind);
    end if;

    if guard.strike_window_start is null
      or guard.strike_window_start < now() - make_interval(secs => policy.strike_window_seconds) then
      next_strikes := 1;
      guard.strike_window_start := now();
    else
      next_strikes := guard.strikes + 1;
    end if;

    if next_strikes >= policy.strike_limit then
      lock_until := now() + make_interval(mins => policy.lock_minutes);
      update mambo_private.submission_guard
        set strikes=0, strike_window_start=null, locked_until=lock_until, retry_until=lock_until,
            blocked_count=blocked_count+1, last_reason=violation, updated_at=now()
        where user_id=p_user;
      return jsonb_build_object(
        'error', format('Phát hiện nộp bài tự động. Tài khoản bị tạm khoá %s phút.', policy.lock_minutes),
        'retry_after', policy.lock_minutes * 60, 'locked_until', lock_until, 'kind', 'locked');
    end if;

    update mambo_private.submission_guard
      set strikes=next_strikes, strike_window_start=guard.strike_window_start,
          retry_until=now() + make_interval(secs => retry_seconds),
          blocked_count=blocked_count+1, last_reason=violation, updated_at=now()
      where user_id=p_user;
    return jsonb_build_object('error', violation, 'retry_after', retry_seconds, 'kind', violation_kind);
  end if;

  update mambo_private.submission_guard
    set last_submitted_at=now(), last_source_hash=source_hash, last_slug=p_slug,
        last_language=p_language, retry_until=null, updated_at=now()
    where user_id=p_user;
  return '{}'::jsonb;
end $$;

drop function if exists public.mambo_submit(text,text,text,uuid,uuid);
drop function if exists public.mambo_submit_verified(uuid,text,text,text,uuid,uuid);
drop function if exists mambo_private.submit_as(uuid,text,text,text,uuid,uuid);

create function mambo_private.submit_as(
  p_user uuid,p_slug text,p_language text,p_source text,p_request uuid,p_contest uuid
)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  member_admin boolean;
  previous uuid;
  problem public.mambo_problems%rowtype;
  result uuid;
  guard_result jsonb;
begin
 select is_admin into member_admin from public.mambo_profiles where id=p_user and enabled for share;
 if not found then raise exception 'Tài khoản chưa được duyệt' using errcode='42501'; end if;
 if (p_slug ~* '^TDDL(26)?_' and not member_admin) or not mambo_private.can_access_ranked_problem(p_slug,p_user) then
   raise exception 'Bài không mở' using errcode='42501';
 end if;
 if p_request is null or p_language is null or p_language not in ('cpp11','cpp14','cpp17','cpp20','cpp23','py3') or coalesce(octet_length(p_source),0) not between 1 and 65536 then raise exception 'Ngôn ngữ, nội dung hoặc mã yêu cầu không hợp lệ'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,732));
 select j.id into previous from mambo_private.jobs j join public.mambo_submissions s using(id) where j.user_id=p_user and j.request_id=p_request;
 if previous is not null then
  if not exists(select 1 from mambo_private.jobs j join public.mambo_submissions s using(id) where j.id=previous and j.source=p_source and s.language=p_language and s.slug=p_slug and s.contest_id is not distinct from p_contest) then raise exception 'Mã yêu cầu đã dùng cho bài nộp khác'; end if;
  return jsonb_build_object('id', previous);
 end if;
 select * into problem from public.mambo_problems where slug=p_slug and not archived for share;
 if not found or (not member_admin and not problem.published and not exists (
   select 1 from public.mambo_contest_problems cp join public.mambo_contests c on c.id=cp.contest_id
   where cp.slug=p_slug and c.starts_at<=now()
 )) then raise exception 'Bài không mở'; end if;
 if p_contest is null and not problem.published then raise exception 'Hãy nộp trong kỳ thi'; end if;
 if p_contest is not null and not exists(select 1 from public.mambo_contests c join public.mambo_contest_problems cp on cp.contest_id=c.id where cp.slug=p_slug and c.id=p_contest and now()>=c.starts_at and now()<c.ends_at) then raise exception 'Bài hoặc thời gian thi không hợp lệ'; end if;
 if p_language='cpp23' and not exists(select 1 from mambo_private.worker where languages ? 'cpp23') then raise exception 'Worker chưa xác nhận hỗ trợ GNU C++23'; end if;
 guard_result := mambo_private.check_submission_guard(p_user,p_slug,p_language,p_source);
 if guard_result ? 'error' then return guard_result; end if;
 insert into public.mambo_submissions(user_id,slug,revision,contest_id,language) values(p_user,p_slug,problem.revision,p_contest,p_language) returning id into result;
 insert into mambo_private.jobs(id,user_id,request_id,source) values(result,p_user,p_request,p_source);
 return jsonb_build_object('id', result);
end $$;
revoke all on function mambo_private.submit_as(uuid,text,text,text,uuid,uuid) from public,anon,authenticated,service_role;

create function public.mambo_submit(p_slug text,p_language text,p_source text,p_request uuid,p_contest uuid default null)
returns jsonb language sql security definer set search_path='' as $$
  select mambo_private.submit_as(auth.uid(),p_slug,p_language,p_source,p_request,p_contest)
$$;
create function public.mambo_submit_verified(
  p_user uuid,p_slug text,p_language text,p_source text,p_request uuid,p_contest uuid default null
)
returns jsonb language sql security definer set search_path='' as $$
  select mambo_private.submit_as(p_user,p_slug,p_language,p_source,p_request,p_contest)
$$;
revoke all on function public.mambo_submit(text,text,text,uuid,uuid),
  public.mambo_submit_verified(uuid,text,text,text,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.mambo_submit_verified(uuid,text,text,text,uuid,uuid) to service_role;

create or replace function mambo_private.submit_status(p_user uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'enabled', p.enabled,
    'locked_until', case when p.enabled then g.locked_until end,
    'retry_until', case when p.enabled then g.retry_until end,
    'next_allowed_at', case when not p.enabled or g.last_submitted_at is null then null
      else g.last_submitted_at + make_interval(secs => p.min_interval_seconds) end,
    'strikes', coalesce(g.strikes,0),
    'blocked_count', coalesce(g.blocked_count,0)
  )
  from mambo_private.submission_policy p
  left join mambo_private.submission_guard g on g.user_id=p_user
  where p.singleton
$$;
create or replace function public.mambo_submit_status()
returns jsonb language sql security definer set search_path='' as $$
  select mambo_private.submit_status(auth.uid())
$$;

create or replace function mambo_private.submission_guards()
returns table (user_id uuid, locked_until timestamptz, retry_until timestamptz,
  strikes integer, blocked_count integer, last_reason text, last_submitted_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  perform mambo_private.require_admin();
  return query
    select g.user_id, g.locked_until, g.retry_until, g.strikes, g.blocked_count,
      g.last_reason, g.last_submitted_at
    from mambo_private.submission_guard g
    where g.locked_until is not null or g.blocked_count > 0
    order by g.locked_until desc nulls last, g.blocked_count desc, g.user_id
    limit 500;
end $$;
create or replace function public.mambo_submission_guards()
returns table (user_id uuid, locked_until timestamptz, retry_until timestamptz,
  strikes integer, blocked_count integer, last_reason text, last_submitted_at timestamptz)
language sql security definer set search_path='' as $$
  select * from mambo_private.submission_guards()
$$;

create or replace function mambo_private.unlock_submissions(p_user uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  perform mambo_private.require_admin();
  update mambo_private.submission_guard
    set locked_until=null, retry_until=null, strikes=0, strike_window_start=null,
        last_reason=null, updated_at=now()
    where user_id=p_user;
  return found;
end $$;
create or replace function public.mambo_unlock_submissions(p_user uuid)
returns boolean language sql security definer set search_path='' as $$
  select mambo_private.unlock_submissions(p_user)
$$;

revoke all on function mambo_private.check_submission_guard(uuid,text,text,text),
  mambo_private.submit_status(uuid), mambo_private.submission_guards(),
  mambo_private.unlock_submissions(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.mambo_submit_status(), public.mambo_submission_guards(),
  public.mambo_unlock_submissions(uuid) from public, anon, authenticated;
grant execute on function public.mambo_submit_status() to authenticated;
grant execute on function public.mambo_submission_guards(),
  public.mambo_unlock_submissions(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
