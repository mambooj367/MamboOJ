import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "judge"))
from dtqg import cross_accepts, float_accepts


class DtqgCheckerTests(unittest.TestCase):
    def test_float_tolerance(self):
        case = {"input": "", "expected": "2.5777\n"}
        self.assertTrue(float_accepts(case, b"2.57771\n"))
        self.assertTrue(float_accepts(case, b"2.5776"))
        self.assertFalse(float_accepts(case, b"2.58\n"))
        self.assertFalse(float_accepts(case, b"nan\n"))
        self.assertFalse(float_accepts(case, b"2.5777 0\n"))

    def test_cross_accepts_any_optimal_order(self):
        case = {"input": "2 2\n.*\n*.\n", "expected": "2\n1 1\n2 2\n"}
        self.assertTrue(cross_accepts(case, b"2\n1 1\n2 2\n"))
        self.assertTrue(cross_accepts(case, b"2 2 2 1 1\n"))
        self.assertFalse(cross_accepts(case, b"1\n1 1\n"))
        self.assertFalse(cross_accepts(case, b"2\n1 1\n1 1\n"))
        self.assertFalse(cross_accepts(case, b"2\n0 1\n2 2\n"))

    def test_cross_zero_and_impossible(self):
        self.assertTrue(cross_accepts({"input": "1 1\n*\n", "expected": "0\n"}, b"0\n"))
        self.assertFalse(cross_accepts({"input": "1 1\n*\n", "expected": "0\n"}, b"-1\n"))
        self.assertTrue(cross_accepts({"input": "1 2\n.*\n", "expected": "-1\n"}, b"-1\n"))
        self.assertFalse(cross_accepts({"input": "1 2\n.*\n", "expected": "-1\n"}, b"1\n1 1\n"))


if __name__ == "__main__":
    unittest.main()
