from common import *


def second(k, g, s, r):
    n = r.randint(6, 11)
    if k == "03A":
        m = 1 if g < 3 else r.randint(2, 19)
        n = r.randint(9, 100) if g == 1 else r.randint(111, 250)
        q = 98 if g == 1 else 251
        if s == 0 and g > 1:
            m, n = (1, 999999) if g == 2 else (999999, 1)
            rect = [(1, 1, m, n)] * 999999 + [(m, n, m, n)]
            return lines((m, n, len(rect)), *rect), m * n - 1
        a = [(1, 1, m, n), (m, n, m, n), (1, 1, m, n), (1, 1, 1, 1)]
        while len(a) < q:
            x, u = sorted(r.choices(range(1, m + 1), k=2))
            y, v = sorted(r.choices(range(1, n + 1), k=2))
            a.append((x, y, u, v))
        rows = [0] * m
        for x, y, u, v in a:
            for i in range(x - 1, u):
                rows[i] ^= (1 << v) - (1 << (y - 1))
        return lines((m, n, q), *a), sum(v.bit_count() for v in rows)
    if k == "03B":
        a = r.choices([1, 2, 6, 15, 64, 2048, 999983, 10**6], k=2 if g == 1 else n * 2)

        def omega(v):
            ans = 0
            for d in range(2, isqrt(v) + 1):
                while v % d == 0:
                    ans += 1
                    v //= d
            return ans + (v > 1)

        ans = []
        for i, x in enumerate(a):
            cost, j = min(
                (omega(x) + omega(y) - 2 * omega(gcd(x, y)), j + 1) for j, y in enumerate(a) if i != j
            )
            ans.append((j, cost))
        return lines(len(a), a), lines(*ans)
    if k == "03C":
        n = 2 if g == 1 else (100 if g == 2 else 135)
        x, y, z = [r.choice([1, 999999, 10**6, 33]) for _ in range(3)]
        a = [(r.randrange(11), r.randrange(11)) for _ in range(n)]
        # Sorted matching of units, with insertion and deletion.
        src = [i for i, (v, w) in enumerate(a) for _ in range(v)]
        dst = [i for i, (v, w) in enumerate(a) for _ in range(w)]
        dp = [x * j for j in range(len(dst) + 1)]
        for u in src:
            d = [dp[0] + y]
            for j, v in enumerate(dst):
                d.append(min(d[-1] + x, dp[j + 1] + y, dp[j] + z * abs(u - v)))
            dp = d
        return lines((n, x, y, z), *a), dp[-1]
    if k == "03D":
        A = r.choices([1, 10**9, 999999937, 2], k=n)
        work = A.copy()
        ops = []
        ans = []
        for i in range(37):
            if i % 4 in (1, 2):
                j = r.randrange(n)
                work[j] = r.choice([10**9, 10**9 - 7, 1])
                ops.append((1, j + 1, work[j]))
            else:
                l, h = sorted(r.choices(range(n), k=2))
                if i == 0:
                    l, h = 0, n - 1
                power = g if g < 4 else 5 - i % 2
                ops.append((2, l + 1, h + 1, power))
                ans.append(sum((a + b) ** power for a, b in product(work[l : h + 1], repeat=2)) % MOD)
        return lines((n, len(ops)), A, *ops), lines(*ans)
    if k == "03E":
        a = sorted(r.sample(range(-20, 21), 2 if g == 1 else n))
        b = [-21, 21] if g == 2 else sorted(r.sample(sorted(set(range(-22, 23)) - set(a)), 5))
        # Visit all displacements in [-L,R] in the cheaper direction.
        ans = min(
            l + h + min(l, h)
            for l in range(44)
            for h in range(44)
            if all(any(-l <= z - i <= h for z in b) for i in a)
        )
        return lines((len(a), len(b)), a, b), ans
    if k == "03F":
        m = [4, 12, 38][g - 1]
        n = [4, 18, 42][g - 1]
        if s % 3 == 2:
            # Odd row length forces identical row parity.
            return lines((m, n - 1), "." + "*" * (n - 2), *(["*" * (n - 1)] * (m - 1))), -1
        presses = r.sample(list(product(range(m), range(n))), r.randint(1, m * n // 2))
        grid = [["*"] * n for _ in range(m)]
        for u, v in presses:
            for i, j in [(u, j) for j in range(n)] + [(i, v) for i in range(m) if i != u]:
                grid[i][j] = "*" if grid[i][j] == "." else "."
        return lines((m, n), *map("".join, grid)), lines(
            len(presses), *((i + 1, j + 1) for i, j in presses)
        )
    if k == "04A":
        vals = [0, 1, 9, 10, 99, 100, 10001, 99999, 10 ** [5, 18, 100][g - 1]]
        q = [(x, *r.sample(range(10), 2)) for x in vals] + [(r.randint(10, 10**5), 0, r.randint(1, 9))]

        def lucky(n, x, y):
            @lru_cache(None)
            def solve(i, left, right, equal):
                if left + right == 0:
                    return ""
                for d in sorted([x, y]):
                    if i == 0 and d == 0 or (left if d == x else right) == 0:
                        continue
                    if equal and d < int(str(n)[i]):
                        continue
                    rest = solve(i + 1, left - (d == x), right - (d == y), equal and d == int(str(n)[i]))
                    if rest is not None:
                        return str(d) + rest

            for length in range(len(str(n)), len(str(n)) + 3):
                if length % 2:
                    continue
                ans = solve(0, length // 2, length // 2, length == len(str(n)))
                if ans:
                    return ans

        return lines(len(q), *q), lines(*(lucky(*row) for row in q))
    if k == "04B":
        table = [[1 if g == 2 else r.randrange(2) for _ in range(3)] for _ in range(3)]
        a = r.choices([0, 0, 1, 2, 3], k=n)
        w = a.copy()

        def best():
            dp = {i: i for i in (1, 2, 3) if w[0] in [0, i]}
            for v in w[1:]:
                nxt = {}
                for j in (1, 2, 3):
                    if v not in (0, j):
                        continue
                    for i in dp:
                        if table[i - 1][j - 1]:
                            nxt[j] = max(nxt.get(j, 0), dp[i] + j)
                dp = nxt
            return max(dp.values(), default=-1)

        ans = [best()]
        ops = []
        for _ in range(25):
            l, h = sorted(r.choices(range(n), k=2))
            if g == 3:
                h = l
            x, y = sorted(r.choices(range(4), k=2))
            if g == 4:
                y = 0
            ops.append((l + 1, h + 1, x, y))
            for j in range(l, h + 1):
                w[j] = (x + (j - l) * y) % 4
            ans.append(best())
        return lines((n, len(ops)), *table, a, *ops), lines(*ans)
    if k == "04C":
        p = n if g in (1, 3, 4) else 2 if g == 2 else 4
        edges = [(i, j, r.choice([1, 10**9, 999999996])) for i, j in graph(n, r, 4)]
        d = [[inf] * (n + 1) for _ in range(n + 1)]
        for a, b, w in edges:
            d[a][b] = d[b][a] = w
        for i in range(1, n + 1):
            d[i][i] = 0
        for t, i, j in product(range(1, n + 1), repeat=3):
            d[i][j] = min(d[i][j], d[i][t] + d[t][j])
        for t, i, j in product(range(1, p + 1), repeat=3):
            d[i][j] = min(d[i][j], max(d[i][t], d[t][j]))
        q = [r.sample(range(1, p + 1), 2) for _ in range(1 if g in (3, 5) else n)]
        return lines((n, len(edges), p, len(q)), *edges, *q), lines(*(d[i][j] for i, j in q))
    if k == "04D":
        limit = [10, 1000, 100000, 10**6][g - 1]
        n, m = r.randint(limit // 2, limit), r.randint(1, min(9, limit))
        return (
            lines((n, m)),
            sum(comb(n + m - i, i) * comb(n + m - 2 * i, m - i) for i in range(min(n, m) + 1)) % MOD,
        )
    if k == "04E":
        es = r.sample(list(permutations(range(1, n + 1), 2)), 3 * n)
        ans = []
        for i in range(1, len(es) + 1):
            edges = set(es[:i])
            while True:
                more = {
                    (u, w) for u, v in edges for t, w in edges if v == t and (w, v) in edges and u != w
                }
                if more <= edges:
                    break
                edges |= more
            ans.append(len(edges))
        return lines((n, len(es)), *es), lines(*ans)
    if k == "04F":
        cap = 10**9 if g == 6 else 1000 if g == 1 else r.randint(2, 10)
        es = [
            (u - 1, v - 1, 1 if g == 2 else r.choice([0, cap - 1, cap, 1]))
            for u, v in tree(n, r, g in (2, 3))
        ]
        a = adj(n, [(u, v) for u, v, w in es])
        weights = {frozenset((i, j)): w for i, j, w in es}
        ans = [0] * n
        for u, v in permutations(range(n), 2):
            energy = cap
            p = path(a, u, v)
            for i, j in zip(p, p[1:]):
                w = weights[frozenset((i, j))]
                if energy < w:
                    ans[i] += 1
                    energy = cap
                energy -= w
        return lines((n, cap), *es), lines(*ans)
