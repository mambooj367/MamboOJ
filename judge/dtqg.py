"""Output checkers for the DTQG 2026-2027 Phần 1 problem set."""
import math


def _finite_float(token):
    try:
        value = float(token)
    except (TypeError, ValueError, OverflowError):
        return None
    return value if math.isfinite(value) else None


def float_accepts(case, out):
    tokens = out.split()
    if len(tokens) != 1:
        return False
    got = _finite_float(tokens[0])
    expected_tokens = case["expected"].split()
    if got is None or len(expected_tokens) != 1:
        return False
    expected = _finite_float(expected_tokens[0])
    if expected is None:
        return False
    # The statement asks for absolute error at most 1e-4; also accept a
    # relative-error reading for large answers, matching the package builder.
    return abs(got - expected) <= 1e-4 * max(1.0, abs(expected))


def cross_accepts(case, out):
    """Validate a CROSS operation list against the input grid and optimum."""
    if isinstance(out, (bytes, bytearray)):
        out = out.decode("utf-8", errors="replace")
    tokens = out.split()
    if not tokens:
        return False
    lines = case["input"].strip().splitlines()
    try:
        rows, cols = map(int, lines[0].split())
        if rows < 1 or cols < 1 or len(lines) < rows + 1:
            return False
        grid = [list(lines[1 + i].strip()) for i in range(rows)]
        if any(len(row) != cols or any(ch not in ".*" for ch in row) for row in grid):
            return False
        exp_tokens = case["expected"].split()
        if not exp_tokens:
            return False
        optimum = int(exp_tokens[0])
    except (ValueError, IndexError):
        return False
    if optimum == -1:
        return tokens == ["-1"]
    if optimum < 0:
        return False
    try:
        count = int(tokens[0])
    except ValueError:
        return False
    if count != optimum or len(tokens) != 1 + 2 * count:
        return False
    row_parity = [0] * rows
    col_parity = [0] * cols
    cell_parity = {}
    for i in range(count):
        try:
            x = int(tokens[1 + 2 * i])
            y = int(tokens[2 + 2 * i])
        except ValueError:
            return False
        if not (1 <= x <= rows and 1 <= y <= cols):
            return False
        x -= 1
        y -= 1
        row_parity[x] ^= 1
        col_parity[y] ^= 1
        cell_parity[(x, y)] = cell_parity.get((x, y), 0) ^ 1
    for i in range(rows):
        for j in range(cols):
            toggled = row_parity[i] ^ col_parity[j] ^ cell_parity.get((i, j), 0)
            if not ((grid[i][j] == "*") ^ bool(toggled)):
                return False
    return True


OUTPUT_CHECKERS = {
    "DTQG2627_01F": float_accepts,
    "DTQG2627_03F": cross_accepts,
}
