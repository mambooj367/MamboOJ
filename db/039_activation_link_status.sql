begin;

create function mambo_private.activation_link_available(p_digest text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from mambo_private.account_activations a
    where a.digest = p_digest and a.expires_at > now() and a.consumed_at is null
  )
$$;

create function public.mambo_activation_link_available(p_digest text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select mambo_private.activation_link_available(p_digest)
$$;

revoke all on function mambo_private.activation_link_available(text),
  public.mambo_activation_link_available(text) from public, anon, authenticated;
grant execute on function mambo_private.activation_link_available(text),
  public.mambo_activation_link_available(text) to service_role;

commit;
