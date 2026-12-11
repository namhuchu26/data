"""Đo độ chính xác của "Vấn đề phát hiện tự động" (tab Mô phỏng) bằng bộ nhãn tay tests/data/nhan_van_de.json.

Chạy (cần hệ thống đang chạy): python tests/danh_gia_van_de.py
Gọi đúng API thật của Portal: GET /api/simulator/analysis?asin=...

Ba chỉ số, tính riêng cho tập dùng để chỉnh (5 sản phẩm) và tập kiểm tra độc lập (2 sản phẩm):
- Độ chính xác cụm từ: tỷ lệ cụm hiện ra "gọi đúng tên" một vấn đề X, nghĩa là cụm có từ bắt đầu bằng một
  gốc từ của X (trường tu_goi_ten) VÀ ít nhất một nửa số review đã gán nhãn chứa cụm đó có vấn đề X.
- Độ phủ vấn đề: trong các vấn đề có ít nhất 3 review gán nhãn, tỷ lệ vấn đề có ít nhất một cụm đúng.
- Độ phủ review: trong các review có vấn đề cụ thể, tỷ lệ review chứa một cụm đúng trỏ tới vấn đề của nó.
"""
import json
import os
import pathlib
from collections import Counter

import requests

BASE = os.getenv("PORTAL_URL", "http://localhost:8000").rstrip("/")
LABELS = pathlib.Path(__file__).with_name("data") / "nhan_van_de.json"


def names(term, stems):
    return any(tok.startswith(stem) for tok in term.split() for stem in stems)


def evaluate(products):
    shown = correct = issues_total = issues_hit = reviews_total = reviews_hit = 0
    detail = {}
    for asin, p in products.items():
        d = requests.get(f"{BASE}/api/simulator/analysis", params={"asin": asin}, timeout=120).json()
        labels = {r["review_key"]: set(r["van_de"]) for r in p["review"]}
        hits = {t["id"]: set() for t in d["terms"]}
        for r in d["negative_reviews"]:
            for k in r["terms"]:
                hits[k].add(r["review_key"])
        good, marks = [], []
        for t in d["terms"]:
            labelled = [labels[k] for k in hits[t["id"]] if k in labels]
            issue = next((x for x, stems in p["tu_goi_ten"].items() if names(t["term"], stems) and labelled
                          and sum(x in s for s in labelled) / len(labelled) >= 0.5), None)
            shown += 1
            if issue:
                correct += 1
                good.append((issue, hits[t["id"]]))
            marks.append(f'{t["term"]}→{issue}' if issue else f'{t["term"]} ✗')
        frequent = [x for x, n in Counter(x for s in labels.values() for x in s).items() if n >= 3]
        issues_total += len(frequent)
        issues_hit += len(set(frequent) & {x for x, _ in good})
        for key, s in labels.items():
            if s:
                reviews_total += 1
                reviews_hit += any(x in s and key in h for x, h in good)
        detail[asin] = marks
    return {"precision": correct / max(shown, 1), "terms": shown, "issue_recall": issues_hit / issues_total,
            "issues": issues_total, "review_coverage": reviews_hit / reviews_total, "detail": detail}


def run():
    data = json.loads(LABELS.read_text(encoding="utf-8"))["san_pham"]
    tune = {a: p for a, p in data.items() if not p.get("kiem_tra_doc_lap")}
    holdout = {a: p for a, p in data.items() if p.get("kiem_tra_doc_lap")}
    return evaluate(tune), evaluate(holdout)


if __name__ == "__main__":
    for name, r in zip(("Tập dùng để chỉnh (5 sản phẩm)", "Kiểm tra độc lập (2 sản phẩm)"), run()):
        print(f"\n{name}: độ chính xác cụm {r['precision']:.2f} ({r['terms']} cụm) | "
              f"độ phủ vấn đề {r['issue_recall']:.2f} ({r['issues']} vấn đề) | độ phủ review {r['review_coverage']:.2f}")
        for asin, marks in r["detail"].items():
            print("  ", asin, ", ".join(marks))
