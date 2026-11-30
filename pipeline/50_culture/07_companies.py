"""Companies headquartered (P159) in the 7 countries -> points_companies.parquet.

Universe: items with a headquarters location (P159) whose place is in one of the 7 countries
and that look like businesses (industry P452, stock exchange P414, employees P1128, revenue
P2139, or a company/bank/airline class).  Non-business organisations (universities,
government bodies, militant groups, parties, sports teams, NGOs without an industry...) are
removed by their P31 class labels.  Location = HQ statement coordinate qualifier (P159/P625),
else the HQ place's coordinate (P625) when the place is a city/locality (not a country or a
first-level admin unit), else the company's own P625.  Dissolved companies (P576) are dropped.
civ_district = majority vote of the industries' keyword classes (DISTRICT_RULES).
"""
from collections import Counter

from cult import *

Q_LIST = """
SELECT DISTINCT ?item WHERE {
  ?hq wdt:P17 wd:%s .
  ?item wdt:P159 ?hq .
  { ?item wdt:P452 [] } UNION { ?item wdt:P414 [] } UNION { ?item wdt:P1128 [] } UNION { ?item wdt:P2139 [] }
  UNION { ?item wdt:P31 wd:Q891723 } UNION { ?item wdt:P31 wd:Q4830453 } UNION { ?item wdt:P31 wd:Q783794 }
  UNION { ?item wdt:P31 wd:Q6881511 } UNION { ?item wdt:P31 wd:Q270791 } UNION { ?item wdt:P31 wd:Q22687 }
  UNION { ?item wdt:P31 wd:Q46970 } UNION { ?item wdt:P31 wd:Q658255 } UNION { ?item wdt:P31 wd:Q167037 }
  FILTER NOT EXISTS { ?item wdt:P31 wd:Q5 }
}"""

# NB: the HQ fields of this (older) query are ignored; HQs come from Q_HQ (all statements).
Q_DETAIL = """
SELECT ?item (SAMPLE(?label_) AS ?label) (SAMPLE(?sl_) AS ?sl) (SAMPLE(?hq_) AS ?hq) (SAMPLE(?hqlabel_) AS ?hqlabel)
       (SAMPLE(?hqcoord_) AS ?hqcoord) (SAMPLE(?qcoord_) AS ?qcoord) (SAMPLE(?itemcoord_) AS ?itemcoord)
       (GROUP_CONCAT(DISTINCT STRAFTER(STR(?ind_), "entity/"); separator=" ") AS ?industries)
       (GROUP_CONCAT(DISTINCT STRAFTER(STR(?ex_), "entity/"); separator=" ") AS ?exchanges)
       (GROUP_CONCAT(DISTINCT STRAFTER(STR(?cls_), "entity/"); separator=" ") AS ?classes)
       (MAX(?emp_) AS ?employees) (MIN(?inc_) AS ?inception) (SAMPLE(?desc_) AS ?desc)
       (MAX(?dissolved_) AS ?dissolved)
WHERE { {VALUES}
  ?item wikibase:sitelinks ?sl_ .
  OPTIONAL { ?item rdfs:label ?label_ FILTER(lang(?label_)="en") }
  OPTIONAL { ?item schema:description ?desc_ FILTER(lang(?desc_)="en") }
  OPTIONAL { ?item p:P159 ?hqs . ?hqs ps:P159 ?hq_ .
             OPTIONAL { ?hqs pq:P625 ?qcoord_ }
             OPTIONAL { ?hq_ wdt:P625 ?hqcoord_ }
             OPTIONAL { ?hq_ rdfs:label ?hqlabel_ FILTER(lang(?hqlabel_)="en") } }
  OPTIONAL { ?item wdt:P625 ?itemcoord_ }
  OPTIONAL { ?item wdt:P452 ?ind_ }
  OPTIONAL { ?item wdt:P414 ?ex_ }
  OPTIONAL { ?item wdt:P31 ?cls_ }
  OPTIONAL { ?item wdt:P1128 ?emp_ }
  OPTIONAL { ?item wdt:P571 ?inc_ }
  OPTIONAL { ?item wdt:P576 ?dissolved_ }
} GROUP BY ?item"""

Q_HQ = """
SELECT ?item ?hq ?hqlabel ?hqcoord ?qcoord ?end
       (GROUP_CONCAT(DISTINCT STRAFTER(STR(?hqctry_), "entity/"); separator=" ") AS ?hqctry)
       (GROUP_CONCAT(DISTINCT STRAFTER(STR(?hqcls_), "entity/"); separator=" ") AS ?hqcls)
WHERE { {VALUES}
  ?item p:P159 ?st . ?st ps:P159 ?hq .
  FILTER NOT EXISTS { ?st wikibase:rank wikibase:DeprecatedRank }
  OPTIONAL { ?st pq:P625 ?qcoord }
  OPTIONAL { ?st pq:P582 ?end }
  OPTIONAL { ?hq wdt:P625 ?hqcoord }
  OPTIONAL { ?hq wdt:P17 ?hqctry_ }
  OPTIONAL { ?hq wdt:P31 ?hqcls_ }
  OPTIONAL { ?hq rdfs:label ?hqlabel FILTER(lang(?hqlabel)="en") }
} GROUP BY ?item ?hq ?hqlabel ?hqcoord ?qcoord ?end"""

# industry label keyword -> Civ district (rule order breaks ties)
DISTRICT_RULES = [
    ("Encampment", r"defen[cs]e|\barms\b|weapon|military|ammunition|ordnance"),
    ("Aerodrome", r"airline|aviation|aerospace|airport|aircraft|air transport|helicopter|space|satellite"),
    ("Harbor", r"shipping|\bports?\b|maritime|shipbuild|logistic|freight|seafood|fishing|container|courier|transport|railway|\brail"),
    ("Theater Square", r"\bfilm|media|entertainment|music|television|broadcast|publish|newspaper|\bnews|advertis|animation|radio|journalism|cinema|record label|magazine|\bbook|mass media"),
    ("Entertainment Complex", r"\bsport|cricket|gambl|casino|amusement|theme park|leisure|tourism|hospitality|hotel|resort|restaurant"),
    ("Dam", r"hydro|electric power|power generation|electricity|renewable|solar|wind power|power station|electric utilit|\butilit"),
    ("Campus", r"software|information technology|\bit\b|it service|computer|internet|technology|telecom|electronics|semiconductor|research|e-commerce|online|education|biotech|\bdata|artificial intelligence|consult|outsourc|digital|video game|mobile"),
    ("Commercial Hub", r"bank|financ|insurance|invest|stock|capital|credit|microfinance|asset management|fintech|payment|real estate|retail|trade|wholesale|commerce|holding|supermarket|health ?care|hospital|conglomerate|business service|professional service|non-profit|development"),
    ("Industrial Zone", r"manufactur|automotive|vehicle|\bmotor|steel|iron|metal|chemical|pharma|drug|textile|cement|mining|\boil\b|petroleum|natural gas|refin|fertili|engineering|construction|machinery|industr|tobacco|food|beverage|brew|sugar|\btea\b|dairy|paper|plastic|rubber|tyre|tire|glass|jute|garment|apparel|clothing|consumer goods|agri|cosmetic|paint|infrastructure|energy|fuel|coal|power|electrical equipment|jewel|leather|footwear"),
]
DISTRICTS = [d for d, _ in DISTRICT_RULES]

# Non-business organisations to drop (matched on P31 class labels) unless they also carry a business class
NONBIZ = r"universit|college|school|institut(?:e|ion) of|educational|academy|government|ministry|department|agency|authority|board|commission|council|political party|militant|terrorist|armed|rebel|insurgent|guerrilla|sports team|cricket team|football club|\bclub\b|league|religious|church|diocese|mosque|temple|trade union|think tank|police|military unit|army|regiment|court|parliament|municipal|embassy|consulate|charity|foundation|museum|library|hospital|research institute|higher education|learned society|scientific"
BIZ = r"company|business(?! school)|enterprise|corporation|conglomerate|bank|airline|manufacturer|cooperative|brand|firm|operator|publisher|newspaper|broadcaster|television|radio station|record label|studio|insurance|microfinance|non-governmental|development organization|stock exchange|hotel chain|retail|store|chain|conglomerate"

COARSE_HQ = r"\bcountry\b|sovereign state|state of india|union territory|province|division of bangladesh|region of|administrative territorial entity of the first|states and territories|federal|dzongkhag|atoll"


def main():
    lst = []
    for iso, q in COUNTRIES.items():
        d = sparql(f"comp_list_{iso}", Q_LIST % q)
        d["hq_country"] = iso
        print(iso, len(d))
        lst.append(d)
    lst = pd.concat(lst).drop_duplicates("item")
    det = sparql_values("comp_details", Q_DETAIL, lst["item"], chunk=400).drop_duplicates("item")
    det = det.drop(columns=["hq", "hqlabel", "hqcoord", "qcoord"])
    # companies with no P159: HQ from the English Wikipedia infobox (headquarters / hq_location_city)
    sup = nohq_supplement()
    if len(sup):
        sup = sup[sup["hqcoord"].notna() & sup["hqctry"].isin(set(QID2ISO)) & ~sup["hq"].isin(set(QID2ISO))]
        sup = sup[~sup["item"].isin(det["item"])].drop_duplicates("item")
        sup = add_lonlat(sup, "hqcoord").rename(columns={"lon": "hlon", "lat": "hlat"})
        sup["qlon"] = np.nan; sup["qlat"] = np.nan; sup["hq_coarse"] = False; sup["hq_is_country"] = False
        sup["hq_source"] = "enwiki_infobox"
        det = pd.concat([det, sparql_values("comp_details", Q_DETAIL, sup["item"], chunk=400).drop_duplicates("item")
                         .drop(columns=["hq", "hqlabel", "hqcoord", "qcoord"])], ignore_index=True).drop_duplicates("item")
    hq = sparql_values("comp_hq", Q_HQ, lst["item"], chunk=400)
    # ------- choose one HQ in the region per company
    hq = add_lonlat(hq, "hqcoord").rename(columns={"lon": "hlon", "lat": "hlat"})
    hq = add_lonlat(hq, "qcoord").rename(columns={"lon": "qlon", "lat": "qlat"})
    cl_ids = {x for s in hq["hqcls"].fillna("") for x in s.split()}
    rev = sparql_values("comp_revenue", """
SELECT ?item ?rev ?unit ?date WHERE { {VALUES}
  ?item p:P2139 ?st . ?st psv:P2139 ?v . ?v wikibase:quantityAmount ?rev ; wikibase:quantityUnit ?unit .
  OPTIONAL { ?st pq:P585 ?date }
}""", det["item"], chunk=500)
    ind_ids = {x for s in det["industries"].fillna("") for x in s.split()}
    ex_ids = {x for s in det["exchanges"].fillna("") for x in s.split()}
    cls_ids = {x for s in det["classes"].fillna("") for x in s.split()}
    unit_ids = set(rev["unit"]) if len(rev) else set()
    lab = labels("comp_labels", ind_ids | ex_ids | unit_ids)
    lab.update(labels("comp_class_labels", cls_ids | cl_ids))

    hq["hq_in_region"] = hq["hqctry"].fillna("").map(lambda s: any(x in QID2ISO for x in s.split()))
    hq["hq_is_country"] = hq["hq"].isin(set(QID2ISO)) | hq["hqcls"].fillna("").str.contains(r"\bQ6256\b|\bQ3624078\b")
    hq["hq_cls_label"] = hq["hqcls"].fillna("").map(lambda s: "; ".join(lab.get(x, x) for x in s.split()))
    hq["hq_coarse"] = hq["hq_cls_label"].str.contains(COARSE_HQ, case=False) | hq["hq_is_country"]
    hq["q_in_bbox"] = hq["qlon"].between(60, 98) & hq["qlat"].between(-1, 38)
    hq["cur"] = hq["end"].isna()
    # score: in-region current HQ with statement coordinate > city HQ > coarse (admin1) HQ
    hq["score"] = (hq["hq_in_region"] | hq["q_in_bbox"]).astype(int) * 100 + hq["cur"].astype(int) * 10 \
        + hq["q_in_bbox"].astype(int) * 5 + (~hq["hq_coarse"]).astype(int) * 3 + hq["hlon"].notna().astype(int)
    hq = hq.sort_values(["item", "score"], ascending=[True, False]).drop_duplicates("item")
    hq = hq[(hq["hq_in_region"] | hq["q_in_bbox"])]
    hq["hq_source"] = "wikidata_P159"
    if len(sup):
        hq = pd.concat([hq, sup[["item", "hq", "hqlabel", "hlon", "hlat", "qlon", "qlat", "hq_coarse", "hq_is_country", "hqctry", "hq_source"]]],
                       ignore_index=True)
    det = det.merge(hq[["item", "hq", "hqlabel", "hlon", "hlat", "qlon", "qlat", "hq_coarse", "hq_is_country", "hqctry", "hq_source"]],
                    on="item", how="inner")
    det = add_lonlat(det, "itemcoord").rename(columns={"lon": "ilon", "lat": "ilat"})
    use_q = det["qlon"].notna() & det["qlon"].between(60, 98)
    use_h = ~use_q & det["hlon"].notna() & ~det["hq_coarse"]
    use_i = ~use_q & ~use_h & det["ilon"].notna()
    use_c = ~use_q & ~use_h & ~use_i & det["hlon"].notna() & ~det["hq_is_country"]   # admin1-level fallback
    det["lon"] = np.select([use_q, use_h, use_i, use_c], [det.qlon, det.hlon, det.ilon, det.hlon], np.nan)
    det["lat"] = np.select([use_q, use_h, use_i, use_c], [det.qlat, det.hlat, det.ilat, det.hlat], np.nan)
    det["coord_source"] = np.select([use_q, use_h, use_i, use_c], ["hq_statement", "hq_place", "item", "hq_admin1"], "none")
    det["country"] = det["hqctry"].fillna("").map(lambda s: next((QID2ISO[x] for x in s.split() if x in QID2ISO), None))

    # ------- business filter
    det["class_labels"] = det["classes"].fillna("").map(lambda s: "; ".join(lab.get(x, x) for x in s.split()))
    cl = det["class_labels"].str.lower()
    is_biz = cl.str.contains(BIZ) | det["exchanges"].fillna("").ne("")
    nonbiz = cl.str.contains(NONBIZ) & ~cl.str.contains(BIZ)
    badname = det["label"].fillna("").str.contains(r"\bMinistry\b|Pariyojana|Yojana|^Department of|^Government of", case=False)
    det = det[is_biz & ~nonbiz & ~badname & det["dissolved"].isna()].copy()
    miss = det.loc[det["label"].isna(), "item"]
    if len(miss):
        ml = sparql_values("comp_mul_labels", """SELECT ?item (SAMPLE(?l_) AS ?l) WHERE { {VALUES}
  ?item rdfs:label ?l_ FILTER(lang(?l_) IN ("mul", "en-gb", "en-in", "en-ca")) } GROUP BY ?item""", miss)
        if len(ml):
            det["label"] = det["label"].fillna(det["item"].map(dict(zip(ml["item"], ml["l"]))))

    det["industry"] = det["industries"].fillna("")
    det["industry_label"] = det["industry"].map(lambda s: "; ".join(lab.get(x, x) for x in s.split()))
    det["stock_exchange"] = det["exchanges"].fillna("").map(lambda s: "; ".join(lab.get(x, x) for x in s.split()))

    def district(r):
        votes = Counter()
        for lab_ in [x for x in r.industry_label.lower().split("; ") if x]:
            for k, (d, rx) in enumerate(DISTRICT_RULES):
                if re.search(rx, lab_):
                    votes[d] += 1
                    break
        if votes:
            m = max(votes.values())
            return next(d for d in DISTRICTS if votes.get(d) == m), "industry"
        txt = " | ".join(x for x in (r.desc, r.label, r.class_labels) if isinstance(x, str)).lower()
        for d, rx in DISTRICT_RULES:
            if re.search(rx, txt):
                return d, "description"
        return None, None
    dd = det.apply(district, axis=1)
    det["civ_district"] = [a for a, b in dd]
    det["district_rule"] = [b for a, b in dd]
    det = det[det["lon"].notna()]
    det = to_hex(det, keep_outside=False)
    if len(rev):
        rev["rev"] = rev["rev"].astype(float)
        rev = rev.sort_values(["item", "date"], na_position="first").drop_duplicates("item", keep="last")
        det = det.merge(rev.rename(columns={"rev": "revenue", "unit": "revenue_unit", "date": "revenue_date"}), on="item", how="left")
        det["revenue_unit"] = det["revenue_unit"].map(lambda u: lab.get(u, u) if isinstance(u, str) else u)
        det["revenue_year"] = det["revenue_date"].map(year_of)
    out = pd.DataFrame({
        "id": "co_" + det["item"], "name": det["label"].fillna(det["item"]),
        "kind": np.where(det["stock_exchange"] != "", "listed_company", "company"),
        "lon": det["lon"], "lat": det["lat"], "hex_id": det["hex_id"], "wikidata": det["item"],
        "sitelinks": det["sl"].astype(int), "industry": det["industry"], "industry_label": det["industry_label"],
        "civ_district": det["civ_district"], "district_rule": det["district_rule"],
        "employees": pd.to_numeric(det["employees"], errors="coerce"),
        "stock_exchange": det["stock_exchange"], "is_listed": det["stock_exchange"] != "",
        "revenue": pd.to_numeric(det.get("revenue"), errors="coerce"), "revenue_unit": det.get("revenue_unit"),
        "revenue_year": det.get("revenue_year"), "founded": det["inception"].map(year_of),
        "hq": det["hqlabel"], "hq_wikidata": det["hq"], "hq_source": det["hq_source"], "coord_source": det["coord_source"],
        "country": det["country"].fillna(det["admin"]), "in_scope": det["in_scope"], "description": det["desc"],
        "classes": det["class_labels"],
    }).sort_values("sitelinks", ascending=False)
    out = out[out["in_scope"]].drop_duplicates("wikidata")
    save(out, "points_companies.parquet")
    print(out.groupby("civ_district", dropna=False).size())
    print(out.coord_source.value_counts())
    print(out[["name", "industry_label", "civ_district", "hq", "employees", "sitelinks"]].head(40).to_string())


# ---------------------------------------------------------------- companies without P159 in Wikidata
NOHQ_CLASSES = "wd:Q4830453 wd:Q783794 wd:Q891723 wd:Q6881511 wd:Q270791 wd:Q22687 wd:Q46970 wd:Q2401749 wd:Q167037 wd:Q1058914 wd:Q219577 wd:Q18388277 wd:Q1589009"
WP_RAW = H.RAW / "wikipedia_culture"


def wp_raw(title):
    """English Wikipedia wikitext via index.php?action=raw (cached)."""
    WP_RAW.mkdir(parents=True, exist_ok=True)
    f = WP_RAW / (re.sub(r"[^\w.-]+", "_", title) + ".wiki")
    if f.exists():
        return f.read_text()
    for k in range(4):
        try:
            r = S.get("https://en.wikipedia.org/w/index.php", params={"title": title, "action": "raw", "redirect": "yes"}, timeout=60)
            if r.status_code == 200:
                txt = r.text
                m = re.match(r"#REDIRECT\s*\[\[([^\]|#]+)", txt, re.I)
                if m:
                    return wp_raw(m.group(1))
                f.write_text(txt)
                time.sleep(0.5)
                return txt
            if r.status_code == 404:
                f.write_text(""); return ""
        except Exception as e:
            print("  wp error", title, e, file=sys.stderr)
        time.sleep(10 * (k + 1))
    return ""


def infobox_hq(txt):
    """First wiki-linked place in the infobox headquarters fields."""
    for key in ("hq_location_city", "hq_location", "headquarters", "location_city", "location"):
        m = re.search(r"\|\s*%s\s*=\s*([^\n]*)" % key, txt)
        if m:
            links = re.findall(r"\[\[([^\]|#]+)", m.group(1))
            if links:
                return links[0].strip(), key
            plain = re.sub(r"<[^>]+>|\{\{[^}]*\}\}", "", m.group(1)).split(",")[0].strip()
            if plain:
                return plain, key
    return None, None


def nohq_supplement(min_sl=5):
    lst = []
    for iso, q in COUNTRIES.items():
        for c in NOHQ_CLASSES.split():
            d = sparql(f"comp_nohq_{iso}_{c[3:]}", """
SELECT ?item ?sl WHERE {
  ?item wdt:P31 %s ; wdt:P17 wd:%s ; wikibase:sitelinks ?sl .
  FILTER(?sl >= %d)
  FILTER NOT EXISTS { ?item wdt:P159 [] }
  FILTER NOT EXISTS { ?item wdt:P576 [] }
}""" % (c, q, min_sl), save_rq=(iso == "IND" and c == "wd:Q4830453"))
            d["country"] = iso
            lst.append(d)
    lst = pd.concat(lst).drop_duplicates("item")
    tt = sparql_values("comp_nohq_titles", """SELECT ?item ?title WHERE { {VALUES}
  ?a schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title . }""", lst["item"])
    lst = lst.merge(tt, on="item", how="inner")
    rows = []
    for r in lst.itertuples():
        place, key = infobox_hq(wp_raw(r.title))
        if place:
            rows.append({"item": r.item, "wp_title": r.title, "hq_title": place, "hq_field": key})
    hq = pd.DataFrame(rows)
    print("no-P159 companies:", len(lst), "with infobox HQ:", len(hq))
    if hq.empty:
        return hq
    t2q = enwiki_titles_to_qids(sorted(set(hq["hq_title"])), "comp_nohq_place_titles")
    hq["hq"] = hq["hq_title"].map(t2q)
    pl = sparql_values("comp_nohq_places", """SELECT ?item ?coord ?ctry ?label WHERE { {VALUES}
  OPTIONAL { ?item wdt:P625 ?coord } OPTIONAL { ?item wdt:P17 ?ctry }
  OPTIONAL { ?item rdfs:label ?label FILTER(lang(?label)="en") } }""", hq["hq"].dropna()).drop_duplicates("item")
    pl = pl.rename(columns={"item": "hq", "coord": "hqcoord", "ctry": "hqctry", "label": "hqlabel"})
    hq = hq.merge(pl, on="hq", how="left")
    return hq


if __name__ == "__main__":
    main()
