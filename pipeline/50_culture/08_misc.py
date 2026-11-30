"""Stadiums, film industries, space & science sites, engineering works (dams, bridges, tall structures)."""
from cult import *


def stadiums():
    clos = subclass_closure("stadium_class_closure", {"Q483110": "stadium", "Q682943": "cricket_field"}).drop_duplicates("cls")
    cls = clos["cls"].tolist() + ["Q1076486", "Q1154710"]  # sports venue, football venue (direct)
    d = items_by_class("stadium_items", cls, extra_select="?cap ?inception ?sport",
                       extra_where="""OPTIONAL { ?item wdt:P1083 ?cap }
  OPTIONAL { ?item wdt:P571 ?inception }
  OPTIONAL { ?item wdt:P641 ?sport }""", chunk=3000)
    d["inception"] = d["inception"].map(year_of)
    d = agg_first(d, list_cols=("cls", "sport"), max_cols=("cap", "inception"))
    sl = labels("stadium_sport_labels", {x for s in d["sport"] for x in s.split("; ") if x})
    d["sports"] = d["sport"].map(lambda s: "; ".join(sl.get(x, x) for x in s.split("; ") if x))
    d["is_cricket"] = d["sports"].str.contains("cricket") | d["cls"].str.contains("Q682943") | d["label"].fillna("").str.contains("Cricket")
    d = add_lonlat(d); d = to_hex(d); d = d[d["in_scope"]]
    o = pd.DataFrame({
        "id": "std_" + d["item"], "name": d["label"].fillna(d["item"]), "kind": np.where(d["is_cricket"], "cricket_ground", "stadium"),
        "lon": d["lon"], "lat": d["lat"], "hex_id": d["hex_id"], "wikidata": d["item"], "sitelinks": d["sl"].astype(int),
        "capacity": pd.to_numeric(d["cap"], errors="coerce"), "sport": d["sports"],
        "opened": pd.to_numeric(d["inception"], errors="coerce"), "country": d["country"], "in_scope": d["in_scope"],
    }).sort_values("capacity", ascending=False)
    save(o, "points_stadiums.parquet")
    print(o[["name", "kind", "capacity", "sitelinks"]].head(12).to_string())


FILM = [  # (enwiki title of the industry, nickname, enwiki title of its production centre)
    ("Hindi cinema", "Bollywood", "Mumbai"), ("Telugu cinema", "Tollywood", "Hyderabad"),
    ("Tamil cinema", "Kollywood", "Chennai"), ("Malayalam cinema", "Mollywood", "Kochi"),
    ("Kannada cinema", "Sandalwood", "Bengaluru"), ("Bengali cinema", "Tollywood (Bengali)", "Tollygunge"),
    ("Marathi cinema", "Marathi cinema", "Pune"), ("Punjabi cinema", "Pollywood", "Mohali"),
    ("Gujarati cinema", "Dhollywood", "Ahmedabad"), ("Odia cinema", "Ollywood", "Bhubaneswar"),
    ("Bhojpuri cinema", "Bhojiwood", "Patna"), ("Assamese cinema", "Jollywood", "Guwahati"),
    ("Cinema of Pakistan", "Lollywood", "Lahore"), ("Pashto cinema", "Pollywood (Pashto)", "Peshawar"),
    ("Cinema of Bangladesh", "Dhallywood", "Dhaka"), ("Cinema of Nepal", "Kollywood (Nepal)", "Kathmandu"),
    ("Cinema of Sri Lanka", "Sri Lankan cinema", "Colombo"), ("Cinema of Bhutan", "Bhutanese cinema", "Thimphu"),
    ("Cinema of the Maldives", "Maldivian cinema", "Malé"),
]


def film():
    titles = [f[0] for f in FILM] + [f[2] for f in FILM]
    t2q = enwiki_titles_to_qids(titles, "film_titles")
    print("unresolved:", [t for t, q in t2q.items() if not q])
    det = sparql_values("film_details", """
SELECT ?item ?label ?coord ?sl ?desc WHERE { {VALUES} ?item wikibase:sitelinks ?sl .
  OPTIONAL { ?item wdt:P625 ?coord } OPTIONAL { ?item rdfs:label ?label FILTER(lang(?label)="en") }
  OPTIONAL { ?item schema:description ?desc FILTER(lang(?desc)="en") } }""",
                        [q for q in t2q.values() if q]).drop_duplicates("item").set_index("item")
    rows = []
    for title, nick, city in FILM:
        q, cq = t2q.get(title), t2q.get(city)
        if not q or q not in det.index or cq not in det.index:
            print("  skip", title, city)
            continue
        rows.append({"wikidata": q, "name": title, "nickname": nick, "centre": city,
                     "centre_wikidata": cq, "coord": det.loc[cq, "coord"], "sitelinks": int(det.loc[q, "sl"]),
                     "description": det.loc[q, "desc"], "kind": "film_industry"})
    d = add_lonlat(pd.DataFrame(rows)); d = to_hex(d)
    d["id"] = "film_" + d["wikidata"]
    o = d[["id", "name", "kind", "lon", "lat", "hex_id", "wikidata", "sitelinks", "nickname", "centre", "centre_wikidata",
           "description", "in_scope"]]
    save(o.sort_values("sitelinks", ascending=False), "points_film_industries.parquet")
    print(o[["name", "nickname", "centre", "sitelinks", "hex_id"]].to_string())


SPACE = [  # (enwiki title, kind) -- rocket launch sites and national space-agency centres
    ("Satish Dhawan Space Centre", "launch_site"), ("Thumba Equatorial Rocket Launching Station", "launch_site"),
    ("Balasore Rocket Launching Station", "launch_site"), ("Sonmiani Spaceport", "launch_site"),
    ("Tilla Satellite Launch Centre", "launch_site"), ("Kulasekarapattinam Spaceport", "launch_site_under_construction"),
    ("Indian Space Research Organisation", "space_agency_hq"), ("SUPARCO", "space_agency_hq"),
    ("Vikram Sarabhai Space Centre", "space_centre"), ("U R Rao Satellite Centre", "space_centre"),
    ("Space Applications Centre", "space_centre"), ("ISRO Telemetry, Tracking and Command Network", "space_centre"),
    ("Indian Deep Space Network", "space_centre"), ("Master Control Facility", "space_centre"),
    ("Liquid Propulsion Systems Centre", "space_centre"), ("ISRO Propulsion Complex", "space_centre"),
    ("National Remote Sensing Centre", "space_centre"), ("Human Space Flight Centre", "space_centre"),
]
SCIENCE = [
    ("Bhabha Atomic Research Centre", "nuclear_research"), ("Indira Gandhi Centre for Atomic Research", "nuclear_research"),
    ("Pakistan Institute of Nuclear Science and Technology", "nuclear_research"), ("Khan Research Laboratories", "nuclear_research"),
    ("Raja Ramanna Centre for Advanced Technology", "nuclear_research"), ("Variable Energy Cyclotron Centre", "nuclear_research"),
    ("Saha Institute of Nuclear Physics", "nuclear_research"),
    ("Giant Metrewave Radio Telescope", "observatory"), ("Indian Astronomical Observatory", "observatory"),
    ("Devasthal Observatory", "observatory"), ("Kodaikanal Solar Observatory", "observatory"),
    ("Vainu Bappu Observatory", "observatory"), ("Ooty Radio Telescope", "observatory"),
    ("Udaipur Solar Observatory", "observatory"), ("Mount Abu Observatory", "observatory"),
    ("Aryabhatta Research Institute of Observational Sciences", "observatory"), ("Jantar Mantar, Jaipur", "observatory"),
    ("Jantar Mantar, New Delhi", "observatory"), ("Major Atmospheric Cherenkov Experiment Telescope", "observatory"),
    ("Physical Research Laboratory", "research_lab"), ("Tata Institute of Fundamental Research", "research_lab"),
    ("Arthur C Clarke Institute for Modern Technologies", "research_lab"),
    ("National Physical Laboratory of India", "research_lab"), ("Raman Research Institute", "research_lab"),
]
SPACE_CLASSES = {"Q194188": "launch_site", "Q1353183": "launch_site"}   # spaceport, launch pad


def _curated(name, lst):
    t2q = enwiki_titles_to_qids([s[0] for s in lst], name + "_titles")
    print("unresolved:", [t for t, q in t2q.items() if not q])
    cur = pd.DataFrame([(t2q[t], k) for t, k in lst if t2q.get(t)], columns=["item", "kind"]).drop_duplicates("item")
    det = sparql_values(name + "_details", """
SELECT ?item ?label ?coord ?sl ?inception ?hqcoord ?desc WHERE { {VALUES} ?item wikibase:sitelinks ?sl .
  OPTIONAL { ?item wdt:P625 ?coord } OPTIONAL { ?item wdt:P571 ?inception }
  OPTIONAL { ?item wdt:P159 ?hq . ?hq wdt:P625 ?hqcoord }
  OPTIONAL { ?item schema:description ?desc FILTER(lang(?desc)="en") }
  OPTIONAL { ?item rdfs:label ?label FILTER(lang(?label)="en") } }""", cur["item"]).drop_duplicates("item")
    det["coord"] = det["coord"].fillna(det["hqcoord"])
    d = cur.merge(det, on="item", how="left")
    d["source"] = "curated"
    return d


def _finish(d, prefix):
    d["founded"] = d["inception"].map(year_of)
    d = add_lonlat(d); d = to_hex(d)
    d = d[d["in_scope"]]
    o = pd.DataFrame({"id": prefix + d["item"], "name": d["label"].fillna(d["item"]), "kind": d["kind"],
                      "lon": d["lon"], "lat": d["lat"], "hex_id": d["hex_id"], "wikidata": d["item"],
                      "sitelinks": pd.to_numeric(d["sl"]).astype(int), "founded": d["founded"],
                      "description": d.get("desc"), "source": d["source"], "in_scope": d["in_scope"]})
    return o.sort_values("sitelinks", ascending=False)


def space():
    cur = _curated("space", SPACE)
    cls = items_by_class("space_class_items_v2", list(SPACE_CLASSES), extra_select="?inception",
                         extra_where="OPTIONAL { ?item wdt:P571 ?inception }")
    cls["kind"] = cls["cls"].map(SPACE_CLASSES)
    cls = agg_first(cls, list_cols=("cls",))
    cls = cls[~cls["item"].isin(cur["item"])]
    cls["source"] = "wikidata_class"
    o = _finish(pd.concat([cur, cls], ignore_index=True), "space_")
    # points_space = rocket launch sites only (lead's rules turn any row into a Spaceport district)
    save(o[o["kind"] == "launch_site"], "points_space.parquet")
    print(o[["name", "kind", "sitelinks", "hex_id"]].to_string())
    sc = _finish(_curated("science", SCIENCE), "sci_")
    sc = pd.concat([o[o["kind"] != "launch_site"], sc], ignore_index=True)
    save(sc, "points_space_science.parquet")
    print(sc.groupby("kind").size())


def engineering():
    # dams
    dc = subclass_closure("dam_class_closure", {"Q12323": "dam"}).drop_duplicates("cls")
    dams = items_by_class("dam_items", dc["cls"].tolist(), extra_select="?height ?length ?volume ?mw ?inception ?state",
                          extra_where="""OPTIONAL { ?item wdt:P2048 ?height }
  OPTIONAL { ?item wdt:P5817 ?state }
  OPTIONAL { ?item wdt:P2043 ?length }
  OPTIONAL { ?item wdt:P2234 ?volume }
  OPTIONAL { ?item wdt:P2109 ?mw }
  OPTIONAL { ?item wdt:P571 ?inception }""", chunk=3000)
    dams["kind"] = "dam"
    bc = subclass_closure("bridge_class_closure", {"Q12280": "bridge"}).drop_duplicates("cls")
    br = items_by_class("bridge_items", bc["cls"].tolist(), extra_select="?height ?length ?inception",
                        extra_where="""OPTIONAL { ?item wdt:P2043 ?length }
  OPTIONAL { ?item wdt:P2048 ?height }
  OPTIONAL { ?item wdt:P571 ?inception }""", chunk=3000)
    br["kind"] = "bridge"
    # tall structures: anything with height >= 100 m in the region box, filtered by class label
    try:
        tall = sparql("tall_structures_box", """
SELECT ?item ?label ?coord ?height ?sl ?cls ?inception WHERE {
  SERVICE wikibase:box { ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:cornerSouthWest "Point(60 -1)"^^<http://www.opengis.net/ont/geosparql#wktLiteral> .
    bd:serviceParam wikibase:cornerNorthEast "Point(98 37.5)"^^<http://www.opengis.net/ont/geosparql#wktLiteral> . }
  ?item p:P2048 ?hs . ?hs psv:P2048 ?hv . ?hv wikibase:quantityAmount ?height ; wikibase:quantityUnit wd:Q11573 .
  FILTER(?height >= 100 && ?height < 1000)
  ?item wikibase:sitelinks ?sl .
  OPTIONAL { ?item wdt:P31 ?cls }
  OPTIONAL { ?item wdt:P571 ?inception }
  OPTIONAL { ?item rdfs:label ?label FILTER(lang(?label)="en") }
}""")
    except RuntimeError as e:
        print("tall structures skipped:", e)
        tall = pd.DataFrame(columns=["item", "label", "coord", "height", "sl", "cls", "inception"])
    tl = labels("tall_class_labels", set(tall["cls"].dropna()))
    tall["clslab"] = tall["cls"].map(lambda c: tl.get(c, "") if isinstance(c, str) else "")
    tall = agg_first(tall, list_cols=("cls", "clslab"), max_cols=("height",))
    pat = r"skyscraper|building|tower|statue|minaret|high-rise|hotel|chimney|mast|monument|stupa|temple|mosque|church|office|residential|condominium"
    tall = tall[tall["clslab"].str.contains(pat, case=False) & ~tall["clslab"].str.contains("mountain|waterfall|dam|bridge|power station", case=False)]
    tall["kind"] = "tall_structure"; tall["country"] = None
    allr = pd.concat([dams, br, tall], ignore_index=True)
    for c in ("height", "length", "volume", "mw", "sl"):
        allr[c] = pd.to_numeric(allr[c], errors="coerce")
    allr["inception"] = allr["inception"].map(lambda s: year_of(s) if isinstance(s, str) else s)
    if "state" not in allr.columns:
        allr["state"] = None
    allr = agg_first(allr, list_cols=("cls", "state"), max_cols=("height", "length", "volume", "mw", "inception"))
    stl = labels("eng_state_labels", {x for s_ in allr["state"].fillna("") for x in s_.split("; ") if x})
    allr["state_of_use"] = allr["state"].fillna("").map(lambda s_: "; ".join(stl.get(x, x) for x in s_.split("; ") if x))
    allr = add_lonlat(allr); allr = to_hex(allr); allr = allr[allr["in_scope"]]
    o = pd.DataFrame({"id": "eng_" + allr["item"], "name": allr["label"].fillna(allr["item"]), "kind": allr["kind"],
                      "lon": allr["lon"], "lat": allr["lat"], "hex_id": allr["hex_id"], "wikidata": allr["item"],
                      "sitelinks": allr["sl"].fillna(0).astype(int), "height_m": allr["height"], "length_m": allr["length"],
                      "volume_m3": allr["volume"], "capacity_mw": allr["mw"], "completed": allr["inception"],
                      "structure_type": allr.get("clslab"), "state_of_use": allr["state_of_use"],
                      "in_scope": allr["in_scope"], "country": allr["country"].fillna(allr["admin"])})
    save(o.sort_values("sitelinks", ascending=False), "points_engineering.parquet")
    for k, g in o.groupby("kind"):
        col = {"dam": "height_m", "bridge": "length_m", "tall_structure": "height_m"}[k]
        print(k, len(g)); print(g.sort_values(col, ascending=False)[["name", col, "sitelinks"]].head(8).to_string())


WP_RAW = H.RAW / "wikipedia_culture"
TD_ISO = {"IND": "IND", "PAK": "PAK", "NPL": "NPL", "BTN": "BTN", "LKA": "LKA", "BGD": "BGD", "MDV": "MDV"}


def tallest_dams():
    """Dams of the 7 countries in English Wikipedia's 'List of tallest dams' (>= 150 m), existing + under construction."""
    WP_RAW.mkdir(parents=True, exist_ok=True)
    f = WP_RAW / "List_of_tallest_dams.wiki"
    if not f.exists():
        r = S.get("https://en.wikipedia.org/w/index.php", params={"title": "List_of_tallest_dams", "action": "raw"}, timeout=60)
        r.raise_for_status(); f.write_text(r.text)
    wt = f.read_text()
    status = "existing"
    rows = []
    for block in re.split(r"\n\|-\s*\n", wt):
        if "==Under construction==" in block:
            status_after = "under_construction"
        else:
            status_after = None
        line = " || ".join(x.strip() for x in re.split(r"\n\|", "\n" + block) if x.strip())
        m = re.search(r"\{\{(%s)\}\}" % "|".join(TD_ISO), line)
        h = re.search(r"\{\{convert\|([\d.]+)\|m", line)
        nm = re.search(r"\[\[([^\]|]+)(?:\|([^\]]+))?\]\]", line)
        if m and h and nm:
            cells = [c.strip() for c in re.split(r"\|\|", line)]
            yr = re.search(r"\b(1[89]\d\d|20\d\d)\s*$", line)
            rows.append({"title": nm.group(1).strip(), "name": (nm.group(2) or nm.group(1)).strip(), "height_m": float(h.group(1)),
                         "country": m.group(1), "dam_type": re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", cells[2]) if len(cells) > 2 else None,
                         "completed": float(yr.group(1)) if yr and status == "existing" else np.nan, "status": status})
        if status_after:
            status = status_after
    d = pd.DataFrame(rows)
    t2q = enwiki_titles_to_qids(d["title"].tolist(), "tallest_dam_titles")
    d["wikidata"] = d["title"].map(t2q)
    det = sparql_values("tallest_dam_details", """SELECT ?item ?coord ?sl WHERE { {VALUES} ?item wikibase:sitelinks ?sl .
  OPTIONAL { ?item wdt:P625 ?coord } }""", d["wikidata"].dropna()).drop_duplicates("item")
    d = d.merge(det.rename(columns={"item": "wikidata"}), on="wikidata", how="left")
    d = add_lonlat(d); d = to_hex(d)
    d["id"] = "tdam_" + d["wikidata"].fillna(d["title"])
    d["kind"] = "dam"
    d["sitelinks"] = pd.to_numeric(d["sl"], errors="coerce")
    o = d[["id", "name", "kind", "lon", "lat", "hex_id", "wikidata", "sitelinks", "height_m", "dam_type", "country", "completed", "status", "in_scope"]]
    save(o.sort_values("height_m", ascending=False), "points_tallest_dams.parquet")
    print(o[["name", "height_m", "status", "hex_id"]].to_string())


if __name__ == "__main__":
    import sys as _s
    for w in (_s.argv[1:] or ["stadiums", "film", "space", "engineering", "tallest_dams"]):
        print("==", w); globals()[w]()
