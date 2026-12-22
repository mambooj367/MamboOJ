"""Independent checks for DTQG. None means no independent verdict."""

from collections import Counter
from functools import lru_cache
from math import isqrt, comb
import numpy as np


@lru_cache
def primes(n):
    prime = np.ones(n + 1, dtype=bool)
    prime[:2] = False
    for i in range(2, isqrt(n) + 1):
        if prime[i]:
            prime[i * i :: i] = False
    return prime


def sight(heights):
    """First hill at least as high in either direction is visible but blocks further travel."""

    def first(seq):
        stack = []
        result = []
        for i, h in enumerate(seq):
            while stack and seq[stack[-1]] < h:
                stack.pop()
            result.append(stack[-1] if stack else 0)
            stack.append(i)
        return np.asarray(result, dtype=np.int64)

    return first(heights), len(heights) - 1 - first(heights[::-1])[::-1]


def station_minimum(x):
    n, k = map(int, x[:2])
    left, right = sight(list(map(int, x[2 : 2 + n])))
    pos = np.zeros(n, dtype=np.int64)
    pos[1:] = np.asarray(x[n + 2 :], dtype=np.int64).cumsum()

    def enough(lo, hi):
        # Greedily cover the leftmost unprotected point with the interval
        # extending furthest to the right. Stations can be added up to k.
        cover = np.zeros(n, dtype=np.int64)
        np.maximum.at(cover, lo, hi + 1)
        np.maximum.accumulate(cover, out=cover)
        i = 0
        for _ in range(k):
            j = cover[i]
            if j <= i:
                return False
            if j == n:
                return True
            i = j
        return False

    if not enough(left, right):
        return -1
    low = -1
    high = int(pos[-1])
    while high > low + 1:
        mid = (low + high) // 2
        lo = np.maximum(left, pos.searchsorted(pos - mid))
        hi = np.minimum(right, pos.searchsorted(pos + mid, side="right") - 1)
        if enough(lo, hi):
            high = mid
        else:
            low = mid
    return high


def group_check(k, g, x):
    """Check known subtask predicates. This does not certify all general bounds."""
    n = int(x[0])
    limit = {
        "01A": [1000, None, None, 200000, 1000000],
        "01B": [2000, None, None, 200000],
        "01E": [15, 2000, 10000, 100000],
        "01F": [2, 1000, 100000],
        "02E": [1000, 100000],
        "03B": [2, 1000, 200000],
        "03C": [2, 100, 1000, 100000],
        "04E": [50, 2000],
        "05A": [100],
        "06A": [20, 700, 2500],
        "06E": [2000],
        "07B": [300, 3000],
        "08A": [100, 100000, 100000],
        "08F": [300, 3000],
        "09A": [20, 200],
        "09C": [100, 1000],
        "09D": [10, 300],
        "10B": [12, 2000, 100000],
        "10E": [500],
        "10F": [300, None, 3000],
        "11C": [100, 5000],
        "11E": [20],
        "12C": [10, 1000, 1000000],
        "12D": [10, 1000, 1000000],
        "13A": [None, None, 100],
        "13B": [300, 2000],
        "13C": [20],
        "14C": [20, 100, 5000],
        "15A": [20, 5000],
        "15C": [10, None, None, 2000],
        "15E": [50, 50, 2000],
        "16B": [],
        "16E": [100, 2000],
        "17B": [3000, 30000, 200000],
        "17E": [1000, 10000, 50000],
    }.get(k, [])
    if g <= len(limit) and limit[g - 1] and n > limit[g - 1]:
        return False
    if k in ("01A", "16D") and g == 2:
        a = np.asarray(x[1 if k == "01A" else 2 : n + 1 if k == "01A" else n + 2], dtype=int)
        return primes(1000000)[a].all()
    if k == "01A" and g == 3:
        return max(map(int, x[1:])) <= 1000
    if k == "01B" and g in (2, 3):
        degree = max(Counter(x[2:]).values(), default=0)
        return degree <= 2 if g == 2 else degree == n - 1
    if k == "01C" and g == 2:
        return all(v == b"0" for v in x[2 * n + 5 :: 4])
    if k == "01D":
        b = int(x[1])
        if g == 6:
            left, right = sight(list(map(int, x[2 : n + 2])))
            if (right - left).max() > 100:
                return False
        return [
            max(n, b) <= 15,
            b == 1,
            max(n, b) < 200,
            max(n, b) < 1500,
            n < 100000 and b < 3,
            max(n, b) < 100000,
            max(n, b) < 100000,
            True,
        ][g - 1] and (g not in (1, 3, 5) or set(x[n + 2 :]) <= {b"1"})
    if k == "02A" and g == 2:
        return set(x[3::3]) <= {b"2"}
    if k == "02B":
        board = b"".join(x[2:])
        return [
            (n == 1 and board.count(b"M") + board.count(b"T") == 2),
            board.count(b"M") + board.count(b"T") == 2,
            b"T" not in board,
            True,
        ][g - 1]
    if k == "02C":
        return n <= 50 and int(x[1]) <= 10 and (g != 1 or int(x[2]) == 0) and (g > 2 or int(x[1]) <= 5)
    if k in ("02D", "09E", "16B", "17A"):
        pos = 1
        if k == "09E" and n > [10, 1000, 100000][g - 1]:
            return False
        for _ in range(n):
            size = int(x[pos])
            if k == "16B":
                width = int(x[pos + 1])
                if not [
                    max(size, width) <= 10,
                    size == 1,
                    10 < min(size, width) and max(size, width) <= 50,
                    True,
                ][g - 1]:
                    return False
            elif k == "17A":
                if (
                    size > [2000, 100000, 100000][g - 1]
                    or max(map(int, x[pos + 1 : pos + 1 + size])) > [2000, 10**6, 10**18][g - 1]
                ):
                    return False
            elif size > ({"02D": [1000, 100000], "09E": [10, 1000, 100000]}[k][g - 1]):
                return False
            pos += 2 + 2 * size if k in ("09E", "16B") else 1 + size
        return True
    if k == "02E":
        return int(x[1 + 2 * n]) <= [1000, 100000][g - 1]
    if k == "02F":
        m = int(x[1])
        q = int(x[2 + 3 * m])
        return [max(n, m) <= 15 and q <= 100, q == 1, q <= 3000, True][g - 1]
    if k in ("03A", "08D"):
        return [n == 1 and max(map(int, x[1:3])) <= (100 if k == "03A" else 1000), n == 1, True][g - 1]
    if k == "03C" and g == 1:
        return n == 2
    if k == "03D":
        j = 2 + n
        while j < len(x):
            if x[j] == b"2":
                if g < 4 and int(x[j + 3]) > g:
                    return False
                j += 4
            else:
                j += 3
        return True
    if k == "03E":
        if g == 1:
            return n == 2
        if g == 2:
            return int(x[1]) == 2 and all(int(x[-2]) < int(a) < int(x[-1]) for a in x[2:-2])
    if k == "04A" and g <= 2:
        return n <= [10**5, 10**4][g - 1] and max(map(int, x[1::3])) <= [10**5, 10**18][g - 1]
    if k == "04B":
        if g == 2:
            return set(x[2:11]) == {b"1"}
        if g == 3:
            return x[11 + n :: 4] == x[12 + n :: 4]
        if g == 4:
            return set(x[14 + n :: 4]) <= {b"0"}
    if k == "04C":
        t, q = map(int, x[2:4])
        return [n <= 100 and t == n, t == 2, t == n and q == 1, t == n, q == 1, True][g - 1]
    if k == "04F" and g <= 5:
        b = int(x[1])
        if g == 1:
            return max(n, b) <= 1000
        if g == 5:
            return b <= 10
        deg = max(Counter(x[2::3] + x[3::3]).values())
        return (deg <= 2 and (g == 3 or set(x[4::3]) == {b"1"})) if g < 4 else deg <= 10 and b <= 10
    if k == "05C" and g == 3:
        graph = [[] for _ in range(n)]
        for a, b in zip(x[2::2], x[3::2]):
            u, v = int(a) - 1, int(b) - 1
            graph[u].append(v)
            graph[v].append(u)
        return connected(graph)
    if (k, g) in {("10D", 2), ("10H", 1), ("14C", 4), ("16F", 1)}:
        start, stride = {"10D": (2, 4), "10H": (2, 3), "14C": (2 + n, 2), "16F": (3 + int(x[2]), 3)}[k]
        if k == "16F" and int(x[1]) != n - 1:
            return False
        end = start + stride * (n - 1)
        return max(Counter(x[start:end:stride] + x[start + 1 : end : stride]).values(), default=0) <= 2
    if k == "05A" and g == 2:
        return int(x[1]) == 0
    if k == "05B":
        return [n <= 20, int(x[2]) == n and min(map(int, x[3:])) >= 0, int(x[1]) <= 100, True][g - 1]
    if k == "06A" and g == 4:
        return sum(abs(int(v)) for v in x[1:]) <= 10000
    if k == "06B":
        m = int(x[1])
        return [m == 0, n <= 3 and m <= 10, m == 1, max(n, m) <= 50, True][g - 1]
    if k == "06C":
        return (
            n <= [5, 1000, 1000, 100, 1000, 100000][g - 1]
            and int(x[1]) <= [10, 2000, 2, 200, 2000, 200000][g - 1]
            and max(map(int, x[2:])) <= [10, 3, 1000, 2000, 10**9, 10**9][g - 1]
        )
    if k == "06D":
        j = 1
        for _ in range(n):
            if g == 2 and int(x[j]) > 2:
                return False
            j += 1 + int(x[j])
        if g == 1:
            return max(n, int(x[j])) <= 100
        if g == 3:
            return x[j : j + 2] == [b"1", b"2"]
    if k == "06E":
        if g == 2:
            return all(int(a) < int(b) for a, b in zip(x[3::4], x[7::4]))
        if g == 3:
            return x[1:3] == [b"0", b"1000000000"]
    if k == "06F" and g in (2, 3):
        return (g == 3 or set(x[n + 2 :: 2]) == {b"1"}) and set(x[n + 3 :: 2]) == {x[0]}
    if k == "07A":
        l, r = map(int, x[1:3])
        if g == 1:
            return max(n, r, max(map(int, x[3:]))) <= 100
        if g == 2:
            return max(n, r) <= 20000
        if g == 3:
            return r - l <= 100
        if g == 4:
            return max(map(int, x[3:])) <= 100000
    if k == "07B" and g == 3:
        return int(x[2]) - int(x[1]) <= 20
    if k == "07C":
        if g <= 2:
            return (
                max(
                    n,
                    int(x[1]),
                    max(
                        (
                            int(x[j + 2])
                            for j in range(2 + 3 * n, len(x), 3)
                            if x[j] in (b"2", b"3", b"4")
                        ),
                        default=0,
                    ),
                )
                <= [300, 3000][g - 1]
            )
        if g == 3:
            return len(set(x[2 : 2 + n])) == n
        if g == 4:
            nxt = list(map(int, x[2 : 2 + n]))
            seen = [0] * n
            for i in range(n):
                j = i
                while not seen[j]:
                    seen[j] = i + 1
                    j = nxt[j] - 1
                if seen[j] == i + 1 and nxt[j] != j + 1:
                    return False
    if k == "08A" and g in (2, 3):
        return int(x[1]) == (n if g == 2 else 2)
    if k == "08B":
        return (
            n <= [10000, 100000, 500, 100000, 100000, 10**9][g - 1]
            and max(map(int, x[2::2])) <= 10 ** [4, 6, 8, 12, 18, 18][g - 1]
            and (g != 5 or x[1::2] == x[2::2])
        )
    if k == "08C":
        return n <= [9, 18, 500, 3000][g - 1]
    if k == "08E" and g == 2:
        return set(x[2]) <= set(b"AB") and max(n, int(x[1])) <= 100000
    if k == "08F" and g == 3:
        return set(x[5::3]) <= {b"1"}
    if k == "09B":
        return [int(x[1]) == 3, int(x[1]) <= 8, True][g - 1]
    if k == "10A":
        return n <= [300, 5000, 100000][g - 1] and (g != 1 or max(map(int, x[1:])) <= 1000)
    if k == "10E" and g == 2:
        return sum(map(int, x[1:])) % n == 0
    if k == "10F" and g == 2:
        return set(x[1:]) <= {b"0", b"1"}
    if k == "10G":
        return [
            len(set(x[1 : n + 1])) == len(set(x[n + 1 :])) == 1,
            n <= 16,
            max(Counter(x[1 : n + 1]).values()) <= 2,
            True,
        ][g - 1]
    if k == "10H" and g == 3:
        return len(set(x[-int(x[1]) :])) == int(x[1])
    if k == "11A" and g == 1:
        return max(n, max(map(int, x[2::2]))) <= 1000
    if k == "11B":
        return n <= [5, 10, 10000][g - 1]
    if k == "11D":
        if g == 1:
            return n <= 20 and int(x[1]) <= 5 and max(map(int, x[2:])) <= 100
        if g == 2:
            return n <= 1000 and sum(map(int, x[2:])) <= 10**6
    if k == "11E" and g == 2:
        return all(abs(int(a) - int(b)) == 1 for a, b in zip(x[1::2], x[2::2]))
    if k == "11F" and g <= 2:
        return (
            n <= [1000, 10000][g - 1]
            and int(x[1]) <= [100, 1000][g - 1]
            and (g == 1 or max(map(int, x[2 : 2 + n])) <= 10**6)
        )
    if k == "12A":
        return n <= 25 if g == 1 else 25 < n <= 10**9
    if k == "12B" and g == 1:
        return n <= 100
    if k == "12E":
        return (
            n <= [100, 1000, 1000, 100000, 100000][g - 1]
            and max(map(int, x[1:])) <= [200, 2000, 10**6, 10**6, 10**12][g - 1]
            and (g != 5 or min(map(int, x[1:])) > 10**6)
        )
    if k == "13A" and g <= 2:
        return x[2] == str(g - 1).encode() * n
    if k == "13B" and g == 3:
        return set(x[1:]) <= {b"1", b"2"}
    if k == "13C":
        if g == 2:
            return all(int(v) >= j for j, v in enumerate(x[1 : n + 1], 1))
        if g == 3:
            return len(set(x[1 : n + 1])) == n
    if k == "13D" and g == 2:
        return min(n, int(x[1])) <= 3
    if k == "13E" and g in (2, 3, 4):
        if g == 3 and set(x[3 * n :: 3]) != {b"1", b"2"}:
            return False
        if g != 3 and b"1" in x[3 * n :: 3]:
            return False
        if g != 4:
            return max(Counter(x[n + 2 : 3 * n]).values(), default=0) <= 2
    if k == "13F":
        return (
            n <= [11, 20, 10**9, 10**18, 10**18][g - 1]
            and int(x[1]) <= [4, 4, 2, 1, 4][g - 1]
            and (g != 4 or x[1] == b"1")
        )
    if k == "14A":
        if g == 2:
            return 11 <= min(n, int(x[1])) and max(n, int(x[1])) <= 1000
        if g == 3:
            return x[2].count(b"B") <= 20
    if k == "14B":
        if g == 1:
            return n <= 8
        if g == 3:
            return int(x[1]) <= 3000
        if g == 4:
            return all(int(b) == int(a) + 1 for a, b in zip(x[n + 2 :: 2], x[n + 3 :: 2]))
    if k == "15A":
        if g == 3:
            return len(set(x[1:])) == n
        return max(map(int, x[1:])) <= [20, 5000, 10**9, 10**6, 10**9][g - 1]
    if k == "15B":
        if g == 1:
            return n <= 300
        if g == 2:
            return all(
                row[:j].strip(b"0") == row[j + 1 :].strip(b"0") == b""
                for j, row in enumerate(x[2 : n + 2])
            )
        if g == 3:
            return int(x[1]) == 1 and int(x[-3]) == n - 1
        if g == 4:
            return int(x[1]) <= 100
    if k == "15C":
        if g in (2, 3):
            return int(x[1]) == g
        if g == 5:
            return max(map(int, x[2:])) <= 10
    if k == "15D":
        if g <= 3:
            return max(n, int(x[2 + 2 * n])) <= [100, 5000, 100000][g - 1] and int(x[1]) <= 100000
        if g == 4:
            return set(x[3 + 2 * n :: 2]) == {b"1"}
    if k == "15E":
        if g <= 2 and int(x[n + 1]) > 50:
            return False
        if g in (1, 4):
            return x[n + 2] == b"0"
    if k == "16A":
        if g == 1:
            return int(x[1]) == 2
        if g == 2:
            return n <= 100
        if g == 3:
            return 100 < n <= 1000
        if g == 4:
            return set(x[2 + n :]) == {b"1"}
    if k == "16C":
        return (
            int(x[3]) == (2 if g == 4 else 1)
            and [int(x[1]) == n, int(x[1]) == 2, 2 < int(x[1]) <= 10, 2 < int(x[1]) <= 10][g - 1]
        )
    if k == "16E":
        return (
            int(x[1]) <= [10, 10, 1000, 100000][g - 1]
            and (g != 2 or n > 100)
            and (g < 3 or int(x[1]) > 10)
        )
    if k == "16F":
        if g in (1, 2) and int(x[1]) != n - 1:
            return False
        if g == 5:
            return int(x[2]) <= 5
    if k == "17C" and g == 1:
        return n <= 2000 and int(x[1]) <= 4000
    if k == "17D" and g == 1:
        return max(n, int(x[1]), max(map(int, x[3 + n * 2 :: 2]))) <= 2000
    if k == "17E" and g == 1:
        return int(x[1]) <= 10
    if k == "17F" and g == 1:
        return max(n, int(x[3])) <= 20000 and int(x[1]) <= 40000
    limits = {
        "01C": [1000],
        "02A": [100],
        "03F": [5, 30],
        "04B": [3000],
        "04D": [10, 1000, 100000],
        "05C": [100, 1000],
        "06F": [1000],
        "08E": [1000, 100000, 100000],
        "09F": [10, 20],
        "10C": [50, 300, 1000],
        "10D": [1000],
        "10H": [None, 300],
        "12F": [1000],
        "13D": [20, None, 100, 500],
        "13E": [200],
        "14A": [10],
        "14B": [None, 3000],
        "16D": [1000],
        "16F": [None, None, 100, 1000],
        "17D": [2000, 2000],
    }.get(k, [])
    if g <= len(limits) and limits[g - 1]:
        return max(n, int(x[1])) <= limits[g - 1] and (k != "05C" or n <= limits[g - 1] // 2)
    return True


def bowling(x, y):
    # Each pin not already touching the ball allows one angular interval of
    # length < pi. Unwrap at the first such centre to test their intersection.
    a = np.asarray(x[1:-2], dtype=np.longdouble).reshape(-1, 3)
    dx, dy, r = a.T
    dx = dx - int(x[-2])
    dy = dy - int(x[-1])
    d = np.hypot(dx, dy)

    def feasible(radius):
        if radius < 0:
            return False
        active = d > r + radius
        if not active.any():
            return True
        angle = np.arctan2(dy[active], dx[active])
        pi = np.arccos(np.longdouble(-1))
        centre = (angle - angle[0] + pi) % (2 * pi) - pi
        half = np.arcsin((r[active] + radius) / d[active])
        return (centre - half).max() <= (centre + half).min()

    value = np.longdouble(y[0])
    eps = np.longdouble("0.00010001")
    return feasible(value + eps) and not feasible(value - eps)


def cross(x, y):
    # For desired toggles B, the move matrix is B XOR row XOR column.
    # With an even dimension its opposite parity vector is determined.
    a, b = map(int, x[:2])
    grid = np.frombuffer(b"".join(x[2:]), dtype=np.uint8).reshape(a, b)
    if not np.isin(grid, [42, 46]).all():
        return False
    need = grid == 46
    if a < b:
        need = need.T
        a, b = b, a
    r, c = need.sum(1) % 2, need.sum(0) % 2
    total = int(r[0] if b % 2 else c[0] if a % 2 else need.sum() % 2)
    ans = int(y[0])
    if (b % 2 and np.any(r != total)) or (a % 2 and np.any(c != total)):
        return ans == -1
    if ans < 0:
        return False

    def best(cost, width):
        # Choose cheaper row flips, paying the least penalty to fix parity.
        flip = 2 * cost > width
        penalty = abs(width - 2 * cost).min() if flip.sum() % 2 != total else 0
        return int(np.minimum(cost, width - cost).sum() + penalty)

    if not a % 2 and not b % 2:
        return ans == np.count_nonzero(need ^ r[:, None] ^ c)
    if not a % 2:
        return ans == best((need ^ (c ^ total)).sum(1), b)
    if not b % 2:
        return ans == best((need ^ (r ^ total)[:, None]).sum(0), a)
    if need.all():
        # Fewer than b operations leave a row and column untouched. Conversely,
        # selecting one entire row toggles the whole board when b is odd.
        return ans == b
    if b > 15:
        # Two distinct solutions differ in at least min(2a,2b,a+b-2)
        # cells (even numbers of flipped rows/columns). Otherwise unknown.
        return True if 2 * ans < min(2 * b, a + b - 2) else None
    opt = a * b
    for mask in range(1 << b):
        if mask.bit_count() % 2 == total:
            v = (mask >> np.arange(b)) & 1
            opt = min(opt, best((need ^ v).sum(1), b))
    return opt == ans


def rectangles(k, x, y, rejected):
    m, n, q = map(int, x[:3])
    if min(m, n, q) < 1 or q > 10**6 or (m * n >= 10**6 if k == "03A" else max(m, n) > 1000):
        raise ValueError("grid dimensions")
    l, t, r, b = np.asarray(x[-4 * q :], dtype=np.int64).reshape(-1, 4).T
    if l.min() < 1 or r.max() > m or t.min() < 1 or b.max() > n or np.any(l > r) or np.any(t > b):
        raise ValueError("rectangle")
    diff = np.zeros((m + 1, n + 1), dtype=np.int64)
    for i, j, z in [(l - 1, t - 1, 1), (r, b, 1), (l - 1, b, -1), (r, t - 1, -1)]:
        np.add.at(diff, (i, j), z)
    hits = diff[:-1, :-1].cumsum(0).cumsum(1)
    if k == "03A":
        expected = int(y[0])
        if rejected is not None:
            rejected["union instead of XOR"] += int(np.count_nonzero(hits) != expected)
            rejected["sum of areas"] += int(hits.sum() != expected)
            rejected["ignore other rows"] += int((hits[0] % 2).sum() != expected)
            rejected["skip last query"] += int(
                2 * (hits[l[-1] - 1 : r[-1], t[-1] - 1 : b[-1]] % 2).sum()
                != (r[-1] - l[-1] + 1) * (b[-1] - t[-1] + 1)
            )
        return expected == (hits % 2).sum()
    costs = np.sort(np.asarray(x[3 : -4 * q], dtype=np.int64))
    return int(y[0]) == costs @ np.sort(hits.ravel())[::-1]


@lru_cache
def square_counts():
    ok = primes(5000000)
    counts = [0]
    for i in range(1, 1001):
        n = i * i
        sigma = sum(j + n // j for j in range(1, i) if n % j == 0) + i
        counts.append(counts[-1] + int(ok[sigma]))
    return counts


def sum_sq(n):
    return n * (n + 1) * (2 * n + 1) // 6


def mountain(n):
    r = isqrt(n)
    tail = n - r * r
    if tail <= r + 1:
        return sum_sq(r) + tail * (tail + 1) // 2
    rest = (r + 1) ** 2 - n
    return sum_sq(r + 1) - rest * (rest + 1) // 2


def last_digit(n):
    if n < 5:
        return [1, 1, 2, 6, 4][n]
    return last_digit(n // 5) * last_digit(n % 5) * pow(2, n // 5, 10) % 10


def swap_cost(s):
    if s.count(97) * 2 != len(s):
        return -1
    # The j-th a must be at or before position 2*j (zero-based).
    return sum(max(i - 2 * j, 0) for j, i in enumerate(i for i, c in enumerate(s) if c == 97))


def representative(a):
    n, total = len(a), sum(a)
    current = 0
    pos = {0: 0}
    length = n
    for i, v in enumerate(a, 1):
        current += n * v - total
        if current in pos:
            length = min(length, i - pos[current])
        pos[current] = i
    return length


def digit_string(s, target, k):
    # Change larger digits from the left, smaller ones from the right.
    b = bytearray(s)
    left = max(0, k - s.count(target))
    score = 0
    for gap in range(1, 10):
        for val in (target + gap, target - gap):
            if left == 0:
                return score, b
            if not 48 <= val <= 57:
                continue
            idx = range(len(b)) if val > target else reversed(range(len(b)))
            for i in idx:
                if b[i] == val:
                    score += gap
                    b[i] = target
                    left -= 1
                    if not left:
                        break
    return score, b


def visibility(x):
    pos = 1
    for _ in range(int(x[0])):
        size = int(x[pos])
        stack = []
        answers = [None] * size
        for i, h in enumerate(map(int, x[pos + 1 : pos + 1 + size])):
            while stack and stack[-1][0] < h:
                stack.pop()
            if not stack or stack[-1][0] != h:
                stack.append([h, 0])
            stack[-1][1] += 1
            answers[i] = stack[-1]
        yield from (group[1] - 1 for group in answers)
        pos += 1 + size


def robot(x):
    n = int(x[0])
    offset = left = right = 0
    for c in x[2]:
        if c not in b"LR":
            raise ValueError("command")
        offset += 1 if c == 82 else -1
        left = min(left, offset)
        right = max(right, offset)
    # Within each free interval the entire excursion must fit.
    prev = ways = 0
    for stop in [*map(int, x[3:]), n + 1]:
        if stop <= prev:
            raise ValueError("forbidden positions")
        ways += max(0, stop - prev - 1 - (right - left))
        prev = stop
    return ways


def safe_words(x):
    # Automaton states are proper prefixes of a forbidden word.
    n = int(x[0])
    words = set(w for w in x[2:] if len(w) <= n)
    prefixes = {b""}
    for w in words:
        prefixes.update(w[:i] for i in range(1, len(w)))
    ids = {key: i for i, key in enumerate(sorted(prefixes))}
    transitions = []
    for p in ids:
        targets = Counter()
        for c in range(97, 123):
            w = p + bytes([c])
            # A suffix that is forbidden must invalidate even a longer match.
            suffixes = [w[i:] for i in range(len(w) + 1)]
            if words.isdisjoint(suffixes):
                targets[next(ids[s] for s in suffixes if s in ids)] += 1
        transitions.append(list(targets.items()))
    ways = [1] + [0] * (len(ids) - 1)
    mod = 1000000007
    for _ in range(n):
        nxt = [0] * len(ids)
        for count, row in zip(ways, transitions):
            for dest, mult in row:
                nxt[dest] += count * mult
        ways = [v % mod for v in nxt]
    return sum(ways) % mod


def unicyclic(x):
    n = int(x[0])
    graph = [[] for _ in range(n)]
    edges = set()
    for a, b in zip(x[1::2], x[2::2]):
        u, v = sorted((int(a) - 1, int(b) - 1))
        if not 0 <= u < v < n or (u, v) in edges:
            raise ValueError("edge")
        graph[u].append(v)
        graph[v].append(u)
        edges.add((u, v))
    if not connected(graph):
        raise ValueError("disconnected")
    degree = list(map(len, graph))
    leaves = [i for i, d in enumerate(degree) if d == 1]
    for leaf in leaves:
        for u in graph[leaf]:
            degree[u] -= 1
            if degree[u] == 1:
                leaves.append(u)
    # Removing an endpoint on the cycle leaves two branches still connected.
    return sum(
        len(graph[u]) + len(graph[v]) - 2 - (degree[u] > 1 or degree[v] > 1) > 1 for u, v in edges
    )


def connected(graph):
    queue = [0]
    seen = {0}
    for u in queue:
        for v in graph[u]:
            if v not in seen:
                seen.add(v)
                queue.append(v)
    return len(queue) == len(graph)


def cameras(x):
    n = int(x[0])
    graph = [[] for _ in range(n)]
    for a, b in zip(x[1::2], x[2::2]):
        u, v = int(a) - 1, int(b) - 1
        if not 0 <= u < n or not 0 <= v < n:
            raise ValueError("edge")
        graph[u].append(v)
        graph[v].append(u)
    if not connected(graph):
        raise ValueError("tree")
    order = [0]
    parent = [-1] * n
    for u in order:
        for v in graph[u]:
            if v != parent[u]:
                parent[v] = u
                order.append(v)
    covered = set()
    count = 0
    for u in reversed(order):
        if u not in covered:
            place = parent[u] if u else 0
            covered.add(place)
            covered.update(graph[place])
            count += 1
    return count


def books(x, y):
    k = int(x[1])
    pages = list(map(int, x[2:]))

    def feasible(bound):
        used = 1
        total = 0
        for p in pages:
            if p > bound:
                return False
            total += p
            if total > bound:
                total = p
                used += 1
        return used <= k

    return feasible(y) and not feasible(y - 1)


MOD = 1000000007


def powers(x, y):
    # Fenwick trees of the first five moments and the binomial theorem.
    n = int(x[0])
    a = [0] + list(map(int, x[2 : n + 2]))
    bit = []
    for k in range(1, 6):
        b = [pow(z, k, MOD) for z in a]
        for i in range(1, n + 1):
            j = i + (i & -i)
            if j <= n:
                b[j] += b[i]
        bit.append(b)

    def prefix(b, i):
        total = 0
        while i:
            total += b[i]
            i -= i & -i
        return total

    pos = n + 2
    answers = iter(y)
    while pos < len(x):
        op, i, j = map(int, x[pos : pos + 3])
        pos += 3
        if op == 1:
            if not 1 <= i <= n:
                raise ValueError("position")
            for k, b in enumerate(bit, 1):
                delta = pow(j, k, MOD) - pow(a[i], k, MOD)
                idx = i
                while idx <= n:
                    b[idx] += delta
                    idx += idx & -idx
            a[i] = j
        else:
            k = int(x[pos])
            pos += 1
            if not (1 <= k <= 5 and 1 <= i <= j <= n):
                raise ValueError("query")
            v = [j - i + 1] + [prefix(b, j) - prefix(b, i - 1) for b in bit[:k]]
            ans = sum(comb(k, t) * v[t] * v[k - t] for t in range(k + 1))
            if ans % MOD != int(next(answers)):
                return False
    return True


@lru_cache
def inverses():
    inv = [0, 1]
    for i in range(2, 10**6 + 1):
        inv.append(MOD - MOD // i * inv[MOD % i] % MOD)
    return inv


def delannoy(n, m):
    # Sum C(n,i) C(m,i) 2^i.
    inv = inverses()
    ans = term = 1
    for i in range(1, min(n, m) + 1):
        term = term * (n + 1 - i) * (m + 1 - i) * 2 * inv[i] ** 2 % MOD
        ans += term
    return ans % MOD


def palindrome(a):
    # Minimise (number of edits, number of deletions) lexicographically.
    n = len(a)
    prev = np.zeros(n, dtype=np.int64)
    prev2 = np.zeros(n + 1, dtype=np.int64)
    for size in range(2, n + 1):
        drop = np.minimum(prev[:-1], prev[1:]) + n + 2
        pair = prev2[1:-1] + (a[size - 1 :] != a[: n - size + 1]) * (n + 1)
        prev2, prev = prev, np.minimum(drop, pair)
    edits, dels = divmod(int(prev[0]), n + 1)
    return edits, n - dels


def matching(x):
    n, m = map(int, x[:2])
    points = list(zip(map(int, x[2::2]), map(int, x[3::2])))

    def square(a, b):
        return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2

    edges = []
    for i in range(n - 1):
        a, b = points[i : i + 2]
        row = []
        for j, p in enumerate(points[n:]):
            # d(a,p)+d(p,b) <= 2 d(a,b), using integer comparisons.
            r, s = square(a, p), square(p, b)
            t = 4 * square(a, b) - r - s
            if t >= 0 and t * t >= 4 * r * s:
                row.append(j)
        edges.append(row)
    partner = [-1] * m

    def augment(i, seen):
        for j in edges[i]:
            if j not in seen:
                seen.add(j)
                if partner[j] < 0 or augment(partner[j], seen):
                    partner[j] = i
                    return True
        return False

    return sum(augment(i, set()) for i in range(n - 1))


def prime_pairs(a):
    # Exactly three divisors iff the sum is a prime square.
    top = int(a.max())
    counts = np.bincount(a)
    ans = 0
    for p in np.flatnonzero(primes(isqrt(2 * top))):
        s = p * p
        block = counts[max(s - top, 0) : min(s, top) + 1]
        ans += int(block @ block[::-1]) - (int(counts[s // 2]) if s % 2 == 0 else 0)
    return ans // 2


def triangles(a):
    # A bad triangle has a unique first vertex of a containing semicircle.
    n = len(a)
    pairs = total = ans = 0
    for z in a:
        ans += pairs * z
        pairs += total * z
        total += z
    half = n // 2
    total = sum(a[1 : half + 1])
    squared = sum(v * v for v in a[1 : half + 1])
    for i, z in enumerate(a):
        ans -= z * ((total * total - squared) // 2)
        u, v = a[(i + 1) % n], a[(i + half + 1) % n]
        total += v - u
        squared += v * v - u * u
    return ans % MOD


@lru_cache(maxsize=None)
def shuffle_power(k, bit):
    # Occupied slots in a sliding window of width 2k. The leftmost slot
    # must be occupied before the window shifts. Object dtype avoids overflow.
    if bit:
        m = shuffle_power(k, bit - 1)
        return m @ m % MOD
    states = [v for v in range(1 << (2 * k)) if v.bit_count() == k]
    indices = {v: i for i, v in enumerate(states)}
    mat = np.zeros((len(states), len(states)), dtype=object)
    for i, mask in enumerate(states):
        for j in range(2 * k + 1):
            nxt = mask | (1 << j)
            if nxt != mask and nxt & 1:
                mat[i, indices[nxt >> 1]] += 1
    return mat


def shuffles(n, k):
    v = shuffle_power(k, 0)[0].copy()
    # Initial and terminal mask both have the low k bits occupied.
    n -= 1
    for bit in range(n.bit_length()):
        if n >> bit & 1:
            v = v @ shuffle_power(k, bit) % MOD
    return v[0]


def rooftops(h):
    # Only the nearest strictly higher building in each direction matters.
    n = len(h)
    deps = [[] for _ in h]
    for order in (range(n), reversed(range(n))):
        stack = []
        for i in order:
            while stack and h[stack[-1]] <= h[i]:
                stack.pop()
            if stack:
                deps[i].append(stack[-1])
            stack.append(i)
    best = [0] * n
    for i in sorted(range(n), key=h.__getitem__, reverse=True):
        best[i] = 1 + max((best[j] for j in deps[i]), default=0)
    return max(best)


def queens(x, y):
    n = int(x[0])
    last = [{} for _ in range(4)]
    conflict = [0]
    for i in range(1, n + 1):
        a, b = int(x[2 * i]), int(x[2 * i + 1])
        bound = conflict[-1]
        for pos, v in zip(last, (a, b, a + b, a - b)):
            bound = max(bound, pos.get(v, 0))
            pos[v] = i
        conflict.append(bound)
    for j, out in enumerate(y):
        l, r = int(x[3 + 2 * n + 2 * j]), int(x[4 + 2 * n + 2 * j])
        if not 1 <= l <= r <= n:
            raise ValueError("range")
        if out != (b"Yes" if conflict[r] < l else b"No"):
            return False
    return True


def rewards(x):
    n = int(x[0])
    scores = list(map(int, x[1 : n + 1]))
    rank = {s: i for i, s in enumerate(sorted(set(scores)), 1)}
    tree = [0] * (len(rank) + 1)
    for s, w in zip(scores, map(int, x[n + 1 :])):
        i = rank[s] - 1
        best = 0
        while i:
            best = max(best, tree[i])
            i -= i & -i
        i = rank[s]
        while i < len(tree):
            tree[i] = max(tree[i], best + w)
            i += i & -i
    return max(tree)


def passengers(x, y):
    n = int(x[0])
    nxt = np.asarray(x[2 : n + 2], dtype=np.int64) - 1
    gain = np.asarray(x[n + 2 : 2 * n + 2], dtype=np.int64)
    pos = np.asarray(x[2 * n + 2 :: 2], dtype=np.int64) - 1
    counts = np.asarray(x[2 * n + 3 :: 2], dtype=np.int64)
    total = np.zeros_like(counts)
    for bit in range(int(counts.max()).bit_length()):
        ids = (counts >> bit) & 1 != 0
        total[ids] += gain[pos[ids]]
        pos[ids] = nxt[pos[ids]]
        gain, nxt = gain + gain[nxt], nxt[nxt]
    return np.array_equal(np.column_stack([pos + 1, total]).ravel(), np.asarray(y, dtype=np.int64))


def reference(k, x, y, rejected=None):
    n = int(x[0])
    mod = 10**9 + 7
    if k == "02D":
        return all(v == int(t) for v, t in zip(visibility(x), y, strict=True))
    if k == "05A":
        return robot(x) == int(y[0])
    if k == "06B":
        return safe_words(x) == int(y[0])
    if k == "08C":
        if len(x[1]) != n - 1 or not set(x[1]) <= set(b"<>"):
            raise ValueError("inequality")
        # Count prefixes by rank of their last element.
        ways = np.array([1], dtype=np.int64)
        for c in x[1]:
            pref = np.concatenate(([0], ways.cumsum()))
            ways = (pref if c == 60 else pref[-1] - pref) % mod
        return ways.sum() % mod == int(y[0])
    if k == "09A":
        points = np.asarray(x[1:], dtype=np.int64).reshape(n, 2)
        if np.abs(points).max() > 20000:
            raise ValueError("coordinate")
        z = points[:, 0] * 100000 + points[:, 1]
        if len(set(z)) != n:
            raise ValueError("duplicate point")
        count = np.unique(z[:, None] + z, return_counts=True)[1].max()
        return n - count == int(y[0])
    if k == "09C":
        return unicyclic(x) == int(y[0])
    if k == "11D":
        return books(x, int(y[0]))
    if k == "11E":
        return cameras(x) == int(y[0])
    if k == "01D":
        return station_minimum(x) == int(y[0])
    if k == "10C":
        return int(y[0]) == (
            n + int(x[1]) - 2 if n * int(x[1]) == 1 or int(x[-1]) - int(x[3]) >= int(x[2]) else -1
        )
    if k == "01F":
        return bowling(x, y)
    if k == "03F":
        return cross(x, y)
    if k in ("03A", "08D"):
        return rectangles(k, x, y, rejected)
    if k == "08B":
        return all(
            int(got) == (mountain(int(b)) - mountain(int(a) - 1)) % mod
            for a, b, got in zip(x[1::2], x[2::2], y)
        )
    if k == "10B":
        if rejected is not None:
            depth = low = 0
            for c in x[1]:
                depth += 1 if c == 97 else -1
                low = min(low, depth)
            arbitrary = -1 if depth else (1 - low) // 2
            rejected["unrestricted swaps"] += int(arbitrary != int(y[0]))
        return int(y[0]) == swap_cost(x[1])
    if k == "10E":
        return int(y[0]) == representative(list(map(int, x[1:])))
    if k == "11A":
        counts = square_counts()
        for j in range(n):
            a, b = isqrt(int(x[2 * j + 1]) - 1), isqrt(int(x[2 * j + 2]))
            if int(y[2 * j]) != sum_sq(b) - sum_sq(a) or int(y[2 * j + 1]) != counts[b] - counts[a]:
                return False
        return True
    if k == "11B":
        return (int(y[0]), y[1]) == min(
            digit_string(x[2], target, int(x[1])) for target in range(48, 58)
        )
    if k == "11C":
        best = (0, 0)
        count = total = 0
        prev = None
        for v in map(int, x[1:]):
            if prev is not None and v <= prev:
                count = total = 0
            total += v
            count += 1
            prev = v
            best = max(best, (count, total))
        return int(y[0]) == best[1]
    if k == "12A":
        return int(y[0]) == last_digit(n)
    if k == "12B":
        # A cut contributes the entire suffix following it.
        suffix = np.asarray(x[2:], dtype=np.int64)[::-1].cumsum()
        cuts = int(x[1]) - 1
        return int(y[0]) == suffix[-1] + np.sort(suffix[:-1])[::-1][:cuts].sum()
    if k == "12D":
        z = 0
        while n:
            n //= 5
            z += n
        return z % mod == int(y[0])
    if k == "03D":
        return powers(x, y)
    if k == "04D":
        return delannoy(n, int(x[1])) == int(y[0])
    if k == "09D":
        return palindrome(np.asarray(x[1:], dtype=int)) == tuple(map(int, y))
    if k == "09F":
        return matching(x) == int(y[0])
    if k == "10A":
        return prime_pairs(np.asarray(x[1:], dtype=np.int64)) == int(y[0])
    if k == "10F":
        return triangles(list(map(int, x[1:]))) == int(y[0])
    if k == "13F":
        return shuffles(n, int(x[1])) == int(y[0])
    if k == "15A":
        return rooftops(list(map(int, x[1:]))) == int(y[0])
    if k == "15D":
        return queens(x, y)
    if k == "17B":
        return rewards(x) == int(y[0])
    if k == "17D":
        return passengers(x, y)
    if k == "17A":
        pos = 1
        for result in y:
            end = pos + 1 + int(x[pos])
            total = 0
            for v in map(int, x[pos + 1 : end]):
                while v & 1:
                    v >>= 1
                total ^= v // 2
            if result != (b"A" if total else b"B"):
                return False
            pos = end
        return True
    return None
