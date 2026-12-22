import importlib
from common import *
from stress import stress
from audit_dtqg import shape
from dtqg_reference import group_check, reference


def generate(k, g, s):
    index = next(j for j, hi in enumerate([2, 4, 8, 11, 14, 17], 1) if int(k[:2]) <= hi)
    module = importlib.import_module("part" + str(index))
    gen = getattr(module, ["", "first", "second", "third", "fourth", "fifth", "sixth"][index])
    inp, answer = stress(k, g, s) or gen(
        k, g, s, Random("DTQG-2627-v2-8461-" + k + str(g) + "-" + str(s))
    )
    out = answer if isinstance(answer, str) else lines(answer)
    c = dict(input=inp, expected=out.strip() + "\n", group_no=g)
    return c


def verify(k, c):
    x, y = c["input"].encode().split(), c["expected"].encode().split()
    g = c["group_no"]
    if not group_check(k, g, x):
        raise ValueError("group")
    if shape(k, x, y) != (len(x), len(y)):
        raise ValueError("shape")
    check = reference(k, x, y)
    if check is not None and not check:
        raise ValueError("answer")
    return check is not None
