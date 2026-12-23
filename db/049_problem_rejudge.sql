begin;

-- Keep finished submissions visible until the worker can take them. A second
-- request replaces the target revision instead of creating duplicate jobs.
alter table mambo_private.jobs add column if not exists rejudge_revision int;
create index if not exists mambo_bulk_rejudge on mambo_private.jobs(id)
  where rejudge_revision is not null;
create index if not exists mambo_submissions_slug on public.mambo_submissions(slug);

create or replace function mambo_private.rejudge_problem(p_slug text,p_count int,p_revision int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  rev int;
  total int;
  available int;
begin
  perform mambo_private.require_admin();
  select p.revision into rev from public.mambo_problems p
    join mambo_private.testsets t using(slug,revision)
    where p.slug=p_slug for update of p;
  if not found then raise exception 'Bài chưa có bộ test để chấm.'; end if;
  select count(*),count(j.id) into total,available
    from public.mambo_submissions s left join mambo_private.jobs j using(id)
    where s.slug=p_slug;
  if available<>total then raise exception 'Có bài nộp thiếu mã nguồn. Chưa chấm lại.'; end if;
  if p_count is null then
    return jsonb_build_object('total',total,'revision',rev);
  end if;
  if total<>p_count or rev is distinct from p_revision then
    raise exception 'Bộ test hoặc số bài nộp đã thay đổi. Vui lòng xác nhận lại.';
  end if;

  -- Serialize with claim/finish. Invalidate old leases before reusing active
  -- slots, including any running submission on an earlier test revision.
  perform 1 from mambo_private.worker where singleton for update;
  perform 1 from public.mambo_submissions where slug=p_slug order by id for update;
  update public.mambo_submissions set state='Pending',revision=rev,
    verdict=null,score=null,time_ms=null,memory_kb=null,compiler=null,
    groups=null,finished_at=null,test_progress=null
    where slug=p_slug and state in ('Pending','Running');
  update mambo_private.jobs j set attempt=0,lease=null,expires_at=null,
    claim_key=null,diagnostic=null,rejudge_revision=null
    from public.mambo_submissions s where s.id=j.id and s.slug=p_slug and s.state='Pending';
  update mambo_private.jobs j set rejudge_revision=rev
    from public.mambo_submissions s where s.id=j.id and s.slug=p_slug and s.state='Finished'
      and j.rejudge_revision is distinct from rev;
  return jsonb_build_object('total',total,'revision',rev);
end $$;

create or replace function public.mambo_rejudge_problem(p_slug text,p_count int default null,p_revision int default null)
returns jsonb language sql security invoker set search_path='' as $$
  select mambo_private.rejudge_problem(p_slug,p_count,p_revision)
$$;
revoke all on function public.mambo_rejudge_problem(text,int,int),mambo_private.rejudge_problem(text,int,int)
  from public,anon,authenticated,service_role;
grant execute on function public.mambo_rejudge_problem(text,int,int),mambo_private.rejudge_problem(text,int,int)
  to authenticated;

-- Keep the priority, capability and claim retry rules from migration 041.
create or replace function mambo_private.mambo_claim(p_key text,p_claim uuid,p_caps jsonb,p_memory int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  sub public.mambo_submissions%rowtype;
  job mambo_private.jobs%rowtype;
  old record;
  payload jsonb;
  target_revision int;
  gzip_capable boolean := p_caps->>'_gzip_input_v1' = '1';
begin
  perform mambo_private.worker_lock(p_key);
  if p_claim is null or jsonb_typeof(p_caps) is distinct from 'object' or octet_length(p_caps::text)>3000 or p_memory not between 64 and 8192 then
    raise exception 'Invalid worker capabilities';
  end if;
  update mambo_private.worker set seen_at=clock_timestamp(),languages=p_caps,max_memory_mb=p_memory where singleton;
  for old in select j.id,j.attempt from mambo_private.jobs j join public.mambo_submissions s using(id)
    where s.state='Running' and j.expires_at<=clock_timestamp() for update of j,s loop
    update public.mambo_submissions set state=case when old.attempt>=3 then 'Finished' else 'Pending' end,
      verdict=case when old.attempt>=3 then 'JE' end,
      finished_at=case when old.attempt>=3 then clock_timestamp() end where id=old.id;
    update mambo_private.jobs set lease=null,claim_key=null,expires_at=null where id=old.id;
  end loop;
  select s.* into sub from public.mambo_submissions s join mambo_private.jobs j using(id)
    join mambo_private.testsets t using(slug,revision)
    where s.state='Running' and j.claim_key=p_claim
      and (not (t.limits ? 'input_encoding') or gzip_capable)
      and (s.slug !~* '^NCT2627II_' or p_caps->>'_nct_ii_scoring_v1' = '1');
  if not found then
    if exists(select 1 from public.mambo_submissions where state='Running') then return null; end if;
    select s.* into sub from public.mambo_submissions s join mambo_private.testsets t using(slug,revision)
      join public.mambo_profiles p on p.id=s.user_id
      where s.state='Pending' and p_caps ? s.language and (t.limits->>'memory_mb')::int<=p_memory
        and (not (t.limits ? 'input_encoding') or gzip_capable)
        and (s.slug !~* '^NCT2627II_' or p_caps->>'_nct_ii_scoring_v1' = '1')
      order by p.is_admin desc, s.created_at, s.id limit 1 for update of s skip locked;
    if not found then
      if not exists(select 1 from mambo_private.jobs where rejudge_revision is not null) then
        return null;
      end if;
      -- The admission trigger still applies. Lock before checking quotas so
      -- concurrent submissions cannot take this slot between check and claim.
      perform 1 from mambo_private.queue_admission_lock where singleton for update;
      if exists(select 1 from public.mambo_submissions where state in ('Pending','Running') offset 63)
        then return null; end if;
      select s.id,j.rejudge_revision into sub.id,target_revision
        from mambo_private.jobs j join public.mambo_submissions s using(id)
        join mambo_private.testsets t on t.slug=s.slug and t.revision=j.rejudge_revision
        where j.rejudge_revision is not null and s.state='Finished'
          and p_caps ? s.language and (t.limits->>'memory_mb')::int<=p_memory
          and (not (t.limits ? 'input_encoding') or gzip_capable)
          and (s.slug !~* '^NCT2627II_' or p_caps->>'_nct_ii_scoring_v1' = '1')
          and not exists(select 1 from public.mambo_submissions x
            where x.user_id=s.user_id and x.state in ('Pending','Running') offset 7)
        order by s.created_at,s.id limit 1 for update of s skip locked;
      if not found then return null; end if;
      update public.mambo_submissions set state='Running',revision=target_revision,
        compiler=left(p_caps->>language,180),verdict=null,score=null,time_ms=null,
        memory_kb=null,groups=null,finished_at=null where id=sub.id returning * into sub;
      update mambo_private.jobs set attempt=0,diagnostic=null where id=sub.id;
    else
      update public.mambo_submissions set state='Running',compiler=left(p_caps->>sub.language,180) where id=sub.id;
    end if;
    update mambo_private.jobs set rejudge_revision=null,attempt=attempt+1,lease=gen_random_uuid(),claim_key=p_claim,
      expires_at=clock_timestamp()+interval '90 seconds' where id=sub.id;
  end if;
  select * into strict job from mambo_private.jobs where id=sub.id;
  select jsonb_build_object('id',sub.id,'slug',sub.slug,'language',sub.language,'lease',job.lease,
    'source',job.source,'limits',t.limits,'cases',t.cases,'weights',t.weights)
    into payload from mambo_private.testsets t where t.slug=sub.slug and t.revision=sub.revision;
  -- Preserve the production per-case scoring of NCT III revision 2.
  if sub.slug in ('NCT2627III_MARBLE','NCT2627III_ORDER24','NCT2627III_PRODUCE24','NCT2627III_TEAM24') and sub.revision=2 then
    select payload || jsonb_build_object(
      'cases',jsonb_agg(jsonb_set(c,'{group_no}',to_jsonb(i)) order by i),
      'weights',jsonb_object_agg(i::text,coalesce((c->>'case_weight')::int,2)))
    into payload from jsonb_array_elements(payload->'cases') with ordinality f(c,i);
  end if;
  return payload;
end $$;

commit;
