"""Анализ локальных JSON «Такта». Один JSON на строку. Файлы с результатами только читаются."""

import argparse
from collections import Counter
from datetime import datetime
import json
from math import isfinite
from pathlib import Path
import re
from statistics import median
import sys
from zoneinfo import ZoneInfo

import takt_trace
import takt_context

ZONE = ZoneInfo("Europe/Moscow")
ROOT = Path(__file__).resolve().parents[1]
LEXICON = ROOT / "src" / "lexicon.json"
ROWS = {"en": "asdfghjkl;", "ru": "фывапролдж"}
SETS = {"home": "Домашний ряд", "base": "Опорные клавиши", "eight": "Восемь клавиш",
        "center": "Центр ряда", "edges": "Края ряда", "left": "Левая рука",
        "right": "Правая рука", "switch": "Смена рук", "custom": "Свои сочетания"}
SETS.update(takt_trace.TITLE)
STYLES = {"probe": "Срез", "mix": "Микс", "pairs": "Пары", "words": "Слова", "groups": "Группы",
          "free": "Свободный набор", "exact": "Своя серия"}
POSITIONS = {"home": "0123456789", "base": "2367", "eight": "01236789", "center": "3456",
             "edges": "012789", "left": "01234", "right": "56789", "switch": "0123456789"}
FAILURES = (OSError, ValueError, KeyError, TypeError, OverflowError, RecursionError)


def stamp(value):
    if not isinstance(value, str):
        raise ValueError
    date = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if date.tzinfo is None:
        raise ValueError
    return date.astimezone(ZONE)


def number(n, negative=False):
    if type(n) not in (int, float) or not isfinite(n) or not negative and n < 0:
        raise ValueError
    return n


def count(n):
    if type(n) is not int or not 0 <= n < 2**53:
        raise ValueError
    return n


def check_adaptive(c, s):
    if "adapt" not in c:
        return
    a = c["adapt"]
    if (c["style"] not in ("mix", "words", "groups") or not isinstance(a, dict)
            or count(a["version"]) != 1 or count(a["groups"]) > s["first"]
            or count(a["focused"]) > a["groups"] // 4 or not isinstance(a["picks"], dict)
            or not isinstance(a["added"], dict) or a["added"] and not a["focused"]):
        raise ValueError
    reading = c["subset"] in takt_trace.READING
    letters = (takt_trace.alphabet(c) if c["subset"] in takt_trace.TITLE else
               "".join(ROWS[c["lang"]][int(i)] for i in POSITIONS[c["subset"]]))
    for label, n in a["picks"].items():
        body = label.strip(" ")
        if (not count(n) or not body.strip() or len(label) > 5 or set(body) - set(letters)
                or not reading and (label != body and len(label) != 2 or " " in body)
                or c["subset"] == "switch" and any((x in letters[:5]) == (y in letters[:5])
                                                    for x, y in zip(body, body[1:]))):
            raise ValueError
    if sum(a["picks"].values()) != a["focused"]:
        raise ValueError
    for p, part in a["added"].items():
        v = s["pairs"][p]
        if not isinstance(part, dict) or not isinstance(part["ms"], list):
            raise ValueError
        for t in part["ms"]:
            number(t)
        first, bad = count(part["first"]), count(part["bad"])
        if (not first or first > v["first"] or bad > v["bad"] or len(part["ms"]) > first - bad
                or len(v["ms"]) - len(part["ms"]) > v["first"] - first - (v["bad"] - bad)
                or Counter(part["ms"]) - Counter(v["ms"])):
            raise ValueError


def valid_assumptions(row):
    """Отсутствие поля сохраняет совместимость со старыми записями."""
    defaults = {"technique": "new", "swaps": "no", "looked": "no"}
    fields = row.get("assumed", [])
    return (isinstance(fields, list) and len(fields) <= len(defaults)
            and all(isinstance(k, str) and k in defaults and row.get(k) == defaults[k] for k in fields)
            and len(fields) == len(set(fields)))


def validate(r):
    if (not isinstance(r, dict) or r["format"] != "takt-v1" or r["version"] != 1
            or not re.fullmatch("[a-f0-9-]{16,48}", r["sessionId"])
            or r["technique"] not in ("unknown", "new", "habit", "mixed") or not valid_assumptions(r)
            or r["looked"] not in ("yes", "no", "unknown") or r["swaps"] not in ("yes", "no", "unknown")
            or type(r["hintsUsed"]) is not bool or r["stop"] not in ("manual", "timer", "recovered")):
        raise ValueError
    stamp(r["startedAt"])
    stamp(r.get("updatedAt", r["endedAt"]))
    stamp(r["endedAt"])
    ms, limit = number(r["activeMs"]), count(r["limitSec"])
    if (abs(number(r["wallMs"]) - number(r["pausedMs"]) - ms) > .25
            or limit not in (0, 30, 60, 180, 300) or limit and ms > limit * 1000 + .1
            or r["stop"] == "timer" and (not limit or ms != limit * 1000)):
        raise ValueError
    c, s = r["config"], r["stats"]
    alphabet = takt_trace.alphabet(c)
    if (c["subset"] not in SETS or c["style"] not in STYLES or not isinstance(c["groups"], list)
            or (c["subset"] == "custom") != bool(c["groups"]) or len(c["groups"]) > 60
            or (c["style"] == "exact") != bool(c["groups"])
            or any(not isinstance(g, str) or not 1 <= len(g) <= 14 or set(g) - set(alphabet) for g in c["groups"])):
        raise ValueError
    if not isinstance(s, dict):
        raise ValueError
    for f in ("presses", "correct", "bad", "first", "breaks"):
        count(s[f])
    if not s["presses"] or not s["first"] or s["correct"] > s["first"] or s["bad"] > s["first"]:
        raise ValueError
    for group, length in (("keys", 1), ("pairs", 2), ("triples", 3)):
        if not isinstance(s[group], dict):
            raise ValueError
        for label in s[group]:
            if len(label) != length or set(label) - set(alphabet + " ") or set(label) - s["keys"].keys():
                raise ValueError
    totals = Counter()
    for v in s["keys"].values():
        if (not isinstance(v, dict) or not isinstance(v["wrong"], dict)
                or any(a not in takt_trace.CHARS for a in v["wrong"])
                or sum(count(n) for n in v["wrong"].values()) != count(v["errors"])):
            raise ValueError
        for k in ("presses", "correct", "bad", "first"):
            totals[k] += count(v[k])
        if (v["correct"] + v["errors"] != v["presses"] or v["bad"] > min(v["errors"], v["first"])
                or v["first"] > v["presses"] or v["correct"] > v["first"]):
            raise ValueError
        for name in ("hold", "recover", "retry"):
            samples(v[name], ms)
    if any(v != s[k] for k, v in totals.items()):
        raise ValueError
    for v in s["pairs"].values():
        for k in ("ms", "miss", "after", "slow", "gap"):
            samples(v[k], ms, k == "gap")
        if (count(v["first"]) != sum(len(v[k]) for k in ("ms", "miss", "after", "slow"))
                or count(v["bad"]) != len(v["miss"]) or len(v["gap"]) > len(v["ms"])
                or any(t > 3000 for t in v["ms"]) or any(t <= 3000 for t in v["slow"])):
            raise ValueError
    for times in s["triples"].values():
        samples(times, ms)
    bins = s["rhythm"]
    if not isinstance(bins, list) or any(b is not None and (not isinstance(b, list) or len(b) != 2) for b in bins):
        raise ValueError
    good, bad = (sum(count(b[i]) for b in bins if b is not None) for i in (0, 1))
    if (good, good + bad) != (s["correct"], s["presses"]):
        raise ValueError
    check_adaptive(c, s)
    takt_trace.validate(r, number, count)


def samples(values, ms, signed=False):
    if not isinstance(values, list) or any(abs(number(t, signed)) > ms + .5 for t in values):
        raise ValueError


def quantile(values, p=.5):
    if not values:
        return None
    x = sorted(values)
    idx = (len(x) - 1) * p
    i = int(idx)
    return round(x[i] + (idx-i) * (x[min(i+1, len(x)-1)] - x[i]), 1)


def overview(r):
    validate(r)
    s, c, ms = r["stats"], r["config"], r["activeMs"]
    times = [v for pair in s["pairs"].values() for v in pair["ms"]]
    return dict(date=stamp(r["startedAt"]).date().isoformat(), type="takt", lang=c["lang"].upper(),
                lesson=None, label=(takt_trace.title(c) if c["subset"] in takt_trace.TITLE else SETS[c["subset"]]),
                kind="takt", adaptive="adapt" in c,
                variant=STYLES[c["style"]] + (" · авто" if "adapt" in c else ""),
                seconds=ms/1000, cpm=round(60000*s["correct"]/ms, 1) if ms >= 5000 else None,
                wpm=round(12000*s["correct"]/ms, 1) if ms >= 5000 else None,
                accuracy=None if c["style"] == "free" else round(s["correct"]*100/s["presses"], 2),
                median=quantile(times), p90=quantile(times, .9),
                complete=r["stop"] == "timer" or not r["limitSec"] and r["stop"] == "manual")


def collect(root):
    unique, issues, conflicts = {}, [], set()
    for path in sorted(root.rglob("*.json")):
        if path.is_symlink() or not path.is_file():
            continue
        try:
            if path.stat().st_size > 64 * 1024**2:
                raise ValueError
            doc = json.loads(path.read_text(encoding="utf-8-sig"))
            if not isinstance(doc, dict) or doc.get("format") not in ("takt-v1", "takt-pack-v1"):
                continue
            rows = [doc] if doc["format"] == "takt-v1" else doc["sessions"]
            if not isinstance(rows, list) or not rows:
                raise ValueError
            for r in rows:
                try:
                    validate(r)
                except FAILURES:
                    issues.append(str(path))
                    continue
                key = r["sessionId"]
                if key in unique:
                    old = unique[key][0]
                    if any(old.get(k) != r.get(k) for k in ("startedAt", "config", "stats", "activeMs", "limitSec", "hintsUsed", "trace")):
                        conflicts.add(key)
                        continue
                    earlier, later = (stamp(x.get("updatedAt", x["endedAt"])) for x in (old, r))
                    if earlier == later and any(old.get(k) != r.get(k) for k in ("technique", "swaps", "looked", "mirrorNotes", "assumed")):
                        conflicts.add(key)
                    if earlier >= later:
                        continue
                unique[key] = (r, path)
        except FAILURES:
            issues.append(str(path))
    for key in conflicts:
        del unique[key]
        issues.append("Две разные версии " + key)
    return list(sorted(unique.values(), key=lambda v: stamp(v[0]["startedAt"]))), issues


def analyze(r, detail=False):
    c, s = r["config"], r["stats"]
    result = overview(r)
    result["chronology"] = takt_trace.summary(r, quantile, detail)
    result["material"] = takt_context.summarize([r], quantile, LEXICON, detail)
    result.update({k: r[k] for k in ("sessionId", "limitSec", "stop", "pausedMs", "technique", "swaps", "looked", "hintsUsed")})
    result["assumed"] = r.get("assumed", [])
    result.update(startMSK=stamp(r["startedAt"]).isoformat(), revision=stamp(r.get("updatedAt", r["endedAt"])).isoformat(),
                  presses=s["presses"], correct=s["correct"], first=s["first"],
                  missedFirst=None if c["style"] == "free" else s["bad"], breaks=s["breaks"])
    if "adapt" in c:
        a = c["adapt"]
        result["adaptation"] = {k: a[k] for k in ("groups", "focused", "picks")}
        split = result["adaptation"]["pairs"] = {}
        for p, extra in a["added"].items():
            v = s["pairs"][p]
            normal = list((Counter(v["ms"]) - Counter(extra["ms"])).elements())
            if detail or (min(len(extra["ms"]), len(normal)) >= 5 and " " not in p):
                split[p] = dict(ordinary=dict(first=v["first"] - extra["first"], bad=v["bad"] - extra["bad"],
                                              clean=len(normal), median=quantile(normal)),
                                selected=dict(first=extra["first"], bad=extra["bad"],
                                              clean=len(extra["ms"]), median=quantile(extra["ms"])))
    base = [t for p, pair in s["pairs"].items() if p.strip() == p for t in pair["ms"]]
    typical = median(base) if base else None
    result["letterMedianMs"] = quantile(base)
    pairs = {}
    for p, v in s["pairs"].items():
        t = v["ms"]
        slow = bool(typical and len(t) >= 5 and median(t) > typical * 1.2)
        errors = v["first"] >= 5 and v["bad"] >= 2
        if detail or (p.strip() == p and (slow or errors)):
            pairs[p] = dict(n=len(t), median=quantile(t), p90=quantile(t, .9), gap=quantile(v["gap"]),
                            stalls=len(v["slow"]), first=v["first"], missed=None if c["style"] == "free" else v["bad"])
    result["pairs" if detail else "checkPairs"] = pairs
    result["keys"] = {}
    for k, v in s["keys"].items():
        entries = [t for p, e in s["pairs"].items() if p[1] == k for t in e["ms"]]
        result["keys"][k] = dict(first=v["first"], bad=None if c["style"] == "free" else v["bad"],
                                 mistakes=None if c["style"] == "free" else v["wrong"], clean=len(entries),
                                 median=quantile(entries), p90=quantile(entries,.9),
                                 hold=quantile(v["hold"]), recovery=quantile(v["recover"]))
    result["triples"] = {p: [len(a), quantile(a), quantile(a,.9)] for p,a in s["triples"].items()
                         if detail or len(a)>=5}
    return result



def series_summary(rows, detail=False):
    """Для сопоставимых условий. Объединяем измерения, не усредняем процентили."""
    from collections import defaultdict

    group = defaultdict(list)
    for r in rows:
        c = r["config"]
        key = (c["lang"], c["subset"], c["style"], tuple(c["groups"]), "adapt" in c,
               r["limitSec"], r["hintsUsed"], r["technique"], r["stop"] == "recovered")
        group[key].append(r)
    for key, part in group.items():
        lang, subset, style, groups, adaptive, seconds, hints, technique, recovered = key
        free = style == "free"
        result = dict(lang=lang, subset=subset, style=style, groups=groups, adaptive=adaptive,
                      limitSec=seconds, hintsUsed=hints, technique=technique, recovered=recovered,
                      ids=[r["sessionId"] for r in part], days=sorted({stamp(r["startedAt"]).date().isoformat() for r in part}))
        stats = [r["stats"] for r in part]
        total = {name: sum(s[name] for s in stats) for name in ("presses", "correct", "first", "bad")}
        result.update(total, activeMs=round(sum(r["activeMs"] for r in part), 1),
                      accuracy=None if free else round(100 * total["correct"] / total["presses"], 2),
                      accuracyFirst=None if free else round(100 * (1 - total["bad"] / total["first"]), 2))
        samples = [ms for s in stats for p, v in s["pairs"].items() if p.strip() == p for ms in v["ms"]]
        result["letterMedianMs"] = quantile(samples)
        clean = [ms for s in stats for v in s["pairs"].values() for ms in v["ms"]]
        gaps = [ms for s in stats for v in s["pairs"].values() for ms in v["gap"]]
        holds = [ms for s in stats for v in s["keys"].values() for ms in v["hold"]]
        fixes = [ms for s in stats for v in s["keys"].values() for ms in v["recover"]]
        speed_rows = [r for r in part if r["activeMs"] >= 5000]
        speed_time = sum(r["activeMs"] for r in speed_rows)
        result.update(n=len(clean), median=quantile(clean), p90=quantile(clean, .9),
                      intervalsWithRelease=len(gaps), overlaps=sum(t < 0 for t in gaps),
                      gapMedian=quantile(gaps), holdMedian=quantile(holds),
                      recoveryMedian=None if free else quantile(fixes), recoveredPositions=None if free else len(fixes),
                      wpm=round(12000 * sum(r["stats"]["correct"] for r in speed_rows) / speed_time, 1)
                      if speed_time else None,
                      pausedMs=round(sum(r["pausedMs"] for r in part), 1),
                      stalls=sum(len(v["slow"]) for s in stats for v in s["pairs"].values()))
        triples = defaultdict(list)
        for s in stats:
            for name, ms in s["triples"].items():
                triples[name].extend(ms)
        result["triples"] = {k: dict(n=len(v), median=quantile(v), p90=quantile(v, .9))
                             for k, v in sorted(triples.items()) if detail or len(v) >= 5}
        result["keys"] = {}
        for k in sorted({k for s in stats for k in s["keys"]}):
            hits = [s["keys"][k] for s in stats if k in s["keys"]]
            times = [ms for s in stats for p, v in s["pairs"].items() if p[1] == k for ms in v["ms"]]
            subs = Counter()
            for v in hits:
                subs.update(v["wrong"])
            result["keys"][k] = dict(first=sum(v["first"] for v in hits),
                                     bad=None if free else sum(v["bad"] for v in hits),
                                     wrong=None if free else dict(subs), n=len(times), median=quantile(times),
                                     p90=quantile(times, .9), hold=quantile([m for v in hits for m in v["hold"]]),
                                     recovery=quantile([m for v in hits for m in v["recover"]]))
        if adaptive:
            picks = Counter()
            adapt = [r["config"]["adapt"] for r in part]
            for a in adapt:
                picks.update(a["picks"])
            result["adaptation"] = dict(groups=sum(a["groups"] for a in adapt),
                                        focused=sum(a["focused"] for a in adapt), picks=dict(picks))
        result["pairs"] = {}

        def combine(items):
            ms = [t for v in items for t in v["ms"]]
            return dict(first=sum(v["first"] for v in items), bad=None if free else sum(v["bad"] for v in items),
                        n=len(ms), median=quantile(ms), p90=quantile(ms, .9))

        for p in sorted({p for s in stats for p in s["pairs"]}):
            hits = [s["pairs"][p] for s in stats if p in s["pairs"]]
            pooled = combine(hits)
            if not detail and pooled["first"] < 5:
                continue
            edge_gaps = [t for v in hits for t in v["gap"]]
            pooled.update(gap=quantile(edge_gaps), intervalsWithRelease=len(edge_gaps),
                          overlaps=sum(t < 0 for t in edge_gaps))
            pooled["stalls"] = sum(len(v["slow"]) for v in hits)
            if adaptive:
                ordinary, selected = [], []
                for r in part:
                    if p not in r["stats"]["pairs"]:
                        continue
                    v = r["stats"]["pairs"][p]
                    a = r["config"]["adapt"]["added"].get(p, dict(first=0, bad=0, ms=[]))
                    selected.append(a)
                    ordinary.append(dict(first=v["first"] - a["first"], bad=v["bad"] - a["bad"],
                                         ms=list((Counter(v["ms"]) - Counter(a["ms"])).elements())))
                pooled.update(ordinary=combine(ordinary), selected=combine(selected))
            result["pairs"][p] = pooled
        traced = [takt_trace.summary(r, quantile, include_mirrors=False) for r in part if "trace" in r]
        result["assumedBySession"] = {r["sessionId"]: r["assumed"] for r in part if r.get("assumed")}
        result["traced"] = len(traced)
        result["material"] = takt_context.summarize(part, quantile, LEXICON, detail)
        result["mirrors"] = takt_trace.mirror_series(part, detail) if traced and not free else None
        if traced and not free:
            result["bursts"] = sum(len(x["bursts"]) for x in traced)
            result["retryErrors"] = sum(x["retryErrors"] for x in traced)
            result["repeatedPositions"] = sum(x["repeatedPositions"] for x in traced)
            for name in ("afterClean", "afterCorrection"):
                result[name] = {k: sum(t[name][k] for t in traced) for k in ("n", "bad")}
        if free:
            result["bad"] = None
        yield result


def study_reports(records, included, args):
    """Node нужен только по явному запросу детального движка из браузера."""
    import subprocess
    if not included:
        return 0
    payload = {"history": [r for r, _ in records if r.get("trace") and r["config"]["style"] != "free"
                            and r["stop"] != "recovered"],
               "ids": [r["sessionId"] for r in included], "series": args.series, "details": args.details,
               "mode": args.flow}
    try:
        result = subprocess.run(["node", str(Path(__file__).resolve().with_name("study.cjs"))],
                                input=json.dumps(payload, ensure_ascii=False, allow_nan=False).encode("utf8"),
                                check=False)
    except FileNotFoundError:
        print("Для --study нужен Node.js. Обычная сводка работает без него.", file=sys.stderr)
        return 2
    return result.returncode


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", nargs="?", type=Path, default=ROOT / "Такт", help="папка с измерениями")
    parser.add_argument("--details", action="store_true", help="пары, тройки, хронология ошибок, зеркальные замены и сочетания до пяти знаков")
    parser.add_argument("--series", action="store_true", help="сгруппировать измерения в сопоставимых условиях")
    parser.add_argument("--study", action="store_true", help="навык и эффект для завершённых подходов с образцом и хронологией (Node.js)")
    parser.add_argument("--flow", choices=("plain", "selected", "all"), default="plain",
                        help="для --study использовать обычные, подобранные или все позиции")
    args = parser.parse_args()
    if args.flow != "plain" and not args.study:
        parser.error("--flow используется вместе с --study")
    root = args.folder
    if not root.is_dir():
        parser.error("Укажи папку с JSON или сохрани первый подход через launcher.py")
    records, issues = collect(root)
    included = []
    for r, path in records:
        if args.series or args.study:
            included.append(r)
        else:
            print(json.dumps(dict(source=str(path.relative_to(root)), **analyze(r, args.details)),ensure_ascii=False))
    if args.study:
        code = study_reports(records, included, args)
        if code:
            return code
    elif args.series:
        for group in series_summary(included, args.details):
            print(json.dumps(group, ensure_ascii=False))
    print(f"Такт · подходов {len(records)}, для сверки {len(issues)}.", file=sys.stderr)
    for item in issues:
        print(repr(item), file=sys.stderr)
    return 2 if issues else 0


if __name__ == "__main__":
    sys.exit(main())
