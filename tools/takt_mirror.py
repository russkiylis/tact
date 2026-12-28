"""Зеркальные совпадения по первым нажатиям. Повторяет правила src/mirror.js."""
from collections import Counter, defaultdict
import re


KEYS = {
    "en": (("1234567890", "!@#$%^&*()"), ("qwertyuiop", "QWERTYUIOP"),
           ("asdfghjkl;", "ASDFGHJKL:"), ("zxcvbnm,./", "ZXCVBNM<>?")),
    "ru": (("1234567890", '!"№;%:?*()'), ("йцукенгшщз", "ЙЦУКЕНГШЩЗ"),
           ("фывапролдж", "ФЫВАПРОЛДЖ"), ("ячсмитьбю.", "ЯЧСМИТЬБЮ,")),
}
CODES = ("Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0",
         "KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP",
         "KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon",
         "KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash")
FINGERS = (0, 1, 2, 3, 3, 4, 4, 5, 6, 7)
NOTES = ("paired", "drift", "other")


def keyboard(lang):
    keys = {}
    for (low, high), codes in zip(KEYS[lang], CODES):
        for i, code in enumerate(codes.split()):
            keys[low[i]] = keys[high[i]] = (low[i], code, FINGERS[i], low[9-i], low[:5] if i < 5 else low[5:])
    return keys


MAP = {lang: keyboard(lang) for lang in KEYS}


def physical(e, keys):
    code = e["code"]
    if code in ("virtual", "Unidentified") or code.startswith("Numpad"):
        return False
    key = keys.get(e["key"])
    return key is None or code in (key[1], e["key"])


def trial(previous, current, lang):
    if previous["errors"] or previous["group"] != current["group"]:
        return None
    a, b = previous["first"], current["first"]
    keys = MAP[lang]
    if (a["seg"] != b["seg"] or b["dt"] is None or b["dt"] > 3000
            or not physical(a, keys) or not physical(b, keys)):
        return None
    source, goal = keys.get(a["want"]), keys.get(b["want"])
    if not source or not goal or (source[2] < 4) == (goal[2] < 4):
        return None
    actual = keys.get(b["key"], (b["key"],))[0]
    return source[0], source[3], actual, source[2] + goal[2] != 7, b["want"]


def direct(current, lang):
    e = current["first"]
    keys = MAP[lang]
    goal = keys.get(e["want"])
    if not goal or not physical(e, keys):
        return None
    actual = keys.get(e["key"], (e["key"],))[0]
    return goal[0], goal[3], actual, True, goal[4]


def validate_notes(row, positions):
    notes = row["mirrorNotes"]
    if row["config"]["style"] == "free" or not isinstance(notes, dict):
        raise ValueError("Неверные отметки зеркальных замен")
    for key, note in notes.items():
        if (not isinstance(key, str) or not re.fullmatch("0|[1-9][0-9]{0,8}", key)
                or int(key) >= len(positions) or note not in NOTES):
            raise ValueError("Неверный номер или тип отметки")
        i = int(key)
        lang = row["config"]["lang"]
        candidates = [direct(positions[i], lang)]
        if i:
            candidates.append(trial(positions[i - 1], positions[i], lang))
        if not any(x and x[3] and x[1] == x[2] for x in candidates):
            raise ValueError("Отметка вне зеркальной замены")


class Pool:
    """У каждой цели свой фон. Из него вычитаем переходы с той же физической клавиши."""
    def __init__(self, detail):
        self.counts = Counter()
        self.pressed = defaultdict(Counter)
        self.pairs = {}
        self.compare = {}
        self.detail = detail

    def add(self, row, previous, p, x):
        source, mirror, actual, eligible, compare = x
        e = p["first"]
        target = e["want"]
        for key in (compare, (compare, source)):
            self.counts[key] += 1
            self.pressed[key][actual] += 1
        if not eligible:
            return
        label = previous["first"]["want"] + target if previous else target
        self.compare[label] = compare
        if label not in self.pairs:
            self.pairs[label] = dict(source=source, target=target, mirror=mirror, first=0, hits=0,
                                     support=0, confirmed=0, drift=0, other=0, tail=0)
        v = self.pairs[label]
        v["first"] += 1
        if actual != mirror:
            v["tail"] += 1
            return
        note = row.get("mirrorNotes", {}).get(str(e["pos"]))
        v["hits"] += 1
        if note in ("drift", "other"):
            v[note] += 1
            v["tail"] += 1
        else:
            v["tail"] = 0
            v["support"] += 1
            v["confirmed"] += int(note == "paired")
        if self.detail:
            v.setdefault("events", []).append(dict(sessionId=row["sessionId"], pos=e["pos"],
                index=p["index"], atMs=e["t"], intervalMs=e["dt"], fixedMs=p["fix"], actual=e["key"],
                focus=p["focus"], note=note))

    def report(self, ordinary):
        first = hits = support = 0
        for label, v in self.pairs.items():
            target, mirror = self.compare[label], v["mirror"]
            same = (target, v["source"])
            n = self.counts[target] - self.counts[same]
            wrong = self.pressed[target][mirror] - self.pressed[same][mirror]
            rate = v["hits"] / v["first"]
            base = wrong / n if n else None
            excess = v["support"] / v["first"] - base if n else 0
            ready = v["first"] >= 8 and n >= 8
            signal = ordinary and ready and v["support"] >= 3 and excess + 1e-12 >= .10 and v["tail"] < 8
            v.update(control=n, controlHits=wrong, rate=rate, base=base, delta=rate-base if n else None,
                     ready=ready, signal=signal, excess=excess)
            first += v["first"]
            hits += v["hits"]
            support += v["support"]
        return dict(first=first, hits=hits, support=support, pairs=self.pairs)


def analyze(sessions, detail=False):
    """Сессии идут по времени. Не соединяем позиции из разных попыток или условий."""
    pools = [Pool(detail), Pool(detail)]
    keys = [Pool(detail), Pool(detail)]
    sides = [defaultdict(Counter), defaultdict(Counter)]
    covered = 0
    selected = Counter()
    for row, positions in sessions:
        if row["config"]["style"] == "free" or not row.get("trace"):
            continue
        covered += 1
        selected.update(g["focus"] for g in row["trace"]["groups"] if g["why"] == "зеркало" and g["focus"])
        lang = row["config"]["lang"]
        for i, p in enumerate(positions):
            index = int(bool(p["focus"]))
            own = direct(p, lang)
            if not own:
                continue
            keys[index].add(row, None, p, own)
            sides[index][own[0]][own[2]] += 1
            if i:
                x = trial(positions[i-1], p, lang)
                if x:
                    pools[index].add(row, positions[i-1], p, x)
    if not covered:
        return None
    def scope(index):
        report = pools[index].report(index == 0)
        report["direct"] = keys[index].report(index == 0)
        report["allHits"] = report["hits"] + report["direct"]["hits"]
        report["sides"] = {key: dict(n=sum(pressed.values()), actual=dict(pressed))
                           for key, pressed in sides[index].items()}
        return report

    return dict(covered=covered, selectedGroups=dict(selected), ordinary=scope(0), selected=scope(1))
