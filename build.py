"""Сборка одной переносимой страницы без подключения к сети."""
import base64
from pathlib import Path
import os
import tempfile

HERE = Path(__file__).resolve().parent / "src"
PAGE = HERE.parent / "index.html"


def read(path):
    return (HERE / path).read_text(encoding="utf8")


def font_css():
    css = []
    for file, family in (("manrope", "Manrope"), ("jetbrains-mono", "JetBrains Mono")):
        license_text = read(f"fonts/{file}-OFL.txt")
        css.append("/* " + license_text.replace("*/", "* /") + " */")
        for script in ("latin", "cyrillic"):
            data = (HERE / f"fonts/{file}-{script}.woff2").read_bytes()
            encoded = base64.b64encode(data).decode("ascii")
            subset = "unicode-range:U+0400-052F,U+2116;" if script == "cyrillic" else ""
            css.append(f'@font-face{{font-family:"{family}";font-weight:200 800;font-display:swap;'
                       f'src:url(data:font/woff2;base64,{encoded}) format("woff2");{subset}}}')
    return "\n".join(css)


def build():
    css = "\n".join(read(n) for n in ("style.css", "panels.css", "responsive.css", "stats.css", "lab.css", "mirror.css", "evolution.css", "study.css"))
    js = "\n\n".join(read(n + ".js") for n in
                     ("course", "engine", "purpose", "protocol", "chronicle", "material", "sampling", "mirror", "adaptive", "metrics", "evolution", "memory", "kinetics", "watch", "fluency",
                      "learning", "coach", "study", "scene", "icons", "store",
                      "practice", "reports", "atlas", "mirror-view", "study-view", "insights", "stats", "route", "app"))
    js = "const TaktLexicon=" + read("lexicon.json").strip() + ";\n" + js
    assert "</script" not in js.lower() and "</style" not in css.lower()
    html = read("index.src.html").replace("/*FONT*/", font_css()).replace("/*STYLE*/", css).replace("/*SOURCE*/", js)
    write(PAGE, html)


def write(path, content):
    if path.is_symlink():
        raise ValueError("Проверь место сборки")
    if path.exists() and path.read_text(encoding="utf8") == content:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(prefix=".dq-sync-", mode="w", dir=path.parent, encoding="utf8", delete=False) as out:
        out.write(content)
    os.chmod(out.name, 0o644)
    os.replace(out.name, path)


if __name__ == "__main__":
    build()
    print(f"{PAGE.name} · {PAGE.stat().st_size:,} байт")
