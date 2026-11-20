begin;

alter table public.mambo_submissions add column if not exists test_progress jsonb;

create or replace function mambo_private.reset_testcase_progress()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.test_progress := null;
  return new;
end $$;

create or replace trigger mambo_reset_testcase_progress
before update of state on public.mambo_submissions
for each row when (old.state is distinct from new.state and new.state in ('Pending','Running'))
execute function mambo_private.reset_testcase_progress();

create or replace function mambo_private.report_testcase_progress(p_key text,p_id uuid,p_lease uuid,p_cases jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  total integer;
  entries jsonb;
begin
  perform mambo_private.worker_lock(p_key);
  select jsonb_array_length(t.cases) into total
  from mambo_private.jobs j
  join public.mambo_submissions s on s.id=j.id
  join mambo_private.testsets t on t.slug=s.slug and t.revision=s.revision
  where j.id=p_id and j.lease=p_lease and j.expires_at>clock_timestamp() and s.state='Running'
  for update of j,s;
  if not found then return false; end if;

  if jsonb_typeof(p_cases) is distinct from 'array' or jsonb_array_length(p_cases)>total
    or octet_length(p_cases::text)>16384 then
    raise exception 'Invalid testcase progress';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_cases) x(test_no integer, verdict text, time_ms integer, memory_kb integer)
    where x.test_no is null or x.test_no not between 1 and total
      or x.verdict is null or x.verdict not in ('AC','WA','TLE','MLE','RE','OLE')
      or x.time_ms is null or x.time_ms<0 or x.memory_kb is null or x.memory_kb<0
  ) then
    raise exception 'Invalid testcase metrics';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'test_no',x.test_no,'group_no',(t.cases->(x.test_no-1)->>'group_no')::integer,
    'verdict',x.verdict,'time_ms',x.time_ms,'memory_kb',x.memory_kb
  ) order by x.test_no),'[]'::jsonb)
  into entries
  from public.mambo_submissions s
  join mambo_private.testsets t on t.slug=s.slug and t.revision=s.revision
  cross join jsonb_to_recordset(p_cases) x(test_no integer, verdict text, time_ms integer, memory_kb integer)
  where s.id=p_id;
  if (select count(distinct (item->>'test_no')) from jsonb_array_elements(entries) item) <> jsonb_array_length(entries) then
    raise exception 'Duplicate testcase metrics';
  end if;
  update public.mambo_submissions
  set test_progress=jsonb_build_object('total',total,'cases',entries)
  where id=p_id and coalesce(jsonb_array_length(test_progress->'cases'),0)<=jsonb_array_length(entries);
  return true;
end $$;

create or replace function public.mambo_report_testcase_progress(p_key text,p_id uuid,p_lease uuid,p_cases jsonb)
returns boolean language sql security invoker set search_path = '' as $$
  select mambo_private.report_testcase_progress(p_key,p_id,p_lease,p_cases)
$$;

-- Save the last snapshot and verdict in the same transaction.
create or replace function public.mambo_finish(p_key text,p_id uuid,p_lease uuid,p_result jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_result ? 'cases' then
    perform mambo_private.report_testcase_progress(p_key,p_id,p_lease,p_result->'cases');
  end if;
  return mambo_private.mambo_finish(p_key,p_id,p_lease,p_result-'cases');
end $$;

revoke all on function mambo_private.reset_testcase_progress() from public,anon,authenticated;
revoke all on function public.mambo_report_testcase_progress(text,uuid,uuid,jsonb),
  mambo_private.report_testcase_progress(text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.mambo_report_testcase_progress(text,uuid,uuid,jsonb),
  mambo_private.report_testcase_progress(text,uuid,uuid,jsonb) to anon;

commit;
