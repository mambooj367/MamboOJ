"""Output checkers for Meet In The Middle problems."""
import re
from functools import partial


def sum_indices_accepts(count, case, output):
    tokens = output.split(None, count)
    if tokens == [b"IMPOSSIBLE"]:
        # Test generation verifies whether a solution exists.
        return case["expected"].strip() == "IMPOSSIBLE"
    if len(tokens) != count:
        return False

    n, target, *values = map(int, case["input"].split())
    if n != len(values):
        raise ValueError("Invalid sum-of-values test input")
    max_index_digits = len(str(n))
    indices = set()
    for token in tokens:
        digits = token[1:] if token.startswith(b"+") else token
        if not digits.isdigit():
            return False
        digits = digits.lstrip(b"0")
        if not digits or len(digits) > max_index_digits:
            return False
        index = int(digits)
        if index > n or index in indices:
            return False
        indices.add(index)
    return sum(values[i - 1] for i in indices) == target


INTEGER_TOKEN = re.compile(rb"[+-]?[0-9]{1,20}")


def number_clicker_accepts(case, out):
    words = out.split(None, 201)
    if not words or not all(INTEGER_TOKEN.fullmatch(word) for word in words):
        return False
    count, *moves = map(int, words)
    if not 0 <= count <= 200 or len(moves) != count:
        return False
    value, target, prime = map(int, case["input"].split())
    for move in moves:
        if move == 1:
            value = (value + 1) % prime
        elif move == 2:
            value = (value - 1) % prime
        elif move == 3:
            value = pow(value, prime - 2, prime)
        else:
            return False
    return value == target


def playlist_accepts(case, out):
    words = out.split(None, 9)
    if words == [b"fail"]:
        return case["expected"].split() == ["fail"]
    if len(words) != 9 or not all(INTEGER_TOKEN.fullmatch(word) for word in words):
        return False

    tokens = iter(case["input"].split())
    n = int(next(tokens))
    artists = [None]
    edges = [set()]
    for _ in range(n):
        artists.append(next(tokens))
        count = int(next(tokens))
        edges.append({int(next(tokens)) for _ in range(count)})

    path = list(map(int, words))
    return (
        all(1 <= node <= n for node in path)
        and len({artists[node] for node in path}) == 9
        and all(v in edges[u] for u, v in zip(path, path[1:]))
    )

OUTPUT_CHECKERS = {
    "CSES1640": partial(sum_indices_accepts, 2),
    "CSES1641": partial(sum_indices_accepts, 3),
    "CSES1642": partial(sum_indices_accepts, 4),
    "MITM_CF995E": number_clicker_accepts,
    "MITM_PLAYLIST": playlist_accepts,
}
