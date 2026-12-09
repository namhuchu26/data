"""Aspect association mining and descriptive model for a product's reviews."""

from itertools import combinations

from sklearn.linear_model import LogisticRegression


# Match complaint cues in English review text without consulting its star rating.
ASPECTS = (
    ("irritation", "Kích ứng da", r"\m(rash\w*|break\s*out|broke\s*out|irritated|irritation|itchy|itching|stinging|burned my skin)\M"),
    ("packaging", "Bao bì", r"\m(leak\w*|broken (bottle|pump|cap)|pump (broke|doesn.t work|stopped working)|damaged packaging|hard to (open|dispense))\M"),
    ("scent", "Mùi hương", r"\m((strong|overpowering|awful|bad|unpleasant|terrible) (smell|scent|fragrance)|smell\w* (bad|awful|terrible)|stink\w*)\M"),
    ("absorption", "Độ thẩm thấu", r"\m(greasy|sticky|oily residue|doesn.t absorb|didn.t absorb|won.t absorb|never absorbs|sits on (my|the) skin)\M"),
    ("ingredients", "Thành phần", r"\m(harsh ingredients|too much alcohol|unwanted ingredients|ingredient\w* (changed|change)|changed (the )?(formula|ingredients)|bad ingredients)\M"),
)
MIN_JOINT = 3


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


def analyse(query, asin):
    columns = " + ".join(
        f"CASE WHEN t.text_raw ~* %(aspect_{i})s THEN {1 << i} ELSE 0 END"
        for i in range(len(ASPECTS))
    )
    groups = query(f"""
        SELECT ({columns}) AS mask, CASE WHEN f.rating <= 2 THEN 'negative'
                   WHEN f.rating >= 4 THEN 'positive' ELSE 'neutral' END AS label,
               count(*) AS reviews
        FROM dim_product p JOIN fact_reviews f USING (product_key)
        LEFT JOIN review_text t USING (review_key)
        WHERE p.parent_asin = %(asin)s
        GROUP BY 1, 2
    """, {"asin": asin, **{f"aspect_{i}": row[2] for i, row in enumerate(ASPECTS)}})
    if not groups:
        return None
    return summarize(groups)


def summarize(groups):
    total = sum(row["reviews"] for row in groups)
    negative_groups = [row for row in groups if row["label"] == "negative"]
    negative = sum(row["reviews"] for row in negative_groups)
    positive = sum(row["reviews"] for row in groups if row["label"] == "positive")

    def matching(groups, mask):
        return sum(row["reviews"] for row in groups if row["mask"] & mask == mask)

    aspects = []
    frequent = []
    for i, (key, title, _) in enumerate(ASPECTS):
        bit = 1 << i
        count = matching(groups, bit)
        complaints = matching(negative_groups, bit)
        aspects.append({"key": key, "title": title, "mask": bit,
                        "mentions": count, "negative": complaints})
        if complaints >= MIN_JOINT:
            frequent.append(bit)

    # Apriori level 1 -> 2 with a fixed negative consequent.
    # Every frequent pair must have two frequent singleton subsets.
    candidates = frequent + [a | b for a, b in combinations(frequent, 2)]
    rules = []
    for mask in candidates:
        joint = matching(negative_groups, mask)
        if joint < MIN_JOINT:
            continue
        antecedent = matching(groups, mask)
        confidence = joint / antecedent
        rules.append({"aspects": [a["title"] for a in aspects if a["mask"] & mask],
                      "joint": joint, "antecedent": antecedent, "support": joint / total,
                      "confidence": confidence, "lift": confidence / (negative / total)})
    rules.sort(key=lambda row: (-row["lift"], -row["joint"]))
    return {
        "total": total, "positive": positive, "negative": negative,
        "neutral": total - positive - negative, "aspects": aspects, "rules": rules,
        "negative_groups": [{"mask": r["mask"], "reviews": r["reviews"]}
                            for r in negative_groups if r["mask"]],
        "coefficients": logistic_coefficients(groups, aspects, total, negative),
    }


def logistic_coefficients(groups, aspects, total, negative):
    # Weighted groups are equivalent to repeated rows with identical features.
    active = [a for a in aspects if MIN_JOINT <= a["mentions"] < total]
    if not active or min(negative, total - negative) < 10:
        return []
    x = [[int(bool(row["mask"] & a["mask"])) for a in active] for row in groups]
    y = [int(row["label"] == "negative") for row in groups]
    model = LogisticRegression(solver="lbfgs")
    model.fit(x, y, sample_weight=[row["reviews"] for row in groups])
    result = [{"title": a["title"], "coefficient": float(coef)}
              for a, coef in zip(active, model.coef_[0])]
    return sorted(result, key=lambda row: -abs(row["coefficient"]))
