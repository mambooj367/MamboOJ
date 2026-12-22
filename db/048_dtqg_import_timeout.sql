begin;
set local lock_timeout='10s';

-- DTQG packages such as 06E/06F carry several MiB of test data. PostgREST
-- hoists the SET clause of the called RPC into a transaction-local setting
-- before running it, so these function-level limits extend the API request
-- beyond the authenticated role's default 8s timeout without raising it for
-- every other request.
alter function mambo_private.save_problem(jsonb,jsonb,jsonb,boolean) set statement_timeout='60s';
alter function public.mambo_save_problem(jsonb,jsonb,jsonb,boolean) set statement_timeout='60s';
alter function public.mambo_save_rated_problem(jsonb,jsonb,jsonb,boolean) set statement_timeout='60s';

notify pgrst, 'reload schema';
commit;
