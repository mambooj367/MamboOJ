begin;

-- Keep only the per-account submission cooldown. Duplicate-source rejection,
-- per-minute/per-hour caps, strikes and temporary account locks are removed.
create or replace function mambo_private.check_submission_guard(
  p_user uuid, p_slug text, p_language text, p_source text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  policy mambo_private.submission_policy%rowtype;
  guard mambo_private.submission_guard%rowtype;
  retry_seconds integer := 0;
begin
  select * into policy from mambo_private.submission_policy where singleton;
  if not found then return '{}'::jsonb; end if;

  insert into mambo_private.submission_guard(user_id) values(p_user)
    on conflict (user_id) do nothing;
  select * into guard from mambo_private.submission_guard where user_id=p_user for update;

  if policy.enabled and guard.last_submitted_at is not null
    and guard.last_submitted_at + make_interval(secs => policy.min_interval_seconds) > now() then
    retry_seconds := greatest(1, ceil(extract(epoch from
      (guard.last_submitted_at + make_interval(secs => policy.min_interval_seconds) - now())))::integer);
    update mambo_private.submission_guard
      set retry_until=guard.last_submitted_at + make_interval(secs => policy.min_interval_seconds),
          updated_at=now()
      where user_id=p_user;
    return jsonb_build_object(
      'error', format('Vui lòng chờ %s giây trước khi nộp bài tiếp theo.', retry_seconds),
      'retry_after', retry_seconds, 'kind', 'cooldown');
  end if;

  update mambo_private.submission_guard
    set last_submitted_at=now(), last_source_hash=sha256(convert_to(p_source,'UTF8')),
        last_slug=p_slug, last_language=p_language, retry_until=null,
        locked_until=null, strikes=0, strike_window_start=null,
        last_reason=null, updated_at=now()
    where user_id=p_user;
  return '{}'::jsonb;
end $$;

-- Release accounts locked by the previous guard and clear stale strike data.
update mambo_private.submission_guard
set locked_until=null, retry_until=null, strikes=0, strike_window_start=null,
    blocked_count=0, last_reason=null, updated_at=now()
where locked_until is not null or retry_until is not null or strikes <> 0
   or strike_window_start is not null or blocked_count <> 0 or last_reason is not null;

update mambo_private.submission_policy
set enabled=true, duplicate_window_seconds=0, updated_at=now()
where singleton;

commit;
