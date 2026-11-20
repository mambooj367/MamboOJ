begin;

alter table mambo_private.profile_avatars drop constraint if exists profile_avatars_image_check;
alter table mambo_private.profile_avatars add constraint profile_avatars_image_check
  check (octet_length(image)<=2796226);

create or replace function mambo_private.set_profile_avatar(p_image text) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); payload bytea;
begin
  if not public.mambo_member() then
    raise exception 'Cần tài khoản đã duyệt' using errcode='42501';
  end if;
  if p_image is null then
    delete from mambo_private.profile_avatars where user_id=u;
    return;
  end if;
  if octet_length(p_image)>(case when p_image like 'data:image/gif;%' then 2796226 else 65560 end)
    or p_image !~ '^data:image/(webp|png|jpeg|gif);base64,[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'Ảnh đại diện không hợp lệ';
  end if;
  payload:=decode(split_part(p_image,',',2),'base64');
  if (p_image like 'data:image/webp;%' and
        (substring(payload from 1 for 4)<>decode('52494646','hex') or substring(payload from 9 for 4)<>decode('57454250','hex')))
    or (p_image like 'data:image/png;%' and substring(payload from 1 for 8)<>decode('89504e470d0a1a0a','hex'))
    or (p_image like 'data:image/jpeg;%' and substring(payload from 1 for 3)<>decode('ffd8ff','hex')) then
    raise exception 'Ảnh đại diện không hợp lệ';
  end if;
  if p_image like 'data:image/gif;%' then
    if octet_length(payload)<13 or octet_length(payload)>2097152
      or substring(payload from 1 for 6) not in (decode('474946383761','hex'),decode('474946383961','hex')) then
      raise exception 'Ảnh GIF không hợp lệ hoặc lớn hơn 2 MiB';
    end if;
    if get_byte(payload,6)+256*get_byte(payload,7) not between 1 and 512
      or get_byte(payload,8)+256*get_byte(payload,9) not between 1 and 512 then
      raise exception 'Ảnh GIF phải có kích thước tối đa 512 × 512 px';
    end if;
  end if;
  insert into mambo_private.profile_avatars(user_id,image) values (u,p_image)
  on conflict(user_id) do update set image=excluded.image;
end $$;

commit;
