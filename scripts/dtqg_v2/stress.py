"""Large structured inputs whose answers follow from invariants."""

from common import *


def stress(k, g, s):
    if s != 0:
        return
    if (k, g) == ("01C", 3):
        n = 100000
        return lines((n, 1), [1] * n, [1] * n, (1, n, 1, 10**6)), [0] * n
    if (k, g) == ("03D", 4):
        n = 200000
        ops = [(2, 1, n, 5), (1, 1, 1), (2, 1, n, 5), (2, 1, 1, 1)]
        x = 10**9
        return lines((n, len(ops)), [x] * n, *ops), lines(
            n * n * pow(2 * x, 5, MOD) % MOD,
            ((n - 1) ** 2 * (2 * x) ** 5 + 2 * (n - 1) * (1 + x) ** 5 + 32) % MOD,
            2,
        )
    if (k, g) == ("06A", 5):
        return lines(100000, [1] * 100000), 100000
    if (k, g) == ("07B", 4):
        # Only odd all-equal pieces carry a letter. Alternate them with even pieces.
        return lines((200000, 2, 3), "z" * 200000), 80000
    if (k, g) == ("08C", 4):
        return lines(3000, "<" * 2999), 1
    if (k, g) == ("10B", 3):
        return lines(100000, "b" * 50000 + "a" * 50000), 50000 * 50001 // 2
    if (k, g) == ("10C", 3):
        return lines((1000, 1000, 10**9 - 1), *([[1] * 1000] * 999), [1] * 999 + [10**9]), 1998
    if (k, g) == ("11C", 3):
        return lines(10**6, [999999] * 999999 + [10**6]), 1999999
    if (k, g) == ("11D", 3):
        return lines((100000, 3), [10**9] * 100000), 33334 * 10**9
    if (k, g) == ("12B", 2):
        m = 99999
        return lines((100000, m), [-(10**9)] * 100000), -(m * (m + 1) // 2 + 1) * 10**9
    if (k, g) == ("13B", 4):
        n = 200000
        return lines(n, [999999999] * n), n * (n + 1) // 2
    if (k, g) == ("14A", 4):
        return lines((100000, 3), "BR" * 50000, (1, 100000), (1, 1), (2, 99999)), lines(1, 1, 1)
    if (k, g) == ("15A", 5):
        return lines(200000, [1, 10**9] * 100000), 2
    if (k, g) == ("16A", 5):
        return lines((100000, 100), [10**9] * 100000, [10**9] * 100000), 200 * 10**9
    if (k, g) == ("16D", 2):
        n = 100000
        return lines((n, 3), [99991] * n, (1, n), (1, 1), (3, n)), lines(n, 1, n - 2)
    if (k, g) == ("17B", 3):
        return lines(200000, [1, 2] * 100000, [10**9] * 200000), 2 * 10**9
    if (k, g) == ("17E", 3):
        return lines((50000, 20), [50000] * 50000), 20 * comb(2500, 2)
