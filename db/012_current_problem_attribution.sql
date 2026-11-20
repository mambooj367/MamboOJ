begin;

-- Update existing problem metadata without creating new testset revisions.
update public.mambo_problems
set info = info || '{"author":"Mambo367","source":""}'::jsonb
where info->>'author' is distinct from 'Mambo367'
   or info->>'source' is distinct from '';

commit;
