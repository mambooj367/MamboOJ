begin;
create function mambo_private.save_problem(p_info jsonb,p_tests jsonb,p_weights jsonb,p_publish boolean)
returns int language plpgsql set search_path='' as $$
declare k text:=p_info->>'slug'; rev int; cases_ jsonb:=p_tests; weights_ jsonb:=p_weights;
 limits_ jsonb; prior mambo_private.testsets%rowtype; info_ jsonb;
begin
 if k is null or k !~ '^[A-Za-z0-9_-]{1,48}$' or coalesce(length(trim(p_info->>'title')),0) not between 1 and 160
 or coalesce(length(p_info->>'statement'),0)<1 or octet_length(p_info::text)>150000
 or coalesce((p_info->>'time_ms')::int,0) not between 100 and 10000 or coalesce((p_info->>'memory_mb')::int,0) not between 32 and 4096
 or coalesce((p_info->>'output_kb')::int,1024) not between 16 and 4096 or coalesce((p_info->>'points')::int,100) not between 1 and 10000
 or jsonb_typeof(p_info->'samples') is distinct from 'array' or jsonb_typeof(p_info->'tags') is distinct from 'array'
 or coalesce(p_info->>'difficulty','') not in ('Dễ','Trung bình','Khó') then raise exception 'Thông tin hoặc giới hạn bài không hợp lệ'; end if;
 if exists(select 1 from jsonb_array_elements(p_info->'samples') x where jsonb_typeof(x->'input') is distinct from 'string' or jsonb_typeof(x->'output') is distinct from 'string')
 or exists(select 1 from jsonb_array_elements(p_info->'tags') x where jsonb_typeof(x) is distinct from 'string') then raise exception 'Sample hoặc tag không hợp lệ'; end if;
 perform pg_advisory_xact_lock(hashtextextended(k,733));
 select t.* into prior from mambo_private.testsets t join public.mambo_problems p using(slug,revision) where p.slug=k;
 rev:=coalesce(prior.revision,0)+1;
 cases_:=coalesce(cases_,prior.cases); weights_:=coalesce(weights_,prior.weights,'{"1":100}'::jsonb);
 if jsonb_typeof(cases_) is distinct from 'array' or jsonb_array_length(cases_) not between 1 and 64 or octet_length(cases_::text)>4194304 then raise exception 'Cần 1–64 test, tối đa 4 MiB'; end if;
 if jsonb_typeof(weights_) is distinct from 'object' then raise exception 'Nhóm điểm không hợp lệ'; end if;
 if exists(select 1 from jsonb_each_text(weights_) g where g.key !~ '^[1-9][0-9]?$' or g.value !~ '^[1-9][0-9]?$|^100$')
 or (select coalesce(sum(value::int),0) from jsonb_each_text(weights_))<>100
 or exists(select 1 from jsonb_each_text(weights_) g where not exists(select 1 from jsonb_array_elements(cases_) t where t->>'group_no'=g.key))
 or exists(select 1 from jsonb_array_elements(cases_) t where jsonb_typeof(t->'input') is distinct from 'string' or jsonb_typeof(t->'expected') is distinct from 'string'
  or not coalesce(weights_ ? (t->>'group_no'),false) or octet_length(t->>'input')>524288 or octet_length(t->>'expected')>524288)
 then raise exception 'Mỗi test cần input, expected và group_no. Các nhóm có test và tổng điểm bằng 100.'; end if;
 limits_:=jsonb_build_object('time_ms',(p_info->>'time_ms')::int,'memory_mb',(p_info->>'memory_mb')::int,'output_kb',coalesce((p_info->>'output_kb')::int,1024));
 -- Allowlist public fields: a mistakenly pasted private test key cannot become a public column.
 select jsonb_object_agg(key,value) into info_ from jsonb_each(p_info)
 where key in ('slug','title','difficulty','tags','statement','input_format','output_format','constraints','samples','time_ms','memory_mb','output_kb','editorial','complexity','points');
 insert into public.mambo_problems(slug,info,published,revision) values(k,info_,p_publish,rev)
 on conflict(slug) do update set info=excluded.info,published=excluded.published,revision=excluded.revision,archived=false;
 insert into mambo_private.testsets values(k,rev,limits_,cases_,weights_);
 return rev;
end $$;
create function public.mambo_save_problem(p_info jsonb,p_tests jsonb,p_weights jsonb,p_publish boolean) returns int language plpgsql security definer set search_path='' as $$
begin perform mambo_private.require_admin(); return mambo_private.save_problem(p_info,p_tests,p_weights,p_publish); end $$;
create function public.mambo_archive(p_slug text) returns void language plpgsql security definer set search_path='' as $$
begin perform mambo_private.require_admin(); update public.mambo_problems set archived=true,published=false where slug=p_slug; if not found then raise exception 'Bài không tồn tại'; end if; end $$;
create function public.mambo_rejudge(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 perform mambo_private.require_admin();
 update public.mambo_submissions s set state='Pending',revision=p.revision,verdict=null,score=null,time_ms=null,memory_kb=null,compiler=null,groups=null,finished_at=null
 from public.mambo_problems p where s.id=p_id and s.slug=p.slug and s.state='Finished';
 if not found then raise exception 'Chỉ chấm lại bài đã hoàn tất'; end if;
 update mambo_private.jobs set attempt=0,lease=null,expires_at=null,claim_key=null,diagnostic=null where id=p_id;
end $$;
create function public.mambo_set_member(p_id uuid,p_enabled boolean) returns void language plpgsql security definer set search_path='' as $$
begin perform mambo_private.require_admin();
 update public.mambo_profiles set enabled=p_enabled where id=p_id and not is_admin;
 if not found then raise exception 'Chỉ có thể đổi quyền truy cập của thành viên'; end if;
end $$;
create function public.mambo_rename(p_handle text) returns void language plpgsql security definer set search_path='' as $$
begin if not public.mambo_member() or length(trim(p_handle)) not between 1 and 60 then raise exception 'Tên không hợp lệ'; end if;
 update public.mambo_profiles set handle=trim(p_handle) where id=auth.uid(); end $$;
create function public.mambo_save_contest(p_id uuid,p_title text,p_start timestamptz,p_end timestamptz,p_mode text,p_slugs text[]) returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid:=coalesce(p_id,gen_random_uuid());
begin
 perform mambo_private.require_admin();
 if coalesce(cardinality(p_slugs),0) not between 1 and 50 or p_end<=p_start or p_end<=now() then raise exception 'Kiểm tra thời gian và số bài'; end if;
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

create function public.mambo_standings(p_contest uuid default null) returns table(user_id uuid,handle text,solved int,points numeric,penalty int,place bigint)
language sql stable security definer set search_path='' as $$
 with attempts as (
  select s.*,p.info, c.starts_at,c.mode from public.mambo_submissions s join public.mambo_problems p on p.slug=s.slug
   left join public.mambo_contests c on c.id=s.contest_id where public.mambo_member() and s.state='Finished' and s.verdict<>'JE'
   and ((p_contest is null and p.published and not p.archived) or (s.contest_id=p_contest and now()>=c.starts_at))
 ), firsts as (
  select a.user_id,a.slug,min(a.created_at) filter(where a.verdict='AC') ac_at,max(a.score) best from attempts a group by a.user_id,a.slug
 ), per_problem as (
  select f.user_id,f.slug,(f.ac_at is not null)::int solved,
    case when p_contest is null then f.best*coalesce((max(a.info->>'points'))::int,100)/100
         when max(a.mode)='ICPC' then (f.ac_at is not null)::int::numeric else f.best end pts,
    case when max(a.mode)='ICPC' and p_contest is not null and f.ac_at is not null
      then floor(extract(epoch from(f.ac_at-min(a.starts_at)))/60)::int+20*count(*) filter(where a.created_at<f.ac_at and a.verdict not in('CE','AC'))::int else 0 end pen
  from firsts f join attempts a on a.user_id=f.user_id and a.slug=f.slug group by f.user_id,f.slug,f.ac_at,f.best
 ), totals as (
  select p.user_id,sum(p.solved)::int solved,sum(p.pts) pts,sum(p.pen)::int pen from per_problem p group by p.user_id
 )
 select t.user_id,u.handle,t.solved,t.pts,t.pen,rank() over(order by t.pts desc,t.pen) from totals t join public.mambo_profiles u on u.id=t.user_id order by 6,u.handle
$$;
create function public.mambo_stats(p_user uuid) returns jsonb language sql stable security definer set search_path='' as $$
 with eligible as (select s.* from public.mambo_submissions s where s.user_id=p_user and public.mambo_member() and (s.user_id=auth.uid() or public.mambo_visible(s.slug))),
 solved as (select distinct slug from eligible where verdict='AC'), counts as(select coalesce(verdict,state) v,count(*) n from eligible group by 1)
 select jsonb_build_object('solved',coalesce((select jsonb_agg(slug order by slug) from solved),'[]'::jsonb),
 'verdicts',coalesce((select jsonb_object_agg(v,n) from counts),'{}'::jsonb))
$$;
revoke all on function mambo_private.save_problem(jsonb,jsonb,jsonb,boolean),public.mambo_save_problem(jsonb,jsonb,jsonb,boolean),public.mambo_archive(text),public.mambo_rejudge(uuid),public.mambo_set_member(uuid,boolean),public.mambo_save_contest(uuid,text,timestamptz,timestamptz,text,text[]),public.mambo_rename(text),public.mambo_stats(uuid),public.mambo_standings(uuid) from public,anon,authenticated;
grant execute on function public.mambo_save_problem(jsonb,jsonb,jsonb,boolean),public.mambo_archive(text),public.mambo_rejudge(uuid),public.mambo_set_member(uuid,boolean),public.mambo_save_contest(uuid,text,timestamptz,timestamptz,text,text[]),public.mambo_rename(text),public.mambo_stats(uuid),public.mambo_standings(uuid) to authenticated;
commit;
