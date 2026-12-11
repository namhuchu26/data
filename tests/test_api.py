"""Kiểm thử API của Portal trên hệ thống đang chạy (docker compose up -d).

Chạy: python -m pytest tests -v
Đổi địa chỉ Portal: đặt biến môi trường PORTAL_URL (mặc định http://localhost:8000).
Số liệu kỳ vọng ứng với kho 100% danh mục All_Beauty (691.806 đánh giá).
"""
import datetime as dt
import os
import re

import pytest
import requests

BASE = os.getenv("PORTAL_URL", "http://localhost:8000").rstrip("/")
DEMO_CUTOFF = "2021-03-23"
DEMO_ASIN = "B00J7QCNDU"  # kem DMSO, 920 đánh giá


def get(path, **params):
    return requests.get(BASE + path, params=params, timeout=300)


def sql(query):
    """Truy vấn độc lập qua ô SQL chỉ đọc của Portal, dùng để đối chiếu số liệu."""
    r = requests.post(BASE + "/api/dw/query", json={"sql": query}, timeout=120)
    assert r.status_code == 200, r.text
    return r.json()["rows"]


# ------------------------------------------------------------------ hệ thống chung
def test_health_all_services_ok():
    h = get("/api/health").json()
    for svc in ("minio", "postgres", "airflow"):
        assert h[svc]["ok"], f"{svc} không khỏe: {h[svc]}"


@pytest.mark.parametrize("path", ["/api/config", "/api/lake/summary", "/api/dw/overview", "/api/dw/charts",
                                  "/api/mining/models", "/api/mining/score-hist", "/api/mining/errors",
                                  "/api/pipeline/dags"])
def test_core_endpoints_respond(path):
    r = get(path)
    assert r.status_code == 200, r.text[:300]


def test_warehouse_counts():
    c = get("/api/dw/overview").json()["counts"]
    assert c == {"fact_reviews": 691806, "dim_product": 112385, "dim_user": 629831,
                 "dim_time": 6557, "review_text": 691806}


def test_three_models_share_one_test_set():
    models = {m["model"]: m for m in get("/api/mining/models").json()}
    assert set(models) == {"naive_bayes", "logistic_regression", "lstm"}
    assert {m["n_test"] for m in models.values()} == {138362}
    assert models["lstm"]["f1_macro"] > models["logistic_regression"]["f1_macro"] > models["naive_bayes"]["f1_macro"]


@pytest.mark.parametrize("query", ["DELETE FROM fact_reviews", "SELECT 1; DROP TABLE dim_user",
                                   "UPDATE dim_user SET review_count = 0"])
def test_sql_box_rejects_writes(query):
    r = requests.post(BASE + "/api/dw/query", json={"sql": query}, timeout=30)
    assert r.status_code == 400


def test_sql_box_is_read_only_even_inside_select():
    r = requests.post(BASE + "/api/dw/query", timeout=30,
                      json={"sql": "WITH x AS (DELETE FROM etl_load_log RETURNING 1) SELECT * FROM x"})
    assert r.status_code == 400


# ------------------------------------------------------------------ Radar sản phẩm
def test_radar_default_cutoff_is_last_day():
    d = get("/api/radar").json()
    assert d["cutoff"] == d["last_day"] == "2023-09-09"
    assert d["first_day"] == "2000-11-01"
    assert isinstance(d["alerts"], list)


def test_radar_example_finds_demo_cutoff():
    d = get("/api/radar/example").json()
    assert d == {"cutoff": DEMO_CUTOFF, "alert_count": 4}


def test_radar_alerts_respect_thresholds():
    d = get("/api/radar", cutoff=DEMO_CUTOFF).json()
    assert d["eligible"] == 19 and d["alert_count"] == len(d["alerts"]) == 4
    for a in d["alerts"]:
        assert a["recent_n"] >= 20 and a["baseline_n"] >= 30
        assert a["rise"] >= 0.15
        assert a["recent_rate"] == pytest.approx(a["recent_negative"] / a["recent_n"])
        assert a["baseline_rate"] == pytest.approx(a["baseline_negative"] / a["baseline_n"])
    rises = [a["rise"] for a in d["alerts"]]
    assert rises == sorted(rises, reverse=True)


def test_radar_alert_matches_independent_sql():
    alert = get("/api/radar", cutoff=DEMO_CUTOFF).json()["alerts"][0]
    row = sql(f"""
        SELECT count(*) FILTER (WHERE t.full_date >  DATE '{DEMO_CUTOFF}' - 30) AS recent_n,
               count(*) FILTER (WHERE t.full_date >  DATE '{DEMO_CUTOFF}' - 30 AND f.rating <= 2) AS recent_neg,
               count(*) FILTER (WHERE t.full_date <= DATE '{DEMO_CUTOFF}' - 30) AS base_n,
               count(*) FILTER (WHERE t.full_date <= DATE '{DEMO_CUTOFF}' - 30 AND f.rating <= 2) AS base_neg
        FROM fact_reviews f JOIN dim_time t USING (time_key) JOIN dim_product p USING (product_key)
        WHERE p.parent_asin = '{alert["parent_asin"]}'
          AND t.full_date > DATE '{DEMO_CUTOFF}' - 90 AND t.full_date <= DATE '{DEMO_CUTOFF}'""")[0]
    assert (row["recent_n"], row["recent_neg"], row["base_n"], row["base_neg"]) == \
        (alert["recent_n"], alert["recent_negative"], alert["baseline_n"], alert["baseline_negative"])


def test_radar_backtest_numbers():
    e = get("/api/radar", cutoff=DEMO_CUTOFF).json()["evaluation"]
    assert e["evaluated"] == 66 and e["drops"] == 7 and e["flagged"] == 4
    assert 0 <= e["hits"] <= e["flagged"] and 0 <= e["stars_hits"] <= e["stars_flagged"]


@pytest.mark.parametrize("cutoff,status", [("1999-01-01", 422), ("2030-01-01", 422), ("abc", 422),
                                            ("2021-02-30", 422)])
def test_radar_rejects_bad_cutoff(cutoff, status):
    assert get("/api/radar", cutoff=cutoff).status_code == status


def test_radar_product_detail_is_consistent():
    alert = get("/api/radar", cutoff=DEMO_CUTOFF).json()["alerts"][0]
    d = get("/api/radar/product", cutoff=DEMO_CUTOFF, asin=alert["parent_asin"]).json()
    assert sum(r["reviews"] for r in d["trend"]) == alert["recent_n"] + alert["baseline_n"]
    assert sum(r["negative"] for r in d["trend"]) == alert["recent_negative"] + alert["baseline_negative"]
    cutoff = dt.date.fromisoformat(DEMO_CUTOFF)
    assert 0 < len(d["evidence"]) <= 5
    for ev in d["evidence"]:
        assert ev["rating"] <= 2
        assert cutoff - dt.timedelta(days=30) < dt.date.fromisoformat(ev["day"]) <= cutoff


def test_radar_product_unknown_asin_is_empty():
    d = get("/api/radar/product", cutoff=DEMO_CUTOFF, asin="NOPE000000").json()
    assert d == {"trend": [], "topics": [], "evidence": []}


def test_radar_product_rejects_missing_params():
    assert get("/api/radar/product", asin="B085KXJGHJ").status_code == 422
    assert get("/api/radar/product", cutoff=DEMO_CUTOFF).status_code == 422


def test_radar_evidence_has_no_raw_html():
    """Nội dung đánh giá gốc có thẻ <br />; tab Khai phá xóa thẻ trước khi hiện, Radar cũng phải sạch."""
    hits = sql(f"""
        SELECT p.parent_asin FROM fact_reviews f JOIN review_text r USING (review_key)
        JOIN dim_product p USING (product_key) JOIN dim_time t USING (time_key)
        WHERE f.rating <= 2 AND r.text_raw LIKE '%<br%'
          AND t.full_date > DATE '{DEMO_CUTOFF}' - 30 AND t.full_date <= DATE '{DEMO_CUTOFF}'
        LIMIT 1""")
    if not hits:
        pytest.skip("không có đánh giá chứa <br> trong cửa sổ mẫu")
    d = get("/api/radar/product", cutoff=DEMO_CUTOFF, asin=hits[0]["parent_asin"]).json()
    texts = [ev["text"] for ev in d["evidence"]] + [e["text"] for t in d["topics"] for e in t["evidence"]]
    assert texts, "không có đoạn trích nào để kiểm tra"
    assert not any(re.search(r"<[a-z/][^>]*>|&#\d+;|&quot;|&amp;", t, re.I) for t in texts), \
        "Radar trả về thẻ HTML hoặc ký tự mã hóa thô"


# ------------------------------------------------------------------ Mô phỏng cải tiến
def test_simulator_default_products():
    items = get("/api/simulator/products").json()
    assert len(items) == 25
    counts = [p["reviews"] for p in items]
    assert counts == sorted(counts, reverse=True)
    assert items[0]["parent_asin"] == DEMO_ASIN


def test_simulator_search_by_name_and_asin():
    items = get("/api/simulator/products", q="moisturizer").json()
    assert items and all("moisturizer" in (p["title"] or "").lower() for p in items)
    assert get("/api/simulator/products", q=DEMO_ASIN.lower()).json()[0]["parent_asin"] == DEMO_ASIN


@pytest.mark.parametrize("q", ["%", "_", "' OR 1=1 --", "\\", "<script>alert(1)</script>"])
def test_simulator_search_special_characters(q):
    r = get("/api/simulator/products", q=q)
    assert r.status_code == 200
    for p in r.json():  # % và _ phải được hiểu là ký tự thường, không phải ký tự đại diện
        assert q.lower() in (p["title"] or "").lower() or q.lower() == p["parent_asin"].lower()


def test_simulator_search_too_long():
    assert get("/api/simulator/products", q="x" * 101).status_code == 422


def analysis(asin):
    r = get("/api/simulator/analysis", asin=asin)
    assert r.status_code == 200, r.text
    return r.json()


FLAT_IRON = "B085KXJGHJ"  # máy duỗi tóc Milantia
GENERIC_ONLY = {"not", "good", "great", "bad", "product", "like", "love", "just", "do", "doe"}


def test_simulator_analysis_totals_and_rules():
    d = analysis(DEMO_ASIN)
    assert (d["total"], d["positive"], d["neutral"], d["negative"]) == (920, 746, 62, 112)
    assert d["status"] == "ok" and d["rules"]
    base = d["negative"] / d["total"]
    terms = {t["id"]: t for t in d["terms"]}
    for r in d["rules"]:
        assert r["joint"] >= 3 and 1 <= len(r["terms"]) <= 2
        assert r["confidence"] == pytest.approx(r["joint"] / r["antecedent"])
        assert r["support"] == pytest.approx(r["joint"] / d["total"])
        assert r["lift"] == pytest.approx(r["confidence"] / base)
        if len(r["terms"]) == 1:  # luật một vấn đề: vế trái = mọi review chứa cụm
            t = terms[r["terms"][0]]
            assert (r["joint"], r["antecedent"]) == (t["negative"], t["mentions"])
    lifts = [r["lift"] for r in d["rules"]]
    assert lifts == sorted(lifts, reverse=True)


def test_simulator_scenario_formula():
    """Lặp lại công thức của giao diện: chọn "didn't help" (12 review 1–2 sao), chuyển đổi 50% → 81,1% lên 81,7%."""
    d = analysis(DEMO_ASIN)
    k = next(t["id"] for t in d["terms"] if t["term"] == "not help")
    affected = sum(1 for r in d["negative_reviews"] if k in r["terms"])
    before = 100 * d["positive"] / d["total"]
    after = before + 50 * affected / d["total"]
    assert affected == 12
    assert round(before, 1) == 81.1 and round(after, 1) == 81.7


def test_simulator_coefficients_cover_terms():
    d = analysis(DEMO_ASIN)
    phrases = {t["id"]: t["phrases"][0] for t in d["terms"]}
    assert d["coefficients"]
    for c in d["coefficients"]:
        assert c["title"] == phrases[c["term"]] and abs(c["coefficient"]) < 20
    values = [abs(c["coefficient"]) for c in d["coefficients"]]
    assert values == sorted(values, reverse=True)


def test_simulator_lowercase_asin_works():
    assert analysis(DEMO_ASIN.lower())["total"] == 920


@pytest.mark.parametrize("asin,status", [("NOPE000000", 404), ("", 422), ("B" * 21, 422)])
def test_simulator_bad_asin(asin, status):
    assert get("/api/simulator/analysis", asin=asin).status_code == status


def test_simulator_insufficient_for_small_product():
    """Sản phẩm 1 đánh giá: không lỗi, báo chưa đủ dữ liệu, không có vấn đề, luật hay hệ số."""
    asin = sql("""SELECT p.parent_asin FROM dim_product p JOIN fact_reviews f USING (product_key)
                  GROUP BY 1 HAVING count(*) = 1 LIMIT 1""")[0]["parent_asin"]
    d = analysis(asin)
    assert d["total"] == 1 and d["status"] == "insufficient"
    assert d["terms"] == d["rules"] == d["coefficients"] == d["negative_reviews"] == []


def test_simulator_terms_statistics():
    from scipy.stats import fisher_exact
    d = analysis(FLAT_IRON)
    assert d["status"] == "ok" and (d["total"], d["negative"]) == (225, 29)
    assert 1 <= len(d["terms"]) <= 8
    for t in d["terms"]:
        words = t["term"].split()
        assert t["negative"] >= 3 and 1 <= len(t["examples"]) <= 2
        assert not set(words) <= GENERIC_ONLY
        assert not (len(words) > 1 and words[-1] in {"not", "no", "never"}), "mảnh câu kiểu 'iron not'"
        expected = ((t["negative"] + 0.5) / (d["negative"] + 1)) / ((t["positive"] + 0.5) / (d["positive"] + 1))
        assert t["ratio"] == pytest.approx(expected)
        p = fisher_exact([[t["negative"], d["negative"] - t["negative"]],
                          [t["positive"], d["positive"] - t["positive"]]], alternative="greater")[1]
        assert t["p_value"] == pytest.approx(p) and p < 0.05


@pytest.mark.parametrize("asin", [FLAT_IRON, DEMO_ASIN])
def test_simulator_term_counts_match_independent_sql(asin):
    d = analysis(asin)
    for t in d["terms"]:
        row = sql(f"""
            SELECT count(*) AS mentions, count(*) FILTER (WHERE f.rating <= 2) AS neg,
                   count(*) FILTER (WHERE f.rating >= 4) AS pos
            FROM fact_reviews f JOIN dim_product p USING (product_key) JOIN review_text r USING (review_key)
            WHERE p.parent_asin = '{asin}' AND r.text_clean ~ '\\m{t["term"]}\\M'""")[0]
        assert (row["mentions"], row["neg"], row["pos"]) == (t["mentions"], t["negative"], t["positive"]), t["term"]


def test_simulator_review_list_counts_each_review_once():
    d = analysis(FLAT_IRON)
    keys = [r["review_key"] for r in d["negative_reviews"]]
    assert len(keys) == len(set(keys)) <= d["negative"]
    for t in d["terms"]:
        assert sum(t["id"] in r["terms"] for r in d["negative_reviews"]) == t["negative"]


def test_simulator_accuracy_against_hand_labels():
    """Đo bằng bộ nhãn tay (tests/data/nhan_van_de.json). Số đo 2026-12-11: tập chỉnh 0,76; kiểm tra độc lập 0,56."""
    from danh_gia_van_de import run
    tune, holdout = run()
    assert tune["precision"] >= 0.70 and tune["review_coverage"] >= 0.45
    assert holdout["precision"] >= 0.50 and holdout["review_coverage"] >= 0.40


def test_simulator_phrases_are_real_wording_from_reviews():
    """Cột "Cách khách viết" phải là chuỗi có thật trong review 1–2 sao gốc của sản phẩm."""
    d = analysis("B08Q76S3MS")
    texts = [r["text"].lower().replace("’", "'") for r in sql("""
        SELECT t.text_raw AS text FROM fact_reviews f JOIN dim_product p USING (product_key)
        JOIN review_text t USING (review_key) WHERE p.parent_asin = 'B08Q76S3MS' AND f.rating <= 2""")]
    for t in d["terms"]:
        assert 1 <= len(t["phrases"]) <= 3
        for phrase in t["phrases"]:
            assert any(phrase in " ".join(x.split()) for x in texts), (t["term"], phrase)
    by_term = {t["term"]: t["phrases"] for t in d["terms"]}
    assert by_term["eyeliner dry"][0] == "eyeliner is dried" and by_term["not stick"][0] == "don't stick"
