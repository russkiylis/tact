"""Проверки хранения в изолированном каталоге, без запуска браузера."""
import copy
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import launcher


def event(number=0):
    return dict(format="takt-v1", version=1, sessionId=f"{number:032x}", stop="manual",
                config=dict(lang="en", subset="home", style="mix", groups=[]),
                limitSec=0, hintsUsed=False, startedAt="2026-12-28T12:00:00.000Z",
                endedAt="2026-12-28T12:00:05.000Z", activeMs=5000, wallMs=5000,
                pausedMs=0, technique="unknown", swaps="unknown", looked="unknown",
                stats=dict(presses=1), trace=dict(version=1, keys=[{"key": "f"}], actions=[], pauses=[], groups=[]))


class SaveTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name).resolve()
        self.data = self.root / "Такт"
        paths = patch.multiple(launcher, DATA=self.data, SETTINGS=self.data / ".takt-settings")
        paths.start()
        self.addCleanup(paths.stop)

    def test_draft_and_result_never_duplicate(self):
        one = event()
        draft = dict(one, stop="recovered")
        launcher.checkpoint(draft)
        launcher.checkpoint(dict(draft, wallMs=300))
        self.assertEqual(launcher.state()["drafts"], [draft])
        self.assertEqual(launcher.history(), [])
        launcher.store(one)
        launcher.checkpoint(draft)
        self.assertEqual(launcher.history(), [one])
        self.assertEqual(launcher.state()["drafts"], [])
        self.assertEqual(list(self.data.glob("*.part")), [])

    def test_draft_is_not_downgraded(self):
        one = event()
        draft = copy.deepcopy(one)
        draft["stop"] = "recovered"
        draft["stats"]["presses"] = 2
        draft["trace"]["keys"].append({"key":"d"})
        launcher.checkpoint(draft)
        with self.assertRaises(ValueError):
            launcher.store(one)
        self.assertEqual(launcher.state()["drafts"], [draft])

    def test_only_notes_can_change(self):
        row = event()
        launcher.store(row)
        more = dict(row, technique="new", updatedAt="2026-12-28T12:02:02.000Z")
        launcher.store(more)
        other = copy.deepcopy(more)
        other["trace"]["keys"][0]["key"] = "x"
        for invalid in [other, row, dict(more, activeMs=0), {k:v for k,v in more.items() if k != "trace"}]:
            with self.assertRaises(ValueError):
                launcher.store(invalid)
        self.assertEqual(launcher.history(), [more])

    def test_default_notes_and_independent_edits(self):
        row = dict(event(), technique="new", swaps="no", looked="no", assumed=["technique", "swaps", "looked"])
        launcher.store(row)
        changed = dict(row, swaps="yes", assumed=["technique", "looked"], updatedAt="2026-12-28T12:01:00.000Z")
        launcher.store(changed)
        self.assertEqual(launcher.history(), [changed])
        for invalid in (["swaps"], ["technique", "technique"], ["stats"], [None], False):
            with self.assertRaises(ValueError):
                launcher.store(dict(changed, assumed=invalid))
        confirmed = dict(changed, updatedAt="2026-12-28T12:02:00.000Z")
        del confirmed["assumed"]
        launcher.store(confirmed)
        self.assertEqual(launcher.history(), [confirmed])

    def test_mirror_notes_do_not_replace_or_duplicate_trace(self):
        row = event()
        row["stats"]["presses"] = 3
        row["trace"]["keys"] = [dict(pos=0, want="s", key="s"), dict(pos=1, want="k", key="l"),
                                dict(pos=1, want="k", key="k")]
        launcher.store(row)
        marked = dict(row, mirrorNotes={"1": "paired"}, updatedAt="2026-12-28T12:01:00.000Z")
        launcher.store(marked)
        self.assertEqual(launcher.history(), [marked])
        for invalid in ({"1": "invalid"}, {"0": "other"}, {"2": "drift"}, [], {"01": "paired"}):
            with self.assertRaises(ValueError):
                launcher.store(dict(marked, mirrorNotes=invalid))
        clear = dict(row, updatedAt="2026-12-28T12:02:00.000Z")
        launcher.store(clear)
        self.assertEqual(launcher.history(), [clear])
        self.assertFalse(launcher.valid(dict(clear, config={"style": "free"}, mirrorNotes={"1": "drift"})))

    def test_settings_batches_and_old_rows(self):
        pref = {"trace": False, "lang":"ru", "subset":"low2", "groups":[], "hints":False}
        launcher.settings(pref)
        with self.assertRaises(ValueError):
            launcher.settings({"unrelated": "no"})
        for i in range(27):
            row = event(i)
            if i % 2:
                del row["trace"]
            launcher.store(row)
        self.assertEqual(launcher.state()["settings"], pref)
        ids = launcher.state()["ids"]
        self.assertEqual(len(ids), 27)
        batches = [row for start in range(0, len(ids), 12) for row in launcher.history(ids[start:start+12])]
        self.assertEqual([r["sessionId"] for r in batches], ids)
        (self.data / (ids[4]+".json")).write_text("{")
        self.assertEqual(len(launcher.history(ids)), 26)
        self.assertEqual(launcher.state()["ids"], ids)

    def test_link_is_never_replaced_or_followed(self):
        self.data.mkdir()
        destination = self.root / "other"
        destination.write_text("outside")
        row = event()
        paths = (self.data / (row["sessionId"] + ".json"), launcher.SETTINGS)
        for p in paths:
            p.symlink_to(destination)
        with self.assertRaises(ValueError):
            launcher.store(row)
        with self.assertRaises(ValueError):
            launcher.settings({"trace":True})
        self.assertEqual(launcher.history(), [])
        self.assertEqual(destination.read_text(), "outside")
        self.assertIsNone(launcher.state()["settings"])

    def test_bad_number_does_not_break_other_sessions(self):
        one = event()
        launcher.store(one)
        for i, value in enumerate(("NaN", "Infinity", "-Infinity", "1e400"), 1):
            row = event(i)
            (self.data / (row["sessionId"] + ".json")).write_text(
                launcher.json.dumps(row).replace('"activeMs": 5000', '"activeMs": ' + value))
        self.assertEqual(launcher.history(launcher.state()["ids"]), [one])
        self.assertEqual(len(launcher.state()["ids"]), 5)

    def test_bad_trace(self):
        row = event()
        row["trace"]["keys"] = []
        with self.assertRaises(ValueError):
            launcher.store(row)
        self.assertFalse(self.data.exists())


if __name__ == "__main__":
    unittest.main()
