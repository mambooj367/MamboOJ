begin;

create table mambo_private.problem_tags (
  slug text primary key,
  tags jsonb not null check (jsonb_typeof(tags)='array')
);
alter table mambo_private.problem_tags enable row level security;
revoke all on mambo_private.problem_tags from public, anon, authenticated;

-- Load tags from live problems first. Catalog backfills can fill missing entries.
insert into mambo_private.problem_tags (slug,tags)
select slug,info->'tags' from public.mambo_problems
where jsonb_typeof(info->'tags')='array' and info->'tags'<>'[]'::jsonb;

-- Only storage of the tags is changing. Keep the scoring trigger from
-- rewriting any legacy points or ratings when moving the JSON field.
alter table public.mambo_problems disable trigger sync_problem_points;
update public.mambo_problems set info=jsonb_set(info,'{tags}','[]'::jsonb)
where info->'tags' is distinct from '[]'::jsonb;
alter table public.mambo_problems enable trigger sync_problem_points;
alter table public.mambo_problems add constraint public_problem_info_has_no_tags
  check (coalesce(info->'tags','[]'::jsonb)='[]'::jsonb);

create function mambo_private.separate_catalog_tags()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into mambo_private.problem_tags (slug,tags)
  select distinct on (e->>'slug') e->>'slug',e->'tags'
  from jsonb_array_elements(new.entries) with ordinality as items(e,position)
  where e->>'slug' is not null and jsonb_typeof(e->'tags')='array' and e->'tags'<>'[]'::jsonb
  order by e->>'slug',position
  on conflict(slug) do update set tags=excluded.tags
  where not exists (select 1 from public.mambo_problems p where p.slug=excluded.slug);

  select coalesce(jsonb_agg(jsonb_set(e,'{tags}','[]'::jsonb) order by position),'[]'::jsonb)
  into new.entries from jsonb_array_elements(new.entries) with ordinality as items(e,position);
  return new;
end $$;

revoke all on function mambo_private.separate_catalog_tags() from public, anon, authenticated;
create trigger separate_catalog_tags before insert or update of entries on public.mambo_problem_catalogs
for each row execute function mambo_private.separate_catalog_tags();

update public.mambo_problem_catalogs c set entries=c.entries
where exists (select 1 from jsonb_array_elements(c.entries) e where e->'tags' is distinct from '[]'::jsonb);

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
 insert into public.mambo_problems(slug,info,published,revision)
 values(k,jsonb_set(info_,'{tags}','[]'::jsonb),p_publish,rev)
 on conflict(slug) do update set info=excluded.info,published=excluded.published,revision=excluded.revision,archived=false;
 insert into mambo_private.problem_tags (slug,tags) values(k,p_info->'tags')
 on conflict(slug) do update set tags=excluded.tags;
 insert into mambo_private.testsets values(k,rev,limits_,cases_,weights_);
 return rev;
end $$;

-- Inspect all associated contests here. The caller may be unable to see a
-- future contest in the lineup table even when its problem is published.
create function mambo_private.read_problem_tags(p_slugs text[],p_for_edit boolean)
returns table(slug text,tags jsonb)
language sql stable security definer set search_path='' as $$
  with viewer as (select auth.uid() as uid, public.mambo_admin() as is_admin)
  select t.slug,t.tags
  from mambo_private.problem_tags t cross join viewer
  where viewer.uid is not null and t.slug=any(p_slugs)
    and (
      public.mambo_visible(t.slug)
      or (viewer.is_admin and exists (
        select 1 from public.mambo_problem_catalogs c cross join lateral jsonb_array_elements(c.entries) e
        where e->>'slug'=t.slug
      ))
    )
    and (
      (p_for_edit and viewer.is_admin)
      or (
        not exists (
          select 1 from public.mambo_contest_problems cp join public.mambo_contests c on c.id=cp.contest_id
          where cp.slug in (t.slug,case
            when t.slug ~ '^TDDL26_[A-Z0-9]+$' then replace(t.slug,'TDDL26_','TDDL_THAI_')
            when t.slug ~ '^TDDL_THAI_[A-Z0-9]+$' then replace(t.slug,'TDDL_THAI_','TDDL26_')
          end) and c.ends_at>now()
        )
        -- Imported NCT exams may be visible before an admin creates their contest.
        and (t.slug !~* '^NCT[0-9]+[IVX]+_' or exists (
          select 1 from public.mambo_contest_problems cp where cp.slug=t.slug
        ))
      )
    )
$$;

create function public.mambo_problem_tags(p_slugs text[],p_for_edit boolean default false)
returns table(slug text,tags jsonb)
language sql stable security invoker set search_path='' as $$
  select * from mambo_private.read_problem_tags(p_slugs,p_for_edit)
$$;

revoke all on function mambo_private.read_problem_tags(text[],boolean),
  public.mambo_problem_tags(text[],boolean) from public, anon, authenticated;
grant execute on function mambo_private.read_problem_tags(text[],boolean),
  public.mambo_problem_tags(text[],boolean) to authenticated;

create index if not exists mambo_contest_problems_by_slug on public.mambo_contest_problems(slug);
notify pgrst,'reload schema';
commit;
