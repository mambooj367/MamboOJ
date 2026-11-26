begin;

create or replace function mambo_private.can_access_ranked_problem(p_slug text,p_user uuid)
returns boolean language sql stable security invoker set search_path='' as $$
  select case when p_slug ~* '^NCT2627I_' then exists (
    select 1 from public.mambo_profiles p
    where p.id=p_user and p.enabled and (p.is_admin or p.banner_rank='orz')
  ) else true end
$$;
revoke all on function mambo_private.can_access_ranked_problem(text,uuid) from public,anon,authenticated,service_role;

create or replace function public.mambo_visible(p_slug text)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.mambo_problems p where p.slug=p_slug and (
      public.mambo_admin() or (
        auth.uid() is not null and p.slug !~* '^TDDL(26)?_' and not p.archived
        and mambo_private.can_access_ranked_problem(p.slug,auth.uid())
        and (p.published or (public.mambo_member() and exists (
          select 1 from public.mambo_contest_problems cp join public.mambo_contests c on c.id=cp.contest_id
          where cp.slug=p_slug and c.starts_at<=now()
        )))
      )
    )
  )
$$;

drop policy if exists nct_lineup_read on public.mambo_contest_problems;
create policy nct_lineup_read on public.mambo_contest_problems as restrictive for select to authenticated
  using (slug !~* '^NCT2627I_' or public.mambo_visible(slug));

-- Keep each member's own submission history when their rank changes.
drop policy if exists nct_submission_read on public.mambo_submissions;
create policy nct_submission_read on public.mambo_submissions as restrictive for select to authenticated
  using (slug !~* '^NCT2627I_' or user_id=(select auth.uid()) or public.mambo_visible(slug));

create or replace function mambo_private.submit_as(
  p_user uuid,p_slug text,p_language text,p_source text,p_request uuid,p_contest uuid
)
returns uuid language plpgsql security invoker set search_path='' as $$
declare member_admin boolean; previous uuid; problem public.mambo_problems%rowtype; result uuid;
begin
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

commit;
