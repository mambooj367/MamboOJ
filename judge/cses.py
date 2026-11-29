"""CSES checker registry and Python validators."""
import math
import re
from collections import Counter
from pathlib import Path
from zipfile import ZipFile


ARCHIVE = Path(__file__).with_name("cses-checkers.zip")
INTEGER = re.compile(rb"[+-]?[0-9]{1,20}")
REAL = re.compile(rb"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?")


def native_slugs():
    with ZipFile(ARCHIVE) as pack:
        return {"CSES" + Path(name).stem for name in pack.namelist()
                if re.fullmatch(r"[0-9]+\.cpp", name)}


def native_source(slug):
    with ZipFile(ARCHIVE) as pack:
        return pack.read(slug.removeprefix("CSES") + ".cpp"), pack.read("testlib.h")


def probability_accepts(case, output):
    words = output.split(None, 1)
    if len(words) != 1 or not REAL.fullmatch(words[0]):
        return False
    actual, expected = float(words[0]), float(case["expected"])
    return math.isfinite(actual) and abs(actual - expected) <= 1e-6 + 1e-15


def same_sum_subsets_accepts(case, output):
    n, *available = map(int, case["input"].split())
    words = output.split(None, n + 2)
    if words == [b"IMPOSSIBLE"]:
        return case["expected"].split() == ["IMPOSSIBLE"]
    if not 4 <= len(words) <= n + 2 or not all(INTEGER.fullmatch(word) for word in words):
        return False
    first_size, *values = map(int, words)
    if not 1 <= first_size <= len(values) - 2:
        return False
    first = values[:first_size]
    second_size = values[first_size]
    second = values[first_size + 1:]
    return (
        second_size == len(second)
        and not (Counter(first + second) - Counter(available))
        and sum(first) == sum(second)
    )


OUTPUT_CHECKERS = {
    "CSES1725": probability_accepts,
    "CSES1726": probability_accepts,
    "CSES1727": probability_accepts,
    "CSES1728": probability_accepts,
    "CSES3425": same_sum_subsets_accepts,
}
