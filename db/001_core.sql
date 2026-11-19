begin;

create schema if not exists mambo_private;
revoke all on schema mambo_private from public, anon, authenticated;

create table public.mambo_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text not null check (length(handle) between 1 and 60),
  enabled boolean not null default false,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.mambo_problems (
  slug text primary key check (slug ~ '^[A-Za-z0-9_-]{1,48}$'),
  info jsonb not null, published boolean not null default false,
  archived boolean not null default false, revision int not null default 1
);
create table mambo_private.testsets (
  slug text not null references public.mambo_problems(slug),
  revision int not null, limits jsonb not null, cases jsonb not null, weights jsonb not null,
  primary key(slug,revision)
);
create table public.mambo_contests (
  id uuid primary key default gen_random_uuid(), title text not null check (length(title) between 1 and 120),
  starts_at timestamptz not null, ends_at timestamptz not null, mode text not null check(mode in ('ICPC','IOI')),
  check(ends_at>starts_at)
);
create table public.mambo_contest_problems (
  contest_id uuid references public.mambo_contests(id) on delete cascade,
  slug text references public.mambo_problems(slug), position int not null,
  primary key(contest_id,slug), unique(contest_id,position)
);
create table public.mambo_submissions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.mambo_profiles(id),
  slug text not null, revision int not null, contest_id uuid references public.mambo_contests(id),
  language text not null check(language in ('cpp11','cpp14','cpp17','cpp20','cpp23','py3')),
  state text not null default 'Pending' check(state in ('Pending','Running','Finished')),
  verdict text check(verdict in ('AC','WA','TLE','MLE','RE','CE','OLE','JE')),
  score numeric check(score between 0 and 100), time_ms int, memory_kb int, compiler text,
  groups jsonb, created_at timestamptz not null default clock_timestamp(), finished_at timestamptz,
  foreign key(slug,revision) references mambo_private.testsets(slug,revision)
);
create index mambo_history on public.mambo_submissions(user_id,created_at desc);
create index mambo_queue on public.mambo_submissions(created_at,id) where state='Pending';
create index mambo_contest_results on public.mambo_submissions(contest_id,user_id,slug);
create table mambo_private.jobs (
  id uuid primary key references public.mambo_submissions(id) on delete cascade,
  user_id uuid not null, request_id uuid not null, source text not null, diagnostic text,
  attempt int not null default 0, lease uuid, claim_key uuid, expires_at timestamptz,
  unique(user_id,request_id)
);
create table mambo_private.worker (
  singleton boolean primary key default true check(singleton), key_hash bytea not null,
  seen_at timestamptz, languages jsonb not null default '{}', max_memory_mb int not null default 256
);
-- This is an independently administered project; auth rows are never deleted by this migration.
create function mambo_private.new_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.mambo_profiles(id,handle) values(new.id,coalesce(nullif(left(new.raw_user_meta_data->>'display_name',60),''),'Mambo-'||left(new.id::text,8))) on conflict do nothing;
  return new;
end $$;
create trigger mambo_user_created after insert on auth.users for each row execute function mambo_private.new_profile();
insert into public.mambo_profiles(id,handle) select id,coalesce(nullif(left(raw_user_meta_data->>'display_name',60),''),'Mambo-'||left(id::text,8)) from auth.users on conflict do nothing;

create function public.mambo_member() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.mambo_profiles where id=auth.uid() and enabled)
$$;
create function public.mambo_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.mambo_profiles where id=auth.uid() and enabled and is_admin)
$$;
create function mambo_private.require_admin() returns void language plpgsql stable set search_path='' as $$
begin if not public.mambo_admin() then raise exception 'Cần quyền quản trị' using errcode='42501'; end if; end $$;
create function public.mambo_visible(p_slug text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.mambo_problems p where p.slug=p_slug and
  (public.mambo_admin() or (not p.archived and (p.published or (public.mambo_member() and exists(
   select 1 from public.mambo_contest_problems cp join public.mambo_contests c on c.id=cp.contest_id
   where cp.slug=p.slug and c.starts_at<=now()))))))
$$;

alter table public.mambo_profiles enable row level security;
alter table public.mambo_problems enable row level security;
alter table public.mambo_contests enable row level security;
alter table public.mambo_contest_problems enable row level security;
alter table public.mambo_submissions enable row level security;
alter table mambo_private.worker enable row level security;
alter table mambo_private.jobs enable row level security;
alter table mambo_private.testsets enable row level security;
create policy profile_read on public.mambo_profiles for select using(id=auth.uid() or public.mambo_admin() or (enabled and public.mambo_member()));
create policy problem_read on public.mambo_problems for select using(public.mambo_visible(slug));
create policy contest_read on public.mambo_contests for select using(public.mambo_member());
create policy lineup_read on public.mambo_contest_problems for select using(public.mambo_admin() or (public.mambo_member() and exists(select 1 from public.mambo_contests c where c.id=contest_id and c.starts_at<=now())));
create policy submission_read on public.mambo_submissions for select using(public.mambo_admin() or (public.mambo_member() and (user_id=auth.uid() or public.mambo_visible(slug))));
revoke all on public.mambo_profiles,public.mambo_problems,public.mambo_contests,public.mambo_contest_problems,public.mambo_submissions from public,anon,authenticated;
grant select on public.mambo_problems to anon,authenticated;
grant select on public.mambo_profiles,public.mambo_contests,public.mambo_contest_problems,public.mambo_submissions to authenticated;
revoke all on all tables in schema mambo_private from public,anon,authenticated;

create function public.mambo_submit(p_slug text,p_language text,p_source text,p_request uuid,p_contest uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); previous uuid; problem public.mambo_problems%rowtype; result uuid;
begin
 if not public.mambo_member() then raise exception 'Tài khoản chưa được duyệt' using errcode='42501'; end if;
 if p_request is null or p_language is null or p_language not in ('cpp11','cpp14','cpp17','cpp20','cpp23','py3') or coalesce(octet_length(p_source),0) not between 1 and 65536 then raise exception 'Ngôn ngữ, nội dung hoặc mã yêu cầu không hợp lệ'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,732));
 select j.id into previous from mambo_private.jobs j join public.mambo_submissions s using(id) where j.user_id=u and j.request_id=p_request;
 if previous is not null then
  if not exists(select 1 from mambo_private.jobs j join public.mambo_submissions s using(id) where j.id=previous and j.source=p_source and s.language=p_language and s.slug=p_slug and s.contest_id is not distinct from p_contest) then raise exception 'Mã yêu cầu đã dùng cho bài nộp khác'; end if;
  return previous;
 end if;
 select * into problem from public.mambo_problems where slug=p_slug and not archived for share;
 if not found or not public.mambo_visible(p_slug) then raise exception 'Bài không mở'; end if;
 if p_contest is null and not problem.published then raise exception 'Hãy nộp trong kỳ thi'; end if;
 if p_contest is not null and not exists(select 1 from public.mambo_contests c join public.mambo_contest_problems cp on cp.contest_id=c.id where cp.slug=p_slug and c.id=p_contest and now()>=c.starts_at and now()<c.ends_at) then raise exception 'Bài hoặc thời gian thi không hợp lệ'; end if;
 if p_language='cpp23' and not exists(select 1 from mambo_private.worker where languages ? 'cpp23') then raise exception 'Worker chưa xác nhận hỗ trợ GNU C++23'; end if;
 if (select count(*) from public.mambo_submissions where user_id=u and created_at>now()-interval '1 minute')>=6 or
    (select count(*) from public.mambo_submissions where user_id=u and created_at>now()-interval '1 hour')>=60 then raise exception 'Đã đạt giới hạn nộp bài. Hãy thử lại sau.'; end if;
 insert into public.mambo_submissions(user_id,slug,revision,contest_id,language) values(u,p_slug,problem.revision,p_contest,p_language) returning id into result;
 insert into mambo_private.jobs(id,user_id,request_id,source) values(result,u,p_request,p_source);
 return result;
end $$;
create function public.mambo_source(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare body jsonb;
begin
 if not public.mambo_member() then raise exception 'Cần đăng nhập và được duyệt' using errcode='42501'; end if;
 select jsonb_build_object('source',j.source,'diagnostic',j.diagnostic) into body from mambo_private.jobs j where j.id=p_id and (j.user_id=auth.uid() or public.mambo_admin());
 if body is null then raise exception 'Bạn không có quyền xem mã nguồn' using errcode='42501'; end if;
 return body;
end $$;

-- RPCs are explicitly granted at the end of each migration.
revoke execute on all functions in schema mambo_private from public, anon, authenticated;
revoke all on function public.mambo_member(),public.mambo_admin(),public.mambo_visible(text),public.mambo_submit(text,text,text,uuid,uuid),public.mambo_source(uuid) from public,anon,authenticated;
grant execute on function public.mambo_member(),public.mambo_admin(),public.mambo_visible(text) to anon,authenticated;
grant execute on function public.mambo_submit(text,text,text,uuid,uuid),public.mambo_source(uuid) to authenticated;
commit;
