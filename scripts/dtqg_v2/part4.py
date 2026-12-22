from common import *


def fourth(k, g, s, r):
    n = r.randint(7, 11)
    if k == "09A":
        pts = {(0, 0), (1, 2), (-1, -2), (20000, 0), (-20000, 0)}
        pts.update((r.randint(-4, 4), r.randint(-4, 4)) for _ in range(n))
        sums = Counter((x + u, y + v) for (x, y), (u, v) in product(pts, repeat=2))
        return lines(len(pts), *sorted(pts)), len(pts) - max(sums.values())
    if k == "09B":
        m = [3, 7, 9][g - 1]
        a = ["0" * n] + [str(v).zfill(n) for v in r.sample(range(1, 10**n), m)]

        def dist(i, j):
            return sum(min((int(u) - int(v)) % 10, (int(v) - int(u)) % 10) for u, v in zip(a[i], a[j]))

        costs = [[dist(i, j) for i in range(m + 1)] for j in range(m + 1)]

        @lru_cache(None)
        def tour(i, left):
            if not left:
                return costs[i][m]
            return min(costs[i][j] + tour(j, left - {j}) for j in left)

        return lines((n, m), *a[1:]), tour(0, frozenset(range(1, m)))
    if k == "09C":
        e = graph(n, r, 1)
        a = adj(n, e)
        ans = sum(
            len(reach(a, next(j for j in range(1, n + 1) if j not in uv), uv)) != n - 2 for uv in e
        )
        return lines(n, *e), ans
    if k == "09D":
        if g == 1:
            n = min(n, 10)
        a = r.choices([1, 2, 3, 5], k=n)
        ans = min(
            (n - i + sum(x != y for x, y in zip(b, reversed(b))) // 2, -i)
            for i in range(1, n + 1)
            for b in combinations(a, i)
        )
        return lines(n, a), lines(ans[0], -ans[1])
    if k == "09E":
        rows = []
        ans = []
        for i in range(4):
            m = 4 + 2 * i
            a = "".join(r.choices("()", k=2 * m))
            z = r.sample(range(1, 2 * m + 1), 2 * m)
            ps = [sorted(t) for t in pairs(z)]

            def ok(chosen):
                b = list(accumulate(1 if a[j - 1] == "(" else -1 for j in sorted(chosen)))
                return min(b) >= 0 and b[-1] == 0

            ans.append("Yes" if any(map(ok, product(*ps))) else "No")
            rows.extend([m, a, *ps])
        return lines(4, *rows), lines(*ans)
    if k == "09F":
        a = r.sample(list(product(range(-5, 6), repeat=2)), 14)

        def dist(u, v):
            return sum((x - y) ** 2 for x, y in zip(a[u], a[v])) ** 0.5

        @lru_cache(None)
        def visit(i, free):
            if i == 6:
                return 0
            return max(
                [visit(i + 1, free)]
                + [
                    1 + visit(i + 1, free - {j})
                    for j in free
                    if dist(i, j) + dist(j, i + 1) <= 2 * dist(i, i + 1) + 1e-10
                ]
            )

        return lines((7, 7), *a), visit(0, frozenset(range(7, 14)))
    if k == "10A":
        a = r.choices([1, 2, 3, 4, 5, 20, 24, 25, 120, 121], k=35)
        if g > 1:
            a.extend([999983, 20000, 10**6])

        def ok(x):
            d = isqrt(x)
            return d >= 2 and d * d == x and all(d % j for j in range(2, isqrt(d) + 1))

        return lines(len(a), a), sum(ok(u + v) for u, v in combinations(a, 2))
    if k == "10B":
        m = r.randint(3, 6) if g == 1 else r.randint(47, 97)
        a = "b" * m + "a" * m if s == 0 else "".join(r.sample("a" * m + "b" * m, 2 * m))
        if s % 4 == 3:
            a = a[:-1]
        w = list(a)
        ans = depth = 0
        for i in range(len(w)):
            if depth == 0 and w[i] == "b":
                j = next((t for t in range(i + 1, len(w)) if w[t] == "a"), None)
                if j is None:
                    break
                w[i], w[j] = w[j], w[i]
                ans += j - i
            depth += 1 if w[i] == "a" else -1
        return lines(len(a), a), ans if len(a) % 2 == 0 else -1
    if k == "10C":
        m = r.randint(1, 7)
        d = r.randint(2, 10**7)
        a = [r.choices([1, d, 10**9], k=n) for _ in range(m)]
        a[0][0] = 1
        a[-1][-1] = d + s % 2
        return lines((m, n, d), *a), m + n - 2 if s % 2 else -1
    if k in ("10D", "10H"):
        es = tree(n, r, (k == "10D" and g == 2) or (k == "10H" and g == 1))
        a = adj(n, es)
        rows = [(u, v, r.choice([1, 10**9, 7]), r.choice([1, 2, 10**5])) for u, v in es]
        lookup = {frozenset((u, v)): (w, c) for u, v, w, c in rows}

        def route(u, v):
            p = path(a, u, v)
            return [frozenset(e) for e in zip(p, p[1:])]

        q = []
        ans = []
        if k == "10D":
            for i in range(24):
                u, v = r.sample(range(1, n + 1), 2)
                p = route(u, v)
                y = r.choice([1, 2, 10**5])
                count = sum(lookup[e][1] != y for e in p)
                limit = max(0, count - (i % 2))
                q.append((u, v, limit, y))
                ans.append(sum(lookup[e][0] for e in p) if count <= limit else -1)
            return lines((n, len(q)), *rows, *q), lines(*ans)
        q = r.sample(range(1, n + 1), n)
        if g != 3:
            q += r.sample(q, n)
        active = set()

        def size(p):
            return sum(lookup[e][0] for e in p)

        for u in q:
            active ^= {u}
            routes = [route(i, j) for i, j in combinations(active, 2)]
            ans.append(2 * size(set().union(*routes)) - max(map(size, routes), default=0))
        return lines((n, len(q)), *(row[:3] for row in rows), *q), lines(*ans)
    if k == "10E":
        a = r.choices([0, 1, 999999, 10**6], k=n - 1)
        a.append((-sum(a)) % n if g == 2 else 1)
        return lines(n, a), min(
            j - i for i, j in combinations(range(n + 1), 2) if sum(a[i:j]) * n == sum(a) * (j - i)
        )
    if k == "10F":
        n = 2 * n + 1
        a = r.choices([0, 1] if g == 2 else [0, 2, 10**9, 987654321], k=n)
        return (
            lines(n, a),
            sum(
                a[i] * a[j] * a[l]
                for i, j, l in combinations(range(n), 3)
                if max(j - i, l - j, n + i - l) * 2 < n
            )
            % MOD,
        )
    if k == "10G":
        a = r.choices([1, 10**9, 7], k=n)
        c = r.choices([1, 2, 3], k=n)
        if g == 1:
            a = [r.randint(1, 10**9)] * n
            c = [1] * n
        if g == 3:
            c = r.sample(list(range(1, n // 2 + 2)) * 2, n)

        @lru_cache(None)
        def opt(i, j):
            if j <= i:
                return 0
            return min(
                [a[i] + opt(i + 1, j)]
                + [
                    abs(a[i] - a[t]) + opt(i + 1, t) + opt(t + 1, j)
                    for t in range(i + 1, j)
                    if c[t] == c[i]
                ]
            )

        return lines(n, c, a), opt(0, n)
    if k == "11A":
        limit = 1000 if g == 1 else 10**6
        q = [(1, 1), (1, limit), (8, 9), (limit, limit)]
        for _ in range(23):
            u = r.randint(2, isqrt(limit) - 1)
            q.append((u * u - 1, u * u + r.randint(0, 1)))

        def good(i):
            z = i + sum(j + i * i // j for j in range(1, i) if i * i % j == 0)
            return z >= 2 and all(z % j for j in range(2, isqrt(z) + 1))

        ans = []
        for l, h in q:
            vals = range(isqrt(l - 1) + 1, isqrt(h) + 1)
            ans.append((sum(x * x for x in vals), sum(map(good, vals))))
        return lines(len(q), *q), lines(*ans)
    if k == "11B":
        n = [5, 8, 11][g - 1]
        m = r.randint(2, n)
        a = r.choices(range(10), k=n)

        def opts():
            for target in range(10):
                for positions in combinations(range(n), m):
                    w = a.copy()
                    for i in positions:
                        w[i] = target
                    yield sum(abs(u - v) for u, v in zip(a, w)), "".join(map(str, w))

        return lines((n, m), "".join(map(str, a))), lines(*min(opts()))
    if k == "11C":
        a = r.choices([-(10**6), -11, -4, -1, 0, 1, 2, 10**6], k=n)
        if s == 1:
            a = [-r.randrange(1, 10**6) for _ in a]
        ans = max(
            (j - i, sum(a[i:j]))
            for i, j in combinations(range(n + 1), 2)
            if all(a[t] < a[t + 1] for t in range(i, j - 1))
        )
        return lines(n, a), ans[1]
    if k == "11D":
        m = r.randint(2, 5)
        a = r.choices([1, 3, 9, [100, 9999, 10**9][g - 1]], k=n)
        ans = min(
            max(sum(a[i:j]) for i, j in zip((0,) + cuts, cuts + (n,)))
            for cuts in combinations(range(1, n), m - 1)
        )
        return lines((n, m), a), ans
    if k == "11E":
        es = tree(n, r, g == 2)
        a = adj(n, es)
        ans = next(
            m
            for m in range(1, n + 1)
            if any(
                all(i in c or set(a[i]).intersection(c) for i in range(1, n + 1))
                for c in combinations(range(1, n + 1), m)
            )
        )
        return lines(n, *es), ans
    if k == "11F":
        a = r.choices([1, 2, 5, 10**6 if g == 2 else 10**9], k=n * 3)
        q = [sorted(r.choices(range(1, len(a) + 1), k=2)) for _ in range(25)]
        return lines((len(a), len(q)), a, *q), lines(
            *(sum(u > v for u, v in combinations(a[l - 1 : h], 2)) for l, h in q)
        )
