begin;
create function mambo_private.worker_lock(p_key text) returns void language plpgsql security definer set search_path='' as $$
begin
 if coalesce(length(p_key),0) not between 40 and 200 then raise exception 'Worker unauthorized' using errcode='42501'; end if;
 perform 1 from mambo_private.worker where singleton and key_hash=sha256(convert_to(p_key,'UTF8')) for update;
 if not found then raise exception 'Worker unauthorized' using errcode='42501'; end if;
end $$;
create function public.mambo_health() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('online',coalesce(seen_at>now()-interval '90 seconds',false),'seen_at',seen_at,'languages',languages,'max_memory_mb',max_memory_mb) from mambo_private.worker),
 '{"online":false,"seen_at":null,"languages":{}}'::jsonb)
$$;
create function public.mambo_claim(p_key text,p_claim uuid,p_caps jsonb,p_memory int) returns jsonb
language plpgsql security definer set search_path='' as $$
declare sub public.mambo_submissions%rowtype; job mambo_private.jobs%rowtype; old record; payload jsonb;
begin
 perform mambo_private.worker_lock(p_key);
 if p_claim is null or jsonb_typeof(p_caps) is distinct from 'object' or octet_length(p_caps::text)>3000 or p_memory not between 64 and 8192 then raise exception 'Invalid worker capabilities'; end if;
 update mambo_private.worker set seen_at=clock_timestamp(),languages=p_caps,max_memory_mb=p_memory;
 for old in select j.id,j.attempt from mambo_private.jobs j join public.mambo_submissions s using(id) where s.state='Running' and j.expires_at<=clock_timestamp() for update of j,s loop
  update public.mambo_submissions set state=case when old.attempt>=3 then 'Finished' else 'Pending' end, verdict=case when old.attempt>=3 then 'JE' end,
     finished_at=case when old.attempt>=3 then clock_timestamp() end where id=old.id;
  update mambo_private.jobs set lease=null,claim_key=null,expires_at=null where id=old.id;
 end loop;
 select s.* into sub from public.mambo_submissions s join mambo_private.jobs j using(id) where s.state='Running' and j.claim_key=p_claim;
 if not found then
  if exists(select 1 from public.mambo_submissions where state='Running') then return null; end if;
  select s.* into sub from public.mambo_submissions s join mambo_private.testsets t using(slug,revision)
   where s.state='Pending' and p_caps ? s.language and (t.limits->>'memory_mb')::int<=p_memory order by s.created_at,s.id limit 1 for update of s skip locked;
  if not found then return null; end if;
  update public.mambo_submissions set state='Running',compiler=left(p_caps->>sub.language,180) where id=sub.id;
  update mambo_private.jobs set attempt=attempt+1, lease=gen_random_uuid(),claim_key=p_claim,expires_at=clock_timestamp()+interval '90 seconds' where id=sub.id;
 end if;
 select * into strict job from mambo_private.jobs where id=sub.id;
 select jsonb_build_object('id',sub.id,'slug',sub.slug,'language',sub.language,'lease',job.lease,'source',job.source,'limits',t.limits,'cases',t.cases,'weights',t.weights)
 into payload from mambo_private.testsets t where t.slug=sub.slug and t.revision=sub.revision;
 return payload;
end $$;
create function public.mambo_renew(p_key text,p_id uuid,p_lease uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform mambo_private.worker_lock(p_key);
 update mambo_private.worker set seen_at=clock_timestamp();
 update mambo_private.jobs j set expires_at=clock_timestamp()+interval '90 seconds' from public.mambo_submissions s
 where s.id=p_id and j.id=s.id and s.state='Running' and j.lease=p_lease and j.expires_at>clock_timestamp();
 return found;
end $$;
create function public.mambo_finish(p_key text,p_id uuid,p_lease uuid,p_result jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare job mambo_private.jobs%rowtype; state_ text; v text:=p_result->>'verdict'; points numeric:=(p_result->>'score')::numeric;
begin
 perform mambo_private.worker_lock(p_key);
 select * into job from mambo_private.jobs where id=p_id for update;
 if not found or job.lease is null or job.lease is distinct from p_lease then return false; end if;
 select state into state_ from public.mambo_submissions where id=p_id for update;
 if state_='Finished' then return true; end if;
 if state_<>'Running' or job.expires_at<=clock_timestamp() then return false; end if;
 if v is null or v not in ('AC','WA','TLE','MLE','RE','CE','OLE') or points is null or points not between 0 and 100
 or (v='AC')<>(points=100) or coalesce((p_result->>'time_ms')::int,-1)<0 or coalesce((p_result->>'memory_kb')::int,-1)<0
 or jsonb_typeof(p_result->'groups') is distinct from 'array' or octet_length(p_result::text)>24000 then raise exception 'Invalid judge result'; end if;
 update public.mambo_submissions set state='Finished',verdict=v,score=points,time_ms=(p_result->>'time_ms')::int,memory_kb=(p_result->>'memory_kb')::int,
   groups=p_result->'groups',finished_at=clock_timestamp() where id=p_id;
 update mambo_private.jobs set expires_at=null, diagnostic=case when v='CE' then left(p_result->>'diagnostic',2000) end where id=p_id;
 update mambo_private.worker set seen_at=clock_timestamp();
 return true;
end $$;
create function public.mambo_retry(p_key text,p_id uuid,p_lease uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare retries int;
begin
 perform mambo_private.worker_lock(p_key);
 select j.attempt into retries from mambo_private.jobs j join public.mambo_submissions s using(id)
 where j.id=p_id and s.state='Running' and j.lease=p_lease and j.expires_at>clock_timestamp() for update of j,s;
 if not found then return false; end if;
 update public.mambo_submissions set state=case when retries>=3 then 'Finished' else 'Pending' end,
 verdict=case when retries>=3 then 'JE' end,finished_at=case when retries>=3 then clock_timestamp() end where id=p_id;
 update mambo_private.jobs set lease=null,expires_at=null,claim_key=null where id=p_id;
 return true;
end $$;
revoke all on function mambo_private.worker_lock(text),public.mambo_health(),public.mambo_claim(text,uuid,jsonb,int),public.mambo_renew(text,uuid,uuid),public.mambo_finish(text,uuid,uuid,jsonb),public.mambo_retry(text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.mambo_health() to anon,authenticated;
grant execute on function public.mambo_claim(text,uuid,jsonb,int),public.mambo_renew(text,uuid,uuid),public.mambo_finish(text,uuid,uuid,jsonb),public.mambo_retry(text,uuid,uuid) to anon;
commit;
