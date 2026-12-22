"""Offline audit of private DTQG packs. Only aggregate results leave the process."""

import argparse
from collections import Counter, defaultdict
from hashlib import sha256
import gzip
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "judge"))
from test_input import decode_test_input
from dtqg import OUTPUT_CHECKERS, PARTIAL_CHECKERS
from dtqg_reference import reference, group_check


def packs(folder):
    for n in range(1, 18):
        name = f"DTQG2627-Phan-1-{n:02}.json.gz"
        data = (
            (folder / name).read_bytes()
            if folder
            else subprocess.check_output(
                ["git", "show", "origin/testsets/dtqg-2627-phan-1:db/imports/" + name], cwd=ROOT
            )
        )
        pack = json.loads(gzip.decompress(data))
        if pack["format"] != "mambo-dtqg-2627-1":
            raise ValueError(name)
        for index, problem in enumerate(pack["problems"]):
            if problem["info"]["slug"] != f"DTQG2627_{n:02}{chr(65+index)}":
                raise ValueError(f"Unexpected order in {name}")
            yield problem


# Number of whitespace-separated tokens, independent of line wrapping.
def shape(code, x, y):
    a = int(x[0])
    b = int(x[1]) if code in HEAD2 else 0
    fixed = {
        "01A": (1 + a, 1),
        "01B": (2 * a, 1),
        "01C": (2 + 2 * a + 4 * b, a),
        "01D": (1 + 2 * a, 1),
        "01E": (4 + a, b),
        "01F": (3 + 3 * a, 1),
        "02B": (2 + a, 1),
        "03B": (1 + a, 2 * a),
        "03C": (4 + 2 * a, 1),
        "03E": (2 + a + b, 1),
        "03F": (2 + a, 1 + 2 * max(int(y[0]), 0) if code == "03F" else 1),
        "04A": (1 + 3 * a, a),
        "04B": (11 + a + 4 * b, b + 1),
        "04D": (2, 1),
        "04E": (2 + 2 * b, b),
        "04F": (2 + 3 * (a - 1), a),
        "05A": (3 + b, 1),
        "05B": (3 + a, 1),
        "05C": (2 + 2 * b, 1),
        "06A": (1 + a, 1),
        "06B": (2 + b, 1),
        "06C": (2 + a, b),
        "06E": (3 + 4 * a, 1),
        "06F": (2 + a + 2 * b, b),
        "07A": (3 + a, 2),
        "07B": (4, 1),
        "08A": (2 + a, a),
        "08B": (1 + 2 * a, a),
        "08C": (2, 1),
        "08E": (3 + 3 * b, 1),
        "08F": (3 * a, 1),
        "09A": (1 + 2 * a, 1),
        "09B": (2 + b, 1),
        "09C": (1 + 2 * a, 1),
        "09D": (1 + a, 2),
        "09F": (2 + 2 * (a + b), 1),
        "10A": (1 + a, 1),
        "10B": (2, 1),
        "10C": (3 + a * b, 1),
        "10D": (2 + 4 * (a - 1 + b), b),
        "10E": (1 + a, 1),
        "10F": (1 + a, 1),
        "10G": (1 + 2 * a, 1),
        "10H": (2 + 3 * (a - 1) + b, b),
        "11A": (1 + 2 * a, 2 * a),
        "11B": (3, 2),
        "11C": (1 + a, 1),
        "11D": (2 + a, 1),
        "11E": (1 + 2 * (a - 1), 1),
        "11F": (2 + a + 2 * b, b),
        "12A": (1, 1),
        "12B": (2 + a, 1),
        "12C": (1 + 2 * a, a),
        "12D": (1, 1),
        "12E": (1 + 2 * a, a),
        "12F": (2 + 2 * b, 2),
        "13A": (3 + 2 * b, a),
        "13B": (1 + a, 1),
        "13C": (1 + 2 * a, 1),
        "13D": (2 + a * b, 1),
        "13F": (2, 1),
        "14A": (3 + 2 * b, b),
        "14B": (2 + a + 2 * b, b),
        "14C": (3 * a, 1),
        "15A": (1 + a, 1),
        "15B": (2 + a + 3 * b, b),
        "15C": (2 + a, a),
        "15F": (3 * a - 1, 1),
        "16A": (2 + 2 * a, 1),
        "16D": (2 + a + 2 * b, b),
        "16E": (4 + 2 * b, 1),
        "17B": (1 + 2 * a, 1),
        "17C": (2 + a + 2 * b, 1),
        "17D": (2 + 2 * a + 2 * b, 2 * b),
        "17E": (2 + a, 1),
    }
    if code in fixed:
        return fixed[code]
    if code in ("02D", "09E", "16B", "17A"):
        pos, size = 1, 0
        for _ in range(a):
            n = int(x[pos])
            size += n if code == "02D" else 1
            pos += 2 + 2 * n if code in ("09E", "16B") else 1 + n
        return pos, size
    if code == "02C":
        return 3 + a + 2 * int(x[2]), 1
    if code == "02E":
        return 2 + 2 * (a + int(x[1 + 2 * a])), 1
    if code in ("02F", "15D", "15E"):
        start = {"02F": 2 + 3 * b, "15D": 2 + 2 * a, "15E": 1 + a}[code]
        count = int(x[start])
        return start + (2 + count if code == "15E" else 1 + 2 * count), count
    if code in ("03A", "08D"):
        return 3 + (a * b if code == "08D" else 0) + 4 * int(x[2]), 1
    if code == "04C":
        count = int(x[3])
        return 4 + 3 * b + 2 * count, count
    if code in ("03D", "06D"):
        pos, size = 2 + a, 0
        if code == "06D":
            pos = 1
            for _ in range(a):
                pos += 1 + int(x[pos])
            b = int(x[pos])
            pos += 1
        for _ in range(b):
            op = x[pos]
            if op not in (b"1", b"2"):
                raise ValueError("op")
            size += op == b"2"
            pos += 3 if op == b"1" else (2 if code == "06D" else 4)
        return pos, size
    if code in ("02A", "07C", "13E", "17F"):
        pos = {"02A": 3, "07C": 2 + 3 * a, "13E": 3 * a, "17F": 4 + 3 * b}[code]
        count = int(x[3]) if code == "17F" else b
        ops = x[pos::3]
        if code == "07C":
            if not set(ops) <= {b"1", b"2", b"3", b"4", b"5"}:
                raise ValueError("op")
            return pos + 3 * count, count - ops.count(b"5") + ops.count(b"2")
        if not set(ops) <= {b"1", b"2"}:
            raise ValueError("op")
        return pos + 3 * count, ops.count(b"2")
    if code == "16C":
        return 4 + b + 3 * int(x[2]), 1
    if code == "16F":
        return 3 + int(x[2]) + 3 * b, 1 + int(y[0])
    raise ValueError(code)


HEAD2 = set(
    "01C 01D 01E 02A 02B 02C 02F 03A 03D 03E 03F 04B 04C 04D 04E 04F 05A 05B 05C 06B 06C 06E 06F 07A 07B 07C 08A 08D 08E 08F 09B 09F 10C 10D 10H 11B 11D 11F 12B 12F 13A 13D 13E 13F 14A 14B 14C 15B 15C 15D 16A 16C 16D 16E 16F 17C 17D 17E 17F".split()
)


def audit(p):
    i, weights, cases = p["info"], p["weights"], p["cases"]
    slug = i["slug"]
    k = slug[-3:]
    errors, notes, seen, groups = Counter(), Counter(), {}, Counter()
    if sum(weights.values()) != 100 or min(weights.values()) <= 0:
        errors["weights"] += 1
    outputs = set()
    verified = Counter()
    rejected = Counter()
    suggestions = Counter()
    group_outputs = defaultdict(set)
    group_inputs = defaultdict(set)
    samples = i["samples"]
    public = {
        sha256(b" ".join(c["input"].encode().split()))
        .digest(): sha256(b" ".join(c["output"].encode().split()))
        .digest()
        for c in samples
    }
    if not samples or not 1 <= len(cases) <= 64:
        errors["pack"] += 1
    for c in cases + samples:
        sample = "group_no" not in c
        source = "sample" if sample else "test"
        try:
            raw = decode_test_input(c)
            out = (c["output"] if sample else c["expected"]).encode()
            x, y = raw.split(), out.split()
            if not sample:
                g = int(c["group_no"])
                groups[str(g)] += 1
                key = sha256(b" ".join(x)).digest()
                value = sha256(b" ".join(y)).digest()
                if key in seen:
                    if seen[key] != value:
                        errors["conflicting output"] += 1
                    else:
                        notes["duplicate"] += 1
                seen[key] = value
                outputs.add(value)
                group_outputs[g].add(value)
                group_inputs[g].add(key)
                if key in public:
                    notes["sample included"] += 1
                    if public[key] != value and slug not in OUTPUT_CHECKERS:
                        errors["sample conflicts with test"] += 1
                if not group_check(k, g, x):
                    notes[f"group {g}"] += 1
                    target = next(
                        (h for h in sorted(map(int, weights)) if h > g and group_check(k, h, x)), None
                    )
                    suggestions[f"{g} -> {target}"] += 1
            if not x or shape(k, x, y) != (len(x), len(y)):
                errors[source + " arity"] += 1
                continue
            if not y:
                notes["empty output"] += 1
            if len(out) > i["output_kb"] * 1024:
                errors[source + " output cap"] += 1
            if slug in OUTPUT_CHECKERS:
                check = OUTPUT_CHECKERS[slug]
                data = dict(input=raw.decode(), expected=out.decode())
                if not check(data, out) or check(data, out + b" 123") or check(data, b""):
                    errors[source + " checker"] += 1
            if slug in PARTIAL_CHECKERS:
                score = PARTIAL_CHECKERS[slug]
                data = dict(input=raw.decode(), expected=out.decode())
                if score(data, out) != 1 or score(data, out + b" 123") or score(data, b""):
                    errors[source + " checker"] += 1
            correct = reference(k, x, y, None if sample else rejected)
            if correct is not None:
                verified[source] += 1
                if not correct:
                    errors[source + " answer"] += 1
        except (IndexError, ValueError, KeyError, OverflowError) as exc:
            errors[source + " " + type(exc).__name__] += 1
    if set(weights) != set(groups):
        errors["groups"] += 1
    return dict(
        code=k,
        tests=len(cases),
        samples=len(samples),
        groups=len(groups),
        min_group=min(groups.values(), default=0),
        distinct_outputs=len(outputs),
        constant_groups=sorted(g for g, v in group_outputs.items() if len(v) == 1),
        sample_only_groups=sorted(g for g, v in group_inputs.items() if v <= public.keys()),
        min_distinct=min(map(len, group_inputs.values()), default=0),
        verified=verified,
        suggested_moves=suggestions,
        rejected_wrong_solutions=rejected,
        errors=errors,
        notes=notes,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folder", type=Path)
    parser.add_argument("codes", nargs="*")
    args = parser.parse_args()
    seen = set()
    bad = False
    for p in packs(args.folder):
        k = p["info"]["slug"][-3:]
        if args.codes and k not in args.codes:
            continue
        r = audit(p)
        print(json.dumps(r), flush=True)
        bad |= bool(r["errors"] or k in seen)
        seen.add(k)
    return int(bad or (seen != set(args.codes) if args.codes else len(seen) != 95))


if __name__ == "__main__":
    sys.exit(main())
