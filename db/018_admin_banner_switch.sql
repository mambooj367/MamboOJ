begin;

create or replace function mambo_private.orz_banner_image() returns text
language sql stable security definer set search_path='' as $$
  select 'data:image/webp;base64,'||replace(encode(b.image,'base64'),chr(10),'')
  from mambo_private.banner_images b
  join public.mambo_profiles p on p.id=auth.uid()
  where b.rank='orz'
    and (p.banner_rank='orz' or (p.banner_rank='admin' and public.mambo_admin()))
$$;

commit;
