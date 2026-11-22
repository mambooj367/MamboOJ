begin;

-- Match the TDDL restriction from the problem read policies before looking up a slug.
create or replace function mambo_private.submit_as(
  p_user uuid,p_slug text,p_language text,p_source text,p_request uuid,p_contest uuid
)
returns uuid language plpgsql security invoker set search_path='' as $$
declare member_admin boolean; previous uuid; problem public.mambo_problems%rowtype; result uuid;
begin
 select is_admin into member_admin from public.mambo_profiles where id=p_user and enabled for share;
 if not found then raise exception 'Tài khoản chưa được duyệt' using errcode='42501'; end if;
 if p_slug ~* '^TDDL(26)?_' and not member_admin then raise exception 'Bài không mở' using errcode='42501'; end if;
 if p_request is null or p_language is null or p_language not in ('cpp11','cpp14','cpp17','cpp20','cpp23','py3') or coalesce(octet_length(p_source),0) not between 1 and 65536 then raise exception 'Ngôn ngữ, nội dung hoặc mã yêu cầu không hợp lệ'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,732));
 select j.id into previous from mambo_private.jobs j join public.mambo_submissions s using(id) where j.user_id=p_user and j.request_id=p_request;
 if previous is not null then
  if not exists(select 1 from mambo_private.jobs j join public.mambo_submissions s using(id) where j.id=previous and j.source=p_source and s.language=p_language and s.slug=p_slug and s.contest_id is not distinct from p_contest) then raise exception 'Mã yêu cầu đã dùng cho bài nộp khác'; end if;
  return previous;
 end if;
 select * into problem from public.mambo_problems where slug=p_slug and not archived for share;
 if not found or (not member_admin and not problem.published and not exists (
   select 1 from public.mambo_contest_problems cp join public.mambo_contests c on c.id=cp.contest_id
   where cp.slug=p_slug and c.starts_at<=now()
 )) then raise exception 'Bài không mở'; end if;
 if p_contest is null and not problem.published then raise exception 'Hãy nộp trong kỳ thi'; end if;
 if p_contest is not null and not exists(select 1 from public.mambo_contests c join public.mambo_contest_problems cp on cp.contest_id=c.id where cp.slug=p_slug and c.id=p_contest and now()>=c.starts_at and now()<c.ends_at) then raise exception 'Bài hoặc thời gian thi không hợp lệ'; end if;
 if p_language='cpp23' and not exists(select 1 from mambo_private.worker where languages ? 'cpp23') then raise exception 'Worker chưa xác nhận hỗ trợ GNU C++23'; end if;
 if (select count(*) from public.mambo_submissions where user_id=p_user and created_at>now()-interval '1 minute')>=6 or
    (select count(*) from public.mambo_submissions where user_id=p_user and created_at>now()-interval '1 hour')>=60 then raise exception 'Đã đạt giới hạn nộp bài. Hãy thử lại sau.'; end if;
 insert into public.mambo_submissions(user_id,slug,revision,contest_id,language) values(p_user,p_slug,problem.revision,p_contest,p_language) returning id into result;
 insert into mambo_private.jobs(id,user_id,request_id,source) values(result,p_user,p_request,p_source);
 return result;
end $$;
revoke all on function mambo_private.submit_as(uuid,text,text,text,uuid,uuid) from public,anon,authenticated,service_role;

-- All admissions write the same row. Even under repeatable read, a concurrent
-- admission must either see the previous one or get a serialization failure.
create table if not exists mambo_private.queue_admission_lock (
  singleton boolean primary key check (singleton)
);
alter table mambo_private.queue_admission_lock enable row level security;
revoke all on mambo_private.queue_admission_lock from public, anon, authenticated, service_role;
insert into mambo_private.queue_admission_lock values (true) on conflict do nothing;

create index if not exists mambo_outstanding_by_user
  on public.mambo_submissions (user_id) where state in ('Pending', 'Running');

create or replace function mambo_private.check_judge_admission()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  user_limit constant integer := 8;
  queue_limit constant integer := 64;
begin
  if new.state in ('Pending', 'Running') then
    update mambo_private.queue_admission_lock set singleton = true where singleton;
    if not found then raise exception 'Thiếu cấu hình hàng chấm'; end if;

    if exists (select 1 from public.mambo_submissions
               where user_id = new.user_id and state in ('Pending', 'Running')
               offset (user_limit - 1)) then
      raise exception 'Đã đạt giới hạn 8 bài đang chờ hoặc đang chấm cho tài khoản.';
    end if;
    if exists (select 1 from public.mambo_submissions
               where state in ('Pending', 'Running') offset (queue_limit - 1)) then
      raise exception 'Hàng chấm đã đạt giới hạn 64 bài. Hãy thử lại sau.';
    end if;
  end if;
  return new;
end $$;
revoke all on function mambo_private.check_judge_admission() from public, anon, authenticated, service_role;

-- The request-id lookup in submit_as runs before INSERT, including at quota.
create or replace trigger mambo_admit_submission before insert on public.mambo_submissions
  for each row execute function mambo_private.check_judge_admission();

-- Rejudging consumes a new slot. Claiming or retrying an active job keeps its slot.
create or replace trigger mambo_readmit_submission before update of state on public.mambo_submissions
  for each row when (old.state = 'Finished' and new.state in ('Pending', 'Running'))
  execute function mambo_private.check_judge_admission();

commit;
