"""Adds a content hash to the file addresses in docs/index.html and lists the app's files in docs/sw.js.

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
WORKER = DOCS / "sw.js"
IMPORT_MAP = re.compile(r'  <script type="importmap">.*?</script>\n', re.S)
# The app itself. Icons and start images are kept by the iPhone when the app is installed.
OFFLINE_FILES = ("manifest.webmanifest", "css/*.css", "drape/*.drape", "fonts/*.woff2", "images/*.*", "js/*.js")


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()[:8]


def stamped(path: str) -> str:
    return f"{path}?v={digest((DOCS / path).read_bytes())}"


def stamp_page(html: str) -> str:
    html = IMPORT_MAP.sub("", html)
    html = re.sub(r'"((?:css|js|drape|images)/[\w-]+\.(?:css|js|drape|webp))(?:\?v=\w+)?"', lambda m: f'"{stamped(m[1])}"', html)
    modules = sorted(p.relative_to(DOCS).as_posix() for p in (DOCS / "js").glob("*.js"))
    imports = {f"./{path}": f"./{stamped(path)}" for path in modules}
    tag = f'  <script type="importmap">{json.dumps({"imports": imports})}</script>\n'
    return html.replace("</head>", f"{tag}</head>", 1)


def stamp_worker(script: str, html: str) -> str:
    paths = sorted(p.relative_to(DOCS).as_posix() for pattern in OFFLINE_FILES for p in DOCS.glob(pattern))
    files = json.dumps([f"./?v={digest(html.encode())}", *(stamped(path) for path in paths)])
    script = re.sub(r"^const FILES = .*;$", lambda _: f"const FILES = {files};", script, count=1, flags=re.M)
    return re.sub(r"^const VERSION = .*;$", lambda _: f"const VERSION = '{digest(files.encode())}';", script, count=1, flags=re.M)


def main() -> None:
    html = stamp_page(PAGE.read_text())
    worker = stamp_worker(WORKER.read_text(), html)
    if "--check" in sys.argv:
        is_current = html == PAGE.read_text() and worker == WORKER.read_text()
        sys.exit(0 if is_current else "The published files are out of date: run python3 tools/stamp.py")
    PAGE.write_text(html)
    WORKER.write_text(worker)


main()
