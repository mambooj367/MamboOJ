from itertools import combinations_with_replacement
from common import *


def flood(h, budget, q):
    ans = [len(h)] * len(q)
    # Enumerate all ways of spending up to the budget on hills.
    for slots in combinations_with_replacement(range(len(h) + 1), budget):
        height = h.copy()
        for i in slots:
            if i < len(h):
                height[i] += 1
        far = 0
        levels = [0]
        for rain in range(max(q)):
            i = 0
            while i + 1 < len(h) and height[i] >= height[i + 1]:
                i += 1
            if i + 1 < len(h):
                height[i] += 1
            far = max(far, i + 1)
            levels.append(far)
        ans = [min(v, levels[t]) for v, t in zip(ans, q)]
    return ans


def sixth(k, g, s, r):
    n = r.randint(8, 12)
    if k == "15A":
        a = r.choices([1, 3, 4, [20, 5000, 10**9, 10**6, 10**9][g - 1]], k=n)
        if g == 3:
            a = r.sample(range(1, 10**9), n)

        @lru_cache(None)
        def longest(i):
            return 1 + max(
                [0]
                + [
                    longest(j)
                    for j in range(n)
                    if i != j and a[j] > a[i] and a[j] > max(a[min(i, j) + 1 : max(i, j)], default=0)
                ]
            )

        return lines(n, a), max(map(longest, range(n)))
    if k == "15B":
        a = [[r.randrange(2) if i == j or g != 2 else 0 for j in range(n)] for i in range(n)]
        if g != 2:
            for i in range(n - 1):
                a[i][i] = 1
                a[i][i + 1] = a[i + 1][i] = 0
            a[-1][-1] = 1
        levels = [a]
        for d in range(n - 1, 0, -1):
            w = levels[-1]
            levels.append(
                [
                    [int(w[i][j] == w[i + 1][j + 1] != w[i][j + 1] == w[i + 1][j]) for j in range(d)]
                    for i in range(d)
                ]
            )
        q = [(n - 1, 0, 0)]
        if g != 3:
            for _ in range(29):
                t = r.randrange(1, n)
                q.append((t, r.randrange(n - t), r.randrange(n - t)))
        return lines((n, len(q)), *["".join(map(str, row)) for row in a], *q), lines(
            *(levels[h][x][y] for h, x, y in q)
        )
    if k == "15C":
        n = min(n, 10) if g == 1 else n
        a = r.choices(range(1, min(n, 10) + 1), k=n)
        limit = g if g in (2, 3) else r.randint(2, n)

        def reordered(c):
            b = a.copy()
            for i, v in zip(c, sorted(a[j] for j in c)):
                b[i] = v
            return b

        return lines((n, limit), a), min(map(reordered, combinations(range(n), limit)))
    if k == "15D":
        m = 10**5 if g <= 3 else 10**9
        pts = [(1, 1), (m, m), (m, 1), (1, m), (3, m - 2)]
        while len(pts) < n:
            v = (r.randint(1, m), r.randint(1, m))
            if v not in pts:
                pts.append(v)
        r.shuffle(pts)
        qs = [sorted(r.choices(range(1, n + 1), k=2)) for _ in range(40)]
        if g == 4:
            qs = [(1, h) for l, h in qs]

        def ok(l, h):
            return all(
                x != u and y != v and abs(x - u) != abs(y - v)
                for (x, y), (u, v) in combinations(pts[l - 1 : h], 2)
            )

        return lines((n, m), *pts, len(qs), *qs), lines(*("Yes" if ok(l, h) else "No" for l, h in qs))
    if k == "15E":
        h = r.choices([1, 2, 5, 9, 11], k=n)
        b = 0 if g in (1, 4) else r.randint(1, 3)
        q = [1, 2, 3, 5, 8, 10, 15, 24, 40, 51, 80]
        return lines(n, h, (len(q), b), q), flood(h, b, q)
    if k == "15F":
        w = r.choices([0, 1, 7, 10**9], k=n)
        if s % 2:
            edges = tree(n, r, True)
            ans = max(w)
        else:
            edges = [(1, j) for j in range(2, n + 1)]
            ans = max(max(w), (sum(w[1:]) + 1) // 2)
        return lines(n, w, *edges), ans
    if k == "16A":
        if g == 3:
            n = r.randint(101, 126)
        m = 2 if g == 1 else r.randint(3, 5)
        a = r.choices([1, 5, 10**9], k=n)
        b = [1] * n if g == 4 else r.choices([2, 7, 999999999], k=n)
        dp = [0] + [inf] * n
        for t in range(m):
            dp = [inf] + [
                min(dp[i] + max(a[i:j]) + max(b[i:j]) for i in range(j)) for j in range(1, n + 1)
            ]
        return lines((n, m), a, b), dp[n]
    if k == "16B":
        m, n = [(7, 8), (1, 40), (12, 13), (17, 14)][g - 1]
        a, b = [["".join(r.choices("abc", k=n)) for _ in range(m)] for _ in range(2)]
        for i in range(1, min(m + 1, 6)):
            b[-i] = a[i - 1][1:] + "a"

        def pieces(grid, h, w):
            for i, j in product(range(m + 1 - h), range(n + 1 - w)):
                yield tuple(row[j : j + w] for row in grid[i : i + h])

        ans = 0
        for h in range(1, m + 1):
            for w in range(1, n + 1):
                if h * w > ans and not set(pieces(a, h, w)).isdisjoint(pieces(b, h, w)):
                    ans = h * w
        return lines(1, (m, n), *a, *b), ans
    if k == "16C":
        focus = [n, 2, 4, 4][g - 1]
        typ = 2 if g == 4 else 1
        v = sorted(r.sample(range(1, n + 1), focus))
        targets = set(v) if typ == 1 else set(range(1, n + 1)) - set(v)
        es = [(u, vv, r.choice([1, 2, 10**6])) for u, vv in graph(n, r, 2)]

        def good(ids):
            first = next(iter(targets))
            return targets <= reach(adj(n, [e[:2] for e in ids]), first)

        ans = min(
            sum(w for i, j, w in group)
            for size in range(len(targets) - 1, n)
            for group in combinations(es, size)
            if good(group)
        )
        return lines((n, focus, len(es), typ), v, *es), ans
    if k == "16D":
        a = r.choices([2, 3, 5, 7, 99991] if g == 2 else [1, 6, 10, 25, 7, 11, 13, 99991], k=n)
        q = [sorted(r.choices(range(1, n + 1), k=2)) for _ in range(18)]

        def count(l, h):
            dp = [0]
            for j in range(l, h + 1):
                dp.append(
                    1
                    + min(
                        dp[i - l]
                        for i in range(l, j + 1)
                        if all(gcd(x, y) == 1 for x, y in combinations(a[i - 1 : j], 2))
                    )
                )
            return dp[-1]

        return lines((n, len(q)), a, *q), lines(*(count(*p) for p in q))
    if k == "16E":
        n = [31, 197, 10**9, 10**9 - 1][g - 1]
        start = (r.randrange(5, n - 4), r.randrange(5, n - 4))
        glows = [(start[0], 3), (4, 3), (4, n - 1)] if s % 2 == 0 else []
        for i in range(7 if g <= 2 else 18):
            p = (r.randint(1, n), r.randint(1, n))
            if p not in glows and p != start:
                glows.append(p)
        pts = [start] + glows
        d = [0] + [inf] * len(glows)
        for _ in pts:
            for i, (u, v) in enumerate(pts):
                for j, (x, y) in enumerate(pts[1:], 1):
                    d[j] = min(d[j], d[i] + min(abs(u - x), abs(v - y)))
        return lines((n, len(glows), *start), *glows), min(
            t + min(u - 1, n - u) + min(v - 1, n - v) for t, (u, v) in zip(d, pts)
        )
    if k == "16F":
        es = [
            (i, j, r.choice([1, 3, 10**9])) for i, j in (tree(n, r, g == 1) if g < 3 else graph(n, r, 4))
        ]
        mark = r.sample(range(1, n + 1), 2 + s % 3)
        V = range(1, n + 1)
        d = [[inf] * (n + 1) for _ in range(n + 1)]
        for u, v, w in es:
            d[u][v] = d[v][u] = w
        for i in V:
            d[i][i] = 0
        for t, u, v in product(V, repeat=3):
            d[u][v] = min(d[u][v], d[u][t] + d[t][v])

        def possible(y):
            for order in permutations(mark):
                length = sum(d[u][v] for u, v in zip(order, order[1:])) + d[order[-1]][y]
                if length == d[order[0]][y]:
                    return True
            return False

        ans = [i for i in V if possible(i)]
        return lines((n, len(es), len(mark)), mark, *es), lines(len(ans), ans).strip()
    if k == "17A":
        grundy = [0, 0]
        for j in range(2, 120):
            blocked = set(grundy[(j + 1) // 2 :])
            grundy.append(next(t for t in range(j) if t not in blocked))
        q = [r.choices(range(120), k=n), [0, 1, 0, 1], [31, 7, 7, 31], [2, 3, 2]]

        def win(a):
            nim = 0
            for x in a:
                nim ^= grundy[x]
            return "A" if nim else "B"

        return lines(len(q), *(row for a in q for row in (len(a), a))), lines(*map(win, q))
    if k == "17B":
        a = r.choices([1, 2, 3, 4, 10**9], k=n)
        w = r.choices([1, 10**9, 3], k=n)
        ans = max(
            sum(w[i] for i in seq)
            for m in range(1, n + 1)
            for seq in combinations(range(n), m)
            if all(a[i] < a[j] for i, j in zip(seq, seq[1:]))
        )
        return lines(n, a, w), ans
    if k == "17C":
        es = graph(n, r, 2)
        es.append(es[0])
        w = r.choices([10**9, 2, 9], k=n)
        bridges = [i for i in range(len(es)) if len(reach(adj(n, es[:i] + es[i + 1 :]), 1)) < n]
        base = adj(n, [e for i, e in enumerate(es) if i not in bridges])
        a = adj(n, es)
        ans = max(
            sum(w[t - 1] for t in set().union(*(reach(base, i) for i in path(a, u, v))))
            for u, v in combinations(range(1, n + 1), 2)
        )
        return lines((n, len(es)), w, *es), ans
    if k == "17D":
        nxt = r.choices(range(n), k=n)
        weights = r.choices([10**9, 1, 999999991], k=n)
        q = [(r.randint(1, n), t) for t in [0, 1, n, n * 2, 2000, 2000 if g == 1 else 10**9]]
        ans = []
        for start, t in q:
            v = start - 1
            order = []
            gain = 0
            while v not in order and t:
                order.append(v)
                t -= 1
                gain += weights[v]
                v = nxt[v]
            if t:
                loop = order[order.index(v) :]
                cycles, tail = divmod(t, len(loop))
                gain += sum(weights[i] for i in loop) * cycles + sum(weights[i] for i in loop[:tail])
                v = loop[tail]
            ans.append((v + 1, gain))
        return lines((n, len(q)), [v + 1 for v in nxt], weights, *q), lines(*ans)
    if k == "17E":
        a = r.choices([1, 2, 3, n], k=n)
        m = r.randint(1, 5)

        def score(i, j):
            return sum(comb(v, 2) for v in Counter(a[i:j]).values())

        ans = min(
            sum(score(i, j) for i, j in zip((0,) + cuts, cuts + (n,)))
            for cuts in combinations(range(1, n), m - 1)
        )
        return lines((n, m), a), ans
    if k == "17F":
        es = [(1, 2, 1), (1, 3, 1), (3, 4, 1), (2, 4, 1)]
        es.extend((r.randint(1, j - 1), j, r.randint(1, 5)) for j in range(5, n + 1))
        d = [inf] * (n + 1)
        d[1] = 0
        arcs = es + [(v, u, w) for u, v, w in es]
        for _ in range(n):
            for u, v, w in arcs:
                d[v] = min(d[v], d[u] + w)
        a = adj(
            n, [(i, min(u for u, v, w in arcs if v == i and d[u] + w == d[v])) for i in range(2, n + 1)]
        )
        val = [0] * (n + 1)
        ops = []
        ans = []
        for i in range(40):
            u, v = r.sample(range(1, n + 1), 2)
            if i < 2 or i % 3:
                if i < 2:
                    u = 2
                val[u] += 10**9
                ops.append((1, u, 10**9))
            else:
                if i == 3:
                    u, v = 1, 4
                ops.append((2, u, v))
                ans.append(sum(val[t] for t in path(a, u, v)))
        return lines((n, len(es), 1, len(ops)), *es, *ops), lines(*ans)
