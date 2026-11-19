"""Build an idempotent, private seed for the Supabase SQL Editor."""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
catalog = json.loads((root / "web/src/catalog.json").read_text())
tests = json.loads((root / "db/tests.json").read_text())
assert {p["slug"] for p in catalog} == set(tests)

def literal(value):
    return "'" + json.dumps(value, ensure_ascii=False).replace("'", "''") + "'::jsonb"

lines = ["begin;", "set local standard_conforming_strings=on;"]
for problem in catalog:
    slug = problem["slug"]
    lines.append("select mambo_private.save_problem(" + literal(problem) + ", " +
                 literal(tests[slug]) + ", " + literal({"1": 100}) + ", true) " +
                 "where not exists(select 1 from public.mambo_problems where slug=" +
                 "'" + slug + "');")
lines.append("commit;")
(root / "db/004_seed.sql").write_text("\n".join(lines) + "\n", encoding="utf-8")
