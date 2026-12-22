begin;

-- Raise the contest lineup limit so an aggregate exam can hold all 95 DTQG problems.
create or replace function public.mambo_save_contest(p_id uuid,p_title text,p_start timestamptz,p_end timestamptz,p_mode text,p_slugs text[]) returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid:=coalesce(p_id,gen_random_uuid());
begin
 perform mambo_private.require_admin();
 if coalesce(cardinality(p_slugs),0) not between 1 and 150 or p_end<=p_start or p_end<=now() then raise exception 'Kiểm tra thời gian và số bài'; end if;
 if p_id is not null then
  perform 1 from public.mambo_contests where id=p_id and starts_at>now() for update;
  if not found then raise exception 'Chỉ sửa kỳ thi chưa bắt đầu'; end if;
 end if;
 if exists(select 1 from unnest(p_slugs) x where not exists(select 1 from public.mambo_problems where slug=x and not archived)) then raise exception 'Có mã bài không hợp lệ'; end if;
 insert into public.mambo_contests(id,title,starts_at,ends_at,mode) values(k,trim(p_title),p_start,p_end,p_mode)
 on conflict(id) do update set title=excluded.title,starts_at=excluded.starts_at,ends_at=excluded.ends_at,mode=excluded.mode;
 delete from public.mambo_contest_problems where contest_id=k;
 insert into public.mambo_contest_problems(contest_id,slug,position) select k,slug,pos from unnest(p_slugs) with ordinality x(slug,pos);
 return k;
end $$;

create or replace function mambo_private.sync_dtqg_contest(p_start timestamptz default null,p_end timestamptz default null,p_mode text default null)
returns uuid language plpgsql set search_path='' as $$
declare
 expected text[]:=array[
  'DTQG2627_01A','DTQG2627_01B','DTQG2627_01C','DTQG2627_01D','DTQG2627_01E','DTQG2627_01F',
  'DTQG2627_02A','DTQG2627_02B','DTQG2627_02C','DTQG2627_02D','DTQG2627_02E','DTQG2627_02F',
  'DTQG2627_03A','DTQG2627_03B','DTQG2627_03C','DTQG2627_03D','DTQG2627_03E','DTQG2627_03F',
  'DTQG2627_04A','DTQG2627_04B','DTQG2627_04C','DTQG2627_04D','DTQG2627_04E','DTQG2627_04F',
  'DTQG2627_05A','DTQG2627_05B','DTQG2627_05C',
  'DTQG2627_06A','DTQG2627_06B','DTQG2627_06C','DTQG2627_06D','DTQG2627_06E','DTQG2627_06F',
  'DTQG2627_07A','DTQG2627_07B','DTQG2627_07C',
  'DTQG2627_08A','DTQG2627_08B','DTQG2627_08C','DTQG2627_08D','DTQG2627_08E','DTQG2627_08F',
  'DTQG2627_09A','DTQG2627_09B','DTQG2627_09C','DTQG2627_09D','DTQG2627_09E','DTQG2627_09F',
  'DTQG2627_10A','DTQG2627_10B','DTQG2627_10C','DTQG2627_10D','DTQG2627_10E','DTQG2627_10F','DTQG2627_10G','DTQG2627_10H',
  'DTQG2627_11A','DTQG2627_11B','DTQG2627_11C','DTQG2627_11D','DTQG2627_11E','DTQG2627_11F',
  'DTQG2627_12A','DTQG2627_12B','DTQG2627_12C','DTQG2627_12D','DTQG2627_12E','DTQG2627_12F',
  'DTQG2627_13A','DTQG2627_13B','DTQG2627_13C','DTQG2627_13D','DTQG2627_13E','DTQG2627_13F',
  'DTQG2627_14A','DTQG2627_14B','DTQG2627_14C',
  'DTQG2627_15A','DTQG2627_15B','DTQG2627_15C','DTQG2627_15D','DTQG2627_15E','DTQG2627_15F',
  'DTQG2627_16A','DTQG2627_16B','DTQG2627_16C','DTQG2627_16D','DTQG2627_16E','DTQG2627_16F',
  'DTQG2627_17A','DTQG2627_17B','DTQG2627_17C','DTQG2627_17D','DTQG2627_17E','DTQG2627_17F'];
 missing text[];
 contest public.mambo_contests%rowtype;
 k uuid;
 v_start timestamptz;
 v_end timestamptz;
 v_mode text;
begin
 select array_agg(e.slug order by e.pos) into missing
 from unnest(expected) with ordinality as e(slug,pos)
 where not exists(select 1 from public.mambo_problems p where p.slug=e.slug and not p.archived);
 if missing is not null then
  raise exception 'Còn thiếu % bài ĐTQG: %', cardinality(missing), array_to_string(missing, ', ');
 end if;
 if p_mode is not null and p_mode not in ('ICPC','IOI') then raise exception 'Thể thức kỳ thi không hợp lệ'; end if;
 select * into contest from public.mambo_contests
 where title='Đề Chọn ĐTQG 26 - 27 (Phần I)' order by starts_at desc limit 1;
 if found then
  k:=contest.id;
  v_start:=coalesce(p_start,contest.starts_at);
  v_end:=coalesce(p_end,contest.ends_at);
  v_mode:=coalesce(p_mode,contest.mode);
  if v_end<=v_start or (p_end is not null and v_end<=now()) then raise exception 'Kiểm tra thời gian kỳ thi'; end if;
  if p_start is not null or p_end is not null or p_mode is not null then
   update public.mambo_contests set starts_at=v_start,ends_at=v_end,mode=v_mode where id=k;
  end if;
 else
  v_start:=coalesce(p_start,now()-interval '1 hour');
  v_end:=coalesce(p_end,now()+interval '10 years');
  v_mode:=coalesce(p_mode,'IOI');
  if v_end<=v_start or v_end<=now() then raise exception 'Kiểm tra thời gian kỳ thi'; end if;
  k:=gen_random_uuid();
  insert into public.mambo_contests(id,title,starts_at,ends_at,mode)
  values(k,'Đề Chọn ĐTQG 26 - 27 (Phần I)',v_start,v_end,v_mode);
 end if;
 delete from public.mambo_contest_problems where contest_id=k;
 insert into public.mambo_contest_problems(contest_id,slug,position)
 select k,e.slug,e.pos from unnest(expected) with ordinality as e(slug,pos);
 return k;
end $$;
revoke all on function mambo_private.sync_dtqg_contest(timestamptz,timestamptz,text) from public,anon,authenticated;

create or replace function public.mambo_sync_dtqg_contest(p_start timestamptz default null,p_end timestamptz default null,p_mode text default null)
returns uuid language plpgsql security definer set search_path='' as $$
begin
 perform mambo_private.require_admin();
 return mambo_private.sync_dtqg_contest(p_start,p_end,p_mode);
end $$;
revoke all on function public.mambo_sync_dtqg_contest(timestamptz,timestamptz,text) from public,anon,authenticated;
grant execute on function public.mambo_sync_dtqg_contest(timestamptz,timestamptz,text) to authenticated;
grant execute on function public.mambo_save_contest(uuid,text,timestamptz,timestamptz,text,text[]) to authenticated;

do $$
declare present int;
begin
 select count(*) into present from public.mambo_problems p
 where p.slug = any(array[
  'DTQG2627_01A','DTQG2627_01B','DTQG2627_01C','DTQG2627_01D','DTQG2627_01E','DTQG2627_01F',
  'DTQG2627_02A','DTQG2627_02B','DTQG2627_02C','DTQG2627_02D','DTQG2627_02E','DTQG2627_02F',
  'DTQG2627_03A','DTQG2627_03B','DTQG2627_03C','DTQG2627_03D','DTQG2627_03E','DTQG2627_03F',
  'DTQG2627_04A','DTQG2627_04B','DTQG2627_04C','DTQG2627_04D','DTQG2627_04E','DTQG2627_04F',
  'DTQG2627_05A','DTQG2627_05B','DTQG2627_05C',
  'DTQG2627_06A','DTQG2627_06B','DTQG2627_06C','DTQG2627_06D','DTQG2627_06E','DTQG2627_06F',
  'DTQG2627_07A','DTQG2627_07B','DTQG2627_07C',
  'DTQG2627_08A','DTQG2627_08B','DTQG2627_08C','DTQG2627_08D','DTQG2627_08E','DTQG2627_08F',
  'DTQG2627_09A','DTQG2627_09B','DTQG2627_09C','DTQG2627_09D','DTQG2627_09E','DTQG2627_09F',
  'DTQG2627_10A','DTQG2627_10B','DTQG2627_10C','DTQG2627_10D','DTQG2627_10E','DTQG2627_10F','DTQG2627_10G','DTQG2627_10H',
  'DTQG2627_11A','DTQG2627_11B','DTQG2627_11C','DTQG2627_11D','DTQG2627_11E','DTQG2627_11F',
  'DTQG2627_12A','DTQG2627_12B','DTQG2627_12C','DTQG2627_12D','DTQG2627_12E','DTQG2627_12F',
  'DTQG2627_13A','DTQG2627_13B','DTQG2627_13C','DTQG2627_13D','DTQG2627_13E','DTQG2627_13F',
  'DTQG2627_14A','DTQG2627_14B','DTQG2627_14C',
  'DTQG2627_15A','DTQG2627_15B','DTQG2627_15C','DTQG2627_15D','DTQG2627_15E','DTQG2627_15F',
  'DTQG2627_16A','DTQG2627_16B','DTQG2627_16C','DTQG2627_16D','DTQG2627_16E','DTQG2627_16F',
  'DTQG2627_17A','DTQG2627_17B','DTQG2627_17C','DTQG2627_17D','DTQG2627_17E','DTQG2627_17F'])
 and not p.archived;
 if present = 95 then
  perform mambo_private.sync_dtqg_contest();
  raise notice 'Đã tạo/cập nhật kỳ thi Đề Chọn ĐTQG 26 - 27 (Phần I) với 95 bài.';
 else
  raise notice 'Chưa đủ 95 bài ĐTQG (%/95); chạy public.mambo_sync_dtqg_contest() sau khi nhập đủ.', present;
 end if;
end $$;

commit;
