"""Расширение trace v1. Все измерения относятся к странице тренировки."""
from collections import Counter, defaultdict
from statistics import median
import string

import takt_mirror

CHARS = set(string.ascii_letters + string.digits + string.punctuation + " \n" +
            "йцукенгшщзхъфывапролджэячсмитьбюёЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮЁ№")
ROWS = {"en": "asdfghjkl;", "ru": "фывапролдж"}
EXTEND = {"en": "rueiwoqyptvmc,x.z/bn"}
# Введённые ряды на RU следуют физическим клавишам US.
EXTEND["ru"] = EXTEND["en"].translate(str.maketrans("qwertyuiopzxcvbnm,./", "йцукенгшщзячсмитьбю."))
TITLE = {"top1": "Вверх · R U", "top2": "Вверх · E I", "top3": "Вверх · W O",
         "top4": "Вверх · Q Y", "top5": "Вверх · P T", "low1": "Вниз · V M",
         "low2": "Вниз · C ,", "low3": "Вниз · X .", "low4": "Вниз · Z /", "low5": "Вниз · B N",
         "words3": "Три ряда", "patterns": "Сложные слова", "shift": "Заглавные",
         "numbers": "Числа", "signs": "Пунктуация", "prose": "Связный текст",
         "dense": "Плотный текст", "terminal": "Терминал", "sql": "SQL", "cpp": "C++14",
         "qml": "Qt и QML", "extreme": "Код на пределе"}
ROW_IDS = list(TITLE)[:10]
READING = set(TITLE) - set(ROW_IDS)
CODE = {"terminal", "sql", "cpp", "qml", "extreme"}
ACTIONS = {"shift", "caps", "erase", "repeat", "layout", "hintOn", "hintOff", "outside", "tab"}
REASONS = {"обычная", "выбор", "повтор", "замена", "ошибки", "задержка", "вручную", "проверка", "зеркало", "охват", "контекст"}
LAYERS = {"shared", "stage", "live", "manual", "coverage"}


def title(config):
    key, lang = config["subset"], config["lang"]
    if key in ROW_IDS and lang == "ru":
        i = ROW_IDS.index(key) * 2
        return TITLE[key].split(" · ")[0] + " · " + " ".join(EXTEND[lang][i:i + 2].upper())
    return TITLE[key]


def alphabet(c):
    lang, key = c["lang"], c["subset"]
    base = ROWS[lang]
    if key in ROW_IDS:
        return base + EXTEND[lang][:(ROW_IDS.index(key) + 1) * 2]
    if key in READING:
        if key in CODE and lang != "en" or c["style"] not in ("mix", "probe"):
            raise ValueError("Неверный формат текста")
        return "".join(k for k in CHARS if (k.isascii() or lang == "ru") and
                       (lang != "ru" or k not in string.ascii_letters))
    return base


def validate(row, number, count):
    if "trace" not in row:
        if "mirrorNotes" in row:
            raise ValueError("Нет хронологии для проверки отметки")
        return
    x, s = row["trace"], row["stats"]
    if (not isinstance(x, dict) or count(x["version"]) != 1
            or any(not isinstance(x[k], list) for k in ("keys", "pauses", "actions", "groups"))
            or len(x["keys"]) != s["presses"] or len(x["pauses"]) != s["breaks"]):
        raise ValueError("Не сходятся размер хронологии и счётчики")
    pauses = x["pauses"]

    def stamp(e):
        if (not isinstance(e, dict) or count(e["pos"]) > s["correct"] or count(e["seg"]) > s["breaks"]
                or number(e["t"]) > row["activeMs"] + .21 or number(e["wall"]) > row["wallMs"] + .21
                or e["wall"] < e["t"] - .21):
            raise ValueError("Неверная позиция или время")

    def timed(e):
        stamp(e)
        index = e["seg"]
        start = pauses[index - 1] if index else None
        end = pauses[index] if index < len(pauses) else None
        if (not isinstance(e["code"], str) or not 1 <= len(e["code"]) <= 40
                or start and (start["resume"] is None or e["wall"] + .21 < start["resume"])
                or end and e["wall"] > end["wall"] + .21
                or abs(e["wall"] - e["t"] - (start["resume"] - start["t"] if start else 0)) > .31
                or e["up"] is not None and not e["t"] <= number(e["up"]) <=
                   (end["t"] if end else row["activeMs"]) + .21):
            raise ValueError("Событие вышло за участок")

    for i, p in enumerate(pauses):
        stamp(p)
        if (p["seg"] != i or not isinstance(p["reason"], str) or len(p["reason"]) > 200
                or p["resume"] is None and i + 1 < len(pauses)
                or p["resume"] is not None and not p["wall"] <= number(p["resume"]) <= row["wallMs"] + .21
                or i and pauses[i - 1]["resume"] > p["wall"] + .21):
            raise ValueError("Неверная пауза")
    for a in x["actions"]:
        timed(a)
        if "preMs" in a and (a["kind"] != "shift" or a["seg"] or a["pos"] or a["t"] or a["wall"]
                             or number(a["preMs"]) < 0):
            raise ValueError("Опережение допускается только для начального Shift")
        if (a["kind"] not in ACTIONS or "key" in a and a["key"] not in CHARS
                or "want" in a and a["want"] not in CHARS):
            raise ValueError("Неверное действие")
    pos, index, previous, retry, group = 0, 0, None, False, None
    counts = defaultdict(Counter)
    mistakes = defaultdict(Counter)
    picks = Counter()
    pairs, misses, clean_pairs = Counter(), Counter(), defaultdict(list)
    after_fix = False
    for e in x["keys"]:
        timed(e)
        want, key = e["want"], e["key"]
        if (e["pos"] != pos or want not in s["keys"] or key not in CHARS or type(e["caps"]) is not bool
                or type(e["shift"]) is not bool or "shiftSide" in e and e["shiftSide"] not in ("ShiftLeft", "ShiftRight", "both")
                or previous is None and (e["t"] or e["wall"])
                or previous and (e["wall"] < previous["wall"] - .21 or e["seg"] < previous["seg"]
                                 or retry and want != previous["want"])):
            raise ValueError("Нарушен порядок")
        if previous and e["seg"] == previous["seg"]:
            if abs(number(e["dt"]) - e["t"] + previous["t"]) > .21:
                raise ValueError("Интервал не совпадает")
            if not retry:
                p = previous["want"] + want
                pairs[p] += 1
                if want != key:
                    misses[p] += 1
                elif not after_fix and e["dt"] <= 3000:
                    clean_pairs[p].append(e["dt"])
        elif e["dt"] is not None:
            raise ValueError("Переход через паузу")
        if not retry and index < len(x["groups"]) and x["groups"][index]["pos"] == pos:
            g = x["groups"][index]
            if (not isinstance(g, dict) or count(g["pos"]) != pos or not isinstance(g["text"], str)
                    or not 1 <= len(g["text"]) <= 2048 or set(g["text"]) - CHARS
                    or not isinstance(g["focus"], str) or len(g["focus"]) > 5
                    or g["focus"] not in " " + g["text"] + " " or g["why"] not in REASONS
                    or "layer" in g and (not g["focus"] or not isinstance(g["layer"], str) or g["layer"] not in LAYERS)
                    or group and pos < group["pos"] + len(group["text"])):
                raise ValueError("Неверная группа")
            group = g
            index += 1
            if g["focus"]:
                picks[g["focus"]] += 1
        if group and pos < group["pos"] + len(group["text"]) and group["text"][pos - group["pos"]] != want:
            raise ValueError("Цель не совпадает с заданием")
        after_fix = retry
        c = counts[want]
        c["presses"] += 1
        c["first"] += int(not retry)
        if want != key:
            if row["config"]["style"] == "free":
                raise ValueError
            mistakes[want][key] += 1
            c["bad"] += int(not retry)
            retry = True
        else:
            c["correct"] += 1
            pos += 1
            retry = False
        previous = e
    a = row["config"].get("adapt")
    if (index != len(x["groups"]) or pos != s["correct"] or picks != (a["picks"] if a else {})
            or a and a["groups"] != index or set(pairs) != set(s["pairs"])
            or any(pairs[p] != v["first"] or misses[p] != v["bad"] or clean_pairs[p] != v["ms"]
                   for p, v in s["pairs"].items())):
        raise ValueError("Не сошлись группы или пары")
    for key, v in s["keys"].items():
        if (any(counts[key][f] != v[f] for f in ("first", "bad", "presses", "correct"))
                or mistakes[key] != v["wrong"]):
            raise ValueError("Не сошлись замены")
    if "mirrorNotes" in row:
        takt_mirror.validate_notes(row, positions(x))


def positions(trace):
    rows, group_index, current = [], 0, None
    for i, e in enumerate(trace["keys"]):
        if e["pos"] == len(rows):
            if group_index < len(trace["groups"]) and trace["groups"][group_index]["pos"] == len(rows):
                current = trace["groups"][group_index]
                group_index += 1
            rows.append(dict(index=i, first=e, last=e, errors=0, fix=None,
                             focus=current["focus"] if current else "", group=current["pos"] if current else None))
        row = rows[-1]
        row["last"] = e
        if e["key"] != e["want"]:
            row["errors"] += 1
        elif row["errors"] and row["first"]["seg"] == e["seg"]:
            row["fix"] = round(e["t"] - row["first"]["t"], 1)
    return rows


def bursts(rows):
    bad = [p for p in rows if p["errors"]]
    ranges = []
    left = 0
    for j, p in enumerate(bad):
        e = p["first"]
        while left < j and (bad[left]["first"]["seg"] != e["seg"] or e["t"] - bad[left]["first"]["t"] > 5000):
            left += 1
        if j - left < 2:
            continue
        if not ranges or ranges[-1][1] < left:
            ranges.append([left, j])
        else:
            ranges[-1][1] = j
    return [dict(startMs=bad[a]["first"]["t"], endMs=bad[b]["first"]["t"], positions=b - a + 1,
                 attempts=sum(p["errors"] for p in bad[a:b + 1]), firstIndex=bad[a]["index"],
                 lastIndex=bad[b]["index"]) for a, b in ranges]


def mirror_series(rows, detail=False):
    by_time = sorted(rows, key=lambda r: r["startedAt"])
    return takt_mirror.analyze(((r, positions(r["trace"])) for r in by_time if "trace" in r), detail)


def summary(row, quantile, detail=False, include_mirrors=True):
    x = row.get("trace")
    if x is None:
        return None
    rows = positions(x)
    ordered = x["keys"]
    actions = Counter(a["kind"] for a in x["actions"])
    out = dict(version=1, actions=dict(actions), released=sum(e["up"] is not None for e in ordered),
               startedGroups=len(x["groups"]), pauses=len(x["pauses"]))
    assigned = {g["pos"]: g["layer"] for g in x["groups"] if g.get("layer")}
    layers = Counter(assigned.values())
    if layers:
        out["memoryLayers"] = dict(layers)
    basis = x.get("basis")
    if isinstance(basis, dict) and "sharedSessions" in basis:
        out["memoryAtStart"] = {k: basis[k] for k in ("sessions", "days", "sharedSessions", "sharedDays",
                                "checkSessions", "layoutSessions") if type(basis.get(k)) is int and basis[k] >= 0}
    free = row["config"]["style"] == "free"
    cond = [{"n": 0, "bad": 0}, {"n": 0, "bad": 0}]
    misses, fixes = [], []
    chains = defaultdict(lambda: dict(ms=[], first=0, bad=0, steps=defaultdict(list), selected=0))
    for j, p in enumerate(rows):
        e = p["first"]
        prev = rows[j - 1] if j and rows[j - 1]["last"]["seg"] == e["seg"] else None
        if prev and e["dt"] <= 3000:
            bucket = cond[int(bool(prev["errors"]))]
            bucket["n"] += 1
            bucket["bad"] += int(bool(p["errors"]))
        if p["fix"] is not None:
            fixes.append(p["fix"])
        if p["errors"]:
            i = p["index"]
            misses.append(dict(index=i, pos=e["pos"], atMs=e["t"], before=prev["first"]["want"] if prev else None,
                               target=e["want"], actual=[a["key"] for a in ordered[i:i + p["errors"]]],
                               intervalMs=e["dt"], fixedMs=p["fix"], corrected=p["last"]["key"] == e["want"],
                               focus=p["focus"]))
            if group := assigned.get(p["group"]):
                misses[-1]["memoryLayer"] = group
        if detail:
            for size in range(2, min(5, j + 1) + 1):
                span = rows[j - size + 1:j + 1]
                if span[0]["first"]["seg"] != e["seg"]:
                    break
                name = "".join(r["first"]["want"] for r in span)
                v = chains[name]
                v["first"] += 1
                v["bad"] += int(bool(p["errors"]))
                v["selected"] += int(bool(p["focus"]))
                if any(r["errors"] for r in span) or any(r["first"]["dt"] > 3000 for r in span[1:]):
                    continue
                v["ms"].append(e["dt"] if size == 2 else round(e["t"] - span[0]["first"]["t"], 1))
                for i, step in enumerate(span[1:]):
                    v["steps"][i].append(step["first"]["dt"])
    if not free and include_mirrors:
        out["mirrors"] = takt_mirror.analyze([(row, rows)], detail)
        if detail:
            coincident = {}
            for kind in ("ordinary", "selected"):
                scope = out["mirrors"][kind]
                for tag, part in (("previous", scope), ("target", scope["direct"])):
                    for pair in part["pairs"].values():
                        for event in pair.get("events", []):
                            coincident[event["index"]] = (tag, pair["mirror"], event["note"])
            for error in misses:
                if error["index"] in coincident:
                    error["mirrorType"], error["mirrorKey"], error["mirrorNote"] = coincident[error["index"]]
    if not free:
        out.update(retryErrors=sum(max(p["errors"] - 1, 0) for p in rows),
                   repeatedPositions=sum(p["errors"] > 1 for p in rows), bursts=bursts(rows),
                   afterClean=cond[0], afterCorrection=cond[1], recoveryMedian=quantile(fixes))
    if detail:
        if not free:
            out["errors"] = misses
        out["chains"] = {}
        for k, v in chains.items():
            times = v["ms"]
            mid = median(times) if times else None
            out["chains"][k] = dict(n=len(times), first=v["first"], badLast=None if free else v["bad"],
                                    selected=v["selected"], p10=quantile(times, .1), median=quantile(times),
                                    p90=quantile(times, .9),
                                    mad=quantile([abs(t - mid) for t in times]) if times else None,
                                    medianSteps=[quantile(a) for a in v["steps"].values()])
    return out
