"""Product risk signals and retrospective evaluation on the warehouse snapshot."""
import html
import re
from datetime import date

_TAG = re.compile(r"<[^>]*>|<[^>]*$")  # thẻ HTML, kể cả thẻ bị cắt dở ở cuối đoạn trích
_SPACE = re.compile(r"\s+")


def clean_text(text):
    """Văn bản gốc của Amazon chứa thẻ <br /> và ký tự mã hóa (&#34;): đổi về chữ thường để hiển thị."""
    if not text:
        return text
    return _SPACE.sub(" ", html.unescape(_TAG.sub(" ", text))).strip()


def _clean_reviews(reviews):
    return [{**r, "text": clean_text(r.get("text"))} for r in reviews]


RECENT_DAYS = 30
BASELINE_DAYS = 60
MIN_RECENT = 20
MIN_BASELINE = 30
MIN_RISE = 0.15
MIN_DROP = 0.5
DEMO_HISTORY = 120

# Inclusive cutoff. Baseline, observation and outcome windows never overlap.
WINDOWS = """
WITH snapshots AS (
    SELECT %(cutoff)s::date - i * %(recent)s AS cutoff
    FROM generate_series(0, %(history)s) AS g(i)
), daily AS (
    SELECT f.product_key, t.full_date, count(*) AS n,
           count(*) FILTER (WHERE f.rating <= 2) AS negative,
           sum(f.rating) AS stars
    FROM dim_time t JOIN fact_reviews f USING (time_key)
    WHERE t.full_date > %(cutoff)s::date - %(history)s * %(recent)s
                        - %(recent)s - %(baseline)s
      AND t.full_date <= %(cutoff)s::date
    GROUP BY 1, 2
), totals AS (
    SELECT s.cutoff, d.product_key,
           sum(n) FILTER (WHERE full_date <= cutoff - %(recent)s) AS baseline_n,
           sum(negative) FILTER (WHERE full_date <= cutoff - %(recent)s) AS baseline_negative,
           sum(stars) FILTER (WHERE full_date <= cutoff - %(recent)s) AS baseline_stars,
           sum(n) FILTER (WHERE full_date > cutoff - %(recent)s AND full_date <= cutoff) AS recent_n,
           sum(negative) FILTER (WHERE full_date > cutoff - %(recent)s AND full_date <= cutoff) AS recent_negative,
           sum(stars) FILTER (WHERE full_date > cutoff - %(recent)s AND full_date <= cutoff) AS recent_stars,
           sum(n) FILTER (WHERE full_date > cutoff) AS future_n,
           sum(stars) FILTER (WHERE full_date > cutoff) AS future_stars
    FROM snapshots s JOIN daily d ON d.full_date > s.cutoff - %(recent)s - %(baseline)s
                                  AND d.full_date <= s.cutoff + %(recent)s
    GROUP BY 1, 2
), signals AS (
    SELECT *, recent_negative::numeric / NULLIF(recent_n, 0) AS recent_rate,
              baseline_negative::numeric / NULLIF(baseline_n, 0) AS baseline_rate,
              baseline_stars::numeric / NULLIF(baseline_n, 0) AS baseline_rating,
              recent_stars::numeric / NULLIF(recent_n, 0) AS recent_rating,
              future_stars::numeric / NULLIF(future_n, 0) AS future_rating
    FROM totals
    WHERE recent_n >= %(min_recent)s AND baseline_n >= %(min_baseline)s
), classified AS (
    SELECT *, recent_rate - baseline_rate AS rise,
              recent_rate - baseline_rate >= %(rise)s AS alert,
              baseline_rating - recent_rating >= %(drop)s AS stars_alert,
              recent_rating - future_rating >= %(drop)s AS outcome
    FROM signals
)
"""


def review_bounds(query):
    return query("SELECT min(t.full_date) AS first_day, max(t.full_date) AS last_day FROM dim_time t "
                   "WHERE EXISTS (SELECT 1 FROM fact_reviews f WHERE f.time_key = t.time_key)")[0]


def window_params(cutoff, history):
    return dict(cutoff=cutoff, history=history, recent=RECENT_DAYS, baseline=BASELINE_DAYS,
                min_recent=MIN_RECENT, min_baseline=MIN_BASELINE, rise=MIN_RISE, drop=MIN_DROP)


def example_cutoff(query):
    last_day = review_bounds(query)["last_day"]
    if last_day is None:
        return {"cutoff": None}
    matches = query(WINDOWS + """
        SELECT cutoff, count(*) AS alert_count FROM classified WHERE alert
        GROUP BY cutoff ORDER BY alert_count DESC, cutoff DESC LIMIT 1
    """, window_params(last_day, DEMO_HISTORY))
    return matches[0] if matches else {"cutoff": None}


def dashboard(query, requested_cutoff=None):
    bounds = review_bounds(query)
    if bounds["last_day"] is None:
        return {"cutoff": None, "alerts": [], "evaluation": None}
    cutoff = requested_cutoff.isoformat() if requested_cutoff else bounds["last_day"]
    if not bounds["first_day"] <= cutoff <= bounds["last_day"]:
        raise ValueError("Mốc Radar phải nằm trong khoảng ngày có dữ liệu review.")
    params = window_params(cutoff, 6)
    result = query(WINDOWS + """
        SELECT
            (SELECT count(*) FROM classified WHERE cutoff = %(cutoff)s) AS eligible,
            (SELECT count(*) FROM classified WHERE cutoff = %(cutoff)s AND alert) AS alert_count,
            (SELECT coalesce(json_agg(a), '[]'::json) FROM (
                SELECT p.parent_asin, p.title, p.brand, c.recent_n, c.baseline_n,
                       c.recent_negative, c.baseline_negative, c.recent_rate, c.baseline_rate,
                       c.recent_rating, c.rise
                FROM classified c JOIN dim_product p USING (product_key)
                WHERE c.cutoff = %(cutoff)s AND c.alert
                ORDER BY c.rise DESC, c.recent_n DESC, p.parent_asin LIMIT 50
            ) a) AS alerts,
            count(*) AS evaluated,
            count(*) FILTER (WHERE alert) AS flagged,
            count(*) FILTER (WHERE alert AND outcome) AS hits,
            count(*) FILTER (WHERE outcome) AS drops,
            count(*) FILTER (WHERE stars_alert) AS stars_flagged,
            count(*) FILTER (WHERE stars_alert AND outcome) AS stars_hits
        FROM classified
        WHERE cutoff < %(cutoff)s AND future_n >= %(min_recent)s
    """, params)[0]
    return {**bounds, "cutoff": cutoff, "eligible": result["eligible"], "alert_count": result["alert_count"],
            "alerts": result["alerts"], "evaluation": {key: result[key] for key in
            ("evaluated", "flagged", "hits", "drops", "stars_flagged", "stars_hits")}}


TOPICS = {
    "Bao bì": r"\m(packaging|bottle|pump|cap|seal|leak\w*)\M",
    "Mùi hương": r"\m(scent\w*|fragrance\w*|smell\w*|odor\w*)\M",
    "Kết cấu": r"\m(texture|greasy|sticky|thick|watery|oily)\M",
    "Kích ứng": r"\m(irritat\w*|itch\w*|rash\w*|allerg\w*|redness|burning)\M",
    "Rụng tóc": r"\m(hair loss|hair fall\w*|hair thinning|shedding)\M",
}


def product_detail(query, asin: str, cutoff: date):
    params = dict(asin=asin, cutoff=cutoff, recent=RECENT_DAYS, baseline=BASELINE_DAYS)
    review_window = """
        FROM dim_product p JOIN fact_reviews f USING (product_key)
        JOIN dim_time t USING (time_key)
        WHERE p.parent_asin = %(asin)s
          AND t.full_date > %(cutoff)s::date - %(recent)s - %(baseline)s
          AND t.full_date <= %(cutoff)s::date
    """
    trend = query("""
        SELECT ((%(cutoff)s::date - t.full_date) / 10) AS bucket, count(*) AS reviews,
               count(*) FILTER (WHERE f.rating <= 2) AS negative
    """ + review_window + " GROUP BY 1 ORDER BY 1 DESC", params)
    topics = query("""
        WITH negative_reviews AS (
            SELECT f.review_key, f.rating, t.full_date
    """ + review_window + """ AND f.rating <= 2
        ), matched AS (
            SELECT topic.name, n.rating, n.full_date, n.review_key, left(rt.text_raw, 450) AS text,
                   n.full_date > %(cutoff)s::date - %(recent)s AS recent
            FROM negative_reviews n JOIN review_text rt USING (review_key)
            CROSS JOIN unnest(%(names)s::text[], %(patterns)s::text[]) AS topic(name, pattern)
            WHERE rt.text_raw ~* topic.pattern
        ), ranked AS (
            SELECT *, row_number() OVER (PARTITION BY name, recent ORDER BY full_date DESC, review_key DESC) AS rank
            FROM matched
        )
        SELECT name, count(*) FILTER (WHERE recent) AS recent,
               count(*) FILTER (WHERE NOT recent) AS baseline,
               coalesce(json_agg(json_build_object('day', full_date, 'rating', rating, 'text', text)
                                 ORDER BY rank) FILTER (WHERE recent AND rank <= 2), '[]'::json) AS evidence
        FROM ranked GROUP BY name ORDER BY recent DESC, name
    """, {**params, "names": list(TOPICS), "patterns": list(TOPICS.values())})
    evidence = query("""
        SELECT t.full_date AS day, f.rating, left(rt.text_raw, 450) AS text
        FROM dim_product p JOIN fact_reviews f USING (product_key)
        JOIN dim_time t USING (time_key) JOIN review_text rt USING (review_key)
        WHERE p.parent_asin = %(asin)s AND f.rating <= 2
          AND t.full_date > %(cutoff)s::date - %(recent)s AND t.full_date <= %(cutoff)s::date
        ORDER BY t.full_date DESC, f.review_key DESC LIMIT 5
    """, params)
    for topic in topics:
        topic["evidence"] = _clean_reviews(topic["evidence"])
    return {"trend": trend, "topics": topics, "evidence": _clean_reviews(evidence)}
