"""Зеркальные совпадения на синтетических переходах, независимо от страницы."""
import unittest

from test_takt import takt, sample
from test_takt_trace import timeline
import takt_mirror as mirror


def example(seq, active=False, day=25, lang="en"):
    row = sample()
    row["startedAt"] = f"2026-12-{day}T12:00:00.000Z"
    row["config"]["lang"] = lang
    keys, groups = [], []
    pos = 0
    for pair, misses in seq:
        groups.append(dict(text=pair, pos=pos, focus=pair if active else "", why="зеркало" if active else "обычная"))
        for i, target in enumerate(pair):
            for value in (misses if i else "") + target:
                t = len(keys) * 157
                keys.append(dict(pos=pos, want=target, key=value, code=mirror.MAP[lang][value][1],
                                 seg=0, t=t, dt=157 if t else None))
            pos += 1
    row["trace"] = dict(keys=keys, groups=groups)
    return row


def measure(*rows):
    return takt.takt_trace.mirror_series(rows, True)


class MirrorTests(unittest.TestCase):
    def test_no_trace_or_free_not_zero(self):
        self.assertIsNone(measure(sample()))
        old, = takt.series_summary([sample()])
        self.assertIsNone(old["mirrors"])
        free = timeline()
        free["config"]["style"] = "free"
        self.assertIsNone(measure(free))
        self.assertNotIn("mirrors", takt.analyze(free)["chronology"])
        for row in (sample(), free, timeline()):
            with self.assertRaises(ValueError):
                takt.validate(dict(row, mirrorNotes={"1": "paired"}))

    def test_counts_controls_and_raw_positions(self):
        row = example([("sk", "ll"), ("sk", "jl"), ("Sk", ""), ("sl", ""), ("ak", "l"),
                       ("dk", ""), ("ks", "d"), ("lk", "l")])
        pairs = measure(row)["ordinary"]["pairs"]
        self.assertNotIn("sl", pairs)
        self.assertNotIn("lk", pairs)
        self.assertEqual(pairs["ks"]["hits"], 1)
        v = pairs["sk"]
        self.assertEqual([v[k] for k in ("first", "hits", "control", "controlHits")], [2, 1, 2, 1])
        self.assertEqual(v["delta"], 0)
        self.assertFalse(v["signal"])
        event, = v["events"]
        self.assertEqual([event["index"], event["pos"], event["intervalMs"], event["fixedMs"]], [1, 1, 157, 314])

    def test_ordinary_selected_and_time_order(self):
        a = example([("sk", "l"), ("dk", "")] * 4)
        b = example([("sk", ""), ("dk", "")] * 4, day=26)
        c = example([("sk", "l"), ("dk", "")] * 10, active=True, day=27)
        m = measure(c, b, a, sample())
        self.assertEqual(m["covered"], 3)
        self.assertEqual(m["selectedGroups"]["sk"], 10)
        self.assertEqual(m["ordinary"]["pairs"]["sk"]["first"], 8)
        self.assertTrue(m["ordinary"]["pairs"]["sk"]["signal"])
        self.assertFalse(m["selected"]["pairs"]["sk"]["signal"])
        d = example([("sk", "")] * 4, day=28)
        self.assertFalse(measure(d, c, a, b)["ordinary"]["pairs"]["sk"]["signal"])

    def test_notes_only_for_correct_positions_and_keep_raw_counts(self):
        row = example([("ыл", "д"), ("вл", "")] * 8, lang="ru")
        row["mirrorNotes"] = {"1": "paired", "5": "drift", "9": "other"}
        positions = takt.takt_trace.positions(row["trace"])
        mirror.validate_notes(row, positions)
        v = measure(row)["ordinary"]["pairs"]["ыл"]
        self.assertEqual([v[k] for k in ("hits", "support", "confirmed", "drift", "other")], [8, 6, 1, 1, 1])
        for notes in ([], None, {"1": "hand"}, {"2": "drift"}, {"99": "other"}, {"01": "drift"}):
            with self.assertRaises(ValueError):
                mirror.validate_notes(dict(row, mirrorNotes=notes), positions)

    def test_mirror_of_target_and_hand_comparison(self):
        row = example([("sk", "dd"), ("ld", "s"), ("ak", "l"), ("jk", "")] * 5)
        ordinary = measure(row)["ordinary"]
        direct = ordinary["direct"]["pairs"]["k"]
        self.assertEqual(direct["hits"], 5)
        self.assertEqual(direct["first"], 15)
        self.assertEqual(direct["control"], 10)
        self.assertTrue(direct["signal"])
        self.assertEqual(ordinary["pairs"]["sk"]["hits"], 0)
        self.assertEqual(ordinary["sides"]["k"]["actual"]["l"], 5)
        self.assertEqual(ordinary["sides"]["d"]["actual"]["s"], 5)
        self.assertEqual(ordinary["allHits"], 10)
        row["mirrorNotes"] = {"1": "paired"}
        mirror.validate_notes(row, takt.takt_trace.positions(row["trace"]))

    def test_boundaries(self):
        for change in (dict(dt=3001), dict(seg=1), dict(code="virtual"), dict(code="KeyG"), dict(code="Numpad1")):
            row = example([("sk", "l")])
            row["trace"]["keys"][1].update(change)
            self.assertEqual(measure(row)["ordinary"]["first"], 0)
        self.assertEqual(measure(example([("s", ""), ("k", "l")]))["ordinary"]["first"], 0)
