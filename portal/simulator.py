"""Product improvement simulator: complaint discovery, association rules and a descriptive model.

Everything is computed from the chosen product's own reviews, so it works for any kind of product:
1. discover complaint terms: words and two-word phrases that occur in 1–2★ reviews significantly more
   often than in 4–5★ reviews of the same product;
2. Apriori (one or two terms) with the fixed consequent "review 1–2★": support, confidence, lift;
3. Logistic Regression (terms -> probability of a 1–2★ review), descriptive only.
Accuracy is measured against hand labels in tests/data/nhan_van_de.json (see tests/danh_gia_van_de.py).
"""

import re
from collections import Counter
from itertools import combinations

MIN_JOINT = 3                # a rule needs at least this many 1–2★ reviews containing its terms
MIN_NEGATIVE = 10            # fewer 1–2★ reviews than this: too little evidence to discover terms
MAX_P = 0.05                 # one-sided Fisher exact test, 1–2★ vs 4–5★ reviews containing the term
TERM_LIMIT = 8
NEGATION_WORDS = frozenset("not no nor never none nothing nobody neither nowhere cannot without".split())
# Words that say "bad" or "good" without naming a problem; a term made only of these is skipped.
GENERIC = frozenset("""
not no never nor none nothing without cannot do doe did done does get got go going make made
good great love like nice well better best perfect amaze amazing excellent awesome fine okay ok
bad poor worst terrible horrible awful disappoint disappointed disappointing waste money star
review product item buy bought purchase order ordered one two time thing just really even
would could also still use used using try tried say said think thought want come came look
problem issue end
wo ca sha happy recommend worth satisfied pleased
day days week weeks hour hours minute minutes month months year years times
""".split())  # last two lines: contraction fragments (won't -> "wo not"), mood words, time words
_ANY_NEGATION = r"(?:not|no|never|nothing|without|cannot|\w+n['’]t)"


def products(query, search):
    if search:
        return query("""
            SELECT p.parent_asin, p.title, count(*) AS reviews
            FROM dim_product p JOIN fact_reviews f USING (product_key)
            WHERE lower(p.parent_asin) = lower(%(search)s)
               OR strpos(lower(p.title), lower(%(search)s)) > 0
            GROUP BY p.parent_asin, p.title
            ORDER BY (lower(p.parent_asin) = lower(%(search)s)) DESC, reviews DESC, p.parent_asin
            LIMIT 25
        """, {"search": search})
    return query("""
        SELECT p.parent_asin, p.title, count(*) AS reviews
        FROM dim_product p JOIN fact_reviews f USING (product_key)
        WHERE p.title ~* 'moisturi[sz]|face cream|facial cream|skin cream'
        GROUP BY p.parent_asin, p.title
        ORDER BY reviews DESC, p.parent_asin LIMIT 25
    """)


def _surface_forms(term, texts, limit=3):
    """How customers actually wrote a cleaned term ("not stick" -> "don't stick", "hard use" -> "hard to use").

    Each cleaned word matches the original words that share its stem; up to two words (removed stop
    words) may sit between them. Most frequent spellings first."""
    parts = []
    for word in term.split():
        if word in NEGATION_WORDS:
            parts.append(_ANY_NEGATION)
        elif word.endswith("y") and len(word) > 2:  # lemmatized "dry" was "dried"
            parts.append(r"\b" + re.escape(word[:-1]) + r"(?:y|i)\w*")
        else:
            parts.append(r"\b" + re.escape(word if len(word) <= 4 else word[:max(4, len(word) - 2)]) + r"\w*")
    pattern = re.compile(r"(?:\W+\w+){0,2}?\W+".join(parts), re.IGNORECASE)
    counts = Counter()
    for text in texts:
        for match in pattern.finditer(text or ""):
            counts[re.sub(r"\s+", " ", match.group(0).lower().replace("’", "'"))] += 1
    # On ties, prefer a spelling that differs from the cleaned term (e.g. "wouldn't stay" over "not stay").
    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0] == term, kv[0]))
    return [form for form, _ in ranked[:limit]] or [term]


def analyse(query, asin):
    import numpy as np
    from radar import clean_text
    from scipy.stats import fisher_exact
    from sklearn.feature_extraction.text import CountVectorizer

    rows = query("""
        SELECT f.review_key, f.rating, coalesce(t.text_clean, '') AS text_clean, t.text_raw
        FROM dim_product p JOIN fact_reviews f USING (product_key)
        LEFT JOIN review_text t USING (review_key)
        WHERE p.parent_asin = %(asin)s
        ORDER BY f.review_key
    """, {"asin": asin})
    if not rows:
        return None
    total = len(rows)
    negative = sum(r["rating"] <= 2 for r in rows)
    positive = sum(r["rating"] >= 4 for r in rows)
    result = {"total": total, "positive": positive, "neutral": total - positive - negative,
              "negative": negative, "min_negative": MIN_NEGATIVE, "terms": [], "rules": [],
              "coefficients": [], "negative_reviews": []}
    if negative < MIN_NEGATIVE or positive == 0:
        result["status"] = "insufficient"
        return result

    vectorizer = CountVectorizer(binary=True, ngram_range=(1, 2), min_df=2,
                                 token_pattern=r"(?u)\b[a-z]{2,}\b")
    try:
        matrix = vectorizer.fit_transform([r["text_clean"] for r in rows]).tocsc()
    except ValueError:  # empty vocabulary
        result["status"] = "insufficient"
        return result
    neg_mask = np.array([r["rating"] <= 2 for r in rows])
    pos_mask = np.array([r["rating"] >= 4 for r in rows])
    neg_counts = np.asarray(matrix[neg_mask].sum(axis=0)).ravel()
    pos_counts = np.asarray(matrix[pos_mask].sum(axis=0)).ravel()
    ratio = ((neg_counts + 0.5) / (negative + 1)) / ((pos_counts + 0.5) / (positive + 1))
    min_hits = max(MIN_JOINT, round(0.08 * negative))
    vocabulary = vectorizer.get_feature_names_out()
    p_values = np.ones(len(vocabulary))
    for j in np.flatnonzero((neg_counts >= min_hits) & (ratio > 1)):
        p_values[j] = fisher_exact([[neg_counts[j], negative - neg_counts[j]],
                                    [pos_counts[j], positive - pos_counts[j]]], alternative="greater")[1]

    chosen = []  # (column, set of all row indices containing the term)
    for j in np.lexsort((-neg_counts, -ratio)):
        if len(chosen) == TERM_LIMIT:
            break
        words = vocabulary[j].split()
        if p_values[j] >= MAX_P or all(w in GENERIC for w in words):
            continue
        if len(words) > 1 and words[-1] in NEGATION_WORDS:  # cut-off fragment such as "iron not"
            continue
        rows_with = set(int(i) for i in matrix[:, j].nonzero()[0])
        complaints = {i for i in rows_with if neg_mask[i]}
        # Skip a term that mostly repeats the 1–2★ reviews of a term already chosen ("stick" vs "not stick").
        if any(len(complaints & {i for i in seen if neg_mask[i]}) / len(complaints | {i for i in seen if neg_mask[i]})
               >= 0.6 for _, seen in chosen):
            continue
        chosen.append((j, rows_with))

    for k, (j, rows_with) in enumerate(chosen):
        complaints = sorted(i for i in rows_with if neg_mask[i])
        result["terms"].append({
            "id": k, "term": vocabulary[j],
            "phrases": _surface_forms(vocabulary[j], [clean_text(rows[i]["text_raw"] or "") for i in complaints]),
            "mentions": len(rows_with), "negative": int(neg_counts[j]), "positive": int(pos_counts[j]),
            "ratio": float(ratio[j]), "p_value": float(p_values[j]),
            "examples": [clean_text(rows[i]["text_raw"] or "")[:220] for i in complaints[:2]],
        })
    # Per 1–2★ review: the terms it contains, so the scenario counts each review once.
    for i in np.flatnonzero(neg_mask):
        ids = [k for k, (_, rows_with) in enumerate(chosen) if int(i) in rows_with]
        if ids:
            result["negative_reviews"].append({"review_key": rows[i]["review_key"], "terms": ids})
    sets = [rows_with for _, rows_with in chosen]
    result["rules"] = _rules(result["terms"], sets, neg_mask, total, negative)
    result["coefficients"] = _coefficients(result["terms"], sets, neg_mask, total, negative)
    result["status"] = "ok" if chosen else "none"
    return result


def _rules(terms, sets, neg_mask, total, negative):
    """Apriori, levels 1 and 2, with the fixed consequent "review 1–2★".
    Every frequent pair has two frequent singleton subsets, so pairs are built from frequent singletons."""
    frequent = [k for k, s in enumerate(sets) if sum(neg_mask[i] for i in s) >= MIN_JOINT]
    rules = []
    for combo in [(k,) for k in frequent] + list(combinations(frequent, 2)):
        antecedent = set.intersection(*(sets[k] for k in combo))
        if len(combo) == 2 and len(antecedent) in (len(sets[combo[0]]), len(sets[combo[1]])):
            continue  # one term always contains the other ("eyeliner dry" ⊂ "dry"): nothing new
        joint = sum(1 for i in antecedent if neg_mask[i])
        if joint < MIN_JOINT:
            continue
        confidence = joint / len(antecedent)
        rules.append({"terms": list(combo), "aspects": [terms[k]["phrases"][0] for k in combo],
                      "joint": joint, "antecedent": len(antecedent), "support": joint / total,
                      "confidence": confidence, "lift": confidence / (negative / total)})
    rules.sort(key=lambda row: (-row["lift"], -row["joint"]))
    return rules


def _coefficients(terms, sets, neg_mask, total, negative):
    """Descriptive Logistic Regression on the chosen product: term present -> log-odds of a 1–2★ review."""
    from sklearn.linear_model import LogisticRegression

    active = [k for k, s in enumerate(sets) if MIN_JOINT <= len(s) < total]
    if not active or min(negative, total - negative) < 10:
        return []
    x = [[int(i in sets[k]) for k in active] for i in range(total)]
    model = LogisticRegression(solver="lbfgs")
    model.fit(x, [int(v) for v in neg_mask])
    result = [{"term": k, "title": terms[k]["phrases"][0], "coefficient": float(c)}
              for k, c in zip(active, model.coef_[0])]
    return sorted(result, key=lambda row: -abs(row["coefficient"]))
