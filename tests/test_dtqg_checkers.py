import sys
import base64
import gzip
from contextlib import nullcontext
from tempfile import TemporaryDirectory
from unittest.mock import patch
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "judge"))
from sandbox import Sandbox
from dtqg import cross_accepts, float_accepts, squares_score


class DtqgCheckerTests(unittest.TestCase):
    def test_float_tolerance(self):
        case = {"input": "", "expected": "2.5777\n"}
        self.assertTrue(float_accepts(case, b"2.57771\n"))
        self.assertTrue(float_accepts(case, b"2.5776"))
        self.assertFalse(float_accepts(case, b"2.58\n"))
        self.assertFalse(float_accepts(case, b"nan\n"))
        self.assertFalse(float_accepts(case, b"2.5777 0\n"))

    def test_absolute_error_even_for_large_radii(self):
        case = {"expected": "100000000.0000000000"}
        for value in (b"100000000.0001", b"99999999.9999", b"1e8"):
            self.assertTrue(float_accepts(case, value))
        for value in (b"100000001", b"100000000.00010001", b"1_00000000", b"Inf", b"\xff"):
            self.assertFalse(float_accepts(case, value))

    def test_two_independent_columns(self):
        case = {"input": "2\n1 20\n20 40", "expected": "30 3\n61 1"}
        self.assertEqual(squares_score(case, b"30 3\r\n61 1\n"), 1)
        self.assertEqual(squares_score(case, b"30 3\n61 2"), 0.5)
        self.assertEqual(squares_score(case, b"030 +3\n61 1"), 1)
        self.assertEqual(squares_score(case, b"-30 3\n61 1"), 0.5)
        self.assertEqual(squares_score(case, b"0 3\n61 1"), 0.5)
        for value in (b"", b"30 3", b"30 3 61 1", b"30 x\n61 1", b"30 4\n60 1", b"30 3\n61 1 0"):
            self.assertEqual(squares_score(case, value), 0)

    def test_worker_weights_columns_per_case(self):
        worker = Sandbox.__new__(Sandbox)
        worker.languages = {"py3": "fixture"}
        worker.max_memory = 256
        data = base64.b64encode(gzip.compress(b"1\n1 20\n")).decode()
        job = {
            "slug": "DTQG2627_11A",
            "language": "py3",
            "source": "pass",
            "limits": {"time_ms": 1000, "memory_mb": 256, "output_kb": 16},
            "weights": {"1": 80, "2": 20},
            "cases": [
                {"input": data, "input_encoding": "gzip-base64", "expected": "30 3", "group_no": g}
                for g in (1, 1, 2)
            ],
        }
        outcomes = [("AC", 1, 1, out, b"") for out in (b"", b"30 0", b"30 3", b"0 3")]
        reports = []
        with TemporaryDirectory() as folder, patch.object(
            worker, "fresh", side_effect=lambda: nullcontext(Path(folder))
        ), patch.object(worker, "execute", side_effect=outcomes):
            result = worker.judge(job, report=reports.append)
        self.assertEqual([r["verdict"] for r in reports], ["WA", "AC", "WA"])
        self.assertEqual([g["score"] for g in result["groups"]], [60, 10])
        self.assertEqual(result["score"], 70)

    def test_cross_accepts_any_optimal_order(self):
        case = {"input": "2 2\n.*\n*.\n", "expected": "2\n1 1\n2 2\n"}
        self.assertTrue(cross_accepts(case, b"2\n1 1\n2 2\n"))
        self.assertTrue(cross_accepts(case, b"2 2 2 1 1\n"))
        self.assertFalse(cross_accepts(case, b"1\n1 1\n"))
        self.assertFalse(cross_accepts(case, b"0_2 1 1 2 2"))
        self.assertFalse(cross_accepts(case, b"2\n1 1\n1 1\n"))
        self.assertFalse(cross_accepts(case, b"2\n0 1\n2 2\n"))

    def test_cross_zero_and_impossible(self):
        self.assertTrue(cross_accepts({"input": "1 1\n*\n", "expected": "0\n"}, b"0\n"))
        self.assertFalse(cross_accepts({"input": "1 1\n*\n", "expected": "0\n"}, b"-1\n"))
        self.assertTrue(cross_accepts({"input": "1 2\n.*\n", "expected": "-1\n"}, b"-1\n"))
        self.assertFalse(cross_accepts({"input": "1 2\n.*\n", "expected": "-1\n"}, b"1\n1 1\n"))


if __name__ == "__main__":
    unittest.main()
