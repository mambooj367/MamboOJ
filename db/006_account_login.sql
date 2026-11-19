begin;

create table mambo_private.account_logins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,47}$'),
  contact_email text
);
create unique index account_username_unique on mambo_private.account_logins (lower(username));
create index account_contact_email on mambo_private.account_logins (contact_email);

create table mambo_private.account_signup_tokens (
  digest text primary key check (digest ~ '^[a-f0-9]{64}$'),
  username text not null,
  email text not null,
  expires_at timestamptz not null default (now() + interval '30 minutes')
);
create index account_signup_expiry on mambo_private.account_signup_tokens (expires_at);

create table mambo_private.account_requests (
  scope text not null,
  subject text not null,
  window_start bigint not null,
  request_count int not null default 1,
  primary key (scope, subject, window_start)
);
create index account_request_expiry on mambo_private.account_requests (window_start);

alter table mambo_private.account_logins enable row level security;
alter table mambo_private.account_signup_tokens enable row level security;
alter table mambo_private.account_requests enable row level security;

create function mambo_private.assign_legacy_login(p_id uuid, p_handle text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_handle ~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$' and lower(p_handle) not like 'mambo-legacy-%' then
    insert into mambo_private.account_logins (user_id, username)
    values (p_id, p_handle) on conflict do nothing;
  end if;
  insert into mambo_private.account_logins (user_id, username)
  values (p_id, 'Mambo-legacy-' || replace(p_id::text, '-', ''))
  on conflict (user_id) do nothing;
end $$;

-- Preserve existing Auth IDs, passwords, and profile roles.
do $$
declare account record;
begin
  for account in select id, handle from public.mambo_profiles order by is_admin desc, created_at, id loop
    perform mambo_private.assign_legacy_login(account.id, trim(account.handle));
  end loop;
end $$;

create function mambo_private.assign_account_login()
returns trigger language plpgsql security definer set search_path = '' as $$
declare account jsonb := new.raw_app_meta_data->'mambo_login';
begin
  if tg_op = 'INSERT' and account is not null then
    if coalesce(new.email,'') !~ '^a[0-9a-f]{32}@accounts[.]mambo[.]invalid$'
      or coalesce(account->>'email','') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
      or coalesce(account->>'username','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$'
      or lower(account->>'username') like 'mambo-legacy-%' then
      raise exception 'Invalid MamboOJ login metadata';
    end if;
    insert into mambo_private.account_logins (user_id, username, contact_email)
    values (new.id, account->>'username', lower(account->>'email'));
  elsif new.email_confirmed_at is not null then
    perform mambo_private.assign_legacy_login(new.id, trim(new.raw_user_meta_data->>'display_name'));
  end if;
  return new;
end $$;

create trigger mambo_account_created after insert on auth.users
  for each row execute function mambo_private.assign_account_login();
create trigger mambo_legacy_confirmed after update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function mambo_private.assign_account_login();

create function mambo_private.account_directory(p_username text, p_email text)
returns table (username text, auth_email text, contact_email text)
language sql stable security definer set search_path = '' as $$
  select a.username, u.email::text, coalesce(a.contact_email,
    case when u.email_confirmed_at is not null then lower(trim(u.email)) end)
  from mambo_private.account_logins a join auth.users u on u.id = a.user_id
  where u.email is not null
    and (p_username is not null or p_email is not null)
    and (p_username is null or lower(a.username) = lower(p_username))
    and (p_email is null or p_email = coalesce(a.contact_email,
      case when u.email_confirmed_at is not null then lower(trim(u.email)) end))
  order by lower(a.username)
$$;

create function mambo_private.account_throttle(p_scope text, p_subject text, p_window int, p_limit int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  seconds_now bigint := floor(extract(epoch from now()));
  bucket bigint := seconds_now / p_window * p_window;
  allowed boolean;
begin
  delete from mambo_private.account_requests where window_start < seconds_now - 7200;
  insert into mambo_private.account_requests as r (scope, subject, window_start)
  values (p_scope, p_subject, bucket)
  on conflict (scope, subject, window_start)
    do update set request_count = r.request_count + 1 where r.request_count < p_limit
  returning true into allowed;
  return coalesce(allowed, false);
end $$;

create function mambo_private.signup_challenge(p_digest text, p_username text, p_email text)
returns table (username text, email text)
language plpgsql security definer set search_path = '' as $$
begin
  delete from mambo_private.account_signup_tokens where expires_at <= now();
  if p_username is not null and p_email is not null then
    insert into mambo_private.account_signup_tokens (digest, username, email)
    values (p_digest, p_username, p_email);
  else
    return query delete from mambo_private.account_signup_tokens t
      where t.digest = p_digest and t.expires_at > now()
      returning t.username, t.email;
  end if;
end $$;

create function mambo_private.my_username()
returns text language sql stable security definer set search_path = '' as $$
  select username from mambo_private.account_logins where user_id = auth.uid()
$$;

create function public.mambo_account_directory(p_username text, p_email text)
returns table (username text, auth_email text, contact_email text)
language sql stable security invoker set search_path = '' as $$
  select * from mambo_private.account_directory(p_username, p_email)
$$;
create function public.mambo_account_throttle(p_scope text, p_subject text, p_window int, p_limit int)
returns boolean language sql security invoker set search_path = '' as $$
  select mambo_private.account_throttle(p_scope, p_subject, p_window, p_limit)
$$;
create function public.mambo_signup_challenge(p_digest text, p_username text, p_email text)
returns table (username text, email text)
language sql security invoker set search_path = '' as $$
  select * from mambo_private.signup_challenge(p_digest, p_username, p_email)
$$;
create function public.mambo_my_username()
returns text language sql stable security invoker set search_path = '' as $$
  select mambo_private.my_username()
$$;

revoke all on function mambo_private.assign_account_login(), mambo_private.assign_legacy_login(uuid,text),
  mambo_private.account_directory(text,text), mambo_private.account_throttle(text,text,int,int),
  mambo_private.signup_challenge(text,text,text), mambo_private.my_username(),
  public.mambo_account_directory(text,text), public.mambo_account_throttle(text,text,int,int),
  public.mambo_signup_challenge(text,text,text), public.mambo_my_username()
  from public, anon, authenticated;
grant usage on schema mambo_private to service_role;
grant execute on function mambo_private.account_directory(text,text), mambo_private.account_throttle(text,text,int,int),
  mambo_private.signup_challenge(text,text,text), public.mambo_account_directory(text,text),
  public.mambo_account_throttle(text,text,int,int), public.mambo_signup_challenge(text,text,text) to service_role;
grant execute on function mambo_private.my_username(), public.mambo_my_username() to authenticated;

commit;
