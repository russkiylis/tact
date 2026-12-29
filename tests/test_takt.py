"""Синтетические измерения только в памяти и во временных папках."""

from copy import deepcopy
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import takt


def sample():
    pair = dict(first=6, bad=0, ms=[100,110,120,120,125,155], gap=[15,-4,30,35,40,70],
                slow=[], miss=[], after=[])
    key = dict(presses=6, first=6, correct=6, errors=0, bad=0,
               wrong={}, hold=[90]*6, retry=[], recover=[])
    stats = dict(presses=13, first=13, bad=0, correct=13, breaks=0,
                 keys={"f":dict(key, presses=7, first=7, correct=7, hold=[90]*7),"g":key},
                 pairs={"fg":pair,"gf":dict(pair,ms=[250,280,210,290,310,260])},
                 triples={"fgf":[350,390,330,410,435,415]},rhythm=[[13,0]])
    return dict(format="takt-v1",version=1,sessionId="87654321123456781234567812345678",
                startedAt="2026-12-28T21:02:05.000Z",endedAt="2026-12-28T21:02:15.000Z",
                config=dict(lang="en",subset="home",style="mix",groups=[]),limitSec=0,hintsUsed=True,
                activeMs=10000,wallMs=10000,pausedMs=0,stop="manual",technique="unknown",
                swaps="unknown",looked="unknown",stats=stats)


class TaktTests(unittest.TestCase):
    def setUp(self):
        tmp=TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base=Path(tmp.name)
        self.target=self.base / "Результаты"
        self.target.mkdir()
        self.row=sample()

    def save(self,name,data):
        (self.target / name).write_text(json.dumps(data),encoding="utf8")

    def test_adaptive_counts_keep_equal_intervals(self):
        self.assertFalse(takt.analyze(self.row)["adaptive"])
        a = self.row["config"]["adapt"] = dict(version=1, groups=5, focused=1, picks={"fg":1},
                                                added={"fg":dict(first=2,bad=0,ms=[120,125])})
        review=takt.analyze(self.row, detail=True)
        self.assertTrue(review["adaptive"])
        self.assertEqual(review["adaptation"]["pairs"]["fg"]["ordinary"]["median"], 115)
        self.assertEqual(review["adaptation"]["pairs"]["fg"]["selected"]["median"], 122.5)
        self.assertEqual(takt.analyze(self.row)["adaptation"]["pairs"], {})
        a["added"]["fg"]["ms"]=[125,125]
        with self.assertRaises(ValueError):
            takt.validate(self.row)

    def test_assumptions_are_read_without_relabeling_old_sessions(self):
        row = dict(sample(), technique="new", swaps="no", looked="no", assumed=["swaps", "looked"])
        self.assertEqual(takt.analyze(row)["assumed"], ["swaps", "looked"])
        group, = takt.series_summary([row])
        self.assertEqual(group["assumedBySession"], {row["sessionId"]: row["assumed"]})
        self.assertEqual(takt.analyze(sample())["assumed"], [])
        self.assertEqual(takt.analyze(sample())["technique"], "unknown")
        for invalid in (["bad"], ["looked", "looked"], ["config"], [{}], None):
            with self.assertRaises(ValueError):
                takt.validate(dict(row, assumed=invalid))
        with self.assertRaises(ValueError):
            takt.validate(dict(row, swaps="yes"))

    def test_adaptive_checks(self):
        a = dict(version=1,groups=4,focused=1,picks={"fg":1},added={})
        for broken in [dict(groups=3), dict(focused=2), dict(picks={"z":1}), dict(picks={"fg":4}),
                       dict(picks={"f g":1}), dict(version=True), dict(added={"gf":dict(first=1,bad=1,ms=[])})]:
            with self.subTest(broken=broken), self.assertRaises(ValueError):
                self.row["config"]["adapt"]={**a,**broken}
                takt.validate(self.row)
        self.row["config"].update(style="pairs", adapt=a)
        with self.assertRaises(ValueError):
            takt.validate(self.row)

    def test_summary_both_directions_and_free(self):
        s=takt.analyze(self.row)
        self.assertEqual(s["date"],"2026-12-29")
        self.assertEqual(s["wpm"],15.6)
        self.assertEqual(set(s["checkPairs"]),{"gf"})
        self.assertEqual(s["checkPairs"]["gf"]["median"],270)
        self.assertEqual(s["keys"]["g"]["median"],120)
        self.row["config"]["style"]="free"
        self.assertIsNone(takt.analyze(self.row)["accuracy"])
        self.row.update(activeMs=4800,wallMs=4800)
        self.assertIsNone(takt.analyze(self.row)["wpm"])

    def test_pack_new_notes_and_deduplication(self):
        self.save("one.json",self.row)
        self.row.update(technique="new",updatedAt="2026-12-28T21:03:00.000Z")
        self.save("two.json",dict(format="takt-pack-v1",sessions=[self.row]))
        found,issues=takt.collect(self.target)
        self.assertEqual(len(found),1)
        self.assertEqual(found[0][0]["technique"],"new")
        self.assertEqual(issues,[])
        self.assertEqual(takt.overview(found[0][0])["label"],"Домашний ряд")

    def test_bad_counts_labels_and_nonfinite_values(self):
        for target,value in [(("stats","presses"),11),(("stats","correct"),True),
                         (("config","lang"),"other"),(("stats","pairs","fg","ms"),[float("nan")]*6),
                         (("config","groups"),["<script>"]),(("stats","keys","f","hold"),[-1])]:
            row=deepcopy(self.row)
            x=row
            for k in target[:-1]:
                x=x[k]
            x[target[-1]]=value
            with self.assertRaises(takt.FAILURES):
                takt.validate(row)

    def test_conflict_is_not_a_second_training(self):
        self.save("one.json",self.row)
        self.row["stats"]["pairs"]["fg"]["ms"][0]=205
        self.save("two.json",self.row)
        found,issues=takt.collect(self.target)
        self.assertFalse(found)
        self.assertEqual(len(issues),1)


if __name__=="__main__":
    unittest.main()
