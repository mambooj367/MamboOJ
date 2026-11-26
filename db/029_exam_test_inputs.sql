begin;

-- Keep the existing stored testset and request limits. Record the required
-- encoding on each revision so claiming a job does not scan its input data.
create or replace function mambo_private.set_test_input_encoding()
returns trigger language plpgsql set search_path='' as $$
begin
  new.limits := new.limits - 'input_encoding';
  if exists (
    select 1 from jsonb_array_elements(new.cases) t
    where t ? 'input_encoding' and (
      t->>'input_encoding' is distinct from 'gzip-base64'
      or left(t->>'input',4) is distinct from 'H4sI'
    )
  ) then
    raise exception 'Định dạng dữ liệu test nén không hợp lệ';
  end if;
  if exists (select 1 from jsonb_array_elements(new.cases) t where t ? 'input_encoding') then
    new.limits := new.limits || '{"input_encoding":"gzip-base64"}'::jsonb;
  end if;
  return new;
end $$;
revoke all on function mambo_private.set_test_input_encoding() from public,anon,authenticated,service_role;

create or replace trigger mambo_test_input_encoding
before insert or update of cases,limits on mambo_private.testsets
for each row execute function mambo_private.set_test_input_encoding();

create or replace function mambo_private.mambo_claim(p_key text,p_claim uuid,p_caps jsonb,p_memory int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  sub public.mambo_submissions%rowtype;
  job mambo_private.jobs%rowtype;
  old record;
  payload jsonb;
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
      and (not (t.limits ? 'input_encoding') or gzip_capable);
  if not found then
    if exists(select 1 from public.mambo_submissions where state='Running') then return null; end if;
    select s.* into sub from public.mambo_submissions s join mambo_private.testsets t using(slug,revision)
      where s.state='Pending' and p_caps ? s.language and (t.limits->>'memory_mb')::int<=p_memory
        and (not (t.limits ? 'input_encoding') or gzip_capable)
      order by s.created_at,s.id limit 1 for update of s skip locked;
    if not found then return null; end if;
    update public.mambo_submissions set state='Running',compiler=left(p_caps->>sub.language,180) where id=sub.id;
    update mambo_private.jobs set attempt=attempt+1,lease=gen_random_uuid(),claim_key=p_claim,
      expires_at=clock_timestamp()+interval '90 seconds' where id=sub.id;
  end if;
  select * into strict job from mambo_private.jobs where id=sub.id;
  select jsonb_build_object('id',sub.id,'slug',sub.slug,'language',sub.language,'lease',job.lease,
    'source',job.source,'limits',t.limits,'cases',t.cases,'weights',t.weights)
    into payload from mambo_private.testsets t where t.slug=sub.slug and t.revision=sub.revision;
  return payload;
end $$;

create or replace function public.mambo_import_nct_problem(p_info jsonb,p_tests jsonb,p_weights jsonb,p_publish boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare slug_ text := p_info->>'slug';
begin
  perform mambo_private.require_admin();
  if slug_ is null or slug_ not in ('NCT2627I_BTSTR','NCT2627I_VANCHUYEN','NCT2627I_MATRAN','NCT2627I_TPTMDT') then
    raise exception 'Mã bài NCT không hợp lệ';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(slug_,733));
  if exists(select 1 from public.mambo_problems where slug=slug_) then return false; end if;
  perform mambo_private.save_problem(p_info,p_tests,p_weights,p_publish);
  return true;
end $$;
revoke all on function public.mambo_import_nct_problem(jsonb,jsonb,jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function public.mambo_import_nct_problem(jsonb,jsonb,jsonb,boolean) to authenticated;

commit;
