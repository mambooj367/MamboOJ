from common import *


def third(k, g, s, r):
    n = r.randint(8, 13)
    if k == "05A":
        n = 100 if g == 1 else 500 + 13 * s
        stops = [] if g == 2 else sorted(set([1, 2, n, *r.sample(range(3, n), 12)]))
        cmd = "".join(r.choices("LR", k=9 + s * 9))
        offsets = list(accumulate((1 if c == "R" else -1 for c in cmd), initial=0))
        count = sum(
            all(i + v not in stops and 1 <= i + v <= n for v in offsets) for i in range(1, n + 1)
        )
        return lines((n, len(stops)), cmd, stops), count
    if k == "05B":
        a = r.choices([0, 1, 10000] if g == 2 else [-10000, -1, 0, 1, 10000], k=n)
        limit = n if g == 2 else r.randint(2, 6)
        c = r.randint(1, 100) if g == 3 else r.randint(10**8, 10**9)
        dp = [0]
        for i in range(1, n + 1):
            dp.append(max(dp[j] + sum(a[j:i]) ** 2 - c for j in range(max(0, i - limit), i)))
        return lines((n, c, limit), a), dp[-1]
    if k == "05C":
        es = graph(n - 2 if g == 4 else n, r, 3)
        a = adj(n, es)
        graphs = [adj(n, es[:i] + es[i + 1 :]) for i in range(len(es))]
        ans = max(
            sum(v not in reach(t, u) for t in graphs)
            for u, v in combinations(range(1, n + 1), 2)
            if v in reach(a, u)
        )
        return lines((n, len(es)), *es), ans
    if k == "06A":
        a = r.choices([-6, -3, 0, 1, 2, 4, 7], k=n)
        a[-1] += max(0, 1 - sum(a))

        @lru_cache(None)
        def opt(i, lower):
            if i == n:
                return 0
            return max(
                (1 + opt(j, sum(a[i:j])) for j in range(i + 1, n + 1) if sum(a[i:j]) >= lower),
                default=-100,
            )

        return lines(n, a), opt(0, 1)
    if k == "06B":
        n = [85 + s, 3, 57 + s, 39 + s, 100 - s][g - 1]
        words = ["aa", "aaa", "aba", "ba", "abc", "bca", "cac", "aab", "zz", "za"]
        r.shuffle(words)
        words = words[: [0, 7, 1, 10, 10][g - 1]]
        if g == 5:
            words.extend("z" + chr(97 + i) + chr(97 + j) for i in range(10) for j in range(14))
        # Count by the last two characters, including overlaps.
        if g == 1:
            return lines((n, 0)), pow(26, n, MOD)
        alphabet = sorted(set("".join(words)))
        chars = [(c, 1) for c in alphabet] + [("_", 26 - len(alphabet))]
        forbidden = set(words)
        dp = {"": 1}
        for _ in range(n):
            nxt = Counter()
            for key, v in dp.items():
                for c, cnt in chars:
                    w = key + c
                    if w not in forbidden and w[-2:] not in forbidden:
                        nxt[w[-2:]] += cnt * v
            dp = nxt
        return lines((n, len(words)), *words), sum(dp.values()) % MOD
    if k == "06C":
        n = 5
        m = 2 if g == 3 else 5
        bound = [10, 3, 1000, 2000, 10**9, 10**9][g - 1]
        a = [r.randint(2, bound) for _ in range(n)]
        ans = [inf] * (m + 1)
        # Once the number of pieces per log is fixed, split as evenly as possible.
        for cuts in product(range(1, m + 2), repeat=n):
            diff = sum(cuts) - n
            if diff <= m and all(t <= v for v, t in zip(a, cuts)):
                ans[diff] = min(
                    ans[diff],
                    max((v + t - 1) // t for v, t in zip(a, cuts))
                    - min(v // t for v, t in zip(a, cuts)),
                )
        return lines((n, m), a), ans[1:]
    if k == "06D":
        es = tree(n, r, g == 2)
        a = adj(n, es)
        active = set(es)
        ops = []
        ans = []
        for t in range(1 if g == 3 else 21):
            if t % 3 and g != 3:
                e = r.choice(es)
                active ^= {e}
                ops.append((1, *e))
            else:
                u = r.randint(1, n)
                ops.append((2, u))
                comp = reach(adj(n, sorted(active)), u)
                edges = [e for e in es if e in active and e[0] in comp]
                ans.append(
                    max(
                        d
                        for d in range(1 + len(comp) // 2)
                        if any(len(set(sum(chunk, ()))) == 2 * d for chunk in combinations(edges, d))
                    )
                )
        return lines(n, *[[len(row), *row] for row in a[1:]], len(ops), *ops), lines(*ans)
    if k == "06E":
        lo, hi = (0, 10**9) if g == 3 else (s % 3, 5)
        h = list(range(1, n + 1)) if g == 2 else r.choices(range(8), k=n)
        rows = [(height, r.choice([0, 1, 10**9]), 1, r.randint(1, n)) for height in h]
        score = []
        for j, (height, v, _, _) in enumerate(rows):
            score.append(
                v
                + max(
                    [0]
                    + [
                        score[i]
                        for i in range(j)
                        if rows[i][2] <= j - i <= rows[i][3] and lo <= height - h[i] <= hi
                    ]
                )
            )
        return lines((n, lo, hi), *rows), max(score)
    if k == "06F":
        a = [1, 1, 3, 6, 11, 23] + r.choices([1, 2, 45, 128, 10**9], k=n)
        r.shuffle(a)
        n = len(a)
        qs = []
        ans = []
        for t in range(18):
            l, h = sorted(r.choices(range(n), k=2))
            if g == 2:
                l = 0
            if g in (2, 3) or t == 0:
                h = n - 1
            qs.append((l + 1, h + 1))
            bits = 1
            for v in a[l : h + 1]:
                if v < 5000:
                    bits |= bits << v
            ans.append((bits ^ (bits + 1)).bit_length() - 1)
        return lines((n, len(qs)), a, *qs), lines(*ans)
    if k == "07A":
        l = r.randint(2, 20)
        h = l + r.randint(1, 80)
        a = r.choices([l - 1, l, l + 1, h * 2, 100], k=n)
        if g == 1:
            a = [min(100, v) for v in a]
        if g == 5:
            a.extend([10**6] * 4000)
        return lines((len(a), l, h), a), min((sum(v % d for v in a), d) for d in range(l, h + 1))
    if k == "07B":
        a = "".join(r.choices("aabbc", k=27 + s))
        l, h = (1, 5) if s % 2 else (2, 9)

        @lru_cache(None)
        def opt(i, prev):
            if i == len(a):
                return 0
            best = inf
            for j in range(i + l, min(len(a), i + h) + 1):
                odd = [c for c, v in Counter(a[i:j]).items() if v % 2]
                label = "".join(odd)
                if len(odd) <= 1 and label != prev:
                    best = min(best, 1 + opt(j, label))
            return best

        v = opt(0, None)
        return lines((len(a), l, h), a), v if v != inf else -1
    if k == "07C":
        f = r.choices(range(n), k=n)
        if g == 3:
            f = r.sample(range(n), n)
        if g == 4:
            f = [r.randint(0, i) for i in range(n)]
        w = r.choices([1, 10**9, 7], k=n)
        a = r.choices([0, 1, 10**9], k=n)
        values = a.copy()

        def walk(i, d):
            yield i
            for _ in range(d):
                i = f[i]
                yield i

        ops = []
        ans = []
        for op in [1, 2, 3, 4, 5] * 6:
            i = r.randrange(n)
            j = r.randrange(n) if op == 1 else r.randint(1, 80)
            ops.append((op, i + 1, j + 1 if op == 1 else j))
            if op == 1:
                ans.append(
                    next(
                        (
                            t
                            for t, (u, v) in enumerate(zip(walk(i, n * n), walk(j, n * n)))
                            if t and u == v
                        ),
                        -1,
                    )
                )
            if op == 2:
                seq = list(walk(i, j))
                ans.append((seq[-1] + 1, sum(w[v] for v in seq[:-1])))
            if op == 3:
                ans.append(max(values[v] for v in walk(i, j - 1)))
            if op == 4:
                ans.append(sum(i in walk(u, j) for u in range(n)))
            if op == 5:
                values[i] = j
        return lines((n, len(ops)), [v + 1 for v in f], w, a, *ops), lines(*ans)
    if k == "08A":
        a = r.choices([-(10**9), -1, 0, 1, 10**9], k=n)
        d = n if g == 2 else 2 if g == 3 else r.randrange(1, n)
        return lines((n, d), a), lines(
            *(sum(max(1, j) * v for j, v in enumerate(sorted(a[:i])[::d])) for i in range(1, n + 1))
        )
    if k == "08B":
        top = 10 ** [4, 6, 8, 12, 18, 18][g - 1]
        q = [(1, top), (top, top)]

        def pref(i):
            m = isqrt(i)
            tail = i - m * m
            x = min(m + 1, tail)
            return (
                m * (m + 1) * (2 * m + 1) // 6 + x * (x + 1) // 2 + (tail - x) * (3 * m + 2 - tail) // 2
            )

        for _ in range(30):
            t = r.randrange(1, isqrt(top))
            q.append((max(1, t * t - 1), min(top, (t + 1) ** 2)))
        if g == 5:
            q = [(b, b) for a, b in q]
        return lines(len(q), *q), lines(*((pref(b) - pref(a - 1)) % MOD for a, b in q))
    if k == "08C":
        n = r.randint(6, 9)
        a = "".join(r.choices("<>", k=n - 1))

        @lru_cache(None)
        def count(mask, last):
            if not mask:
                return 1
            op = a[n - mask.bit_count() - 1]
            return sum(
                count(mask ^ (1 << j), j)
                for j in range(n)
                if mask >> j & 1 and (j < last) == (op == ">")
            )

        return lines(n, a), sum(count(((1 << n) - 1) ^ (1 << i), i) for i in range(n))
    if k == "08D":
        m = 1 if g < 3 else 7
        a = r.choices([1, 10**6, 109], k=m * n)
        q = []
        hits = [0] * (m * n)
        for _ in range(50):
            l, h = sorted(r.choices(range(m), k=2))
            i, j = sorted(r.choices(range(n), k=2))
            q.append((l + 1, i + 1, h + 1, j + 1))
            for u, v in product(range(l, h + 1), range(i, j + 1)):
                hits[u * n + v] += 1
        return lines((m, n, len(q)), a, *q), sum(
            i * j for i, j in zip(sorted(a), sorted(hits, reverse=True))
        )
    if k == "08E":
        n *= 5
        a = "".join(r.choices("AB" if g == 2 else "ABBXYZ", k=n))
        w = list(a)
        q = []
        for t in range(70):
            l, h = sorted(r.sample(range(n), 2))
            q.append((1 + t % 2, l + 1, h + 1))
            w[l : h + 1] = sorted(w[l : h + 1], reverse=bool(t % 2))
        return lines((n, len(q)), a, *q), "".join(w)
    if k == "08F":
        es = tree(n, r)
        a = adj(n, es)
        w = {frozenset(e): 1 if g == 3 else r.choice([1, 2, 7]) for e in es}

        def key(i, j):
            seq = path(a, i, j)
            return sum(w[frozenset(e)] for e in zip(seq, seq[1:])), len(seq) - 1

        c = Counter(key(i, j) for i, j in combinations(range(1, n + 1), 2))
        target = r.choice(sorted(c))
        return lines((n, *target), *((i, j, w[frozenset((i, j))]) for i, j in es)), c[target]
