"""Расширение trace v1. Все измерения относятся к странице тренировки."""
from collections import Counter, defaultdict
from statistics import median
import string
from math import ceil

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


STRATEGIES = {"ahead", "contrast", "echo", "entry", "reach", "transfer", "trial", "familiar", "varied"}
FEATURES = {"cost", "hold", "overlap", "spread", "repair", "neighbor", "row", "order", "back"}
GOALS = {"auto", "flat", "en", "ru", "terminal", "sql", "cpp", "qml", "work", "custom"}


def validate_study(row, number, count):
    """В старой записи проверки нет. В новой сверяем план с начатыми группами."""
    x = row["trace"]
    assigned = []
    for g in x["groups"]:
        if "decision" in g:
            d = g["decision"]
            if (not g["focus"] or not g.get("layer") or not isinstance(d, dict)
                    or set(d) != {"profile", "state", "features", "method", "weight", "timing"}
                    or not 86 <= count(d["profile"]) <= 114 or count(d["state"]) > 5
                    or not isinstance(d["features"], list) or set(d["features"]) - FEATURES
                    or len(set(d["features"])) != len(d["features"])
                    or d["method"] not in (None, "familiar", "varied")
                    or number(d["weight"]) not in (.88, 1, 1.12) or not 100 <= count(d["timing"]) <= 120):
                raise ValueError("Некорректные коэффициенты выбора")
        if "strategy" not in g:
            continue
        if not g.get("focus") or not g.get("layer") or g["strategy"] not in STRATEGIES:
            raise ValueError("Некорректный способ подбора")
        if g["strategy"] == "trial":
            assigned.append(g)
    if "study" not in x:
        if assigned:
            raise ValueError("Нет плана сравнения")
        return
    s = x["study"]
    required = {"version", "goal", "mix", "experiments", "hints", "technique", "forecasts"}
    if (not isinstance(s, dict) or not required.issubset(s) or set(s) - required - {"weights", "trial"}
            or count(s["version"]) != 1 or s["goal"] not in GOALS or row["config"]["style"] == "free"
            or not isinstance(s["mix"], list) or len(s["mix"]) != 6 or not any(s["mix"])
            or any(count(n) > 10 for n in s["mix"]) or type(s["experiments"]) is not bool
            or type(s["hints"]) is not bool or s["technique"] not in ("new", "habit", "mixed", "unknown")
            or not isinstance(s["forecasts"], list) or len(s["forecasts"]) > ceil(row["activeMs"] / 5000)):
        raise ValueError("Некорректное расширение измерений")
    if "weights" in s and (not isinstance(s["weights"], list) or len(s["weights"]) != 2
                           or any(number(n) not in (.88, 1, 1.12) for n in s["weights"])):
        raise ValueError("Неизвестный вес")
    prev = -1
    pauses = x["pauses"]
    for cut in s["forecasts"]:
        if not isinstance(cut, list) or len(cut) != 6:
            raise ValueError("Некорректная проверка")
        seg, t = count(cut[0]), number(cut[1])
        if (seg > len(pauses) or t <= prev or t > (pauses[seg]["t"] if seg < len(pauses) else row["activeMs"]) + .21
                or t < (pauses[seg - 1]["t"] if seg else 0) + 69999.79
                or any(type(m) is not int or not -1 <= m <= 127 for m in cut[2:])):
            raise ValueError("Проверка вне диапазона")
        elapsed = t - (pauses[seg - 1]["t"] if seg else 0)
        if (abs(elapsed - 5000 * round(elapsed / 5000)) > .21 or max(cut[2:]) < 0
                or any(m >= 0 and elapsed < win - .21 for m, win in zip(cut[2:], (70000, 80000, 90000, 120000)))):
            raise ValueError("Некорректная сетка проверок")
        prev = t
    if "trial" not in s:
        if assigned:
            raise ValueError("Показ без назначения")
        return
    p = s["trial"]
    if (not s["experiments"] or not row["config"].get("adapt") or row["config"]["style"] not in ("mix", "words")
            or not isinstance(p, dict) or set(p) - {"background", "protectDays"} != {"train", "control", "dose", "method", "words", "before", "seen"}
            or count(p["dose"]) not in (1, 2) or p["method"] not in ("familiar", "varied")
            or any(not isinstance(k, str) or not 1 <= len(k) <= 2 or set(k) - CHARS or any(ch.isspace() for ch in k)
                   for k in (p["train"], p["control"])) or len(p["train"]) != len(p["control"])
            or ("protectDays" in p and (count(p["protectDays"]) != 7 or len(p["train"]) != 2))
            or set(p["train"]).intersection(p["control"])
            or not isinstance(p["words"], list) or len(p["words"]) != p["dose"]
            or any(not isinstance(w, str) or len(w) > 2048 or set(w) - CHARS or p["train"] not in w
                   or p["control"] in w for w in p["words"])
            or len(set(p["words"])) != p["dose"] or not isinstance(p["seen"], list) or len(p["seen"]) != p["dose"]
            or not isinstance(p["before"], list) or len(p["before"]) != 2
            or len(assigned) > p["dose"] or any(g["focus"] != p["train"] or g["text"] != p["words"][i]
                   or g["layer"] != "stage" or g["why"] != "проверка" for i, g in enumerate(assigned))):
        raise ValueError("Неверная пара или доза")
    for n in p["seen"]:
        count(n)
    for b in p["before"] + ([p["background"]] if "background" in p else []):
        if (not isinstance(b, dict) or set(b) != {"n", "bad", "timed", "ms"} or count(b["timed"]) < 5
                or b["timed"] + count(b["bad"]) > count(b["n"]) or not number(b["ms"]) > 0):
            raise ValueError("Нет исходных замеров для сравнения")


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
    validate_study(row, number, count)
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
    strategies = {g["pos"]: g["strategy"] for g in x["groups"] if g.get("strategy")}
    if strategies:
        out["strategies"] = dict(Counter(strategies.values()))
    decisions = {g["pos"]: g["decision"] for g in x["groups"] if "decision" in g}
    if decisions:
        out["drivers"] = dict(Counter(k for d in decisions.values() for k in d["features"]))
    if "study" in x:
        info = x["study"]
        out["study"] = dict(goal=info["goal"], mix=info["mix"], experiments=info["experiments"],
                            predictions=len(info["forecasts"]), weights=info.get("weights"),
                            planned=info.get("trial") if detail else "trial" in info)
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
            if strategy := strategies.get(p["group"]):
                misses[-1]["strategy"] = strategy
            if choice := decisions.get(p["group"]):
                misses[-1]["selection"] = choice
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
