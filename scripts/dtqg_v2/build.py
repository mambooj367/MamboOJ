"""Expand the archived 4f99c47 suite, retaining large tests and scoring weights."""

import base64, gzip, hashlib, json, sys, subprocess
from collections import Counter
from pathlib import Path
from generate import generate, verify
from audit_dtqg import decode_test_input, group_check

BASE = "4f99c47bde58709b0bc83557d0bc954731f86f66"


def pack(raw):
    d = gzip.compress(raw, mtime=0, compresslevel=6)
    return base64.b64encode(d).decode()


def encode(c):
    data = c["input"].encode()
    if len(data) > 850:
        z = pack(data)
        if len(z) + 50 < len(data):
            c = {**c, "input": z, "input_encoding": "gzip-base64"}
    if max(len(c["input"]), len(c["expected"])) > 524288:
        raise ValueError("case cap")
    return c


def pg(cases):
    # Text form for flat JSONB objects. Compare against the stored digest before publishing.
    return json.dumps(
        [{a: c[a] for a in sorted(c, key=lambda a: (len(a), a))} for c in cases], ensure_ascii=False
    ).encode()


def digest(cases):
    return hashlib.md5(pg(cases)).hexdigest()


def key(x):
    return hashlib.sha256(b" ".join(x)).digest()


def rebuild(p):
    k = p["info"]["slug"][-3:]
    src = p["cases"]
    weights = p["weights"]
    groups = list(map(int, weights))
    samples = {key(c["input"].encode().split()) for c in p["info"]["samples"]}
    seen = set()
    old = []
    base = Counter()
    fresh = Counter()
    removed = Counter()
    for idx, c in enumerate(src):
        raw = decode_test_input(c)
        x = raw.split()
        token = key(x)
        if token in seen:
            removed["duplicate"] += 1
            continue
        seen.add(token)
        g = c["group_no"]
        if not group_check(k, g, x):
            g = next(h for h in groups if h > g and group_check(k, h, x))
            c = {**c, "group_no": g}
        if not c["expected"].strip():
            removed["empty"] += 1
            continue
        base[g] += 1
        old.append((idx, c, token in samples, len(raw)))
    # Keep the stress tests. Prefer replacing short examples or redundant cases
    # from the largest groups and maintain an independent quota per subtask.
    keep = set(i for i, *_ in old)
    new = []
    goal = {g: max(1, min(7, (64 - len(old)) // len(groups) + 1)) for g in groups}
    if k == "12D":
        goal[1] = 0  # Every legal value is already covered.
    if k == "01D":
        goal = {g: 1 for g in groups}
    for g in groups:
        goal[g] = max(goal[g], 8 - base[g])

    def candidates(g):
        for s in range(40):
            c = generate(k, g, s)
            token = key(c["input"].encode().split())
            if token in seen or token in samples:
                continue
            try:
                verify(k, c)
            except Exception as exc:
                raise ValueError((k, g, s, str(exc))) from exc
            yield token, encode(c)

    for g in sorted(groups, key=lambda g: base[g]):
        if goal[g] == 0:
            continue
        for token, c in candidates(g):
            new.append(c)
            fresh[g] += 1
            seen.add(token)
            if fresh[g] >= goal[g]:
                break
        if not fresh[g]:
            raise ValueError((k, g, "no new cases"))
    while len(keep) + len(new) > 64:
        choices = [
            (not sample, -base[c["group_no"]], size, i, c["group_no"])
            for i, c, sample, size in old
            if i in keep
            and base[c["group_no"]] > 2
            and c["group_no"] == src[i]["group_no"]
            and not (k == "12D" and c["group_no"] == 1)
        ]
        if not choices:
            raise ValueError("cannot trim")
        _, _, _, idx, g = min(choices)
        keep.remove(idx)
        base[g] -= 1
        removed["capacity"] += 1
    refs = [(i, c["group_no"]) for i, c, _, _ in old if i in keep]
    cases = [c for i, c, _, _ in old if i in keep] + new
    cases.sort(key=lambda c: c["group_no"])
    size = len(pg(cases))
    if size > 4194304:
        raise ValueError((k, size, "pack cap"))
    if len(cases) < len(src) and k != "12D":
        raise ValueError((k, "fewer cases"))
    p["cases"] = cases
    return dict(
        code=k,
        before=digest(src),
        after=digest(cases),
        refs=refs,
        new=new,
        unchanged=len(refs),
        moved=sum(g != src[i]["group_no"] for i, g in refs),
        removed=removed,
        previous=len(src),
        total=len(cases),
        added=len(new),
        minimum=min((base + fresh).values()),
        groups=len(weights),
        fresh_groups=len(fresh),
        size=size,
    )


def build(folder, start=1, end=17):
    folder.mkdir(parents=True, exist_ok=True)
    for t in range(start, end + 1):
        name = f"DTQG2627-Phan-1-{t:02}.json.gz"
        data = json.loads(
            gzip.decompress(subprocess.check_output(["git", "show", BASE + ":db/imports/" + name]))
        )
        for p in data["problems"]:
            item = rebuild(p)
            (folder / (item["code"] + ".json")).write_text(json.dumps(item, separators=(",", ":")))
            print(
                item["code"],
                item["previous"],
                item["added"],
                item["total"],
                item["minimum"],
                item["size"],
                flush=True,
            )
        raw = json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode()
        (folder / name).write_bytes(gzip.compress(raw, mtime=0, compresslevel=6))


if __name__ == "__main__":
    build(Path(sys.argv[1]), *map(int, sys.argv[2:]))
