"""Private, deterministic DTQG case builders. No external judge or user runs."""

from collections import Counter, defaultdict, deque
from itertools import permutations, combinations, product, accumulate
from functools import lru_cache
from math import gcd, comb, isqrt, factorial, inf
from random import Random
import bisect

MOD = 10**9 + 7


def lines(*rows):
    return (
        "\n".join(
            " ".join(map(str, row)) if isinstance(row, (list, tuple, range)) else str(row)
            for row in rows
        )
        + "\n"
    )


def num(a):
    return list(map(int, a.split()))


def pairs(a):
    return list(zip(a[::2], a[1::2]))


def tree(n, r, path=False):
    return [(i - 1 if path else r.randrange(1, i), i) for i in range(2, n + 1)]


def graph(n, r, extra):
    es = tree(n, r)
    return es + r.sample(sorted(set(combinations(range(1, n + 1), 2)) - set(es)), extra)


def adj(n, es):
    a = [[] for _ in range(n + 1)]
    for u, v in es:
        a[u].append(v)
        a[v].append(u)
    return a


def path(a, u, v):
    todo = [[u]]
    for p in todo:
        if p[-1] == v:
            return p
        todo.extend(p + [j] for j in a[p[-1]] if j not in p)
    return []


def reach(a, u, skip=()):
    todo = [u]
    seen = {u}
    for i in todo:
        for j in a[i]:
            if j not in seen and j not in skip:
                todo.append(j)
                seen.add(j)
    return seen


def mst(n, edges, join=None):
    ids = list(range(n + 1))

    def link(u, v):
        x, y = ids[u], ids[v]
        if x == y:
            return 0
        for i in range(n + 1):
            if ids[i] == x:
                ids[i] = y
        return 1

    if join:
        link(*join)
    return sum(w for u, v, w in sorted(edges, key=lambda e: e[-1]) if link(u, v))
