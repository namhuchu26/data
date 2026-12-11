"""Kiểm thử giao diện Portal bằng trình duyệt Edge (Playwright): mỗi tab tải được, không lỗi JavaScript,
không có yêu cầu mạng nào thất bại. Riêng 2 tab mới còn được thao tác như người dùng.

Chạy: python -m pytest tests/test_ui.py -v   (cần: pip install playwright; máy có Microsoft Edge)
"""
import os

import pytest

sync_api = pytest.importorskip("playwright.sync_api")
BASE = os.getenv("PORTAL_URL", "http://localhost:8000").rstrip("/")
TABS = ["overview", "lake", "pipeline", "dw", "mining", "radar", "simulator"]


@pytest.fixture(scope="module")
def browser():
    with sync_api.sync_playwright() as p:
        b = p.chromium.launch(channel="msedge", headless=True)
        yield b
        b.close()


@pytest.fixture
def page(browser):
    ctx = browser.new_context(viewport={"width": 1400, "height": 1000})
    pg = ctx.new_page()
    pg.errors = []
    pg.on("pageerror", lambda e: pg.errors.append(f"pageerror: {e}"))
    pg.on("console", lambda m: m.type == "error" and pg.errors.append(f"console: {m.text}"))
    # Bỏ qua lỗi do SSE bị cắt khi đóng trang (dòng sự kiện Data Lake chạy liên tục)
    pg.on("response", lambda r: r.status >= 400 and "/api/lake/events" not in r.url
          and pg.errors.append(f"HTTP {r.status} {r.url}"))
    yield pg
    ctx.close()


@pytest.mark.parametrize("tab", TABS)
def test_tab_loads_without_errors(page, tab):
    page.goto(f"{BASE}/#{tab}", wait_until="networkidle")
    page.wait_for_timeout(5000)
    assert page.locator(f"#tab-{tab}").is_visible()
    assert page.errors == []


def test_radar_user_flow(page):
    page.goto(f"{BASE}/#radar", wait_until="networkidle")
    page.wait_for_function("!document.querySelector('#radar-refresh').disabled", timeout=180_000)
    page.click("#radar-example")
    page.wait_for_selector("#radar-alerts table", timeout=180_000)
    rows = page.locator("#radar-alerts tbody tr")
    assert rows.count() == 4
    assert "23/2021" in page.input_value("#radar-date").replace("-", "/") or \
        page.input_value("#radar-date") == "2021-03-23"
    rows.first.locator("button").click()
    page.wait_for_selector("#radar-detail h3", timeout=120_000)
    detail = page.inner_text("#radar-detail")
    assert "Xu hướng tỷ lệ review 1–2 sao" in detail
    assert "<br" not in detail, "nội dung đánh giá hiện nguyên thẻ <br />"
    # Mốc ngoài khoảng dữ liệu: phải báo lỗi rõ ràng, không treo nút
    page.fill("#radar-date", "1999-01-01")
    page.click("#radar-refresh")
    page.wait_for_function("!document.querySelector('#radar-refresh').disabled", timeout=60_000)
    assert page.errors == [f"HTTP 422 {BASE}/api/radar?cutoff=1999-01-01"] or \
        all("422" in e or "Failed to load resource" in e for e in page.errors)


def test_simulator_user_flow(page):
    page.goto(f"{BASE}/#simulator", wait_until="networkidle")
    page.wait_for_selector("#sim-results:not([hidden])", timeout=120_000)
    assert page.locator("#sim-product option").count() == 25
    page.fill("#sim-search", "B00J7QCNDU")
    page.click("#sim-search-form button")
    page.wait_for_function("document.querySelector('#sim-status').textContent.includes('920 review')",
                           timeout=120_000)
    assert page.locator("#sim-aspects").count() == 0  # bảng 5 vấn đề cố định đã bỏ
    page.locator("#sim-discovered input[type=checkbox]").first.check()  # "didn't help": 12 review 1–2 sao
    kpis = page.inner_text("#sim-kpis")
    assert "81,1%" in kpis and "81,7%" in kpis and "12" in kpis
    page.fill("#sim-conversion", "100")
    page.dispatch_event("#sim-conversion", "input")
    assert "+1,30 đpt" in page.inner_text("#sim-kpis")
    assert "→ 1–2 sao" in page.inner_text("#sim-rules") and "Hệ số" in page.inner_text("#sim-model")
    # Tìm kiếm không có kết quả
    page.fill("#sim-search", "zzzz-khong-ton-tai")
    page.click("#sim-search-form button")
    page.wait_for_function("document.querySelector('#sim-status').textContent.includes('Không tìm thấy')",
                           timeout=60_000)
    assert page.errors == []


def test_simulator_discovered_problems_flow(page):
    page.goto(f"{BASE}/#simulator", wait_until="networkidle")
    page.wait_for_selector("#sim-results:not([hidden])", timeout=120_000)
    page.fill("#sim-search", "B085KXJGHJ")
    page.click("#sim-search-form button")
    page.wait_for_selector("#sim-discovered input[type=checkbox]", timeout=120_000)
    assert "0" == page.inner_text("#sim-kpis").split("Review 1–2 sao liên quan")[1].strip()
    page.locator("#sim-discovered input[type=checkbox]").first.check()
    page.fill("#sim-conversion", "100")
    page.dispatch_event("#sim-conversion", "input")
    affected = int(page.inner_text("#sim-kpis").split("Review 1–2 sao liên quan")[1].strip())
    assert affected >= 3
    assert page.errors == []
