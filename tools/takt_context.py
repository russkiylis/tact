"""Слова, отдельные пары и группы в «Такте». Исходный текст в сводку не попадает."""
from collections import Counter, defaultdict
from functools import lru_cache
import json

import takt_trace


@lru_cache(maxsize=2)
def vocabulary(path):
    banks = json.loads(path.read_text(encoding="utf-8"))
    return {(lang, extended): set((words + (" " + banks["extended"][lang] if extended else "")).split())
            for lang, words in banks["home"].items() for extended in (False, True)}


def category(c, text, words):
    if c["style"] == "words":
        return "words"
    if len(text) == 2:
        return "pairs"
    if len(text) < 3:
        return None
    return "words" if text in words else "groups"


def bucket():
    return dict(groups=0, first=0, bad=0, errors=0, ms=[], pairs=defaultdict(lambda: dict(first=0, bad=0, ms=[])),
                lengths=defaultdict(lambda: dict(groups=0, first=0, bad=0, ms=[])))


def summarize(rows, quantile, lexicon, detail=False):
    modes = {mode: defaultdict(bucket) for mode in ("all", "ordinary", "selected")}
    reasons = Counter()
    covered = 0
    for r in rows:
        c, trace = r["config"], r.get("trace")
        if not trace or not trace["groups"] or c["style"] in ("free", "exact") or c["subset"] in takt_trace.READING:
            continue
        words = vocabulary(lexicon)[c["lang"], c["subset"] in takt_trace.ROW_IDS]
        covered += 1
        groups = {g["pos"]: (g, category(c, g["text"], words)) for g in trace["groups"]}
        reasons.update(g["why"] for g in trace["groups"] if g["focus"])
        prev = None
        for pos in takt_trace.positions(trace):
            g, kind = groups.get(pos["group"], (None, None))
            e = pos["first"]
            if not kind or e["pos"] >= g["pos"] + len(g["text"]):
                prev = None
                continue
            for scope in ("all", "selected" if g["focus"] else "ordinary"):
                v = modes[scope][kind]
                length = v["lengths"][len(g["text"])]
                for dest in (v, length):
                    dest["groups"] += int(e["pos"] == g["pos"])
                    dest["first"] += 1
                    dest["bad"] += int(bool(pos["errors"]))
                v["errors"] += pos["errors"]
                if prev and prev["group"] == pos["group"] and prev["last"]["seg"] == e["seg"]:
                    pair = v["pairs"][prev["first"]["want"] + e["want"]]
                    pair["first"] += 1
                    pair["bad"] += int(bool(pos["errors"]))
                    if not pos["errors"] and not prev["errors"] and e["dt"] is not None and e["dt"] <= 3000:
                        v["ms"].append(e["dt"])
                        length["ms"].append(e["dt"])
                        pair["ms"].append(e["dt"])
            prev = pos
    if not covered:
        return None

    def stats(v):
        return dict(first=v["first"], bad=v["bad"], n=len(v["ms"]), median=quantile(v["ms"]),
                    p90=quantile(v["ms"], .9))

    result = dict(covered=covered, reasons=dict(reasons))
    for mode, values in modes.items():
        result[mode] = {}
        for key, v in values.items():
            item = dict(stats(v), groups=v["groups"], errors=v["errors"])
            if detail:
                item["pairs"] = {p: stats(x) for p, x in sorted(v["pairs"].items())}
                item["lengths"] = {str(n): dict(stats(x), groups=x["groups"]) for n, x in sorted(v["lengths"].items())}
            result[mode][key] = item
    return result
