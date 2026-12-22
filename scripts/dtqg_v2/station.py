from common import *


def station(x, eq, blocked):
    n, k, *a = num(x)
    h = a[:n]
    d = list(accumulate([0] + a[n:]))
    can = []
    for i in range(n):
        row = []
        for j in range(n):
            hi = max(h[min(i, j) + 1 : max(i, j)] + ([h[j]] if blocked and i != j else [0]), default=0)
            row.append(abs(d[i] - d[j]) if hi < h[i] or (eq and hi == h[i]) else inf)
        can.append(row)
    ans = min(
        max(min(can[t][j] for t in selected) for j in range(n)) for selected in combinations(range(n), k)
    )
    return -1 if ans == inf else ans
