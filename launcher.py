#!/usr/bin/python3 -I
"""Такт. Открывает в браузере только соседний HTML и сохраняет подходы в ./Такт.
Сервер существует, пока открыта страница. Не требует установки и доступа в интернет.
"""
import json
import math
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile
import time
from http.server import BaseHTTPRequestHandler, HTTPServer


ROOT = Path(__file__).resolve().parent
PAGE = ROOT / "index.html"
DATA = ROOT / "Такт"
MAX_FILE = 64 * 1024 * 1024
SETTINGS = DATA / '.takt-settings'
ID = re.compile("[a-f0-9-]{16,48}")
FIELDS = {"format", "version", "sessionId", "config", "limitSec", "hintsUsed", "startedAt",
          "endedAt", "activeMs", "wallMs", "pausedMs", "stop", "technique", "swaps", "looked", "stats"}


def valid_assumptions(row):
    """Отсутствие поля сохраняет совместимость со старыми записями."""
    defaults = {"technique": "new", "swaps": "no", "looked": "no"}
    fields = row.get("assumed", [])
    return (isinstance(fields, list) and len(fields) <= len(defaults)
            and all(isinstance(k, str) and k in defaults and row.get(k) == defaults[k] for k in fields)
            and len(fields) == len(set(fields)))


def valid_notes(row):
    """Здесь проверяем формат и позиции. Раскладку проверяют страница и анализатор."""
    if "mirrorNotes" not in row:
        return True
    notes = row["mirrorNotes"]
    if (not isinstance(notes, dict) or "trace" not in row
            or not isinstance(row["config"], dict) or row["config"].get("style") == "free"):
        return False
    if any(not isinstance(k, str) or not re.fullmatch("0|[1-9][0-9]{0,8}", k)
           or v not in ("paired", "drift", "other") for k, v in notes.items()):
        return False
    required = set(notes)
    seen = set()
    for e in row["trace"]["keys"]:
        if not isinstance(e, dict):
            return False
        key = str(e.get("pos"))
        if key in required and key not in seen:
            if e.get("key") == e.get("want"):
                return False
            seen.add(key)
    return required == seen


def valid(row):
    return (isinstance(row, dict) and FIELDS <= row.keys() <= FIELDS | {"updatedAt", "trace", "mirrorNotes", "assumed"}
            and row["format"] == "takt-v1" and row["version"] == 1
            and isinstance(row["sessionId"], str) and ID.fullmatch(row["sessionId"])
            and row["stop"] in ("timer", "recovered", "manual")
            and isinstance(row["stats"], dict)
            and isinstance(row["stats"].get("presses"), int) and row["stats"]["presses"] > 0
            and ("trace" not in row or isinstance(row["trace"], dict)
                 and row["trace"].get("version") == 1
                 and all(isinstance(row["trace"].get(k), list) for k in ("keys", "groups", "actions", "pauses"))
                 and len(row["trace"]["keys"]) == row["stats"]["presses"])
            and valid_assumptions(row) and valid_notes(row))


def directory():
    if DATA.is_symlink():
        raise ValueError("Папка не должна быть ссылкой")
    DATA.mkdir(mode=0o700, exist_ok=True)
    if DATA.resolve() != DATA:
        raise ValueError("Проверь путь")
    return DATA


def finite_float(text):
    n = float(text)
    if not math.isfinite(n):
        raise ValueError("Недопустимое число в истории")
    return n


def read_json(source):
    return json.loads(source, parse_constant=finite_float, parse_float=finite_float)


def read(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > MAX_FILE:
        raise ValueError
    data = read_json(path.read_bytes())
    if not valid(data) or path.stem != data["sessionId"]:
        raise ValueError
    return data


def draft_path(identifier):
    if not isinstance(identifier, str) or not ID.fullmatch(identifier):
        raise ValueError
    return DATA / (".takt-" + identifier + ".part")


def write_private(path, value):
    directory()
    if path.is_symlink() or (path.exists() and not path.is_file()):
        raise ValueError
    data = json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()
    if len(data) > MAX_FILE:
        raise ValueError
    temp = tempfile.NamedTemporaryFile(dir=DATA, prefix=".dq-sync-", delete=False)
    try:
        with temp:
            temp.write(data)
            temp.flush()
            os.fsync(temp.fileno())
        os.replace(temp.name, path)
    finally:
        Path(temp.name).unlink(missing_ok=True)


def settings(value):
    if (not isinstance(value, dict) or set(value) - {"lang", "subset", "style", "groups", "limit", "hints",
                                                       "sound", "focus", "size", "adaptive", "trace", "memoryFor",
                                                       "goal", "mixWeights", "experiments"}
            or len(json.dumps(value, allow_nan=False)) > 8192):
        raise ValueError
    write_private(SETTINGS, value)


def checkpoint(row):
    if not valid(row) or row["stop"] != "recovered":
        raise ValueError
    path = draft_path(row["sessionId"])
    if (directory() / (row["sessionId"] + ".json")).exists():
        return
    if path.exists():
        if path.is_symlink() or path.stat().st_size > MAX_FILE:
            raise ValueError
        old = read_json(path.read_bytes())
        if not valid(old) or old["sessionId"] != row["sessionId"]:
            raise ValueError
        if old["stats"]["presses"] > row["stats"]["presses"] or old["wallMs"] > row["wallMs"]:
            return
    write_private(path, row)


def state():
    result = {"settings": None, "drafts": [], "ids": []}
    if DATA.is_symlink() or not DATA.is_dir():
        return result
    result["ids"] = sorted(p.stem for p in DATA.glob("*.json")
                           if ID.fullmatch(p.stem) and not p.is_symlink() and p.is_file())
    if SETTINGS.is_file() and not SETTINGS.is_symlink() and SETTINGS.stat().st_size <= 8192:
        try:
            result["settings"] = read_json(SETTINGS.read_bytes())
        except (OSError, ValueError, RecursionError):
            pass
    for p in DATA.glob(".takt-*.part"):
        if p.is_symlink() or not p.is_file() or p.stat().st_size > MAX_FILE:
            continue
        try:
            row = read_json(p.read_bytes())
            if (valid(row) and row["stop"] == "recovered" and p == draft_path(row["sessionId"])
                    and not (DATA / (row["sessionId"] + ".json")).exists()):
                result["drafts"].append(row)
        except (OSError, ValueError, RecursionError):
            continue
    return result


def store(row):
    if not valid(row):
        raise ValueError
    dst = directory() / (row["sessionId"] + ".json")
    if dst.is_symlink():
        raise ValueError
    existed = dst.exists()
    if existed:
        old = read(dst)
        for field in (FIELDS | {"trace"}) - {"technique", "swaps", "looked"}:
            if old.get(field) != row.get(field):
                raise ValueError("Под этим ID есть другая тренировка")
        if old.get("updatedAt", old["endedAt"]) > row.get("updatedAt", row["endedAt"]):
            raise ValueError("На диске более поздняя запись")
    draft = draft_path(row["sessionId"])
    if draft.is_file() and not draft.is_symlink() and draft.stat().st_size <= MAX_FILE:
        try:
            before = read_json(draft.read_bytes())
        except (ValueError, RecursionError):
            before = None
        if valid(before) and before["stats"]["presses"] > row["stats"]["presses"]:
            raise ValueError("В черновике есть более поздние нажатия")
    data = json.dumps(row, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()
    if len(data) > MAX_FILE:
        raise ValueError
    f = tempfile.NamedTemporaryFile(dir=DATA, prefix=".dq-sync-", delete=False)
    try:
        with f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        if existed:
            if read(dst) != old:
                raise ValueError
            os.replace(f.name, dst)
        else:
            os.link(f.name, dst)
    finally:
        Path(f.name).unlink(missing_ok=True)
    if not draft.is_symlink() and draft.is_file():
        draft.unlink(missing_ok=True)


def history(ids=None):
    result = []
    if DATA.is_symlink() or not DATA.is_dir():
        return result
    paths = (DATA / (i + ".json") for i in ids) if ids is not None else DATA.glob("*.json")
    for p in paths:
        if ID.fullmatch(p.stem):
            try:
                result.append(read(p))
            except (OSError, ValueError, RecursionError):
                continue
    return result


class Handler(BaseHTTPRequestHandler):
    timeout = 6

    def log_message(self, *args):
        pass

    def reply(self, status, body=b"", kind="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", kind + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.end_headers()
        if body:
            self.wfile.write(body)

    def allowed(self):
        return (self.headers.get("Host") == self.server.authority
                and self.path.startswith(self.server.prefix)
                and self.headers.get("Origin", self.server.origin) == self.server.origin)

    def do_GET(self):
        if not self.allowed():
            return self.reply(404)
        action = self.path[len(self.server.prefix):]
        if action.startswith("batch/"):
            ids = action[6:].split(",")
            if not 1 <= len(ids) <= 16 or len(ids) != len(set(ids)) or not all(map(ID.fullmatch, ids)):
                return self.reply(404)
            self.server.contact = time.monotonic()
            return self.reply(200, json.dumps(history(ids), ensure_ascii=True, allow_nan=False,
                                               separators=(",", ":")).encode())
        if action not in ("", "history", "pulse", "state"):
            return self.reply(404)
        self.server.contact = time.monotonic()
        if action == "pulse":
            return self.reply(204)
        if action == "state":
            return self.reply(200, json.dumps(state(), ensure_ascii=True, allow_nan=False).encode())
        if action == "history":
            return self.reply(200, json.dumps(history(), ensure_ascii=True, allow_nan=False).encode())
        # На диске HTML остаётся полностью автономным.
        page = self.server.page.replace(b'<html lang="ru">', b'<html lang="ru" data-save="local">', 1)
        self.reply(200, page, "text/html")

    def do_POST(self):
        action = self.path[len(self.server.prefix):]
        if (not self.allowed() or action not in ("save", "draft", "settings")
                or self.headers.get("Origin") != self.server.origin
                or self.headers.get("Content-Type") != "application/json"):
            return self.reply(403)
        try:
            size = int(self.headers["Content-Length"])
            if not 0 < size <= MAX_FILE:
                raise ValueError
            if action == "settings" and size > 8192:
                raise ValueError
            {"save": store, "draft": checkpoint, "settings": settings}[action](read_json(self.rfile.read(size)))
        except (OSError, TypeError, ValueError, RecursionError, OverflowError):
            return self.reply(400)
        self.server.contact = time.monotonic()
        self.reply(204)


def serve(auto=True):
    if PAGE.is_symlink() or not PAGE.is_file():
        raise SystemExit("Положи рядом с программой файл index.html")
    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        server.authority = "127.0.0.1:" + str(server.server_port)
        server.origin = "http://" + server.authority
        server.prefix = "/" + secrets.token_hex(24) + "/"
        server.page = PAGE.read_bytes()
        server.timeout = 1
        url = server.origin + server.prefix
        print("Такт · открой в браузере на этом компьютере", url, flush=True)
        print("Папка результатов", DATA, flush=True)
        if auto:
            try:
                if sys.platform == "win32":
                    os.startfile(url)
                else:
                    opener = "open" if sys.platform == "darwin" else "xdg-open"
                    subprocess.Popen([opener, url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            except OSError:
                print("Открой адрес из первой строки в браузере.", flush=True)
        server.contact = time.monotonic()
        try:
            while time.monotonic() - server.contact < 240:
                server.handle_request()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    serve("--no-open" not in sys.argv)
