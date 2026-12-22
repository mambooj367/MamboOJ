from common import *
from station import station


def first(k, g, s, r):
    n = r.randint(7, 12)
    if k == "01A":
        pool = [6, 10, 15, 21, 35, 70, 105, 210, 990, 1, 12]
        if g == 2:
            pool = [2, 3, 5, 7, 11, 997, 999983, 999979]
        elif g > 3:
            pool += [999999, 1000000, 500000]
        a = r.choices(pool, k=n * 2)
        if g >= 4 and s == 0:
            # Many repeated primes, each class collapses before all weight-1 joins.
            p = [999983, 999979, 999961]
            n = 200000 if g == 4 else 1000000
            a = (p * (n // 3 + 1))[:n]
            return lines(n, a), sum((a.count(i) - 1) * i for i in p) + 2
        return lines(len(a), a), -mst(
            len(a), [(i + 1, j + 1, -gcd(a[i], a[j])) for i, j in combinations(range(len(a)), 2)]
        )
    if k == "01B":
        es = [(1, i) for i in range(2, n + 1)] if g == 3 else tree(n, r, g == 2)
        a = "".join(r.choices("0011", k=n))
        # Fix final colors, then pay one deletion per monochromatic component.
        cost = min(
            1 + sum(c != int(d) for c, d in zip(b, a)) + sum(b[u - 1] != b[v - 1] for u, v in es)
            for b in product(range(2), repeat=n)
        )
        return lines(n, a, *es), cost
    if k == "01C":
        a = [r.randint(1, 10**9) for _ in range(n)]
        ops = [(1, n, 1, 0 if g == 2 else 10**6), (n, n, 10**6, 0 if g == 2 else 1)]
        for _ in range(20):
            i, j = sorted(r.choices(range(1, n + 1), k=2))
            ops.append((i, j, r.choice([1, 10**6, 123456]), 0 if g == 2 else r.randint(1, 10**6)))
        b = [v + r.randint(1, 12 * 10**6) for v in a]
        b[0] = a[0] + 1
        b[n // 2] = 10**18
        b[-1] = a[-1] + 1 + (0 if g == 2 else (n - 1) * 10**6) + 10**6
        ans = [-1] * n
        work = a.copy()
        for t, (i, j, v, y) in enumerate(ops, 1):
            for u in range(i - 1, j):
                work[u] += v + (u - i + 1) * y
                if work[u] >= b[u] and ans[u] < 0:
                    ans[u] = t
        return lines((n, len(ops)), a, b, *ops), ans
    if k == "01D":
        if g == 6 and s < 2:
            n = 50000
            return lines((n, 16666 + s), [41] * n, [999999937] * (n - 1)), (999999937 if s else -1)
        count = 1 if g == 2 else 2 if g == 5 else r.randint(2, 5)
        heights = r.choices([1, 2, 3, 10**9], k=n)
        costs = [1] * (n - 1) if g in (1, 3, 5) else r.choices([1, 2, 10**9], k=n - 1)
        x = lines((n, count), heights, costs)
        return x, station(x, False, False)
    if k == "01E":
        a = r.sample(range(1, 100001), n)
        seq = sorted(c for size in range(1, n + 1) for c in combinations(a, size))
        B = r.randint(1, 10**6)
        M = r.choice([1, 97, 999983, 10**6])
        count = min(len(seq), r.randint(60, 150))
        ans = [sum(v * pow(B, j, M) for j, v in enumerate(reversed(c))) % M for c in seq[:count]]
        return lines((n, count, B, M), a), lines(*ans)
    if k == "01F":
        # Opposite pins force touching one at start. Extra pins on the winning ray.
        d = r.randint(10, 999999980)
        a, b = r.randint(1, 8), r.randint(1, 8)
        points = [(7 - d, 1, a), (7 + d + 10, 1, b)]
        if g != 1:
            points.extend((i + 8, 1, 1) for i in range(20 + g + s))
        return lines(len(points), *points, (7, 1)), d - a
    if k == "02A":
        val = list("Az401b" + "x" * n + "A903")
        ops = []
        ans = []
        for t in range(30):
            i, j = sorted(r.choices(range(len(val)), k=2))
            if t % 3 == 0 and g != 2:
                ops.append((1, i + 1, j + 1))
                val[i], val[j] = val[j], val[i]
            else:
                if t % 7 == 1:
                    i, j = 0, 5
                ops.append((2, i + 1, j + 1))
                sub = val[i : j + 1]
                ans.append(
                    int(
                        len(sub) >= 6
                        and all(
                            any(map(check, sub)) for check in (str.isupper, str.islower, str.isdigit)
                        )
                    )
                )
        return lines((len(val), len(ops)), "Az401b" + "x" * n + "A903", *ops), lines(*ans)
    if k == "02B":
        m = 1 if g == 1 else r.randint(4, 8)
        a = r.choices(".#", weights=[8, 2], k=m * n)
        for pos in r.sample(range(m * n), 2 if g <= 2 else 4):
            a[pos] = "M" if g == 3 else "T" if g == 1 else r.choice("MT")
        types = [c for c in a if c in "MT"]
        cur = [{i} for i, c in enumerate(a) if c in "MT"]

        def moves(v, c):
            for w, d in enumerate(a):
                dx = abs(v // n - w // n)
                dy = abs(v % n - w % n)
                if d != "#" and (dx * dy == 2 if c == "M" else max(dx, dy) == 1):
                    yield w

        seen = set()
        steps = 0
        while not set.intersection(*cur):
            key = tuple(map(frozenset, cur))
            if key in seen:
                steps = -1
                break
            seen.add(key)
            cur = [{w for v in part for w in moves(v, c)} for c, part in zip(types, cur)]
            steps += 1
        return lines((m, n), *["".join(a[i : i + n]) for i in range(0, len(a), n)]), steps
    if k == "02C":
        m = 3 + (s % 3)
        a = list(range(m)) * 2 + [r.randrange(m) for _ in range(3)]
        r.shuffle(a)
        teams = [[j + 1 for j, v in enumerate(a) if v == i] for i in range(m)]
        bad = (
            []
            if g == 1
            else [r.sample(e, 2) for e in r.sample(list(combinations(range(1, len(a) + 1), 2)), len(a))]
        )

        def ok(dest, u, v):
            return 2 * sum(x in teams[dest] and x != v and y == u for x, y in bad) < len(teams[dest])

        valid = {
            (i, u, v)
            for i in range(m)
            for u in range(1, len(a) + 1)
            for v in teams[i]
            if a[u - 1] != i and ok(i, u, v)
        }
        ans = sum(
            all((i, u, sel[i]) in valid for i, u in enumerate(order))
            for sel in product(*teams)
            for order in permutations(sel)
        )
        return lines((len(a), m, len(bad)), [i + 1 for i in a], *bad), ans
    if k == "02D":
        seq = [r.choices([1, 2, 9, 10**9], k=n + 4), [2, 9, 2, 9, 2, 9, 2], [1] * n]
        ans = []
        for a in seq:
            ans.append(
                [
                    sum(
                        v == w and i != j and max(a[min(i, j) : max(i, j) + 1]) == v
                        for j, w in enumerate(a)
                    )
                    for i, v in enumerate(a)
                ]
            )
        return lines(len(seq), *(row for a in seq for row in (len(a), a))), lines(*ans)
    if k == "02E":
        d = r.randint(500000000, 10**9)
        dogs = [(-d, -d), (d, -d), (0, d), (0, 0), (d // 2, -d)]
        if s % 3 == 1:
            dogs = [(i, i) for i in range(1, 6)]
        chicks = [(0, -d), (0, d - 1), (0, d), (d, d), (0, 0), (-1, 1), (2, 2), (d - 1, -d + 1)]

        def det(a, b, c):
            return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

        def inside(p):
            return any(
                det(a, b, c) > 0 and min(det(a, b, p), det(b, c, p), det(c, a, p)) >= 0
                for a, b, c in permutations(dogs, 3)
            )

        chicks.append((r.randint(-d, d), 1))
        return lines(len(dogs), *dogs, len(chicks), *chicks), sum(map(inside, chicks))
    if k == "02F":
        es = [(u, v, r.choice([1, 10**9, 999999937])) for u, v in graph(n, r, 3)]
        es.append((*es[0][:2], 3))
        qs = [r.sample(range(1, n + 1), 2) for _ in range(1 if g == 2 else 18)]
        return lines((n, len(es)), *es, len(qs), *qs), lines(*(mst(n, es, q) for q in qs))
