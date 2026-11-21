"""Output checkers for TDDL_NDung."""
from bisect import bisect_left
import math
import re

INTEGER = re.compile(rb"[+-]?[0-9]{1,20}")

def integers(words):
    if not all(INTEGER.fullmatch(word) for word in words):
        raise ValueError("Expected integers")
    return list(map(int, words))

def weight_score(case, output):
    return int(output.split() == case["expected"].encode().split())

def area_accepts(case, output):
    words = output.split()
    if len(words) != 1:
        return False
    try:
        answer = float(words[0])
    except ValueError:
        return False
    return math.isfinite(answer) and abs(answer - float(case["expected"])) <= 1e-6

def array_score(case, output):
    lines = output.strip().splitlines()
    tests = case["input"].splitlines()[1:]
    if len(lines) != len(tests):
        return 0
    amplitude = 0
    for test, row in zip(tests, lines):
        n, required = map(int, test.split())
        words = row.split()
        if len(words) != n:
            return 0
        try:
            numbers = integers(words)
        except ValueError:
            return 0
        amplitude = max(amplitude, max(map(abs, numbers), default=0))
        if amplitude > 1000:
            return 0
        prefixes = [0]
        for x in numbers:
            prefixes.append(prefixes[-1] + x)
        ordered = sorted(set(prefixes))
        if len(ordered) != n + 1:
            return 0
        bit = [0] * (n + 2)
        count = 0
        for x in prefixes:
            index = bisect_left(ordered, x)
            while index:
                count += bit[index]
                index -= index & -index
            index = bisect_left(ordered, x) + 1
            while index < len(bit):
                bit[index] += 1
                index += index & -index
        if count != required:
            return 0
    return 1 if amplitude <= 3 else 0.7 if amplitude <= 10 else 0.4

def merge_accepts(case, output):
    n, *permutation = map(int, case["input"].split())
    rows = output.strip().splitlines()
    if not rows:
        return False
    try:
        first = integers(rows[0].split())
        if len(first) != 1:
            return False
        count = first[0]
        if count == -1:
            return len(rows) == 1 and n == 2 and permutation == [2, 1]
        if not 0 <= count <= 5000 or len(rows) != count + 1:
            return False
        # Each node stores its value, direct children, and flattened sequence.
        state = [(x, (), (x,)) for x in permutation]

        def vector(children):
            return sum(child[0] for child in children), tuple(children), tuple(
                x for child in children for x in child[2]
            )

        for row in rows[1:]:
            tokens = row.split()
            if len(tokens) < 2:
                return False
            op, index = integers(tokens[:2])
            if not 1 <= index <= len(state):
                return False
            pos = index - 1
            if op == 1 and len(tokens) == 2 and pos+2 < len(state):
                state[pos:pos+3] = [vector(state[pos:pos+3])]
            elif op == 2 and len(tokens) == 5:
                node = state[pos]
                children = node[1]
                labels = tokens[2]
                if len(labels) != len(children) or set(labels) != set(b"12"):
                    return False
                # A merge has three children, and a split can only reduce that count.
                values = [child[0] for child in children]
                best = max(min(v, node[0] - v) for v in values)
                groups = [[child for child, c in zip(children, labels) if c == label] for label in b"12"]
                if min(sum(child[0] for child in group) for group in groups) != best:
                    return False
                a, b = integers(tokens[3:])
                if a == b or not (1 <= a <= len(state)+1 and 1 <= b <= len(state)+1):
                    return False
                pieces = [group[0] if len(group) == 1 else vector(group) for group in groups]
                del state[pos]
                for idx, piece in sorted(zip((a, b), pieces)):
                    state.insert(idx-1, piece)
            else:
                return False
    except ValueError:
        return False
    return [x for node in state for x in node[2]] == list(range(1, n+1))

PARTIAL_CHECKERS = {
    "TDDL26_NDUNG_B": weight_score,
    "TDDL26_NDUNG_D": array_score,
}

OUTPUT_CHECKERS = {
    "TDDL26_NDUNG_C": area_accepts,
    "TDDL26_NDUNG_E": area_accepts,
    "TDDL26_NDUNG_N": merge_accepts,
}
