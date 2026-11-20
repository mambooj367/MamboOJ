begin;

create table if not exists public.mambo_rating_history (
  user_id uuid not null references public.mambo_profiles(id) on delete cascade,
  contest_id uuid not null references public.mambo_contests(id),
  recorded_at timestamptz not null,
  rating_before integer not null check (rating_before>=0),
  rating_after integer not null check (rating_after>rating_before),
  place bigint not null check (place>0),
  primary key(user_id,contest_id)
);

alter table public.mambo_rating_history enable row level security;
revoke all on public.mambo_rating_history from public,anon,authenticated;
grant select on public.mambo_rating_history to authenticated;
drop policy if exists mambo_rating_history_read on public.mambo_rating_history;
create policy mambo_rating_history_read on public.mambo_rating_history for select to authenticated
  using (public.mambo_member() and exists (
    select 1 from public.mambo_profiles p
    where p.id=user_id and (p.id=auth.uid() or (p.enabled and not p.is_admin))
  ));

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
    where s.contest_id=p_contest and not p.is_admin and s.state<>'Finished'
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

revoke all on function public.mambo_finalize_contest_rating(uuid) from public,anon,authenticated;
grant execute on function public.mambo_finalize_contest_rating(uuid) to authenticated;

commit;
