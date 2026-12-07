import contextlib
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "judge"))
from sandbox import Sandbox


@contextlib.contextmanager
def temporary_box():
    with tempfile.TemporaryDirectory() as folder:
        yield Path(folder)


class NctWorkerScoringTests(unittest.TestCase):
    def test_both_nct_rounds_run_every_test_and_award_per_case_points(self):
        for slug in ("NCT2627I_BTSTR", "NCT2627II_DIENMT"):
            with self.subTest(slug=slug):
                sandbox = Sandbox.__new__(Sandbox)
                sandbox.languages = {"py3": "fixture"}
                sandbox.max_memory = 256
                sandbox.cses_native_slugs = set()
                reports = []
                cases = [{"input": f"{i}\n", "expected": f"{i}\n", "group_no": 1 if i < 4 else 2}
                         for i in range(1, 6)]
                outcomes = [
                    ("AC", 0, 0, b"", b""),       # Compilation
                    ("AC", 1, 1, b"wrong", b""),  # First test is WA
                    ("AC", 1, 1, b"2", b""),
                    ("TLE", 2, 1, b"", b""),
                    ("AC", 1, 1, b"4", b""),
                    ("AC", 1, 1, b"5", b""),
                ]
                job = {
                    "slug": slug, "language": "py3", "source": "pass",
                    "limits": {"time_ms": 1500, "memory_mb": 256, "output_kb": 16},
                    "weights": {"1": 45, "2": 55}, "cases": cases,
                }
                with (patch.object(sandbox, "fresh", temporary_box),
                      patch.object(sandbox, "execute", side_effect=outcomes)):
                    result = sandbox.judge(job, report=reports.append)
                self.assertEqual([row["verdict"] for row in reports], ["WA", "AC", "TLE", "AC", "AC"])
                self.assertEqual(result["verdict"], "WA")
                self.assertEqual(result["score"], 70)
                self.assertEqual([group["score"] for group in result["groups"]], [15, 55])


if __name__ == "__main__":
    unittest.main()
