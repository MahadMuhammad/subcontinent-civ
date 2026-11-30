"""Social infrastructure from Overture places (Meta/Microsoft/Foursquare-derived POIs) + OSM (HOT exports,
Overture base) + Wikidata notable places of worship.

Per-hex counts (parts/hex_places.parquet): Overture places with confidence >= 0.5, not permanently closed,
de-duplicated on (hex, category, normalised name).
Points: points_universities, points_stadiums, points_museums, points_worship (Wikidata notable), points_rail_stations.
"""
import re
import numpy as np, pandas as pd, shapely
import common as C
import religion as R
import wd
H = C.H
RAW = C.RAW
PARTS = C.OUT / "parts"; PARTS.mkdir(exist_ok=True)
CONF = 0.5
COUNTRY_QID = {"IND": "Q668", "PAK": "Q843", "BGD": "Q902", "NPL": "Q837", "BTN": "Q917", "LKA": "Q854", "MDV": "Q826"}
UNIV_RX = r"universit|vishwavidyalaya|vidyapeeth|\biit\b|\biim\b|\baiims\b|\bnit\b|indian institute of|institute of technology|\biisc\b|\biiser\b|\biiit\b"

COUNT_CATS = {
    "n_hospital": {"hospital", "childrens_hospital", "cancer_treatment_center", "general_hospital", "specialty_hospital"},
    "n_stadium": {"stadium_arena", "football_stadium", "soccer_stadium", "cricket_ground", "track_stadium", "baseball_stadium", "hockey_arena", "sports_stadium"},
    "n_bank": {"bank", "bank_or_credit_union", "credit_union"},
    "n_atm": {"atm"},
    "n_cinema": {"movie_theater", "cinema", "drive_in_theater"},
    "n_hotel": {"hotel", "resort", "motel", "hostel", "guest_house", "bed_and_breakfast"},
    "n_school": {"school", "high_school", "elementary_school", "middle_school", "public_school", "private_school"},
    "n_it_company": {"software_development", "information_technology_company", "it_consultant"},
    "n_police": {"police_station"},
    "n_fuel_station": {"gas_station", "fueling_station"},
    "n_bus_station": {"bus_station"},
}


def norm(s):
    return s.fillna("").str.lower().str.replace(r"[^a-z0-9ऀ-෿]+", "", regex=True)


def load_places():
    cols = ["id", "name", "confidence", "category", "basic_category", "hierarchy", "country", "operating_status", "lon", "lat"]
    p = pd.read_parquet(RAW / "overture/places_sa.parquet", columns=cols)
    p = p[(p["confidence"] >= CONF) & (p["operating_status"].fillna("open") != "permanently_closed") & p["category"].notna()]
    p = C.attach_hex(p, scope_only=False)
    p = C.snap_to_scope(p, 15)
    p["nk"] = norm(p["name"])
    p = p.drop_duplicates(["hex_id", "category", "nk"])
    return p


def is_museum(cat):
    return cat.fillna("").str.endswith("museum")


def worship_frame(p):
    w = p[p["hierarchy"].fillna("").str.contains("place_of_worship") | p["category"].isin(["religious_organization", "place_of_worship", "shrine", "monastery"])
          | (p["category"].eq("historic_site") & p["name"].fillna("").str.contains(r"masjid|mosque|mandir|temple|church|gurud?wara|vihar|monastery|stupa|dargah", case=False))].copy()
    w["religion"] = R.classify(w["name"].values, w["category"].values, w["country"].values)
    # religious_organization without a recognisable name is not counted as a place of worship
    w = w[~(w["category"].isin(["religious_organization", "historic_site"]) & (w["religion"] == "unknown"))]
    return w


def notable_worship():
    rel = {"Q9089": "hindu", "Q432": "muslim", "Q483654": "muslim", "Q9585": "muslim", "Q5043": "christian", "Q1841": "christian",
           "Q9316": "sikh", "Q748": "buddhist", "Q45584": "buddhist", "Q1144575": "buddhist", "Q815628": "buddhist", "Q9232": "jain", "Q9268": "jewish", "Q9601": "zoroastrian"}
    typ = {"Q842402": "hindu", "Q32815": "muslim", "Q16970": "christian", "Q2977": "christian", "Q1457": "sikh", "Q337986": "sikh",
           "Q5393308": "buddhist", "Q180987": "buddhist", "Q160742": "buddhist", "Q2750108": "buddhist", "Q34627": "jewish", "Q1631385": "jain",
           "Q120560": "christian", "Q163687": "christian", "Q56242215": "christian", "Q1088552": "christian", "Q2031836": "muslim", "Q1418478": "muslim"}
    out = []
    for iso, q in COUNTRY_QID.items():
        query = ("SELECT ?item ?itemLabel ?coord ?sl ?rel ?type WHERE { ?item wdt:P17 wd:%s; wdt:P31 ?type. ?type wdt:P279* wd:Q1370598. "
                 "?item wdt:P625 ?coord; wikibase:sitelinks ?sl. OPTIONAL{?item wdt:P140 ?rel} "
                 "SERVICE wikibase:label { bd:serviceParam wikibase:language \"en\". } }") % q
        try:
            d = wd.sparql(query, RAW / f"wikidata/infra/worship_{q}.csv")
        except RuntimeError as e:
            print("WARN", e); continue
        d["iso"] = iso
        out.append(d)
    d = pd.concat(out, ignore_index=True)
    d["qid"] = d["item"].str.rsplit("/", n=1).str[-1]
    d["rel_q"] = d["rel"].fillna("").str.rsplit("/", n=1).str[-1].map(rel)
    d["typ_q"] = d["type"].fillna("").str.rsplit("/", n=1).str[-1].map(typ)
    g = d.groupby("qid").agg(name=("itemLabel", "first"), coord=("coord", "first"), sitelinks=("sl", "max"),
                             rel_q=("rel_q", lambda x: x.dropna().iloc[0] if x.notna().any() else None),
                             typ_q=("typ_q", lambda x: x.dropna().iloc[0] if x.notna().any() else None), iso=("iso", "first")).reset_index()
    xy = g["coord"].str.extract(r"Point\(([-\d.eE]+) ([-\d.eE]+)\)").astype(float)
    g["lon"], g["lat"] = xy[0], xy[1]
    nm = pd.Series(R.classify(g["name"].values, None, g["iso"].values))
    g["religion"] = g["rel_q"].fillna(g["typ_q"]).fillna(nm.where(nm != "unknown"))
    g["religion"] = g["religion"].fillna("unknown")
    g = g[g["lon"].notna()]
    g = C.attach_hex(g.rename(columns={"qid": "wikidata"}), scope_only=False)
    g = C.snap_to_scope(g, 15)
    g["id"] = "wd_" + g["wikidata"]; g["kind"] = "place_of_worship"
    return g[["id", "name", "kind", "religion", "lon", "lat", "hex_id", "admin", "wikidata", "sitelinks"]].sort_values("sitelinks", ascending=False)


def osm_points(layer, filt):
    fr = []
    for iso2, iso in C.ISO2.items():
        f = RAW / f"hotosm/{iso}_{layer}.parquet"
        H.fetch(f"https://production-raw-data-api.s3.amazonaws.com/ISO3/{iso}/_layers/osm/{layer}.parquet", f, 1000)
        d = pd.read_parquet(f)
        d = d[filt(d)]
        if len(d):
            g = shapely.from_wkb(d["geom"].values)
            c = shapely.centroid(g)
            d = d.assign(lon=shapely.get_x(c), lat=shapely.get_y(c))
            fr.append(d)
    return pd.concat(fr, ignore_index=True)


def dedupe_points(df, km=2.0):
    """drop later rows that share normalised name with an earlier row within km."""
    df = df.reset_index(drop=True)
    df["nk"] = norm(df["name"])
    x, y = H.lonlat_to_xy(df["lon"].values, df["lat"].values)
    keep = np.ones(len(df), bool)
    from scipy.spatial import cKDTree
    t = cKDTree(np.c_[x, y])
    for i, j in sorted(t.query_pairs(km * 1000)):
        if keep[i] and keep[j] and df.at[i, "nk"] and (df.at[i, "nk"] == df.at[j, "nk"] or df.at[i, "nk"] in df.at[j, "nk"] or df.at[j, "nk"] in df.at[i, "nk"]):
            keep[j] = False
    return df[keep].drop(columns="nk")


def main():
    p = load_places()
    print("places (conf>=%.1f, dedup)" % CONF, len(p))
    cnt = {}
    for col, cats in COUNT_CATS.items():
        cnt[col] = p[p["category"].isin(cats)].groupby("hex_id").size()
    cnt["n_museum"] = p[is_museum(p["category"])].groupby("hex_id").size()
    cu = p[p["category"].isin(["college_university", "university", "medical_school", "engineering_school", "business_school", "law_school"])]
    isu = cu["name"].fillna("").str.contains(UNIV_RX, case=False, regex=True)
    cnt["n_univ"] = cu[isu].groupby("hex_id").size()
    cnt["n_college"] = cu[~isu].groupby("hex_id").size()
    w = worship_frame(p)
    for r in ["hindu", "muslim", "christian", "sikh", "buddhist", "jain", "jewish", "zoroastrian", "bahai", "unknown"]:
        cnt[f"n_worship_{r}"] = w[w["religion"] == r].groupby("hex_id").size()
    cnt["n_worship"] = w.groupby("hex_id").size()
    hx = pd.DataFrame(cnt).fillna(0).astype(int)
    hx.index.name = "hex_id"
    # OSM rail stations (Overture base infrastructure)
    inf = C.base("infrastructure")
    st = inf[inf["class"].isin(["railway_station", "railway_halt"])].copy()
    c = st.geometry.representative_point()
    st = pd.DataFrame({"id": "osm_" + st["id"].values, "name": st["name"].values, "kind": st["class"].values, "lon": c.x.values, "lat": c.y.values,
                       "wikidata": st["wikidata"].values})
    st = C.attach_hex(st)
    hx = hx.join(st[st["kind"] == "railway_station"].groupby("hex_id").size().rename("n_rail_stations"), how="outer")
    hx = hx.join(st[st["kind"] == "railway_halt"].groupby("hex_id").size().rename("n_rail_halts"), how="outer")
    # OSM counts (independent second source) for worship and education
    cult = osm_points("cultural_places", lambda d: d["amenity"].eq("place_of_worship"))
    cult = C.attach_hex(cult)
    hx = hx.join(cult.groupby("hex_id").size().rename("n_worship_osm"), how="outer")
    cult["religion"] = R.classify(cult["name_en"].fillna(cult["name"]).values, None, cult["admin"].values)
    for r in ["hindu", "muslim", "christian", "sikh", "buddhist", "jain", "unknown"]:
        hx = hx.join(cult[cult["religion"] == r].groupby("hex_id").size().rename(f"n_worship_osm_{r}"), how="outer")
    edu = osm_points("education_facilities", lambda d: d["amenity"].isin(["university", "college"]))
    edu = C.attach_hex(edu)
    hx = hx.join(edu[edu["amenity"] == "university"].groupby("hex_id").size().rename("n_univ_osm"), how="outer")
    hx = hx.join(edu[edu["amenity"] == "college"].groupby("hex_id").size().rename("n_college_osm"), how="outer")
    hx = hx.fillna(0).astype(int)
    hx = hx[hx.index.isin(C.grid()["hex_id"])]
    hx.reset_index().to_parquet(PARTS / "hex_places.parquet", index=False)
    print(hx.sum().to_string())
    # per-country density table for NOTES
    g = C.grid().set_index("hex_id")
    dens = hx.join(g["admin"]).groupby("admin").sum()
    dens = dens[dens.index.isin(C.SCOPE)]
    dens.T.to_csv(C.OUT / "parts/country_counts.csv")

    # ---- points
    st.to_parquet(C.OUT / "points_rail_stations.parquet", index=False); print("rail stations", len(st))
    # universities: OSM amenity=university (HOT) + OSM land use university polygons + Overture places w/ university names (conf>=0.8)
    lu = C.base("land_use")
    lun = lu[(lu["class"] == "university") & lu["name"].notna()]
    cc = lun.geometry.representative_point()
    a = pd.DataFrame({"id": "osmlu_" + lun["id"].values, "name": lun["name"].values, "lon": cc.x.values, "lat": cc.y.values, "wikidata": lun["wikidata"].values, "source": "osm_overture_landuse",
                      "area_km2": lun.to_crs(H.CRS_PROJ4).area.values / 1e6})
    e = edu[(edu["amenity"] == "university") & edu["name"].notna()]
    b = pd.DataFrame({"id": "osm_" + e["id"].astype(str), "name": e["name_en"].fillna(e["name"]).values, "lon": e["lon"].values, "lat": e["lat"].values, "source": "osm_hot_export"})
    o = cu[isu & (cu["confidence"] >= 0.8)]
    c3 = pd.DataFrame({"id": "ovt_" + o["id"].values, "name": o["name"].values, "lon": o["lon"].values, "lat": o["lat"].values, "source": "overture_places", "confidence": o["confidence"].values})
    u = dedupe_points(pd.concat([a.sort_values("area_km2", ascending=False), b, c3], ignore_index=True), 2.0)
    u = u[u["name"].fillna("").str.contains(UNIV_RX + r"|college|institute|academy|school", case=False)]
    u["kind"] = "university"
    C.write_points(C.attach_hex(u), "universities")
    # stadiums: OSM land use stadium polygons (named) + Overture places stadium categories (conf>=0.7)
    sl = lu[(lu["class"] == "stadium") & lu["name"].notna()]
    cc = sl.geometry.representative_point()
    a = pd.DataFrame({"id": "osmlu_" + sl["id"].values, "name": sl["name"].values, "lon": cc.x.values, "lat": cc.y.values, "wikidata": sl["wikidata"].values,
                      "source": "osm_overture_landuse", "area_km2": sl.to_crs(H.CRS_PROJ4).area.values / 1e6})
    o = p[p["category"].isin(COUNT_CATS["n_stadium"]) & (p["confidence"] >= 0.7) & p["name"].notna()]
    b = pd.DataFrame({"id": "ovt_" + o["id"].values, "name": o["name"].values, "lon": o["lon"].values, "lat": o["lat"].values, "source": "overture_places",
                      "category": o["category"].values, "confidence": o["confidence"].values})
    s = dedupe_points(pd.concat([a.sort_values("area_km2", ascending=False), b], ignore_index=True), 1.5)
    s["kind"] = "stadium"
    C.write_points(C.attach_hex(s), "stadiums")
    # museums: OSM tourism=museum (HOT cultural places) + Overture places *museum (conf>=0.7)
    m = osm_points("cultural_places", lambda d: d["tourism"].eq("museum") & d["name"].notna())
    a = pd.DataFrame({"id": "osm_" + m["id"].astype(str), "name": m["name_en"].fillna(m["name"]).values, "lon": m["lon"].values, "lat": m["lat"].values, "source": "osm_hot_export"})
    o = p[is_museum(p["category"]) & (p["confidence"] >= 0.7) & p["name"].notna()]
    b = pd.DataFrame({"id": "ovt_" + o["id"].values, "name": o["name"].values, "lon": o["lon"].values, "lat": o["lat"].values, "source": "overture_places",
                      "category": o["category"].values, "confidence": o["confidence"].values})
    mu = dedupe_points(pd.concat([a, b], ignore_index=True), 1.0)
    mu["kind"] = "museum"
    C.write_points(C.attach_hex(mu), "museums")
    # notable places of worship (Wikidata)
    nw = notable_worship()
    C.write_points(nw, "worship")
    print(nw.head(15)[["name", "religion", "sitelinks"]].to_string())
    print(nw.religion.value_counts())


if __name__ == "__main__":
    main()
