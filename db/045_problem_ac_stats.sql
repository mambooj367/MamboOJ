CREATE OR REPLACE FUNCTION public.mambo_problem_ac_stats()
RETURNS TABLE (
  slug text,
  ac_users bigint,
  ac_submissions bigint,
  total_submissions bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    s.slug,
    count(DISTINCT s.user_id) FILTER (WHERE s.verdict = 'AC') AS ac_users,
    count(*) FILTER (WHERE s.verdict = 'AC') AS ac_submissions,
    count(*) AS total_submissions
  FROM public.mambo_submissions s
  WHERE s.verdict IS NOT NULL
  GROUP BY s.slug;
$$;

GRANT EXECUTE ON FUNCTION public.mambo_problem_ac_stats() TO anon, authenticated;
