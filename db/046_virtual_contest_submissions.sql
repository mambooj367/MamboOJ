begin;

-- Existing entries were accepted under the live-only rule. Keep their original status.
alter table public.mambo_submissions
  add column if not exists is_virtual boolean not null default false;

-- Classify each submission once, using its database timestamp. The same member
-- can have official and virtual attempts for the same problem.
create or replace function mambo_private.check_contest_rating_open() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  contest public.mambo_contests%rowtype;
begin
  if new.contest_id is not null then
    select * into strict contest from public.mambo_contests where id=new.contest_id for key share;
    new.is_virtual := new.created_at >= contest.ends_at;
    if not new.is_virtual and contest.rating_finalized_at is not null then
      raise exception 'Kỳ thi đã chốt rating.';
    end if;
  end if;
  return new;
end $$;

create or replace function mambo_private.submit_as(
  p_user uuid,p_slug text,p_language text,p_source text,p_request uuid,p_contest uuid
)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  member_admin boolean;
  contest_open boolean;
  previous uuid;
  problem public.mambo_problems%rowtype;
  result uuid;
  guard_result jsonb;
begin
 -- Finalization locks the contest before updating profiles. Use the same order here.
 if p_contest is not null then
   select true into contest_open
   from public.mambo_contests c join public.mambo_contest_problems cp on cp.contest_id=c.id
   where c.id=p_contest and cp.slug=p_slug and c.starts_at<=now()
   for key share of c;
 end if;
 select is_admin into member_admin from public.mambo_profiles where id=p_user and enabled for share;
 if not found then raise exception 'Tài khoản chưa được duyệt' using errcode='42501'; end if;
 if (p_slug ~* '^TDDL(26)?_' and not member_admin) or not mambo_private.can_access_ranked_problem(p_slug,p_user) then
   raise exception 'Bài không mở' using errcode='42501';
 end if;
 if p_request is null or p_language is null or p_language not in ('cpp11','cpp14','cpp17','cpp20','cpp23','py3') or coalesce(octet_length(p_source),0) not between 1 and 65536 then raise exception 'Ngôn ngữ, nội dung hoặc mã yêu cầu không hợp lệ'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,732));
 select j.id into previous from mambo_private.jobs j join public.mambo_submissions s using(id) where j.user_id=p_user and j.request_id=p_request;
 if previous is not null then
  if not exists(select 1 from mambo_private.jobs j join public.mambo_submissions s using(id) where j.id=previous and j.source=p_source and s.language=p_language and s.slug=p_slug and s.contest_id is not distinct from p_contest) then raise exception 'Mã yêu cầu đã dùng cho bài nộp khác'; end if;
  return jsonb_build_object('id', previous);
 end if;
 select * into problem from public.mambo_problems where slug=p_slug and not archived for share;
 if not found or (not member_admin and not problem.published and not exists (
   select 1 from public.mambo_contest_problems cp join public.mambo_contests c on c.id=cp.contest_id
   where cp.slug=p_slug and c.starts_at<=now()
 )) then raise exception 'Bài không mở'; end if;
 if p_contest is null and not problem.published then raise exception 'Hãy nộp trong kỳ thi'; end if;
 if p_contest is not null and contest_open is not true then raise exception 'Bài hoặc thời gian thi không hợp lệ'; end if;
 if p_language='cpp23' and not exists(select 1 from mambo_private.worker where languages ? 'cpp23') then raise exception 'Worker chưa xác nhận hỗ trợ GNU C++23'; end if;
 guard_result := mambo_private.check_submission_guard(p_user,p_slug,p_language,p_source);
 if guard_result ? 'error' then return guard_result; end if;
 insert into public.mambo_submissions(user_id,slug,revision,contest_id,language) values(p_user,p_slug,problem.revision,p_contest,p_language) returning id into result;
 insert into mambo_private.jobs(id,user_id,request_id,source) values(result,p_user,p_request,p_source);
 return jsonb_build_object('id', result);
end $$;

-- The public standings RPC delegates to this implementation (migration 005).
-- Practice standings still count attempts on published problems.
create or replace function mambo_private.mambo_standings(p_contest uuid default null) returns table(user_id uuid,handle text,solved int,points numeric,penalty int,place bigint)
language sql stable security definer set search_path='' as $$
 with attempts as (
  select s.*,p.info, c.starts_at,c.mode from public.mambo_submissions s join public.mambo_problems p on p.slug=s.slug
   left join public.mambo_contests c on c.id=s.contest_id where public.mambo_member() and s.state='Finished' and s.verdict<>'JE'
   and ((p_contest is null and p.published and not p.archived) or (s.contest_id=p_contest and not s.is_virtual and now()>=c.starts_at))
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

-- A queued virtual attempt must not delay rating finalization.
create or replace function public.mambo_finalize_contest_rating(p_contest uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare
  contest public.mambo_contests%rowtype;
  updated integer;
  finalized_at timestamptz;
begin
  perform mambo_private.require_admin();
  perform pg_advisory_xact_lock(731022);
  select * into contest from public.mambo_contests where id=p_contest for update;
  if not found or contest.ends_at>clock_timestamp() then
    raise exception 'Chỉ chốt rating sau khi kỳ thi kết thúc.';
  end if;
  if contest.rating_finalized_at is not null then return 0; end if;
  if exists(
    select 1 from public.mambo_submissions s join public.mambo_profiles p on p.id=s.user_id
    where s.contest_id=p_contest and not s.is_virtual and not p.is_admin and s.state<>'Finished'
  ) then raise exception 'Vẫn còn bài thi đang chờ chấm.'; end if;

  finalized_at:=clock_timestamp();
  with eligible as (
    select s.user_id,rank() over(order by s.points desc,s.penalty) as place,count(*) over() as participants
    from public.mambo_standings(p_contest) s join public.mambo_profiles p on p.id=s.user_id
    where p.enabled and not p.is_admin and s.points>0
  ), awards as (
    select user_id,place,case when participants=1 then 100
      else 100-(90*(place-1)/(participants-1))::integer end as delta
    from eligible
  ), changes as (
    update public.mambo_profiles p set rating=p.rating+a.delta
    from awards a where a.user_id=p.id
    returning p.id,p.rating-a.delta as rating_before,p.rating as rating_after,a.place
  )
  insert into public.mambo_rating_history(user_id,contest_id,recorded_at,rating_before,rating_after,place)
    select id,p_contest,finalized_at,rating_before,rating_after,place from changes;
  get diagnostics updated=row_count;
  update public.mambo_contests set rating_finalized_at=finalized_at where id=p_contest;
  return updated;
end $$;

notify pgrst, 'reload schema';
commit;
