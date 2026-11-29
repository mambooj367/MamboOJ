begin;

create table mambo_private.account_email_links (
  user_id uuid primary key references mambo_private.account_logins(user_id) on delete cascade,
  digest text not null check (digest ~ '^[a-f0-9]{64}$'),
  email text not null,
  expires_at timestamptz not null
);
alter table mambo_private.account_email_links enable row level security;

create function mambo_private.my_email_verified()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from mambo_private.account_directory(mambo_private.my_username(), null)
    where contact_email is not null
  )
$$;

-- The Edge Function derives p_user from the caller's validated Auth session.
create function mambo_private.account_email_link(p_user uuid, p_digest text, p_email text)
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
  elsif char_length(address) > 254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    return 'invalid_input';
  end if;

  if exists (select 1 from mambo_private.account_directory(account_name, null) where contact_email is not null) then
    return 'email_already_linked';
  end if;
  if exists (select 1 from mambo_private.account_directory(null, address)) then
    return 'email_taken';
  end if;

  if p_email is not null then
    insert into mambo_private.account_email_links (user_id, digest, email, expires_at)
    values (p_user, p_digest, address, now() + interval '30 minutes')
    on conflict (user_id) do update set
      digest = excluded.digest, email = excluded.email, expires_at = excluded.expires_at;
  else
    -- Use the same unique email index as new verified signups.
    begin
      update mambo_private.account_logins set contact_email = address, email_signup = true
      where user_id = p_user;
    exception when unique_violation then
      return 'email_taken';
    end;
    delete from mambo_private.account_email_links where user_id = p_user;
  end if;
  return 'ok';
end $$;

create function public.mambo_my_email_verified()
returns boolean language sql stable security invoker set search_path = '' as $$
  select mambo_private.my_email_verified()
$$;

create function public.mambo_account_email_link(p_user uuid, p_digest text, p_email text)
returns text language sql security invoker set search_path = '' as $$
  select mambo_private.account_email_link(p_user, p_digest, p_email)
$$;

revoke all on function mambo_private.my_email_verified(), public.mambo_my_email_verified(),
  mambo_private.account_email_link(uuid,text,text), public.mambo_account_email_link(uuid,text,text)
  from public, anon, authenticated;
grant execute on function mambo_private.my_email_verified(), public.mambo_my_email_verified() to authenticated;
grant execute on function mambo_private.account_email_link(uuid,text,text), public.mambo_account_email_link(uuid,text,text) to service_role;

commit;
