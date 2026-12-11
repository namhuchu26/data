"""Chụp hình Portal cho báo cáo v2 (Playwright + Microsoft Edge có sẵn trên máy).

Chạy: python baocao/shoot_v2.py  -> ảnh PNG trong baocao/img2/
Cần hệ thống đang chạy (docker compose up -d) và Portal ở http://localhost:8000.
"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = "http://localhost:8000/"
OUT = Path(__file__).parent / "img2"
OUT.mkdir(exist_ok=True)


def union_box(page, selectors):
    """Hộp bao của nhiều phần tử. Hậu tố '^' = lấy thẻ card chứa phần tử."""
    boxes = []
    for s in selectors.split("|"):
        card = s.endswith("^")
        loc = page.locator(s.rstrip("^")).first
        if card:
            loc = loc.locator("xpath=ancestor-or-self::*[contains(@class,'card')][1]")
        b = loc.bounding_box()
        if b:
            boxes.append(b)
    x0 = min(b["x"] for b in boxes); y0 = min(b["y"] for b in boxes)
    x1 = max(b["x"] + b["width"] for b in boxes); y1 = max(b["y"] + b["height"] for b in boxes)
    pad = 8
    return {"x": max(x0 - pad, 0), "y": max(y0 - pad, 0), "width": x1 - x0 + 2 * pad, "height": y1 - y0 + 2 * pad}


def shot(page, name, selectors):
    page.wait_for_timeout(600)
    clip = union_box(page, selectors)
    page.screenshot(path=str(OUT / f"{name}.png"), clip=clip, full_page=True)
    print("saved", name, int(clip["width"]), "x", int(clip["height"]))


def goto(page, tab, wait=7000):
    page.goto(BASE + "#" + tab)
    page.wait_for_load_state("networkidle")
    page.wait_for_timeout(wait)


def main(only=None):
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 1400, "height": 1000}, device_scale_factor=1.5,
                                color_scheme="light", locale="vi-VN")
        page.add_init_script("localStorage.setItem('theme','light')")
        jobs = [
            ("overview", [("fig_overview", "#ov-tiles|#ov-flow"), ("fig_quality", "#ov-quality^")]),
            ("lake", [("fig_lake", "#lake-zones|.grid-lake")]),
            ("pipeline", [("fig_dag", "#pl-dags|#pl-graph^"), ("fig_tasks", "#pl-tasks^")]),
            ("dw", [("fig_star", "#dw-star^"),
                    ("fig_dw_time", "[data-chart=dw-monthly]|[data-chart=dw-monthly-rating]"),
                    ("fig_dw_grid", "[data-chart=dw-rating]|[data-chart=dw-labels]|[data-chart=dw-brands]|[data-chart=dw-price]"),
                    ("fig_dw_sql", "#dw-sql^")]),
            ("mining", [("fig_mn_compare", "[data-chart=mn-compare]|[data-chart=mn-perclass]|[data-chart=mn-hist]"),
                        ("fig_mn_cm", "#mn-cms^"), ("fig_mn_terms", "#mn-terms^"),
                        ("fig_mn_lstm", "#mn-lstm"), ("fig_mn_errors", "#mn-errors^")]),
        ]
        for tab, items in jobs:
            if only and tab not in only:
                continue
            goto(page, tab, 9000 if tab in ("dw", "mining") else 7000)
            for name, sel in items:
                try:
                    shot(page, name, sel)
                except Exception as e:  # một hình lỗi không làm dừng các hình khác
                    print("FAILED", name, e)

        if not only or "radar" in only:
            goto(page, "radar", 4000)
            page.click("#radar-example")
            page.wait_for_selector("#radar-alerts table", timeout=180_000)
            page.wait_for_timeout(1500)
            shot(page, "fig_radar_alerts", "#radar-form^")
            page.locator("#radar-alerts tbody tr").first.click()
            page.wait_for_selector("#radar-detail:not([hidden])", timeout=120_000)
            page.wait_for_timeout(3000)
            shot(page, "fig_radar_detail", "#radar-detail")
            shot(page, "fig_radar_eval", "#radar-evaluation^")

        if not only or "simulator" in only:
            goto(page, "simulator", 4000)
            page.fill("#sim-search", "B00J7QCNDU")
            page.click("#sim-search-form button")
            page.wait_for_selector("#sim-results:not([hidden])", timeout=120_000)
            page.wait_for_timeout(1500)
            # Kịch bản trong báo cáo: khắc phục "không có tác dụng" = "didn't help" + "didn't work", 50%
            for term in ("not help", "not work"):
                row = page.locator("#sim-discovered tr", has_text=f"cụm đã làm sạch: {term}")
                row.locator("input[type=checkbox]").check()
            page.wait_for_timeout(1500)
            shot(page, "fig_sim_scenario", "#sim-kpis|#sim-bars")
            shot(page, "fig_sim_rules", "#sim-rules^|#sim-model^")
        browser.close()


if __name__ == "__main__":
    main(set(sys.argv[1:]) or None)
