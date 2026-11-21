"""Partial-credit output checkers for the TDDL_Thuan practice collection."""
import math
import re

COORDINATE = re.compile(rb"[+-]?(?:[0-9]+(?:\.[0-9]{0,4})?|\.[0-9]{1,4})")

def pillar_score(case, output):
    lines = output.rstrip().splitlines()
    expected = case["expected"].encode().splitlines()
    first = len(lines) >= 1 and lines[0].split() == expected[0].split()
    second = len(lines) == 2 and lines[1].split() == expected[1].split()
    return (6 * first + 4 * second) / 10

def scale_score(case, output):
    n, baseline, *weights = map(int, case["input"].split())
    labels = output.strip()
    if len(labels) != n or any(c not in b"TP" for c in labels):
        return 0
    delta = abs(sum(w if c == ord("T") else -w for w, c in zip(weights, labels)))
    if delta <= baseline:
        return 1
    gap = math.log1p((delta - baseline) / (baseline + 1)) / math.log(10)
    return max(0.0, min(math.nextafter(1.0, 0.0), 1 - gap / 12))

def distance_squared(x, y, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    length_squared = dx * dx + dy * dy
    t = 0.0
    if length_squared:
        t = min(1.0, max(0.0, ((x - a[0]) * dx + (y - a[1]) * dy) / length_squared))
    return (x - (a[0] + t * dx)) ** 2 + (y - (a[1] + t * dy)) ** 2

def relief_score(case, output):
    lines = output.strip().splitlines()
    if not lines or not re.fullmatch(rb"[0-9]{1,3}", lines[0].strip()):
        return 0
    count = int(lines[0])
    if count > 100 or len(lines) != count + 1:
        return 0
    _, origin, *rows = case["input"].splitlines()
    start = tuple(map(int, origin.split()))
    baseline = float(rows.pop())
    route = [start]
    for row in lines[1:]:
        point = row.split()
        if len(point) != 2 or not all(COORDINATE.fullmatch(x) for x in point):
            return 0
        x, y = map(float, point)
        if max(abs(x), abs(y)) > 10**6:
            return 0
        route.append((x, y))
    route.append(start)
    segments = list(zip(route, route[1:]))
    for row in rows:
        x, y, r = map(int, row.split())
        if all(distance_squared(x, y, a, b) > (r + 0.001) ** 2 for a, b in segments):
            return 0
    length = math.fsum(math.dist(a, b) for a, b in segments)
    if length <= baseline + 1e-9:
        return 1
    return max(0.0, (1.05 - length / baseline) / 0.05)

PARTIAL_CHECKERS = {
    "TDDL26_THUAN_PILLAR": pillar_score,
    "TDDL26_THUAN_RELIEF": relief_score,
    "TDDL26_THUAN_SCALE": scale_score,
}
