begin;
-- PostgREST exposes public only. The typed public facade invokes individually granted
-- private operations, each of which checks auth.uid()/membership or the worker key.
grant usage on schema mambo_private to anon,authenticated;
do $migration$
declare f record; args text; call text; declared text; audience text;
begin
 for f in select p.oid,p.proname,p.pronargs,p.provolatile,p.proretset from pg_proc p
   where p.pronamespace='public'::regnamespace and p.prosecdef and p.proname = any(array[
   'mambo_member','mambo_admin','mambo_visible','mambo_submit','mambo_source','mambo_health','mambo_claim','mambo_renew','mambo_finish','mambo_retry',
   'mambo_save_problem','mambo_archive','mambo_rejudge','mambo_set_member','mambo_save_contest','mambo_rename','mambo_stats','mambo_standings']) loop
  declared:=pg_get_function_arguments(f.oid);
  -- TABLE output columns appear in pg_get_function_result, not in input declarations on supported PG.
  args:=pg_get_function_identity_arguments(f.oid);
  select coalesce(string_agg('$'||n,',' order by n),'') into call from generate_series(1,f.pronargs) n;
  execute format('alter function public.%I(%s) set schema mambo_private',f.proname,args);
  execute format('create function public.%I(%s) returns %s language sql security invoker %s set search_path=%L as %L',
    f.proname,declared,pg_get_function_result(f.oid),case f.provolatile when 's' then 'stable' else 'volatile' end,'',
    case when f.proretset then 'select * from ' else 'select ' end ||format('mambo_private.%I(%s)',f.proname,call));
  execute format('revoke all on function public.%I(%s) from public, anon, authenticated',f.proname,args);
  audience:=case when f.proname in ('mambo_health','mambo_member','mambo_admin','mambo_visible') then 'anon,authenticated'
   when f.proname in ('mambo_claim','mambo_renew','mambo_finish','mambo_retry') then 'anon' else 'authenticated' end;
  execute format('grant execute on function public.%I(%s) to %s',f.proname,args,audience);
 end loop;
end $migration$;
commit;
