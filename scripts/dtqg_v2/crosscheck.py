"""Independent differential checks of v2 additions. Do not log the test data."""

from common import *
from itertools import groupby
from math import lcm, prod
from pathlib import Path
from audit_dtqg import decode_test_input
from dtqg_reference import reference
import sys, json, heapq


def days(a):
    n = len(a)
    for t in range(n):
        for i in range(n):
            if a[i][t] < inf:
                for j in range(n):
                    a[i][j] = min(a[i][j], a[i][t] + a[t][j])
    return a


def distances(n, rows):
    a = [[inf] * (n + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        a[i][i] = 0
    for i, j, w in rows:
        a[i][j] = a[j][i] = min(a[i][j], w)
    return days(a)


def alt(k, raw):
    rows = raw.decode().strip().splitlines()
    n, *tail = num(rows[0])
    rs = rows[1:]
    arr = lambda i: num(rs[i])
    mat = lambda i=0: [num(v) for v in rs[i:]]
    if k == "01A":
        a = Counter(arr(0))
        v = list(a)
        done = set()
        best = dict.fromkeys(v, 0)
        total = sum(x * (a[x] - 1) for x in v)
        while len(done) < len(v):
            x = max(set(v) - done, key=best.get)
            total += best[x]
            done.add(x)
            for y in v:
                best[y] = max(best[y], gcd(x, y))
        return total
    if k == "01B":
        graph = adj(n, mat(1))

        def visit(i, p):
            sub = [visit(j, i) for j in graph[i] if j != p]
            return [
                int(rs[0][i - 1] != str(t)) + sum(min(d[t], 1 + d[1 - t]) for d in sub) for t in (0, 1)
            ]

        return 1 + min(visit(1, 0))
    if k == "01C":
        a, b = arr(0), arr(1)
        ops = mat(2)

        def steps(i, v, t):
            if v >= t:
                return 0
            for j, (l, h, u, d) in enumerate(ops, 1):
                if l <= i <= h:
                    v += u + d * (i - l)
                if v >= t:
                    return j
            return -1

        return [steps(i, x, z) for i, (x, z) in enumerate(zip(a, b), 1)]
    if k == "01E":
        count, b, mod = tail
        seq = [()]
        for v in arr(0):
            seq.extend([p + (v,) for p in seq])

        def value(p):
            h = 0
            for x in p:
                h = (h * b + x) % mod
            return h

        return [value(p) for p in sorted(seq)[1 : count + 1]]
    if k == "02A":
        a = list(rs[0])
        ans = []
        for t, i, j in mat(1):
            if t == 1:
                a[i - 1], a[j - 1] = a[j - 1], a[i - 1]
            else:
                ans.append(
                    int(j - i >= 5 and len({(c.isdigit(), c.isupper()) for c in a[i - 1 : j]}) == 3)
                )
        return ans
    if k == "02B":
        m = tail[0]
        if sum(ch in "MT" for row in rs for ch in row) == 1:
            return 0
        costs = []
        for i, row in enumerate(rs):
            for j, c in enumerate(row):
                if c not in "MT":
                    continue
                d = {(i, j, 0): 0}
                queue = [(i, j, 0)]
                for u, v, z in queue:
                    for a, b in product(range(-2, 3), repeat=2):
                        if not (abs(a * b) == 2 if c == "M" else max(abs(a), abs(b)) == 1):
                            continue
                        x, y = u + a, v + b
                        w = x, y, 1 - z
                        if 0 <= x < n and 0 <= y < m and rs[x][y] != "#" and w not in d:
                            queue.append(w)
                            d[w] = 1 + d[u, v, z]
                if len(queue) == 1:
                    return -1
                costs.append(d)
        common = set.intersection(*(set(d) for d in costs))
        return min((max(d[key] for d in costs) for key in common), default=-1)
    if k == "02C":
        m, _ = tail
        depts = arr(0)
        bad = set(map(tuple, mat(1)))
        teams = [{j + 1 for j, v in enumerate(depts) if v == d + 1} for d in range(m)]
        ways = 0
        for order in permutations(range(m)):
            if any(i == t for i, t in enumerate(order)):
                continue
            for chosen in product(*teams):
                if all(
                    sum((v, chosen[i]) in bad for v in teams[t] - {chosen[t]})
                    <= (len(teams[t]) - 1) // 2
                    for i, t in enumerate(order)
                ):
                    ways += 1
        return ways
    if k == "02E":
        pts = sorted(map(tuple, mat()[:n]))

        def side(a, b, p):
            return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])

        def hull(p):
            st = []
            for x in p:
                while len(st) > 1 and side(*st[-2:], x) <= 0:
                    st.pop()
                st.append(x)
            return st[:-1]

        v = hull(pts) + hull(pts[::-1])
        if len(v) < 3:
            return 0
        return sum(all(side(a, b, p) >= 0 for a, b in zip(v, v[1:] + v[:1])) for p in mat(n + 1))
    if k == "02F":
        m = tail[0]
        es = mat()[:m]

        def opt(u, v):
            seen = {u, v}
            total = 0
            while len(seen) < n:
                w, i, j = min((w, i, j) for i, j, w in es if (i in seen) != (j in seen))
                total += w
                seen.update([i, j])
            return total

        return [opt(*pair) for pair in mat(m + 1)]
    if k == "03B":

        def factors(x):
            a = Counter()
            for d in range(2, isqrt(x) + 1):
                while x % d == 0:
                    a[d] += 1
                    x //= d
            if x > 1:
                a[x] += 1
            return a

        v = list(map(factors, arr(0)))
        ans = []
        for i, a in enumerate(v):
            d, j = min(
                (sum((a - b).values()) + sum((b - a).values()), j + 1) for j, b in enumerate(v) if j != i
            )
            ans.extend([j, d])
        return ans
    if k == "03C":
        # Transport only net surplus along the chain. At each site we may
        # buy/sell units. Prefix minima implement asymmetric absolute costs.
        add, remove, move = tail
        bound = 10 * n
        dp = [inf] * (2 * bound + 1)
        dp[bound] = 0
        for a, b in mat():
            shift = a - b
            tmp = [inf] * (len(dp) + 20)
            tmp[10 + shift : 10 + shift + len(dp)] = dp
            for i in range(1, len(tmp)):
                tmp[i] = min(tmp[i], tmp[i - 1] + add)
            for i in range(len(tmp) - 2, -1, -1):
                tmp[i] = min(tmp[i], tmp[i + 1] + remove)
            dp = [v + move * abs(i - bound) for i, v in enumerate(tmp[10:-10])]
        return dp[bound]
    if k == "03E":
        a, b = arr(0), arr(1)
        # Cover each surviving ball either by a move left or a move right.
        b.sort()
        limits = []
        for x in a:
            j = bisect.bisect_left(b, x)
            if j < len(b) and x == b[j]:
                continue
            limits.append((x - b[j - 1] if j else inf, b[j] - x if j < len(b) else inf))
        best = inf
        right = 0
        for left, dist in sorted(limits, reverse=True):
            best = min(best, left + right + min(left, right))
            right = max(right, dist)
        return min(best, right)
    if k == "04A":

        def lucky(v, x, y):
            lo, hi = sorted([str(x), str(y)])
            t = str(v)
            for d in range(len(t), len(t) + 3):
                if d % 2:
                    continue
                equal = t if d == len(t) else "0" * d
                options = []
                for i in range(d + 1):
                    pre = equal[:i]
                    if set(pre) - {lo, hi} or pre.startswith("0"):
                        break
                    l, h = d // 2 - pre.count(lo), d // 2 - pre.count(hi)
                    if min(l, h) < 0:
                        break
                    if i == d:
                        options.append(pre)
                        break
                    for b in [lo, hi]:
                        if b > equal[i] and (l if b == lo else h):
                            options.append(pre + b + lo * (l - (b == lo)) + hi * (h - (b == hi)))
                if options:
                    return min(options)

        return [lucky(*t) for t in mat()]
    if k == "04B":
        table = mat()[:3]
        a = arr(3)

        def score():
            @lru_cache(None)
            def dfs(i, last):
                if i == n:
                    return 0
                return max(
                    (
                        v + dfs(i + 1, v)
                        for v in [1, 2, 3]
                        if (not last or table[last - 1][v - 1]) and a[i] in (0, v)
                    ),
                    default=-inf,
                )

            return max(-1, dfs(0, 0))

        out = [score()]
        for l, h, x, y in mat(4):
            a[l - 1 : h] = [(x + t * y) % 4 for t in range(h - l + 1)]
            out.append(score())
        return out
    if k == "04C":
        m, centres, q = tail
        d = distances(n, mat()[:m])

        def cost(i, j):
            need = 0
            seen = {i}
            while j not in seen:
                w, v = min((d[u][v], v) for u in seen for v in range(1, centres + 1) if v not in seen)
                need = max(need, w)
                seen.add(v)
            return need

        return [cost(u, v) for u, v in mat(m)]
    if k == "04E":
        arcs = set()
        ans = []
        for i, j in mat():
            arcs.add((i, j))
            while True:
                mutual = adj(n, [(x, y) for x, y in arcs if x < y and (y, x) in arcs])
                extra = {(u, t) for u, v in arcs for t in reach(mutual, v) if u != t}
                if extra <= arcs:
                    break
                arcs |= extra
            ans.append(len(arcs))
        return ans
    if k == "04F":
        cap = tail[0]
        ans = [0] * n
        a = [[] for _ in ans]
        for i, j, w in mat():
            a[i].append((j, w))
            a[j].append((i, w))

        def visit(i, p, level):
            children = 1
            for j, w in a[i]:
                if j == p:
                    continue
                size = visit(j, i, (cap if w > level else level) - w)
                if w > level:
                    ans[i] += size
                children += size
            return children

        for u in range(n):
            visit(u, -1, cap)
        return ans
    return more(k, n, tail, rs, arr, mat)


def more(k, n, tail, rs, arr, mat):
    result = []
    V = range(1, n + 1)
    if k in ["05B", "06A"]:
        a = arr(0)
        if min(a) > 0 and a == sorted(a) and k == "06A":
            return n
        best = -inf
        for mask in range(1 << (n - 1)):
            end = [0] + [i for i in range(1, n) if mask >> (i - 1) & 1] + [n]
            vals = [sum(a[i:j]) for i, j in zip(end, end[1:])]
            if k == "05B":
                if max(j - i for i, j in zip(end, end[1:])) <= tail[1]:
                    best = max(best, sum(t * t - tail[0] for t in vals))
            elif vals == sorted(vals) and vals[0] > 0:
                best = max(best, len(vals))
        return best
    if k in ["05C", "12F", "17C"]:
        edges = mat(int(k == "17C"))
        g = [[] for _ in range(n + 1)]
        for t, (u, v) in enumerate(edges):
            g[u].append((v, t))
            g[v].append((u, t))
        tin = {}
        bridges = set()
        cuts = set()

        def low(u, e):
            b = tin[u] = len(tin)
            c = 0
            for v, j in g[u]:
                if j == e:
                    continue
                if v in tin:
                    b = min(b, tin[v])
                    continue
                d = low(v, j)
                b = min(d, b)
                c += 1
                if d > tin[u]:
                    bridges.add(j)
                if e >= 0 and d >= tin[u]:
                    cuts.add(u)
            if e < 0 and c > 1:
                cuts.add(u)
            return b

        for u in V:
            if u not in tin:
                low(u, -1)
        if k == "12F":
            return len(cuts), len(bridges)
        W = [0] + (arr(0) if k == "17C" else [0] * n)
        comp = {}
        T = defaultdict(list)
        weight = Counter()
        for u in V:
            if u in comp:
                continue
            Q = [u]
            comp[u] = u
            for v in Q:
                weight[u] += W[v]
                for w, e in g[v]:
                    if e not in bridges and w not in comp:
                        comp[w] = u
                        Q.append(w)
        for j in bridges:
            u, v = map(comp.get, edges[j])
            T[u].append(v)
            T[v].append(u)

        def longest(u, p):
            return weight[u] + max([0] + [(k == "05C") + longest(v, u) for v in T[u] if v != p])

        return max(longest(u, -1) for u in set(comp.values()))
    if k == "06C":
        a = arr(0)
        m = tail[0]
        ans = [inf] * (m + 1)
        for l in {x // p for x in a for p in range(1, min(x, m + 1) + 1)}:
            for h in {(x + p - 1) // p for x in a for p in range(1, min(x, m + 1) + 1)}:
                if h < l:
                    continue
                bounds = [((v + h - 1) // h, v // l) for v in a]
                if all(u <= v for u, v in bounds):
                    for i in range(
                        max(1, sum(u for u, v in bounds) - n), min(m, sum(v for u, v in bounds) - n) + 1
                    ):
                        ans[i] = min(ans[i], h - l)
        return ans[1:]
    if k == "06D":
        tree = [set()] + [set(arr(i)[1:]) for i in range(n)]

        def match(u, p):
            sub = [match(v, u) for v in tree[u] if v != p]
            z = sum(a for a, b in sub)
            return z + max([0] + [1 + b - a for a, b in sub]), z

        for op, u, *q in mat(n + 1):
            if op == 1:
                v = q[0]
                tree[u] ^= {v}
                tree[v] ^= {u}
            else:
                result.append(match(u, 0)[0])
        return result
    if k == "06E":
        a = mat()
        dp = [0] * n
        for i in reversed(range(n)):
            h, c, l, r = a[i]
            dp[i] = c + max(
                [0]
                + [dp[j] for j in range(i + l, min(n, i + r + 1)) if tail[0] <= a[j][0] - h <= tail[1]]
            )
        return max(dp)
    if k == "06F":
        a = arr(0)
        for l, r in mat(1):
            miss = 1
            for v in sorted(a[l - 1 : r]):
                if v > miss:
                    break
                miss += v
            result.append(miss)
        return result
    if k == "07A":
        a = Counter(arr(0))
        return min(
            (sum((x - x // d * d) * v for x, v in a.items()), d) for d in range(tail[0], tail[1] + 1)
        )
    if k == "07B":
        l, h = tail
        pre = list(accumulate((1 << (ord(c) - 97) for c in rs[0]), lambda u, v: u ^ v, initial=0))
        dp = [{-1: 0}] + [{} for i in range(n)]
        for i in V:
            for j in range(max(0, i - h), i - l + 1):
                w = pre[i] ^ pre[j]
                if w.bit_count() <= 1:
                    for v, c in dp[j].items():
                        if w != v:
                            dp[i][w] = min(dp[i].get(w, inf), c + 1)
        return min(dp[-1].values(), default=-1)
    if k == "07C":
        f, w, a = ([0] + arr(i) for i in range(3))
        for op, i, j in mat(3):
            if op == 1:
                for s in range(1, n + 2):
                    i, j = f[i], f[j]
                    if i == j:
                        break
                result.append(s if i == j else -1)
            if op in [2, 3]:
                cost = 0
                mx = -inf
                for _ in range(j):
                    cost += w[i]
                    mx = max(mx, a[i])
                    i = f[i]
                if op == 2:
                    result.extend((i, cost))
                else:
                    result.append(mx)
            if op == 4:
                S = {i}
                for _ in range(min(j, n)):
                    S |= {u for u in V if f[u] in S}
                result.append(len(S))
            if op == 5:
                a[i] = j
        return result
    if k == "08A":
        a = []
        d = tail[0]
        for x in arr(0):
            bisect.insort(a, x)
            result.append(a[0] + sum(i // d * a[i] for i in range(d, len(a), d)))
        return result
    if k == "08E":
        a = rs[0]
        for op, l, r in mat(1):
            c = Counter(a[l - 1 : r])
            a = a[: l - 1] + "".join(x * c[x] for x in sorted(c, reverse=op == 2)) + a[r:]
        return a
    if k == "08F":
        d = distances(n, mat())
        h = distances(n, [(u, v, 1) for u, v, w in mat()])
        return sum([d[u][v], h[u][v]] == tail for u, v in combinations(V, 2))
    if k == "09B":
        words = ["0" * n] + rs
        d = [
            [
                sum(min(abs(a - b), 10 - abs(a - b)) for a, b in zip(map(int, x), map(int, y)))
                for x in words
            ]
            for y in words
        ]
        return min(
            sum(d[u][v] for u, v in zip((0,) + p, p + (tail[0],)))
            for p in permutations(range(1, tail[0]))
        )
    if k == "09E":
        cursor = iter(rs)
        for _ in range(n):
            m = int(next(cursor))
            s = next(cursor)
            labels = [0] * (2 * m)
            for i in range(m):
                for p in num(next(cursor)):
                    labels[p - 1] = 1 << i
            states = {(0, 0)}
            for bit, ch in zip(labels, s):
                inc = 1 if ch == "(" else -1
                states |= {
                    (used | bit, h + inc) for used, h in states if not used & bit and h + inc >= 0
                }
            result.append("Yes" if ((1 << m) - 1, 0) in states else "No")
        return result
    if k == "10D":
        d = distances(n, [e[:3] for e in mat()[: n - 1]])
        for u, v, limit, col in mat(n - 1):
            count = sum(
                c != col and min(d[u][a] + w + d[b][v], d[u][b] + w + d[a][v]) == d[u][v]
                for a, b, w, c in mat()[: n - 1]
            )
            result.append(d[u][v] if count <= limit else -1)
        return result
    if k == "10G":
        c = arr(0)
        w = arr(1)

        @lru_cache(None)
        def opt(a):
            if not a:
                return 0
            return min(
                [w[t] + opt(a[:i] + a[i + 1 :]) for i, t in enumerate(a)]
                + [
                    abs(w[u] - w[v]) + opt(a[:i] + a[i + 2 :])
                    for i, (u, v) in enumerate(zip(a, a[1:]))
                    if c[u] == c[v]
                ]
            )

        return opt(tuple(range(n)))
    if k == "10H":
        d = distances(n, mat()[: n - 1])
        active = frozenset()

        @lru_cache(None)
        def route(a, i):
            return min((d[i][j] + route(a - {j}, j) for j in a), default=0)

        for (u,) in mat(n - 1):
            active = active ^ {u}
            result.append(min((route(active - {i}, i) for i in active), default=0))
        return result
    if k == "11F":
        for l, r in mat(1):
            ordered = []
            cnt = 0
            for x in arr(0)[l - 1 : r]:
                cnt += len(ordered) - bisect.bisect_right(ordered, x)
                bisect.insort(ordered, x)
            result.append(cnt)
        return result
    return last(k, n, tail, rs, arr, mat)


@lru_cache(None)
def prime_powers():
    bits = bytearray([1]) * 1000001
    bits[:2] = b"\0\0"
    for i in range(2, 1001):
        if bits[i]:
            bits[i * i :: i] = bytes(len(bits[i * i :: i]))
    vals = []
    for i, b in enumerate(bits):
        if not b:
            continue
        w = i
        t = 1
        while w <= 10**12:
            if bits[t + 1]:
                vals.append(w)
            w *= i
            t += 1
    return sorted(vals)


def last(k, n, tail, rs, arr, mat):
    result = []
    V = range(1, n + 1)
    if k == "12C":
        for x, e in mat():
            p = 2
            factors = Counter()
            while p * p <= x:
                while x % p == 0:
                    factors[p] += e
                    x //= p
                p += 1
            if x > 1:
                factors[x] += e

            def val(mid, p):
                t = 0
                while mid:
                    mid //= p
                    t += mid
                return t

            lo = -1
            hi = max((p * c for p, c in factors.items()), default=0)
            while hi - lo > 1:
                mid = (hi + lo) // 2
                if all(val(mid, p) >= c for p, c in factors.items()):
                    hi = mid
                else:
                    lo = mid
            result.append(hi)
        return result
    if k == "12E":
        p = prime_powers()
        return [bisect.bisect_right(p, r) - bisect.bisect_left(p, l) for l, r in mat()]
    if k == "13A":
        a = adj(n, mat(1))
        gone = set()
        for i, bit in enumerate(rs[0], 1):
            result.append(sum(sum(j > u for j in reach(a, u, gone)) for u in range(i, n + 1)))
            if bit == "0":
                gone.add(i)
        return result
    if k == "13B":
        a = arr(0)
        ans = 0
        for x in set(a):
            # Count strictly increasing pairs of prefix balances.
            cnt = Counter({0: 1})
            b = 0
            smaller = 0
            for v in a:
                if v == x:
                    smaller += cnt[b]
                    b += 1
                else:
                    b -= 1
                    smaller -= cnt[b]
                ans += smaller
                cnt[b] += 1
        return ans
    if k == "13C":
        a = [i - 1 for i in arr(0)]
        w = arr(1)
        best = sum(w)
        for mask in range(1 << n):
            b = [i if mask >> i & 1 else t for i, t in enumerate(a)]
            if all(b[j] == j for j in b):
                best = min(best, sum(c for i, c in enumerate(w) if mask >> i & 1))
        return best
    if k == "13D":
        a = mat()
        m = tail[0]
        dp = {(0, 0): a[0][0]}
        for d in range(1, n + m - 1):
            nxt = {}
            for (i, j), s in dp.items():
                for x, y in product((i, i + 1), (j, j + 1)):
                    if x < n and y < n and d - x < m and d - y < m:
                        nxt[x, y] = max(nxt.get((x, y), -inf), s + sum(a[t][d - t] for t in {x, y}))
            dp = nxt
        return dp[n - 1, n - 1]
    if k == "13E":
        v = [0] + arr(0)
        g = adj(n, mat(1)[: n - 1])
        for op, a, b in mat(n):
            if op == 1:
                v[a] = b
            else:
                best = cur = 0
                for i in path(g, a, b):
                    cur = max(0, cur + v[i])
                    best = max(best, cur)
                result.append(best)
        return result
    if k == "14A":
        for l, r in mat(1):
            a = list(accumulate((1 if c == "B" else -1 for c in rs[0][l - 1 : r]), initial=0))
            result.append(max(a) - min(a))
        return result
    if k == "14B":
        for i, j in mat(1):
            a = arr(0)
            a[i - 1], a[j - 1] = a[j - 1], a[i - 1]
            vals = list(V)
            r = 0
            for v in a:
                r = (r * len(vals) + vals.index(v)) % MOD
                vals.remove(v)
            result.append((r + 1) % MOD)
        return result
    if k == "14C":
        d = distances(n, [(u, v, 1) for u, v in mat(1)])
        a = [0] + arr(0)
        old = {1: (1, 0)}
        for t in range(2, tail[0] + 1):
            old = {
                v: (sum(c for c, z in old.values()), sum(z + d[u][v] * c for u, (c, z) in old.items()))
                for v in V
                if a[v] == t
            }
        return old[n][1] % MOD
    if k == "15B":

        @lru_cache(None)
        def cell(t, i, j):
            if not t:
                return int(rs[i][j])
            return int(
                tuple(cell(t - 1, u, v) for u in (i, i + 1) for v in (j, j + 1))
                in [(1, 0, 0, 1), (0, 1, 1, 0)]
            )

        return [cell(*q) for q in mat(n)]
    if k == "15C":
        a = arr(0)
        # Keep n-k anchored entries, merge sorted others into the gaps.
        best = a
        for group in combinations(range(n), n - tail[0]):
            rest = Counter(a)
            rest.subtract(a[i] for i in group)
            it = iter(sorted(rest.elements()))
            best = min(best, [a[i] if i in group else next(it) for i in range(n)])
        return best
    if k == "15E":
        h = arr(0)
        q, b = arr(1)
        capacity = []
        for t in range(1, n):
            # Before reaching t, heights on [0,t] must be nonincreasing.
            # Capacity is convex in the increments, so one raised wall suffices.
            best = 0
            for wall in range(t + 1):
                a = h[: t + 1]
                a[wall] += b
                best = max(best, sum(accumulate(a[::-1], max)) - sum(a))
            capacity.append(best)
        return [bisect.bisect_left(capacity, x) + 1 for x in arr(2)]
    if k == "15F":
        # Minimum path cover with multiplicities: join open ends at each node.
        g = adj(n, mat(1))
        w = [0] + arr(0)

        assert max(map(len, g)) in (2, n - 1) and (
            max(map(len, g)) == 2 or sum(len(row) == 1 for row in g) == n - 1
        )
        # For path/star instances every path can end at two leaves.
        return max(max(w), (sum(w[i] for i in V if len(g[i]) == 1) + 1) // 2)
    if k == "16A":
        a, b = arr(0), arr(1)
        m = tail[0]
        if len(set(a)) == len(set(b)) == 1:
            return m * (a[0] + b[0])

        @lru_cache(None)
        def solve(i, t):
            if t == 1:
                return max(a[i:]) + max(b[i:])
            s = inf
            A = B = -inf
            for j in range(i, n - t + 1):
                A = max(A, a[j])
                B = max(B, b[j])
                s = min(s, A + B + solve(j + 1, t - 1))
            return s

        return solve(0, m)
    if k == "16B":
        source = iter(rs)
        for _ in range(n):
            h, w = num(next(source))
            a = [next(source) for _ in range(h)]
            b = [next(source) for _ in range(h)]
            ans = 0
            for dx, dy in product(range(1 - h, h), range(1 - w, w)):
                heights = [0] * (w + 1)
                for i in range(max(0, -dx), min(h, h - dx)):
                    stack = []
                    for j in range(w + 1):
                        heights[j] = (
                            heights[j] + 1
                            if j < w and 0 <= j + dy < w and a[i][j] == b[i + dx][j + dy]
                            else 0
                        )
                        start = j
                        while stack and stack[-1][1] >= heights[j]:
                            start, m = stack.pop()
                            ans = max(ans, m * (j - start))
                        stack.append((start, heights[j]))
            result.append(ans)
        return result
    if k == "16C":
        goal = set(arr(0))
        if tail[-1] == 2:
            goal = set(V) - goal
        best = inf
        extra = sorted(set(V) - goal)
        for t in range(len(extra) + 1):
            for add in combinations(extra, t):
                take = goal.union(add)
                es = [(i, j, w) for i, j, w in mat(1) if i in take and j in take]
                if take == reach(adj(n, [e[:2] for e in es]), min(take)):
                    best = min(best, mst(n, es))
        return best
    if k == "16D":
        a = arr(0)
        for l, r in mat(1):
            count = 1
            v = 1
            for x in a[l - 1 : r]:
                if gcd(v, x) > 1:
                    count += 1
                    v = 1
                v *= x
            result.append(count)
        return result
    if k == "16E":
        start = tuple(tail[1:])
        glow = list(map(tuple, mat()))
        best = {start: 0}
        todo = [(0, start)]
        ans = inf
        while todo:
            d, (i, j) = heapq.heappop(todo)
            if d != best[i, j]:
                continue
            for x, y in product((1, n), repeat=2):
                ans = min(ans, d + abs(x - i) + abs(y - j))
            for x, y in glow:
                z = d + min(abs(i - x), abs(j - y))
                if z < best.get((x, y), inf):
                    best[x, y] = z
                    heapq.heappush(todo, (z, (x, y)))
        return ans
    if k == "16F":
        d = distances(n, mat(1))
        for u in V:
            order = sorted(arr(0), key=d[u].__getitem__)
            if d[u][order[-1]] != inf and all(
                d[u][v] + d[v][w] == d[u][w] for v, w in zip(order, order[1:])
            ):
                result.append(u)
        return [len(result)] + result
    if k == "17E":
        a = arr(0)
        m = tail[0]
        if len(set(a)) == 1:
            d, r = divmod(n, m)
            return comb(d, 2) * m + r * d
        dp = [0] + [inf] * n
        for _ in range(m):
            t = [inf] * (n + 1)
            for i in range(n):
                c = Counter()
                z = 0
                for j in range(i, n):
                    z += c[a[j]]
                    c[a[j]] += 1
                    t[j + 1] = min(t[j + 1], dp[i] + z)
            dp = t
        return dp[n]
    if k == "17F":
        m, s, _ = tail
        es = mat()[:m]
        d = distances(n, es)[s]
        p = {
            v: min(u for u, t, w in es + [(j, i, x) for i, j, x in es] if v == t and d[u] + w == d[v])
            for v in V
            if v != s
        }
        w = Counter()
        for op, u, v in mat(m):
            if op == 1:
                w[u] += v
            else:
                z = 0
                while u != v:
                    if d[u] < d[v]:
                        u, v = v, u
                    z += w[u]
                    u = p[u]
                result.append(z + w[u])
        return result
    raise ValueError(k)
