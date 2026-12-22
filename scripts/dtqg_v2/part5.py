from common import *


def fifth(k, g, s, r):
    n = r.randint(7, 11)
    if k == "12A":
        v = r.randint(1, 25) if g == 1 else r.randint(101, 5000)
        t = factorial(v)
        while t % 10 == 0:
            t //= 10
        return lines(v), t % 10
    if k == "12B":
        a = r.choices([-(10**9), 1, 0, 10**9], k=n)
        m = r.randint(1, n)
        return lines((n, m), a), max(
            sum(t * sum(a[i:j]) for t, (i, j) in enumerate(zip((0,) + cuts, cuts + (n,)), 1))
            for cuts in combinations(range(1, n), m - 1)
        )
    if k == "12C":
        q = [(r.randint(2, 500), r.randint(1, 24)) for _ in range(7)]
        q.extend([(8, 13), (72, 38), (999983, 999982)])

        def val(a, b):
            if a == 999983:
                return a * b
            target = a**b
            m = 1
            while target > 1:
                m += 1
                target //= gcd(m, target)
            return m

        return lines(len(q), *q), lines(*(val(*pair) for pair in q))
    if k == "12D":
        v = [s % 10 + 1, r.randrange(15, 1000), r.choice([5**7, 5**8, 10**6]) - r.randint(0, 47)][g - 1]
        return lines(v), sum(v // (5**i) for i in range(1, 10))
    if k == "12E":
        upper = [200, 2000, 10**6, 10**6, 10**12][g - 1]

        def ok(v):
            if g == 5 and isqrt(v) ** 2 != v:
                return False
            t = sum(2 for i in range(1, isqrt(v) + 1) if v % i == 0) - (isqrt(v) ** 2 == v)
            return t > (2 if g == 5 else 1) and all(t % i for i in range(2, isqrt(t) + 1))

        q = []
        for _ in range(8):
            x = r.randint(1010 if g == 5 else 2, isqrt(upper))
            q.append((max(1, x * x - 2), min(x * x + 5, upper)))
        return lines(len(q), *q), lines(*(sum(ok(v) for v in range(l, h + 1)) for l, h in q))
    if k == "12F":
        es = graph(n, r, 2)
        vertices = range(1, n + 1)
        a = adj(n, es)
        cuts = sum(len(reach(a, 2 if i == 1 else 1, [i])) < n - 1 for i in vertices)
        bridges = sum(len(reach(adj(n, es[:i] + es[i + 1 :]), 1)) < n for i in range(len(es)))
        return lines((n, len(es)), *es), (cuts, bridges)
    if k == "13A":
        es = graph(n, r, 2)
        st = str(g - 1) * n if g < 3 else "".join(r.choices("01", k=n))
        a = adj(n, es)
        ans = []
        for i, v in enumerate(st, 1):
            ans.append(sum(len(reach(a, u)) - 1 for u in range(i, n + 1)) // 2)
            if v == "1":
                for u, w in combinations(a[i], 2):
                    if w not in a[u]:
                        a[u].append(w)
                        a[w].append(u)
            for u in a[i]:
                a[u].remove(i)
            a[i] = []
        return lines((n, len(es)), st, *es), lines(*ans)
    if k == "13B":
        a = r.choices([1, 2] if g == 3 else [1, 3, 10**9], k=32 + s)
        return lines(len(a), a), sum(
            max(Counter(a[i:j]).values()) * 2 > j - i for i, j in combinations(range(len(a) + 1), 2)
        )
    if k == "13C":
        a = [r.randint(i if g == 2 else 0, n - 1) for i in range(n)]
        if g == 3:
            a = r.sample(range(n), n)
        w = r.choices([1, 9, 10**9], k=n)
        # Choose the set of servers that store locally.
        ans = min(
            sum(w[i] for i, t in enumerate(a) if (i != t if i in local else t not in local))
            for count in range(1, n + 1)
            for local in combinations(range(n), count)
        )
        return lines(n, [i + 1 for i in a], w), ans
    if k == "13D":
        m = 3 if g == 2 else 5
        n = 5 + s % 2
        a = [r.choices([-10000, -7, 0, 1, 10000], k=n) for _ in range(m)]
        paths = []
        for days in combinations(range(n + m - 2), m - 1):
            row = col = 0
            cells = {(0, 0)}
            for i in range(n + m - 2):
                if i in days:
                    row += 1
                else:
                    col += 1
                cells.add((row, col))
            paths.append(cells)
        return lines((m, n), *a), max(
            sum(a[i][j] for i, j in p | q) for p, q in product(paths, repeat=2)
        )
    if k == "13E":
        es = tree(n, r, g in (2, 3))
        a = adj(n, es)
        vals = r.choices([-(10**9), -5, 0, 7, 10**9], k=n)
        ops = []
        ans = []
        work = [0] + vals
        for j in range(24):
            u, v = r.sample(range(1, n + 1), 2)
            if g not in (2, 4) and j % 4 == 1:
                work[u] = r.choice([-(10**9), 0, 10**9])
                ops.append((1, u, work[u]))
            else:
                ops.append((2, u, v))
                p = [work[i] for i in path(a, u, v)]
                ans.append(max(0, max(sum(p[i:h]) for i, h in combinations(range(len(p) + 1), 2))))
        return lines((n, len(ops)), vals, *es, *ops), lines(*ans)
    if k == "13F":
        bound = [4, 4, 2, 1, 4][g - 1]
        if g == 4:
            n = 10000 + r.randrange(2000)
            a, b = 1, 1
            for i in range(n):
                a, b = b, (a + b) % MOD
            return lines((n, 1)), a
        n = r.randint(5, 11 if g == 1 else 15)
        width = r.randint(1, bound)

        @lru_cache(None)
        def run(mask):
            if not mask:
                return 1
            i = n - mask.bit_count()
            return (
                sum(run(mask ^ (1 << j)) for j in range(n) if abs(i - j) <= width and mask >> j & 1)
                % MOD
            )

        return lines((n, width)), run((1 << n) - 1)
    if k == "14A":
        n = 10 if g == 1 else 27
        a = "".join(r.choices("BR", k=n))
        if g == 3:
            a = a[:20] + "R" * 7
        q = [sorted(r.choices(range(1, n + 1), k=2)) for _ in range(n)]

        def count(l, h):
            top = Counter()
            for c in a[l - 1 : h]:
                other = "B" if c == "R" else "R"
                if top[other]:
                    top[other] -= 1
                top[c] += 1
            return sum(top.values())

        return lines((n, len(q)), a, *q), lines(*(count(*p) for p in q))
    if k == "14B":
        n = 8 if g == 1 else 21 + s
        a = r.sample(range(1, n + 1), n)
        q = [(i, i + 1) for i in range(1, n)]
        if g != 4:
            q += [(1, n), *map(sorted, [r.sample(range(1, n + 1), 2) for _ in range(25)])]
        ans = []
        for i, j in q:
            w = a.copy()
            w[i - 1], w[j - 1] = w[j - 1], w[i - 1]
            rank = 1 + sum(factorial(n - u - 1) for u, v in combinations(range(n), 2) if w[u] > w[v])
            ans.append(rank % MOD)
        return lines((n, len(q)), a, *q), lines(*ans)
    if k == "14C":
        es = tree(n, r, g == 4)
        a = adj(n, es)
        t = [1, 2, 3] + r.choices([2, 3], k=n - 4) + [4]
        opts = [[j + 1 for j, x in enumerate(t) if x == i] for i in range(1, 5)]
        ans = sum(len(path(a, u, v)) - 1 for seq in product(*opts) for u, v in zip(seq, seq[1:]))
        return lines((n, 4), t, *es), ans % MOD
