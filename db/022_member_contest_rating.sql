begin;

alter table public.mambo_profiles add column if not exists rating integer not null default 0 check (rating >= 0);
alter table public.mambo_contests add column if not exists rating_finalized_at timestamptz;

-- Serialize the last contest submission with rating finalization.
create or replace function mambo_private.check_contest_rating_open() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.contest_id is not null then
    perform 1 from public.mambo_contests
      where id=new.contest_id and rating_finalized_at is null
      for key share;
    if not found then raise exception 'Kỳ thi đã chốt rating.'; end if;
  end if;
  return new;
end $$;

drop trigger if exists mambo_contest_rating_open on public.mambo_submissions;
create trigger mambo_contest_rating_open before insert on public.mambo_submissions
  for each row execute function mambo_private.check_contest_rating_open();

create or replace function public.mambo_finalize_contest_rating(p_contest uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare
  contest public.mambo_contests%rowtype;
  updated integer;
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
    where s.contest_id=p_contest and not p.is_admin and s.state<>'Finished'
  ) then raise exception 'Vẫn còn bài thi đang chờ chấm.'; end if;

  with eligible as (
    select s.user_id,rank() over(order by s.points desc,s.penalty) as place,count(*) over() as participants
    from public.mambo_standings(p_contest) s join public.mambo_profiles p on p.id=s.user_id
    where p.enabled and not p.is_admin and s.points>0
  )
  update public.mambo_profiles p
  set rating=p.rating+case when e.participants=1 then 100
    else 100-(90*(e.place-1)/(e.participants-1))::integer end
  from eligible e where e.user_id=p.id;
  get diagnostics updated=row_count;
  update public.mambo_contests set rating_finalized_at=clock_timestamp() where id=p_contest;
  return updated;
end $$;

revoke all on function mambo_private.check_contest_rating_open() from public,anon,authenticated;
revoke all on function public.mambo_finalize_contest_rating(uuid) from public,anon,authenticated;
grant execute on function public.mambo_finalize_contest_rating(uuid) to authenticated;

commit;
