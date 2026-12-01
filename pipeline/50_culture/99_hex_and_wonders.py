"""Per-hex culture/faith/science/great-people aggregates + wonder candidates + columns.json."""
import json
from pathlib import Path

import numpy as np
from cult import *

P = lambda f: OUT / f


CORR = json.loads((Path(__file__).parent / "corrections.json").read_text()) if (Path(__file__).parent / "corrections.json").exists() else []


def load(f):
    p = P(f)
    if not p.exists():
        return None
    d = pd.read_parquet(p)
    for c in CORR:  # documented manual corrections of wrong upstream values (see corrections.json)
        if c["file"] == f:
            m = np.ones(len(d), bool)
            for k, v in c["match"].items():
                m &= (d[k] == v).values
            for k, v in c["set"].items():
                d.loc[m, k] = v
    return d


def hex_table():
    g = H.load_grid()[["hex_id"]].set_index("hex_id")
    cols = {}

    def cnt(df, name, mask=None):
        if df is None:
            return
        d = df if mask is None else df[mask]
        cols[name] = d.groupby("hex_id").size()

    def sm(df, name, col, mask=None):
        if df is None:
            return
        d = df if mask is None else df[mask]
        cols[name] = d.groupby("hex_id")[col].sum()

    whs = load("points_whs.parquet")
    if whs is not None:
        whs = whs[whs["hex_id"].notna()]
    cnt(whs, "n_whs")
    mon = load("points_monuments.parquet")
    cnt(mon, "n_monuments")
    if mon is not None:
        cnt(mon, "n_mni", mon["is_mni"])
        cnt(mon, "n_state_protected", mon["is_state_protected"])
    mus = load("points_museums.parquet")
    cnt(mus, "n_museums")
    # culture fame: sitelinks of heritage + museums (one item counted once)
    parts = [d[["hex_id", "wikidata", "sitelinks"]] for d in (whs, mon, mus) if d is not None]
    if parts:
        cf = pd.concat(parts).drop_duplicates("wikidata")
        cols["heritage_fame_sitelinks"] = cf.groupby("hex_id")["sitelinks"].sum()

    rel = load("points_religious_sites.parquet")
    if rel is not None:
        cnt(rel, "n_religious_sites")
        for t in ["Hindu", "Islamic", "Sikh", "Buddhist", "Jain", "Christian"]:
            cnt(rel, f"n_relig_{t.lower()}", rel["tradition"] == t)
        cnt(rel, "n_relig_other", ~rel["tradition"].isin(["Hindu", "Islamic", "Sikh", "Buddhist", "Jain", "Christian"]))
        sm(rel, "faith_fame_sitelinks", "sitelinks")
        top = rel.sort_values("sitelinks", ascending=False).drop_duplicates("hex_id").set_index("hex_id")
        cols["top_religious_site"] = top["name"]
        cols["top_religious_tradition"] = top["tradition"]

    nat = load("points_natural.parquet")
    if nat is not None:
        cnt(nat, "n_natural_features")
        cnt(nat, "n_peaks_7000m", nat["kind"] == "peak_7000m")
        cols["max_peak_elev_m"] = nat[nat["kind"] == "peak_7000m"].groupby("hex_id")["elevation_m"].max()
        cnt(nat, "n_glaciers_named", nat["kind"] == "glacier")
        cnt(nat, "n_waterfalls", nat["kind"] == "waterfall")
        sm(nat, "natural_fame_sitelinks", "sitelinks")
    parks = load("points_parks.parquet")
    if parks is not None:
        cnt(parks, "n_parks")
        cnt(parks, "n_national_parks", parks["kind"] == "national_park")
        cnt(parks, "n_tiger_reserves", parks["is_tiger_reserve"])
        sm(parks, "parks_fame_sitelinks", "sitelinks")

    uni = load("points_universities.parquet")
    if uni is not None:
        top = uni[~uni["has_parent"] & uni["openalex"].notna()]
        sm(top, "sci_works", "works_count")
        sm(top, "sci_citations", "cited_by_count")
        cnt(uni, "n_universities", uni["kind"] == "university")
        cnt(uni, "n_colleges", uni["kind"] == "college")
        cnt(uni, "n_research_inst", (uni["kind"].isin(["research_institute", "university"])) & (uni["works_count"].fillna(0) >= 100))
        best = top.sort_values("works_count", ascending=False).drop_duplicates("hex_id").set_index("hex_id")
        cols["top_institution"] = best["name"]

    gp = load("points_great_people.parquet")
    if gp is not None:
        cnt(gp, "n_great_people")
        sm(gp, "gp_fame_sitelinks", "sitelinks")
        for c in sorted(gp["gp_class"].unique()):
            cnt(gp, f"gp_{c.lower()}", gp["gp_class"] == c)
        top = gp.sort_values("sitelinks", ascending=False).drop_duplicates("hex_id").set_index("hex_id")
        cols["top_great_person"] = top["name"]

    co = load("points_companies.parquet")
    if co is not None:
        cnt(co, "n_companies")
        cnt(co, "n_listed_companies", co["is_listed"])
        sm(co, "company_employees", "employees")
        for d in sorted(co["civ_district"].dropna().unique()):
            cnt(co, "co_" + re.sub(r"\W+", "_", d.lower()).strip("_"), co["civ_district"] == d)

    st = load("points_stadiums.parquet")
    if st is not None:
        cnt(st, "n_stadiums")
        cols["max_stadium_capacity"] = st.groupby("hex_id")["capacity"].max()
    fi = load("points_film_industries.parquet")
    cnt(fi, "n_film_industries", None if fi is None else fi["kind"] == "film_industry")
    sp = load("points_space.parquet")
    cnt(sp, "n_launch_sites")
    sc = load("points_space_science.parquet")
    if sc is not None:
        cnt(sc, "n_space_centres", sc["kind"].str.startswith("space"))
        cnt(sc, "n_science_sites", ~sc["kind"].str.startswith("space"))
    en = load("points_engineering.parquet")
    if en is not None:
        en = en[en["in_scope"]]
        cnt(en, "n_dams", en["kind"] == "dam")
        cnt(en, "n_bridges", en["kind"] == "bridge")
        cnt(en, "n_tall_structures", en["kind"] == "tall_structure")

    out = g.join(pd.DataFrame(cols), how="left")
    num = [c for c in out.columns if not c.startswith("top_") and not c.startswith("max_")]
    out[num] = out[num].fillna(0)
    # restrict to hexes with any data (contract allows omitting empty hexes) -> keep all in-scope for clarity
    grid = H.load_grid().set_index("hex_id")
    out = out[grid["in_scope"].reindex(out.index).fillna(False).values | (out[num].sum(axis=1) > 0).values]
    out = out.reset_index()
    for c in num:
        if (out[c] == out[c].round()).all():
            out[c] = out[c].astype("int64")
    save(out, "hex_culture.parquet")
    return out


POWER_ABBR = {"STPS": "Super Thermal Power Station", "TPP": "Thermal Power Plant", "TPS": "Thermal Power Station",
              "UMPP": "Ultra Mega Power Project", "STPP": "Super Thermal Power Project", "HPS": "Hydropower Station", "CCPP": "Combined Cycle Power Plant"}


def pretty_power(n):
    """WRI GPPD names are upper-case CEA codes ('VINDH_CHAL STPS'); expand abbreviations for display."""
    if not isinstance(n, str) or not (n.isupper() or "_" in n):
        return n
    n = n.replace("VINDH_CHAL", "VINDHYACHAL").replace("_", " ")
    return " ".join(POWER_ABBR.get(w, w.title()) for w in n.split())


def snap_in_scope(df):
    """Border summits whose hex is administered outside the 7 countries -> nearest in-scope neighbour hex."""
    g = H.load_grid().set_index("hex_id")
    out = []
    for hid, lon, lat in zip(df.hex_id, df.lon, df.lat):
        if isinstance(hid, str) and hid in g.index and bool(g.at[hid, "in_scope"]):
            out.append(hid); continue
        q, r = H.id_to_qr(hid)
        x, y = H.lonlat_to_xy(lon, lat)
        best = None
        for nq, nr in H.neighbors(q, r):
            nid = f"{nq}_{nr}"
            if nid in g.index and bool(g.at[nid, "in_scope"]):
                cx, cy = H.hex_center_xy(nq, nr)
                d = float((cx - x) ** 2 + (cy - y) ** 2)
                if best is None or d < best[0]:
                    best = (d, nid)
        out.append(best[1] if best else hid)
    return out


# Component monuments of serial / ensemble World Heritage Sites (UNESCO component lists); they are already Wonders as
# part of the WHS, so they must not be listed again as Holy Sites (QA: Brihadisvara = Great Living Chola Temples,
# Bom Jesus + Se Cathedral = Churches and Convents of Goa).
PART_OF_WHS = {"Prahadisvarar Temple", "Brihadisvara Temple", "Airavatesvara Temple", "Gangaikonda Cholapuram",
               "Basilica of Bom Jesus", "Se Cathedral", "Church of St. Francis of Assisi, Goa", "Church of St. Cajetan",
               "Kailasa Temple, Ellora", "Shore Temple", "Pancha Rathas", "Kandariya Mahadeva Temple", "Lakshmana Temple, Khajuraho",
               "Virupaksha Temple, Hampi", "Vittala Temple", "Hoysaleswara Temple", "Chennakeshava Temple, Belur",
               "Temple of the Tooth", "Ruwanwelisaya", "Jaya Sri Maha Bodhi", "Jetavanaramaya", "Abhayagiri Vihāra",
               "Thuparamaya", "Sri Maha Bodhi", "Ramappa Temple", "Rani ki vav", "Lotus Mahal",
               "Pashupatinath Temple", "Boudhanath", "Swayambhunath", "Changu Narayan Temple"}  # Kathmandu Valley monument zones


def wonders():
    rows = []

    def add(cat, prefix, df, metric, metric_label, rule, sources, n=None, asc=False, name_col="name", desc_col=None):
        d = df[df[metric].notna() & df["hex_id"].notna()].sort_values([metric, "sitelinks"] if "sitelinks" in df.columns and metric != "sitelinks" else [metric],
                                                                        ascending=asc)
        d = d.drop_duplicates("wikidata") if "wikidata" in d.columns and d["wikidata"].notna().all() else d
        if n:
            d = d.head(n)
        for i, (_, r) in enumerate(d.iterrows(), 1):
            rows.append({"category": cat, "name": f"{prefix} — {r[name_col]}", "hex_id": r["hex_id"], "lon": float(r["lon"]), "lat": float(r["lat"]),
                         "wikidata": r.get("wikidata"), "metric_name": metric_label, "metric_value": float(r[metric]),
                         "rank_in_category": i, "rule_text": rule,
                         "description": r.get(desc_col) if desc_col else None, "sources": sources})

    whs = load("points_whs.parquet")
    whs = whs[whs.hex_id.notna()]
    whs_q = set(whs.wikidata)
    add("World Heritage Site", "World Heritage", whs, "year_inscribed", "year inscribed",
        "UNESCO World Heritage List (all sites inscribed in the 7 countries; Wikidata P1435 = World Heritage Site). Ranked by year of inscription.",
        "unesco_whc;wikidata", asc=True, desc_col="description")

    rel = load("points_religious_sites.parquet")
    whs_h = set(whs.hex_id)
    rel = rel[~rel.wikidata.isin(whs_q) & ~rel.name.isin(PART_OF_WHS)]
    rel = rel.sort_values("sitelinks", ascending=False).drop_duplicates(["hex_id", "tradition"])  # one per hex and tradition (Akal Takht shares Harmandir Sahib's)
    for t in ["Hindu", "Islamic", "Buddhist", "Sikh", "Jain", "Christian"]:
        add(f"Holy Site ({t})", "Holy Site", rel[rel.tradition == t], "sitelinks", "Wikipedia language editions",
            f"Top 3 {t} holy sites by number of Wikipedia language editions (Wikidata sitelinks), excluding World Heritage Sites and their component monuments; at most one per hex.",
            "wikidata", n=3)

    nat = load("points_natural.parquet")
    pk = nat[nat.is_8000er & nat.border_or_in_scope & nat.country.fillna("").str.contains("IND|PAK|NPL|BTN|BGD|LKA|MDV")].copy()
    pk["hex_id"] = snap_in_scope(pk)
    add("Natural Wonder (8,000 m peak)", "Eight-thousander", pk, "elevation_m", "elevation (m)",
        "Peaks ≥ 8,000 m (all main summits in or on the border of the 7 countries; Wikidata elevation P2044). Border summits are placed in the adjacent in-scope hex.",
        "wikidata")
    other = nat[(nat.kind != "peak_7000m") & nat.in_scope & ~nat.kind.isin(["mountain_range", "island", "atoll", "valley", "mountain", "park", "mine"])
                & ~nat.wikidata.isin(whs_q) & ~nat.hex_id.isin(whs_h)]
    add("Natural Wonder (landmark)", "Natural Wonder", other, "sitelinks", "Wikipedia language editions",
        "Top 10 named natural features (deserts, plateaus, glaciers, lakes, waterfalls, passes…) by Wikipedia language editions, excluding World Heritage Sites (same item or same hex).",
        "wikidata", n=10)

    parks = load("points_parks.parquet")
    pp = parks[parks.kind.isin(["national_park", "tiger_reserve"]) & ~parks.wikidata.isin(whs_q) & ~parks.hex_id.isin(set(whs.hex_id))]
    add("National Park", "National Park", pp, "sitelinks", "Wikipedia language editions",
        "National parks by fame (top 5 by Wikipedia language editions), excluding parks already listed as World Heritage (same item or same hex).", "wikidata", n=5)

    uni = load("points_universities.parquet")
    top = uni[~uni.has_parent & uni.openalex.notna() & uni.oa_type.isin(["education", "facility", "government", "healthcare"])]
    add("Research Institution", "Great Library", top, "works_count", "OpenAlex works",
        "Top 10 research institutions by OpenAlex works count (all years).", "openalex", n=10)
    seen = set(top.sort_values("works_count", ascending=False).head(10).wikidata)
    for c in ["PAK", "BGD", "NPL", "LKA"]:
        d = top[(top.country == c) & ~top.wikidata.isin(seen)]
        add("Research Institution (national leader)", "Great Library", d, "works_count", "OpenAlex works",
            "Top research institution of each country outside India by OpenAlex works count.", "openalex", n=1)

    st = load("points_stadiums.parquet")
    add("Stadium", "Great Stadium", st[st.in_scope], "capacity", "seats",
        "Largest stadiums by capacity (top 5; Wikidata maximum seating capacity P1083).", "wikidata", n=5)

    td = load("points_tallest_dams.parquet")
    add("Dam", "Great Dam", td[td.status == "existing"], "height_m", "height (m)",
        "Highest dams (top 5 existing dams by height, English Wikipedia 'List of tallest dams', ≥ 150 m).", "wikipedia_tallest_dams;wikidata", n=5)

    pw = pd.read_parquet(H.INTERIM / "infra" / "points_power.parquet")
    pw = pw[pw.in_scope & pw.hex_id.notna()].copy()
    pw["name"] = pw["name"].map(pretty_power)
    pw["sitelinks"] = 0
    pw["description"] = pw.apply(lambda r: f"{str(r.fuel).capitalize()} power station, {r.capacity_mw:,.0f} MW installed capacity"
                                 + (f", commissioned {int(r.commissioning_year)}" if pd.notna(r.commissioning_year) else "") + ".", axis=1)
    add("Power Station", "Power Plant", pw, "capacity_mw", "installed capacity (MW)",
        "Largest power stations (top 5 by installed capacity; WRI Global Power Plant Database / OpenStreetMap, infra layer).",
        "wri_gppd;osm_overture", n=5, desc_col="description")

    sp = load("points_space.parquet")
    add("Spaceport", "Spaceport", sp[sp.kind == "launch_site"].drop_duplicates("hex_id"), "sitelinks", "Wikipedia language editions",
        "Space launch sites (all operational rocket launch sites; one per hex).", "wikidata;wikipedia")

    fi = load("points_film_industries.parquet")
    fi = fi.assign(label=[n if n == k else f"{k} ({n})" for n, k in zip(fi["name"], fi["nickname"])])
    add("Film Industry", "Film Industry", fi, "sitelinks", "Wikipedia language editions",
        "Top 5 film industries by Wikipedia language editions, placed at their production centre.", "wikidata;wikipedia",
        n=5, name_col="label", desc_col="description")

    mus = load("points_museums.parquet")
    mus = mus[~mus.wikidata.isin(whs_q) & ~mus.hex_id.isin(whs_h) & ~mus.museum_type.fillna("").str.contains("railway", case=False)]
    add("Museum", "Great Museum", mus, "sitelinks", "Wikipedia language editions",
        "Top 5 museums by Wikipedia language editions (heritage railways and World Heritage hexes excluded).", "wikidata", n=5)

    w = pd.DataFrame(rows)
    # descriptions: Wikidata English description where none given
    need = w.loc[w["description"].isna() & w["wikidata"].notna(), "wikidata"]
    ds = sparql_values("wonder_descriptions", """SELECT ?item ?d WHERE { {VALUES}
  ?item schema:description ?d FILTER(lang(?d)="en") }""", need)
    dmap = dict(zip(ds["item"], ds["d"])) if len(ds) else {}
    w["description"] = w["description"].fillna(w["wikidata"].map(dmap))
    whs_fallback = (w["category"] == "World Heritage Site") & w["description"].isna()
    w.loc[whs_fallback, "description"] = "UNESCO World Heritage Site, inscribed " + w.loc[whs_fallback, "metric_value"].astype(int).astype(str)
    w["description"] = w["description"].map(lambda s: (s[0].upper() + s[1:] + ("" if s.endswith(".") else ".")) if isinstance(s, str) and s else s)
    w["lon"] = w["lon"].astype(float); w["lat"] = w["lat"].astype(float)
    save(w, "wonder_candidates.parquet")
    print(w.groupby("category").size().to_string())
    print("total", len(w))
    return w


def all_():
    hex_table(); wonders(); columns()


COMMON = {
    "id": ("ID", "", "Stable row id (<prefix>_<QID or OpenAlex id>)"),
    "name": ("Name", "", "English label (Wikidata en, else 'mul' label; OpenAlex display name for institutions)"),
    "kind": ("Kind", "", "Feature subtype"),
    "lon": ("Longitude", "deg", "WGS84 longitude"), "lat": ("Latitude", "deg", "WGS84 latitude"),
    "hex_id": ("Hex", "", "Grid hex containing the point (lib/hexgrid.lonlat_to_hex)"),
    "wikidata": ("Wikidata QID", "", "Wikidata item id"),
    "sitelinks": ("Fame (sitelinks)", "count", "Number of Wikimedia sites (mostly Wikipedia language editions) with an article on the item - the fame metric"),
    "in_scope": ("In scope", "bool", "Hex is an in-scope land hex of the 7 countries"),
    "country": ("Country", "ISO3", "Country of the item (Wikidata P17, else hex admin)"),
}
SPECIFIC = {
    "whs_id": ("WHS id", "", "UNESCO World Heritage id (Wikidata P757)"),
    "category": ("WHS category", "", "cultural / natural / mixed from selection criteria (P2614): (i)-(vi) cultural, (vii)-(x) natural"),
    "criteria": ("Criteria", "", "UNESCO selection criteria"), "year_inscribed": ("Year inscribed", "year", "P580 qualifier on the WHS designation"),
    "tradition": ("Tradition", "", "Religious tradition: from class (mosque, gurdwara...), P140 religion, curated list, or inferred from generic 'temple' class + country (tradition_source)"),
    "tradition_source": ("Tradition source", "", "class | P140 | curated | inferred"),
    "set": ("Sacred set", "", "Curated membership tags: jyotirlinga, char_dham, chota_char_dham, shakti_peetha, four_holy_sites (Buddhist), takht (Sikh), sufi, major"),
    "elevation_m": ("Elevation", "m", "Wikidata P2044"), "prominence_m": ("Prominence", "m", "Wikidata P2660"),
    "area_km2": ("Area", "km2", "Wikidata P2046"), "height_m": ("Height", "m", "Wikidata P2048"),
    "is_8000er": ("8000 m peak", "bool", "Main summit >= 8000 m"), "is_main_peak": ("Main peak", "bool", "prominence >= 500 m, or unknown prominence and >= 20 sitelinks"),
    "border_or_in_scope": ("In or on border", "bool", "Hex in scope or adjacent to an in-scope hex"),
    "works_count": ("Scholarly works", "count", "OpenAlex works_count (all years)"),
    "cited_by_count": ("Citations", "count", "OpenAlex cited_by_count"), "h_index": ("h-index", "", "OpenAlex summary_stats.h_index"),
    "has_parent": ("Has parent institution", "bool", "OpenAlex lineage contains another institution in the set; excluded from per-hex sums to avoid double counting"),
    "founded": ("Founded", "year", "Wikidata P571 inception"), "students": ("Students", "count", "Wikidata P2196"),
    "gp_class": ("Great Person class", "", "Scientist, Engineer, Writer, Artist, Musician, Merchant, General, Admiral, Prophet, Athlete, Film, Statesman, Other - first class keyword in the English description, else weighted vote over occupations (P106)"),
    "birth_year": ("Birth year", "year", "Wikidata P569"), "birthplace": ("Birthplace", "", "Wikidata P19 (coordinates of the birthplace give lon/lat)"),
    "industry": ("Industry", "", "Wikidata P452 labels"), "civ_district": ("Civ district", "", "District type from industry keywords (see 07_companies.DISTRICT_RULES)"),
    "employees": ("Employees", "persons", "Wikidata P1128 (max value)"), "revenue": ("Revenue", "currency units", "Wikidata P2139 latest value; see revenue_unit"),
    "capacity": ("Capacity", "seats", "Wikidata P1083"), "visitors_per_year": ("Visitors per year", "persons", "Wikidata P1174 where present"),
    "established": ("Established", "year", "Wikidata P571"), "is_tiger_reserve": ("Tiger reserve", "bool", "Class 'Tiger reserve of India' or name"),
    "length_m": ("Length", "m", "Wikidata P2043"), "capacity_mw": ("Installed capacity", "MW", "Wikidata P2109"),
    "metric_value": ("Metric value", "", "Value of metric_name used for ranking"), "rule_text": ("Rule", "", "Published list or metric that selects the wonder"),
    "metric_name": ("Metric", "", "Name of the ranking metric"), "rank_in_category": ("Rank", "", "Rank within the category by the metric"),
    "description": ("Description", "", "One-sentence description (Wikidata English description, or UNESCO/derived text)"),
    "sources": ("Sources", "", "Source ids (';'-separated) in pipeline/sources/culture.json (wri_gppd/osm_overture also in infra.json)"),
    "industry_label": ("Industry", "", "Wikidata P452 industry labels"), "stock_exchange": ("Stock exchange", "", "Wikidata P414 labels"),
    "hq_source": ("HQ source", "", "wikidata_P159, or enwiki_infobox (headquarters field of the English Wikipedia infobox) when Wikidata has no P159"),
    "coord_source": ("Coordinate source", "", "hq_statement (P159/P625 qualifier) | hq_place (HQ city coordinates) | item (company P625) | hq_admin1 (state/province centroid - coarse)"),
    "sport": ("Sport", "", "Wikidata P641 labels"), "opened": ("Opened", "year", "Wikidata P571 inception"),
    "status": ("Status", "", "existing / under_construction (section of the Wikipedia list)"), "nickname": ("Nickname", "", "Popular name of the film industry"),
    "centre": ("Production centre", "", "City where the industry is based (marker location)"),
}
HEX = {
    "n_whs": "World Heritage Sites (main coordinate)", "n_monuments": "Designated / protected heritage items (Wikidata)",
    "n_mni": "ASI Monuments of National Importance", "n_state_protected": "State Protected Monuments (India)",
    "n_museums": "Museums", "heritage_fame_sitelinks": "Sum of sitelinks of WHS + monuments + museums (each item once)",
    "n_religious_sites": "Religious sites (all traditions)", "faith_fame_sitelinks": "Sum of sitelinks of religious sites",
    "n_natural_features": "Named natural features", "n_peaks_7000m": "Summits >= 7000 m", "max_peak_elev_m": "Highest 7000 m+ summit (m)",
    "natural_fame_sitelinks": "Sum of sitelinks of natural features", "n_parks": "Parks/sanctuaries/reserves", "n_tiger_reserves": "Tiger reserves",
    "sci_works": "OpenAlex works of top-level institutions located in the hex", "sci_citations": "OpenAlex citations of top-level institutions",
    "n_research_inst": "Universities / research institutes with >= 100 OpenAlex works", "n_universities": "Universities", "n_colleges": "Colleges",
    "n_great_people": "Notable people (>= 5 sitelinks) born in the hex", "gp_fame_sitelinks": "Sum of sitelinks of people born in the hex",
    "n_companies": "Companies headquartered in the hex", "n_listed_companies": "Stock-exchange listed companies", "company_employees": "Sum of reported employees",
    "n_stadiums": "Stadiums", "max_stadium_capacity": "Largest stadium capacity", "n_film_industries": "Film industry centres",
    "n_space_centres": "Space-agency centres (ISRO, SUPARCO)", "n_launch_sites": "Rocket launch sites",
    "n_science_sites": "Observatories, nuclear and national research laboratories",
    "n_dams": "Dams (Wikidata)", "n_bridges": "Bridges (Wikidata)", "n_tall_structures": "Structures >= 100 m tall",
}


def columns():
    res = {}
    for p in sorted(OUT.glob("*.parquet")):
        df = pd.read_parquet(p)
        d = {}
        for c in df.columns:
            src = ["openalex"] if c in ("works_count", "cited_by_count", "h_index", "sci_works", "sci_citations") else ["wikidata"]
            if p.name == "points_whs.parquet":
                src = ["unesco_whc", "wikidata"]
            elif p.name == "points_tallest_dams.parquet":
                src = ["wikipedia_tallest_dams", "wikidata"]
            elif p.name == "points_film_industries.parquet":
                src = ["wikidata", "wikipedia"]
            elif p.name == "points_companies.parquet" and c in ("hq", "hq_wikidata", "hq_source", "lon", "lat", "hex_id"):
                src = ["wikidata", "wikipedia"]
            elif p.name == "wonder_candidates.parquet":
                src = ["unesco_whc", "wikidata", "openalex", "wikipedia", "wikipedia_tallest_dams", "wri_gppd"]
            if c in ("is_mni", "n_mni", "n_state_protected"):
                src = ["asi_mni", "wikidata"]
            if c in COMMON:
                lab, unit, desc = COMMON[c]
            elif c in SPECIFIC:
                lab, unit, desc = SPECIFIC[c]
            elif c in HEX:
                lab, unit, desc = HEX[c], "count", HEX[c]
            elif c.startswith("gp_"):
                lab, unit, desc = f"Great People: {c[3:].title()}", "count", f"People (>= 5 sitelinks) of class {c[3:].title()} born in the hex"
            elif c.startswith("co_"):
                lab, unit, desc = f"Companies -> {c[3:].replace('_', ' ').title()}", "count", "Companies whose industry maps to this Civ district"
            elif c.startswith("n_relig_"):
                lab, unit, desc = f"{c[8:].title()} sites", "count", f"Religious sites of tradition {c[8:]}"
            else:
                lab, unit, desc = c.replace("_", " ").capitalize(), "", c.replace("_", " ")
            d[c] = {"label": lab, "unit": unit, "desc": desc, "year": 2026, "sources": src}
        res[p.name] = d
    write_json(OUT / "columns.json", res)
    print("columns.json:", {k: len(v) for k, v in res.items()})


if __name__ == "__main__":
    import sys as _s
    for f in (_s.argv[1:] or ["hex_table", "wonders", "columns"]):
        globals()[f]()


