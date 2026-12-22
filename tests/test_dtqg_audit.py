"""Small independent examples. No access to private test data required."""

import importlib.util
import itertools
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
if importlib.util.find_spec("numpy"):
    from audit_dtqg import audit
    from dtqg_reference import cross, shuffles, swap_cost, reference


@unittest.skipUnless(importlib.util.find_spec("numpy"), "offline DTQG audit needs numpy")
class AuditTests(unittest.TestCase):
    def test_flags_bad_group_duplicates_and_conflicting_outputs(self):
        raw = "2 2 2\n1 1 2 2\n2 2 2 2"
        info = dict(slug="DTQG2627_03A", samples=[dict(input=raw, output="3")], output_kb=1)
        cases = [
            dict(input=raw, expected="3", group_no=1),
            dict(input=raw + "\n", expected="3", group_no=3),
        ]
        pack = dict(info=info, weights={"1": 30, "3": 70}, cases=cases)
        result = audit(pack)
        self.assertFalse(result["errors"])
        self.assertEqual(result["notes"]["duplicate"], 1)
        self.assertEqual(result["suggested_moves"], {"1 -> 3": 1})
        self.assertEqual(result["sample_only_groups"], [1, 3])
        cases[1]["expected"] = "4"
        errors = audit(pack)["errors"]
        self.assertEqual(errors["conflicting output"], 1)
        self.assertEqual(errors["test answer"], 1)
        self.assertEqual(errors["sample conflicts with test"], 1)

    def test_cross_minimum_by_exhaustive_search(self):
        for a, b in [(1, 1), (1, 2), (2, 2), (2, 3), (3, 2), (3, 3)]:
            best = {}
            for mask in range(1 << (a * b)):
                cells = 0
                for i in range(a * b):
                    if mask >> i & 1:
                        for j in range(a * b):
                            if i // b == j // b or i % b == j % b:
                                cells ^= 1 << j
                best[cells] = min(best.get(cells, a * b), mask.bit_count())
            for grid in range(1 << (a * b)):
                raw = bytes(46 if grid >> i & 1 else 42 for i in range(a * b))
                x = [str(a), str(b)] + [raw[i : i + b] for i in range(0, len(raw), b)]
                ans = best.get(grid, -1)
                self.assertTrue(cross(x, [ans]), (a, b, grid))
                self.assertFalse(cross(x, [ans + 1]), (a, b, grid))

    def test_shuffles_against_direct_enumeration(self):
        for n in range(1, 7):
            for k in range(5):
                count = sum(
                    all(abs(i - v) <= k for i, v in enumerate(p))
                    for p in itertools.permutations(range(n))
                )
                self.assertEqual(shuffles(n, k), count)

    def test_station_sees_equal_neighbour_but_not_past_it(self):
        for k, expected in [(1, -1), (2, 1)]:
            hills = f"4 {k} 2 2 2 2 1 1 1".encode().split()
            self.assertTrue(reference("01D", hills, [expected]))
        self.assertTrue(reference("01D", b"4 1 1 4 2 1 1 1 1".split(), [2]))

    def test_problem_specific_rules(self):
        self.assertEqual(swap_cost(b"bbaa"), 3)
        self.assertEqual(swap_cost(b"baab"), 1)
        self.assertEqual(swap_cost(b"aaa"), -1)
        self.assertTrue(reference("09C", b"4 1 2 2 3 3 1 1 4".split(), [b"2"]))
        self.assertTrue(reference("03D", b"2 2 1 2 1 1 3 2 1 2 2".split(), [b"102"]))
        self.assertTrue(reference("03D", b"2 1 1 2 1 1 3".split(), []))
