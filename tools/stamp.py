"""Adds a content hash to every CSS, JS, garment shape and mannequin address in docs/index.html.

GitHub Pages lets browsers cache files for 10 minutes. Without this, a phone can
mix a new page with old code. Run before each publish; --check only verifies.
"""
import hashlib
import json
import re
import sys
from pathlib import Path

DOCS = Path(__file__).resolve().parent.parent / "docs"
PAGE = DOCS / "index.html"
IMPORT_MAP = re.compile(r'  <script type="importmap">.*?</script>\n', re.S)


def stamped(path):
    digest = hashlib.sha256((DOCS / path).read_bytes()).hexdigest()[:8]
    return f"{path}?v={digest}"


def stamp(html):
    html = IMPORT_MAP.sub("", html)
    html = re.sub(r'"((?:css|js|drape|images)/[\w-]+\.(?:css|js|drape|webp))(?:\?v=\w+)?"', lambda m: f'"{stamped(m[1])}"', html)
    modules = sorted(p.relative_to(DOCS).as_posix() for p in (DOCS / "js").glob("*.js"))
    imports = {f"./{path}": f"./{stamped(path)}" for path in modules}
    tag = f'  <script type="importmap">{json.dumps({"imports": imports})}</script>\n'
    return html.replace("</head>", f"{tag}</head>", 1)


current = PAGE.read_text()
expected = stamp(current)
if "--check" in sys.argv:
    sys.exit(0 if current == expected else "index.html is out of date: run python3 tools/stamp.py")
PAGE.write_text(expected)
