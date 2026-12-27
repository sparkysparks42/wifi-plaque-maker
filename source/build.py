"""Rebuild ../index.html from the parts in this folder: python3 build.py"""
from pathlib import Path
here = Path(__file__).resolve().parent
r = lambda p: (here / p).read_text(encoding="utf-8")
libs = r("vendor/header.txt") + r("vendor/qrcode.js") + r("vendor/earcut.min.js") + "\nconst FONTS=" + r("fonts.json").replace("<", "\\u003c") + ";"
html = r("page.html").replace("/*LIBS*/", libs).replace("/*APP*/", r("app.js"))
(here.parent / "index.html").write_text(html, encoding="utf-8", newline="")
print("Wrote index.html,", len(html), "characters")
