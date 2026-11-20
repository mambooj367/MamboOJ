begin;

create or replace function mambo_private.save_problem(p_info jsonb,p_tests jsonb,p_weights jsonb,p_publish boolean)
returns int language plpgsql set search_path='' as $$
declare k text:=p_info->>'slug'; rev int; cases_ jsonb:=p_tests; weights_ jsonb:=p_weights;
 limits_ jsonb; prior mambo_private.testsets%rowtype; info_ jsonb;
begin
 if k is null or k !~ '^[A-Za-z0-9_-]{1,48}$' or coalesce(length(trim(p_info->>'title')),0) not between 1 and 160
 or coalesce(length(p_info->>'statement'),0)<1 or octet_length(p_info::text)>150000
 or coalesce((p_info->>'time_ms')::int,0) not between 100 and 10000 or coalesce((p_info->>'memory_mb')::int,0) not between 32 and 4096
 or coalesce((p_info->>'output_kb')::int,1024) not between 16 and 4096 or coalesce((p_info->>'points')::int,100) not between 1 and 10000
 or jsonb_typeof(p_info->'samples') is distinct from 'array' or jsonb_typeof(p_info->'tags') is distinct from 'array'
 or (p_info ? 'difficulty' and coalesce(p_info->>'difficulty','') not in ('Dễ','Trung bình','Khó')) then raise exception 'Thông tin hoặc giới hạn bài không hợp lệ'; end if;
 if exists(select 1 from jsonb_array_elements(p_info->'samples') x where jsonb_typeof(x->'input') is distinct from 'string' or jsonb_typeof(x->'output') is distinct from 'string')
 or exists(select 1 from jsonb_array_elements(p_info->'tags') x where jsonb_typeof(x) is distinct from 'string') then raise exception 'Sample hoặc tag không hợp lệ'; end if;
 if exists (
  select 1 from jsonb_each(p_info) field
  where field.key in ('source','author')
    and (jsonb_typeof(field.value) <> 'string' or char_length(field.value #>> '{}') > 300)
 ) then raise exception 'Nguồn và tác giả phải là văn bản tối đa 300 ký tự'; end if;
 if p_info ? 'rating' then
  if jsonb_typeof(p_info->'rating') is distinct from 'number' then
    raise exception 'Rating phải từ 800 đến 3500 và là bội số của 100';
  end if;
  if (p_info->>'rating')::numeric not between 800 and 3500 or mod((p_info->>'rating')::numeric,100)<>0 then
    raise exception 'Rating phải từ 800 đến 3500 và là bội số của 100';
  end if;
 end if;
 if p_info ? 'cses_id' and (
    jsonb_typeof(p_info->'cses_id') is distinct from 'string'
    or coalesce(p_info->>'cses_id','') !~ '^[1-9][0-9]{0,6}$'
 ) then raise exception 'Mã bài CSES không hợp lệ'; end if;
 if p_info ? 'cses_group' and coalesce(p_info->>'cses_group','') not in (
  'introductory','sorting-searching','dynamic-programming','graph-algorithms','range-queries','tree-algorithms','mathematics','string-algorithms','geometry','advanced-techniques','sliding-window','interactive','bitwise','construction','advanced-graphs','counting','additional-i','additional-ii'
 ) then raise exception 'Nhóm bài CSES không hợp lệ'; end if;
 if p_info ? 'en' then
  if jsonb_typeof(p_info->'en') is distinct from 'object' then
    raise exception 'Bản tiếng Anh không hợp lệ';
  end if;
  if exists (
    select 1 from jsonb_each(p_info->'en') field
    where field.key not in ('title','statement','input_format','output_format','constraints')
      or jsonb_typeof(field.value)<>'string'
      or (field.key='title' and char_length(field.value #>> '{}')>160)
  ) then raise exception 'Bản tiếng Anh không hợp lệ'; end if;
 end if;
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
 where key in ('slug','title','difficulty','tags','statement','input_format','output_format','constraints','samples','time_ms','memory_mb','output_kb','editorial','complexity','points','source','author','rating','cses_group','cses_id','en');
 insert into public.mambo_problems(slug,info,published,revision) values(k,info_,p_publish,rev)
 on conflict(slug) do update set info=excluded.info,published=excluded.published,revision=excluded.revision,archived=false;
 insert into mambo_private.testsets values(k,rev,limits_,cases_,weights_);
 return rev;
end $$;

-- The new form uses this entry point so older databases cannot silently discard its metadata.
create or replace function public.mambo_save_rated_problem(p_info jsonb,p_tests jsonb,p_weights jsonb,p_publish boolean)
returns int language sql security invoker set search_path='' as $$
  select public.mambo_save_problem(p_info,p_tests,p_weights,p_publish)
$$;

revoke all on function public.mambo_save_rated_problem(jsonb,jsonb,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.mambo_save_rated_problem(jsonb,jsonb,jsonb,boolean) to authenticated;

commit;
