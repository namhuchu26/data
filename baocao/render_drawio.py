"""Render file .drawio thành PNG bằng thư viện viewer của diagrams.net (Playwright + Edge).

Chạy: python baocao/render_drawio.py kien_truc.drawio kien_truc.png
"""
import json
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

src, out = sys.argv[1], sys.argv[2]
cfg = json.dumps({"xml": Path(src).read_text(encoding="utf-8")})
attr = cfg.replace("&", "&amp;").replace("'", "&#39;")
html = ('<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;background:#fff">'
        f"<div class=\"mxgraph\" data-mxgraph='{attr}'></div>"
        '<script src="https://viewer.diagrams.net/js/viewer-static.min.js"></script></body></html>')
tmp = Path(tempfile.mkdtemp()) / "render.html"
tmp.write_text(html, encoding="utf-8")

with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    page = browser.new_page(viewport={"width": 1600, "height": 1000}, device_scale_factor=1.5)
    page.goto(tmp.as_uri(), wait_until="networkidle")
    page.wait_for_function("document.querySelectorAll('.mxgraph svg').length > 0", timeout=60_000)
    page.wait_for_timeout(2000)
    box = page.evaluate("(() => { const r = document.querySelector('.mxgraph svg').getBoundingClientRect();"
                        " return {x: r.x, y: r.y, width: r.width, height: r.height}; })()")
    page.screenshot(path=out, clip=box, full_page=True)
    browser.close()
print("rendered", out, int(box["width"]), "x", int(box["height"]))
