begin;

alter table mambo_private.account_logins add column if not exists signup_expires_at timestamptz;
create index if not exists account_signup_expiration on mambo_private.account_logins (signup_expires_at)
  where signup_expires_at is not null;

create or replace function mambo_private.assign_account_login()
returns trigger language plpgsql security definer set search_path = '' as $$
declare account jsonb := new.raw_app_meta_data->'mambo_login';
declare password_signup boolean := coalesce(account->>'method' = 'password', false);
begin
  if tg_op = 'INSERT' and account is not null then
    if coalesce(new.email,'') !~ '^a[0-9a-f]{32}@accounts[.]mambo[.]invalid$'
      or (not password_signup and coalesce(account->>'email','') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
      or coalesce(account->>'username','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$'
      or lower(account->>'username') like 'mambo-legacy-%' then
      raise exception 'Invalid MamboOJ login metadata';
    end if;
    insert into mambo_private.account_logins (user_id, username, contact_email, signup_expires_at)
    values (new.id, account->>'username',
      case when not password_signup then lower(account->>'email') end,
      case when password_signup then now() + interval '7 days' end);
  elsif new.email_confirmed_at is not null then
    perform mambo_private.assign_legacy_login(new.id, trim(new.raw_user_meta_data->>'display_name'));
  end if;
  return new;
end $$;

create or replace function mambo_private.account_directory(p_username text, p_email text)
returns table (username text, auth_email text, contact_email text)
language sql stable security definer set search_path = '' as $$
  select a.username, u.email::text, contact.address
  from mambo_private.account_logins a join auth.users u on u.id = a.user_id
  cross join lateral (
    select coalesce(a.contact_email, case when u.email_confirmed_at is not null
      and u.email !~ '^a[0-9a-f]{32}@accounts[.]mambo[.]invalid$' then lower(trim(u.email)) end) as address
  ) contact
  where u.email is not null
    and (p_username is not null or p_email is not null)
    and (p_username is null or lower(a.username) = lower(p_username))
    and (p_email is null or p_email = contact.address)
  order by lower(a.username)
$$;

create or replace function mambo_private.keep_approved_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update mambo_private.account_logins set signup_expires_at = null
    where user_id = new.id and signup_expires_at is not null;
  return new;
end $$;
create or replace trigger mambo_keep_approved_signup after update of enabled, is_admin on public.mambo_profiles
  for each row when (new.enabled or new.is_admin) execute function mambo_private.keep_approved_signup();

create or replace function mambo_private.purge_expired_signups()
returns integer language plpgsql security definer set search_path = '' as $$
declare removed integer;
begin
  with expired as materialized (
    select p.id
    from public.mambo_profiles p join mambo_private.account_logins a on a.user_id = p.id
    where a.signup_expires_at <= now() and not p.enabled and not p.is_admin
      and not exists (select 1 from public.mambo_submissions s where s.user_id = p.id)
    order by a.signup_expires_at
    limit 500
    for update of p skip locked
  )
  delete from auth.users u using expired where u.id = expired.id;
  get diagnostics removed = row_count;
  return removed;
end $$;

revoke all on function mambo_private.keep_approved_signup(), mambo_private.purge_expired_signups()
  from public, anon, authenticated;

-- Supabase provides pg_cron. Embedded PostgreSQL tests exercise the same cleanup directly.
do $migration$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('mambo-expired-signups', '*/15 * * * *',
      'select mambo_private.purge_expired_signups()');
  else
    raise notice 'pg_cron unavailable: schedule mambo_private.purge_expired_signups() before deploying';
  end if;
end $migration$;

commit;
