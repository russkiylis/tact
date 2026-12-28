"""Независимая проверка хронологии и объединения сопоставимых подходов."""
from copy import deepcopy
import unittest

from test_takt import sample, takt


def timeline():
    row = sample()
    keys = []
    t = 0
    for pos, want in enumerate("fgfgfgfgfgfgf"):
        dt = None
        if pos:
            name = keys[-1]["want"] + want
            dt = row["stats"]["pairs"][name]["ms"][(pos - 1) // 2]
            t += dt
        keys.append(dict(pos=pos, seg=0, t=t, wall=t, up=t + 90, dt=dt, key=want, want=want,
                         code="Key" + want.upper(), shift=False, caps=False))
    row["trace"] = dict(version=1, keys=keys, actions=[], groups=[], pauses=[])
    return row


class TraceTests(unittest.TestCase):
    def test_chains_from_positions(self):
        row = timeline()
        c = takt.analyze(row, True)["chronology"]
        self.assertEqual(c["released"], 13)
        self.assertEqual(c["chains"]["fgfgf"]["n"], 5)
        self.assertEqual(c["chains"]["fgf"]["medianSteps"], [120, 270])
        self.assertEqual(c["afterClean"], {"n": 12, "bad": 0})
        self.assertEqual(c["bursts"], [])

    def test_chronology_vs_measurements(self):
        source = timeline()
        for field in ("interval", "count", "press", "action"):
            with self.subTest(field=field), self.assertRaises(ValueError):
                row = deepcopy(source)
                if field == "interval":
                    row["stats"]["pairs"]["fg"]["ms"][0] += 1
                elif field == "count":
                    row["trace"]["keys"].pop()
                elif field == "press":
                    row["trace"]["keys"][1]["key"] = "l"
                else:
                    row["trace"]["actions"].append(dict(row["trace"]["keys"][1], kind="shift", preMs=2))
                takt.validate(row)

    def test_partition_and_moscow_day(self):
        a = sample()
        rows = [a, dict(a, stop="recovered"), dict(a, technique="new"), dict(a, hintsUsed=False), dict(a, limitSec=30)]
        entries = list(takt.series_summary(rows))
        self.assertEqual(len(entries), 5)
        self.assertTrue(entries[1]["recovered"])
        self.assertEqual(entries[0]["days"], ["2026-12-29"])

    def test_pooled_measurements(self):
        a, b = sample(), timeline()
        out, = takt.series_summary([a, b], True)
        self.assertEqual(out["presses"], 26)
        self.assertEqual(out["n"], 24)
        self.assertEqual(out["traced"], 1)
        self.assertEqual(out["afterClean"]["n"], 12)
        self.assertEqual(out["overlaps"], 4)
        self.assertEqual(out["triples"]["fgf"]["n"], 12)
        self.assertEqual(out["pairs"]["fg"]["median"], 120)
        self.assertEqual(out["wpm"], 15.6)

    def test_no_accuracy_without_model(self):
        a = timeline()
        a["config"]["style"] = "free"
        group, = takt.series_summary([a], True)
        self.assertIsNone(group["accuracy"])
        self.assertIsNone(group["bad"])
        self.assertIsNone(group["keys"]["g"]["wrong"])
        self.assertIsNone(group["pairs"]["gf"]["bad"])
        out = takt.analyze(a, True)
        self.assertIsNone(out["keys"]["f"]["bad"])
        self.assertIsNone(out["pairs"]["fg"]["missed"])
        self.assertNotIn("errors", out["chronology"])
        self.assertNotIn("bursts", out["chronology"])


if __name__ == "__main__":
    unittest.main()
