begin;

-- This change does not rewrite or remove Auth users, profiles or submissions.
create or replace function mambo_private.account_directory(p_username text, p_email text)
returns table (username text, auth_email text, contact_email text)
language sql stable security definer set search_path = '' as $$
  select a.username, u.email::text, case when address.synthetic then a.contact_email
    when u.email_confirmed_at is not null then address.email end
  from mambo_private.account_logins a join auth.users u on u.id = a.user_id
  cross join lateral (select lower(trim(u.email)) as email,
    u.email ~* '@accounts[.]mambo[.]invalid$' as synthetic) address
  where u.email is not null and (p_username is not null or p_email is not null)
    and (p_username is null or lower(a.username) = lower(p_username))
    and (p_email is null or p_email = case when address.synthetic then a.contact_email else address.email end)
  order by lower(a.username)
$$;

-- The Admin Auth API can write app_metadata after inserting auth.users. Handle both orders.
create or replace function mambo_private.assign_account_login()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  account jsonb := new.raw_app_meta_data->'mambo_login';
  password_signup boolean := coalesce(account->>'method' = 'password', false);
  verified_signup boolean := coalesce(account->>'method' = 'email', false);
  address text := lower(trim(account->>'email'));
begin
  if account->>'method' = 'native_email' then
    if coalesce(new.email,'') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
      or new.email ~* '@accounts[.]mambo[.]invalid$'
      or coalesce(account->>'username','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$'
      or lower(account->>'username') like 'mambo-legacy-%' then
      raise exception 'Invalid MamboOJ login metadata';
    end if;
    insert into mambo_private.account_logins (user_id, username) values (new.id, account->>'username')
      on conflict (user_id) do nothing;
  elsif tg_op = 'INSERT' and account is not null then
    if coalesce(new.email,'') !~ '^a[0-9a-f]{32}@accounts[.]mambo[.]invalid$'
      or (not password_signup and coalesce(address,'') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
      or (verified_signup and (char_length(address) > 254 or new.email_confirmed_at is null))
      or coalesce(account->>'username','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$'
      or lower(account->>'username') like 'mambo-legacy-%' then
      raise exception 'Invalid MamboOJ login metadata';
    end if;
    if verified_signup and exists (select 1 from mambo_private.account_directory(null, address)) then
      raise unique_violation using message = 'Email already linked to a MamboOJ account';
    end if;
    insert into mambo_private.account_logins (user_id, username, contact_email, signup_expires_at, email_signup)
    values (new.id, account->>'username', case when not password_signup then address end,
      case when password_signup or verified_signup then now() + interval '7 days' end, verified_signup);
  elsif new.email_confirmed_at is not null then
    perform mambo_private.assign_legacy_login(new.id, trim(new.raw_user_meta_data->>'display_name'));
  end if;
  return new;
end $$;

create trigger mambo_native_account_metadata after update of raw_app_meta_data on auth.users
  for each row when (new.raw_app_meta_data->'mambo_login'->>'method' = 'native_email')
  execute function mambo_private.assign_account_login();

-- Supabase administrators can still manually create a confirmed account.
create function mambo_private.require_managed_email_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.users u where u.id = new.id and u.email is not null and u.email_confirmed_at is null)
    and not exists (select 1 from mambo_private.account_logins a where a.user_id = new.id) then
    raise exception 'Register through MamboOJ' using errcode = '42501';
  end if;
  return null;
end $$;

create constraint trigger mambo_require_managed_email_signup after insert on auth.users
  deferrable initially deferred for each row execute function mambo_private.require_managed_email_signup();

-- Serialize competing claims for an address while legacy verified contacts coexist with native emails.
create function mambo_private.guard_native_email_claim()
returns trigger language plpgsql security definer set search_path = '' as $$
declare address text := lower(trim(new.email));
begin
  if address is null or address ~ '@accounts[.]mambo[.]invalid$' then return new; end if;
  if tg_op = 'UPDATE' and old.email is not distinct from new.email then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('mambo-auth-email:' || address, 0));
  if exists (
    select 1 from auth.users u where u.id <> new.id and lower(trim(u.email)) = address
    union all
    select 1 from mambo_private.account_logins a join auth.users u on u.id = a.user_id
    where a.user_id <> new.id and a.contact_email = address and u.email ~* '@accounts[.]mambo[.]invalid$'
  ) then
    raise unique_violation using message = 'Email already linked to a MamboOJ account';
  end if;
  return new;
end $$;

create function mambo_private.guard_legacy_email_claim()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('mambo-auth-email:' || new.contact_email, 0));
  if exists (select 1 from auth.users u where u.id <> new.user_id and lower(trim(u.email)) = new.contact_email) then
    raise unique_violation using message = 'Email already linked to a Supabase Auth account';
  end if;
  return new;
end $$;

create trigger mambo_guard_native_email before insert or update of email on auth.users
  for each row execute function mambo_private.guard_native_email_claim();
create trigger mambo_guard_legacy_email before insert or update of contact_email on mambo_private.account_logins
  for each row when (new.email_signup and new.contact_email is not null)
  execute function mambo_private.guard_legacy_email_claim();

revoke all on function mambo_private.require_managed_email_signup(), mambo_private.guard_native_email_claim(),
  mambo_private.guard_legacy_email_claim() from public, anon, authenticated;

-- Pause the old seven-day cleanup while accounts are being reviewed for migration.
do $$
declare job bigint;
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    for job in select jobid from cron.job where jobname = 'mambo-expired-signups' and active loop
      perform cron.alter_job(job, active := false);
    end loop;
  end if;
end $$;

commit;
