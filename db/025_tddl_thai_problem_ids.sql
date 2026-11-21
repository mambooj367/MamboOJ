begin;

lock table public.mambo_problems, mambo_private.testsets, public.mambo_contest_problems,
  public.mambo_submissions in share row exclusive mode;

create temporary table thai_problem_ids on commit drop as
select slug as old_slug, regexp_replace(slug, '^TDDL26_', 'TDDL_THAI_') as new_slug
from public.mambo_problems
where slug ~ '^TDDL26_[A-Z0-9]+$';

-- Clone each parent before moving references to preserve all revisions and submissions.
insert into public.mambo_problems(slug,info,published,archived,revision)
select m.new_slug,jsonb_set(p.info,'{slug}',to_jsonb(m.new_slug)),p.published,p.archived,p.revision
from public.mambo_problems p join thai_problem_ids m on m.old_slug=p.slug;

insert into mambo_private.testsets(slug,revision,limits,cases,weights)
select m.new_slug,t.revision,t.limits,t.cases,t.weights
from mambo_private.testsets t join thai_problem_ids m on m.old_slug=t.slug;

update public.mambo_contest_problems p set slug=m.new_slug
from thai_problem_ids m where m.old_slug=p.slug;

update public.mambo_submissions s set slug=m.new_slug
from thai_problem_ids m where m.old_slug=s.slug;

delete from mambo_private.testsets t using thai_problem_ids m where m.old_slug=t.slug;
delete from public.mambo_problems p using thai_problem_ids m where m.old_slug=p.slug;

commit;
