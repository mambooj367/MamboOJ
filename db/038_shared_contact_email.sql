begin;

create or replace function mambo_private.account_directory(p_username text, p_email text)
returns table (username text, auth_email text, contact_email text)
language sql stable security definer set search_path = '' as $$
  select a.username, u.email::text, contact.email
  from mambo_private.account_logins a join auth.users u on u.id = a.user_id
  cross join lateral (select lower(trim(u.email)) as email,
    u.email ~* '@accounts[.]mambo[.]invalid$' as synthetic) address
  cross join lateral (select case when u.email_confirmed_at is not null then
    case when address.synthetic then a.contact_email else address.email end end as email) contact
  where u.email is not null and (p_username is not null or p_email is not null)
    and (p_username is null or lower(a.username) = lower(p_username))
    and (p_email is null or p_email = contact.email
      or (not address.synthetic and p_email = address.email))
  order by lower(a.username)
$$;

-- Only the internal Auth email and username are unique. Keep old Auth users and profile IDs.
drop index mambo_private.account_email_signup_unique;
drop trigger mambo_guard_legacy_email on mambo_private.account_logins;
drop function mambo_private.guard_legacy_email_claim();

create or replace function mambo_private.guard_native_email_claim()
returns trigger language plpgsql security definer set search_path = '' as $$
declare address text := lower(trim(new.email));
begin
  if address is null or address ~ '@accounts[.]mambo[.]invalid$' then return new; end if;
  if tg_op = 'UPDATE' and old.email is not distinct from new.email then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('mambo-auth-email:' || address, 0));
  if exists (
    select 1 from auth.users u where u.id <> new.id and lower(trim(u.email)) = address
  ) then
    raise unique_violation using message = 'Email already linked to a MamboOJ account';
  end if;
  return new;
end $$;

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
  elsif account->>'method' = 'shared_email' then
    if coalesce(new.email,'') !~ '^a[0-9a-f]{32}@accounts[.]mambo[.]invalid$'
      or coalesce(address,'') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
      or char_length(address) > 254 or address ~ '@accounts[.]mambo[.]invalid$'
      or coalesce(account->>'username','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$'
      or lower(account->>'username') like 'mambo-legacy-%' then
      raise exception 'Invalid MamboOJ login metadata';
    end if;
    insert into mambo_private.account_logins (user_id, username, contact_email, email_signup)
    values (new.id, account->>'username', address, true) on conflict (user_id) do nothing;
  elsif tg_op = 'INSERT' and account is not null then
    if coalesce(new.email,'') !~ '^a[0-9a-f]{32}@accounts[.]mambo[.]invalid$'
      or (not password_signup and coalesce(address,'') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
      or (verified_signup and (char_length(address) > 254 or new.email_confirmed_at is null))
      or coalesce(account->>'username','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$'
      or lower(account->>'username') like 'mambo-legacy-%' then
      raise exception 'Invalid MamboOJ login metadata';
    end if;
    insert into mambo_private.account_logins (user_id, username, contact_email, signup_expires_at, email_signup)
    values (new.id, account->>'username', case when not password_signup then address end,
      case when password_signup or verified_signup then now() + interval '7 days' end, verified_signup);
  elsif new.email_confirmed_at is not null then
    perform mambo_private.assign_legacy_login(new.id, trim(new.raw_user_meta_data->>'display_name'));
  end if;
  return new;
end $$;

drop trigger mambo_native_account_metadata on auth.users;
create trigger mambo_native_account_metadata after update of raw_app_meta_data on auth.users
  for each row when (new.raw_app_meta_data->'mambo_login'->>'method' in ('native_email','shared_email'))
  execute function mambo_private.assign_account_login();

create or replace function mambo_private.account_email_link(p_user uuid, p_digest text, p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  account_name text;
  address text := lower(trim(p_email));
begin
  -- Serialize requests and confirmations for the same account.
  select username into account_name
  from mambo_private.account_logins where user_id = p_user for update;
  if not found then return 'unavailable'; end if;

  if p_email is null then
    select email into address from mambo_private.account_email_links
    where user_id = p_user and digest = p_digest and expires_at > now();
    if not found then return 'invalid_link'; end if;
  elsif char_length(address) > 254 or address ~ '@accounts[.]mambo[.]invalid$' or address !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    return 'invalid_input';
  end if;

  if exists (select 1 from mambo_private.account_directory(account_name, null) where contact_email is not null) then
    return 'email_already_linked';
  end if;

  if p_email is not null then
    insert into mambo_private.account_email_links (user_id, digest, email, expires_at)
    values (p_user, p_digest, address, now() + interval '30 minutes')
    on conflict (user_id) do update set
      digest = excluded.digest, email = excluded.email, expires_at = excluded.expires_at;
  else
    update mambo_private.account_logins set contact_email = address, email_signup = true
    where user_id = p_user;
    delete from mambo_private.account_email_links where user_id = p_user;
  end if;
  return 'ok';
end $$;

create table mambo_private.account_activations (
  username_key text not null,
  email text not null,
  username text not null,
  user_id uuid references mambo_private.account_logins(user_id) on delete cascade,
  digest text not null unique check (digest ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  primary key (username_key, email)
);
create index account_activation_expiry on mambo_private.account_activations (expires_at);
create index account_activation_user on mambo_private.account_activations (user_id) where user_id is not null;
alter table mambo_private.account_activations enable row level security;
revoke all on mambo_private.account_activations from public, anon, authenticated;

-- Existing unconfirmed native accounts can request a fresh link for the same UID.
-- A new registration gains an Auth user only after consuming a challenge.
create function mambo_private.issue_account_activation(p_username text, p_email text, p_digest text, p_resend boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  existing record;
  issued boolean;
begin
  if coalesce(p_username, '') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$'
    or lower(p_username) like 'mambo-legacy-%'
    or coalesce(p_email, '') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    or p_email <> lower(p_email) or char_length(p_email) > 254
    or p_email ~ '@accounts[.]mambo[.]invalid$' then return false;
  end if;

  delete from mambo_private.account_activations where expires_at < now() - interval '7 days';

  select a.user_id, a.username, lower(trim(u.email)) as email, u.email_confirmed_at into existing
  from mambo_private.account_logins a join auth.users u on u.id = a.user_id
  where lower(a.username) = lower(p_username);

  if existing.user_id is not null then
    if existing.email is distinct from p_email or existing.email_confirmed_at is not null then return false; end if;
    p_username := existing.username;
  elsif p_resend then
    select a.username into p_username from mambo_private.account_activations a
    where a.username_key = lower(p_username) and a.email = p_email and a.user_id is null;
    if not found then return false; end if;
  end if;

  insert into mambo_private.account_activations as a
    (username_key, email, username, user_id, digest, expires_at)
  values (lower(p_username), p_email, p_username, existing.user_id, p_digest, now() + interval '30 minutes')
  on conflict (username_key, email) do update
  set username = excluded.username, user_id = excluded.user_id, digest = excluded.digest,
    expires_at = excluded.expires_at, consumed_at = null
  where a.consumed_at is null or a.consumed_at < now() - interval '1 minute'
  returning true into issued;
  return coalesce(issued, false);
end $$;

create function mambo_private.consume_account_activation(p_digest text)
returns table (username text, email text, user_id uuid)
language sql security definer set search_path = '' as $$
  update mambo_private.account_activations a set consumed_at = now()
  where a.digest = p_digest and a.expires_at > now() and a.consumed_at is null
    and (
      (a.user_id is null and not exists (
        select 1 from mambo_private.account_logins l where lower(l.username) = a.username_key
      ))
      or exists (
        select 1 from mambo_private.account_logins l join auth.users u on u.id = l.user_id
        where l.user_id = a.user_id and lower(l.username) = a.username_key
          and lower(trim(u.email)) = a.email and u.email_confirmed_at is null
      )
    )
  returning a.username, a.email, a.user_id
$$;

create function public.mambo_issue_account_activation(p_username text, p_email text, p_digest text, p_resend boolean)
returns boolean language sql security invoker set search_path = '' as $$
  select mambo_private.issue_account_activation(p_username, p_email, p_digest, p_resend)
$$;

create function public.mambo_consume_account_activation(p_digest text)
returns table (username text, email text, user_id uuid)
language sql security invoker set search_path = '' as $$
  select * from mambo_private.consume_account_activation(p_digest)
$$;

revoke all on function mambo_private.issue_account_activation(text,text,text,boolean),
  mambo_private.consume_account_activation(text), public.mambo_issue_account_activation(text,text,text,boolean),
  public.mambo_consume_account_activation(text) from public, anon, authenticated;
grant execute on function mambo_private.issue_account_activation(text,text,text,boolean),
  mambo_private.consume_account_activation(text), public.mambo_issue_account_activation(text,text,text,boolean),
  public.mambo_consume_account_activation(text) to service_role;

commit;
