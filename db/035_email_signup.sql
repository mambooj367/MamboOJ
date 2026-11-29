begin;

alter table mambo_private.account_logins add column if not exists email_signup boolean not null default false;

-- Keep any shared addresses from the old account flow.
create unique index if not exists account_email_signup_unique
  on mambo_private.account_logins (contact_email) where email_signup;

create or replace function mambo_private.assign_account_login()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  account jsonb := new.raw_app_meta_data->'mambo_login';
  password_signup boolean := coalesce(account->>'method' = 'password', false);
  verified_signup boolean := coalesce(account->>'method' = 'email', false);
  address text := lower(trim(account->>'email'));
begin
  if tg_op = 'INSERT' and account is not null then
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

commit;
