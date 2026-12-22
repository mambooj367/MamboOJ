"""Output checkers for the DTQG 2026-2027 Phần 1 problem set."""

from decimal import Decimal, InvalidOperation
import re

_REAL = re.compile(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?")
_EPS = Decimal("0.0001")
_INTEGER = re.compile(rb"[+-]?[0-9]+")


def float_accepts(case, out):
    # Compare with fixed absolute endpoints. Binary subtraction rounds at 1e-4.
    try:
        if isinstance(out, (bytes, bytearray)):
            out = out.decode("ascii")
        token = out.strip()
        if not _REAL.fullmatch(token):
            return False
        value = Decimal(token)
        expected = Decimal(case["expected"].strip())
        return expected.is_finite() and expected - _EPS <= value <= expected + _EPS
    except (InvalidOperation, UnicodeError):
        return False


def squares_score(case, out):
    """11A requires T pairs. Each fully correct column earns half the test."""
    if isinstance(out, str):
        out = out.encode()
    rows = out.strip().splitlines()
    count = int(case["input"].split(None, 1)[0])
    expected = case["expected"].encode().split()
    if len(rows) != count or len(expected) != 2 * count:
        return 0.0
    first = second = True
    for i, row in enumerate(rows):
        pair = row.split()
        if len(pair) != 2 or not all(_INTEGER.fullmatch(v) for v in pair):
            return 0.0
        # The two expected values are non-negative. Accept equivalent integer
        # spellings, including leading zeros, without parsing unbounded ints.
        for j, token in enumerate(pair):
            value = token.lstrip(b"+-").lstrip(b"0") or b"0"
            match = value == expected[2 * i + j] and (value == b"0" or not token.startswith(b"-"))
            if j == 0:
                first &= match
            else:
                second &= match
    return (first + second) / 2


def cross_accepts(case, out):
    """Validate a CROSS operation list against the input grid and optimum."""
    if isinstance(out, (bytes, bytearray)):
        out = out.decode("utf-8", errors="replace")
    tokens = out.split()
    if not tokens or any(not re.fullmatch(r"[+-]?[0-9]+", token) for token in tokens):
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

PARTIAL_CHECKERS = {"DTQG2627_11A": squares_score}
