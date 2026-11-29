#!/usr/bin/env python3
"""Build public CSES statements and private Supabase import batches from an offline collection."""

import argparse
from collections import Counter
from decimal import Decimal
import gzip
import json
from pathlib import Path
import re
import sys
from zipfile import BadZipFile, ZipFile

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "web/src/cses.json"
RATINGS = ROOT / "web/src/csesRatings.json"
STATEMENTS = ROOT / "web/src/cses-statements"
MAX_FILE = 512 * 1024
MAX_TESTSET = 4 * 1024 * 1024
BATCH_TARGET = 900 * 1024
# This task permits any valid pair despite being absent from the source manifest.
EXTRA_CHECKERS = {"3425"}


class UnsupportedTests(ValueError):
    pass


def parse_statement(path, task_id):
    title_line, body = path.read_text(encoding="utf-8-sig").strip().split("\n", 1)
    title = re.fullmatch(rf"#\s*{task_id}\s*[-–:]\s*(.+)", title_line.rstrip())
    if not title:
        raise ValueError(f"Unexpected title in {path}")
    time = re.search(r"(?mi)^\*\s+\*\*(?:Time limit|Giới hạn thời gian):\*\*\s+([\d.]+)\s*s\s*$", body)
    memory = re.search(r"(?mi)^\*\s+\*\*(?:Memory limit|Giới hạn bộ nhớ):\*\*\s+(\d+)\s*MB\s*$", body)
    if not time or not memory:
        raise ValueError(f"Missing limits in {path}")
    text = body[memory.end():].strip()
    text = re.sub(r"(?m)^# ", "## ", text)
    text = re.sub(r"(\]\()(/file/[^)]+\))", r"\1https://cses.fi\2", text)
    if not text:
        raise ValueError(f"Empty statement in {path}")
    return {"title": title[1], "statement": text}, int(Decimal(time[1]) * 1000), int(memory[1])


def read_tests(path):
    try:
        with ZipFile(path) as data:
            names = {}
            for member in data.infolist():
                if member.is_dir():
                    continue
                match = re.fullmatch(r"([0-9]+)\.(in|out)", member.filename)
                if not match:
                    raise UnsupportedTests("non-standard test filenames")
                idx, suffix = int(match[1]), match[2]
                key = (idx, suffix)
                if key in names:
                    raise UnsupportedTests("duplicate test file")
                if member.file_size > MAX_FILE:
                    raise UnsupportedTests("test input or output exceeds 512 KiB")
                names[key] = member
            numbers = sorted({number for number, _ in names})
            if not 1 <= len(numbers) <= 64:
                raise UnsupportedTests("outside the judge's 1–64 testcase range")
            if len(names) != 2 * len(numbers) or any((n, ext) not in names for n in numbers for ext in ("in", "out")):
                raise UnsupportedTests("unpaired test input/output")
            if sum(member.file_size for member in names.values()) > MAX_TESTSET:
                raise UnsupportedTests("testset exceeds 4 MiB")
            cases = [{
                "input": data.read(names[n, "in"]).decode("utf-8"),
                "expected": data.read(names[n, "out"]).decode("utf-8"),
                "group_no": 1,
            } for n in numbers]
    except (BadZipFile, FileNotFoundError, UnicodeError, RuntimeError) as exc:
        raise UnsupportedTests("missing or unreadable test archive") from exc
    if any("\0" in case["input"] or "\0" in case["expected"] for case in cases):
        raise UnsupportedTests("binary test data")
    if len(json.dumps(cases, ensure_ascii=False).encode()) > MAX_TESTSET:
        raise UnsupportedTests("testset exceeds 4 MiB")
    return cases


def sql_literal(value):
    return "'" + value.replace("'", "''") + "'"


def sql_for(problem, cases):
    slug = sql_literal(problem["slug"])
    info = sql_literal(json.dumps(problem, ensure_ascii=False))
    tests = sql_literal(json.dumps(cases, ensure_ascii=False))
    return (
        f"select mambo_private.save_problem({info}::jsonb, {tests}::jsonb, "
        f"'{{\"1\":100}}'::jsonb, true) "
        f"where not exists (select 1 from public.mambo_problems where slug={slug});\n"
    )


def catalog_for(source):
    groups = json.loads(CATALOG.read_text())
    for group in groups:
        folder = source / group["en"]
        task_paths = {}
        for path in sorted(folder.glob("*_*/")):
            task_id, title = path.name.split("_", 1)
            task_paths[title.casefold()] = (task_id, path)
        by_id = {task_id: path for task_id, path in task_paths.values()}
        for task in group["tasks"]:
            title, _, *known_id = task
            fallback = (known_id[0], by_id.get(known_id[0])) if known_id else (None, None)
            task_id, path = task_paths.get(title.casefold(), fallback)
            if not path:
                raise ValueError(f"No upstream match for {group['en']}: {title}")
            task[2:] = [task_id]
            yield group, task, path


def write_batch(path, statements):
    path.write_text(
        "begin;\nset local standard_conforming_strings=on;\n" + "".join(statements) + "commit;\n",
        encoding="utf-8",
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="checkout of ntanthedev/CSES-Problems-set")
    parser.add_argument("output", type=Path, help="empty directory for private SQL batches")
    parser.add_argument("--memory-limit", type=int, default=512, choices=range(64, 4097), metavar="MiB")
    parser.add_argument("--write-statements", action="store_true", help="also regenerate the public catalog and statements")
    parser.add_argument("--include-special-checkers", action="store_true",
                        help="include compatible checker tasks for workers with CSES checker support")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    if any(args.output.iterdir()):
        parser.error("output directory must be empty")
    source = args.source.resolve()
    checkers = json.loads((source / "CHECKER_MANIFEST.json").read_text())
    supported_checkers = set()
    if args.include_special_checkers:
        sys.path.insert(0, str(ROOT))
        from judge.cses import OUTPUT_CHECKERS, native_slugs
        supported_checkers = native_slugs() | OUTPUT_CHECKERS.keys()
    ratings = json.loads(RATINGS.read_text())
    catalog = {}
    statements = {}
    sql = []
    imports = []
    report = {}
    for group, task, path in catalog_for(source):
        catalog[group["id"]] = group
        task_id = task[2]
        slug = "CSES" + task_id
        rating = ratings[task_id]
        vi, _, _ = parse_statement(path / "statement_vi.md", task_id)
        vi["title"] = task[1]
        en, time_ms, memory_mb = parse_statement(path / "statement_en.md", task_id)
        problem = {
            "slug": slug, **vi, "en": en, "time_ms": time_ms,
            "memory_mb": memory_mb, "tags": [], "samples": [], "points": rating, "rating": rating,
            "cses_id": task_id, "cses_group": group["id"], "author": "CSES",
            "source": "https://cses.fi/problemset/task/" + task_id,
        }
        if task_id in statements:
            raise ValueError(f"Duplicate task ID: {task_id}")
        statements[task_id] = problem
        try:
            needs_checker = task_id in checkers or task_id in EXTRA_CHECKERS or (path / "checker.cpp").exists()
            if group["id"] == "interactive" or (needs_checker and slug not in supported_checkers):
                raise UnsupportedTests("requires a special checker or interactor")
            if not 100 <= time_ms <= 10000 or not 32 <= memory_mb <= 4096:
                raise UnsupportedTests("time or memory outside supported problem limits")
            cases = read_tests(path / f"tests_{task_id}.zip")
            judge_problem = {**problem, "memory_mb": min(memory_mb, args.memory_limit), "output_kb": 1024}
            sql.append((task_id, sql_for(judge_problem, cases)))
            imports.append({"info": judge_problem, "cases": cases})
            report[task_id] = {"status": "ready", "testcases": len(cases)}
        except UnsupportedTests as exc:
            report[task_id] = {"status": str(exc)}
    if len(statements) != 400:
        raise ValueError(f"Expected 400 unique statements, found {len(statements)}")
    if args.write_statements:
        STATEMENTS.mkdir(exist_ok=True)
        groups = []
        for group in catalog.values():
            header = {key: group[key] for key in ("id", "vi", "en")}
            rows = ",\n".join("    " + json.dumps(task, ensure_ascii=False) for task in group["tasks"])
            groups.append("  " + json.dumps(header, ensure_ascii=False)[:-1] + ', "tasks": [\n' + rows + "\n  ]}")
            records = {task[2]: statements[task[2]] for task in group["tasks"]}
            entries = ",\n".join(f'  "{key}":' + json.dumps(problem, ensure_ascii=False, separators=(",", ":"))
                                  for key, problem in records.items())
            (STATEMENTS / (group["id"] + ".json")).write_text("{\n" + entries + "\n}\n", encoding="utf-8")
        CATALOG.write_text("[\n" + ",\n".join(groups) + "\n]\n", encoding="utf-8")
    package = json.dumps({"format": "mambo-cses-1", "problems": imports}, ensure_ascii=False, separators=(",", ":"))
    (args.output / "mambo-cses-tests.json.gz").write_bytes(gzip.compress(package.encode(), mtime=0))
    batch = []
    batch_size = 0
    batch_number = 1
    for task_id, statement in sql:
        size = len(statement.encode())
        if batch and batch_size + size > BATCH_TARGET:
            write_batch(args.output / f"cses-{batch_number:03}.sql", batch)
            batch_number += 1
            batch, batch_size = [], 0
        report[task_id]["batch"] = batch_number
        batch.append(statement)
        batch_size += size
    if batch:
        write_batch(args.output / f"cses-{batch_number:03}.sql", batch)
    (args.output / "report.json").write_text(json.dumps(report, indent=2) + "\n")
    print(dict(Counter(entry["status"] for entry in report.values())))


if __name__ == "__main__":
    main()
