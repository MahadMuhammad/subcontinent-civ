"""Airports: OurAirports + passenger numbers (Wikipedia lists / Wikidata) + military flag.

-> data/interim/infra/points_airports.parquet
"""
import re, io
import numpy as np, pandas as pd
import common as C
H = C.H

RAW = C.RAW


def fetch_inputs():
    H.fetch("https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv", RAW / "ourairports/airports.csv", 1_000_000)
    for p in ["List_of_the_busiest_airports_in_India", "List_of_the_busiest_airports_in_Pakistan"]:
        H.fetch(f"https://en.wikipedia.org/w/index.php?title={p}&action=render", RAW / f"wikipedia/{p}.html", 10_000)
    q = ("SELECT ?item ?iata ?icao ?pax ?date ?country WHERE { VALUES ?country {wd:Q668 wd:Q843 wd:Q902 wd:Q837 wd:Q917 wd:Q854 wd:Q826} "
         "?item wdt:P17 ?country; p:P3872 ?st. ?st ps:P3872 ?pax. OPTIONAL{?st pq:P585 ?date} OPTIONAL{?item wdt:P238 ?iata} OPTIONAL{?item wdt:P239 ?icao} }")
    dest = RAW / "wikidata/infra/airport_pax.csv"
    if not dest.exists():
        import subprocess
        dest.parent.mkdir(parents=True, exist_ok=True)
        subprocess.check_call(["curl", "-sS", "-m", "120", "-A", "research-data-pipeline/0.1", "-H", "Accept: text/csv",
                               "--data-urlencode", f"query={q}", "https://query.wikidata.org/sparql", "-o", str(dest)])


def read_html(path):
    return pd.read_html(io.StringIO(open(path, encoding="utf-8").read()))


def pax_tables():
    rows = []
    # India: first ranking table (latest fiscal year), AAI traffic statistics via Wikipedia
    t = read_html(RAW / "wikipedia/List_of_the_busiest_airports_in_India.html")
    for x in t:
        cols = [str(c) for c in x.columns]
        pc = [c for c in cols if c.startswith("Passengers 20")]
        ic = [c for c in cols if c.lower().startswith("iata")]
        if pc and ic and len(x) >= 40:
            x.columns = cols
            per = pc[0].replace("Passengers ", "").replace("–", "-").replace("–", "-")
            for _, r in x.iterrows():
                v = pd.to_numeric(str(r[pc[0]]).replace(",", ""), errors="coerce")
                if isinstance(r[ic[0]], str) and np.isfinite(v):
                    rows.append({"iata": r[ic[0]].strip(), "pax_annual": v, "pax_period": "FY" + per, "pax_source": "wikipedia_busiest_airports_india"})
            break
    t = read_html(RAW / "wikipedia/List_of_the_busiest_airports_in_Pakistan.html")[0]
    cols = [str(c) for c in t.columns]; t.columns = cols
    pc = [c for c in cols if c.startswith("Total Passengers")][0]
    ic = [c for c in cols if c.lower().startswith("iata")][0]
    per = pc.replace("Total Passengers ", "")
    for _, r in t.iterrows():
        v = pd.to_numeric(str(r[pc]).replace(",", ""), errors="coerce")
        if isinstance(r[ic], str) and np.isfinite(v):
            rows.append({"iata": r[ic].strip(), "pax_annual": v, "pax_period": "FY" + per, "pax_source": "wikipedia_busiest_airports_pakistan"})
    wp = pd.DataFrame(rows)
    # Wikidata patronage (P3872): annual values only (point in time = Jan 1 or year precision)
    w = pd.read_csv(RAW / "wikidata/infra/airport_pax.csv")
    w["date"] = pd.to_datetime(w["date"], errors="coerce", utc=True)
    w = w[w["iata"].notna() & w["date"].notna() & (w["date"].dt.month == 1) & (w["date"].dt.day == 1)]
    w = w.sort_values(["date", "pax"]).groupby("iata").tail(1)
    w = pd.DataFrame({"iata": w["iata"], "pax_annual": w["pax"], "pax_period": w["date"].dt.year.astype(str),
                      "pax_source": "wikidata_P3872", "wikidata": w["item"].str.replace("http://www.wikidata.org/entity/", "")})
    return wp, w


MIL_RE = re.compile(r"air force|\bafs\b|air base|airbase|\bpaf\b|naval air|\bins\b|\bnas\b|army|cantonment|\bbaf\b|military|\bslaf\b|air station", re.I)


def main():
    fetch_inputs()
    a = pd.read_csv(RAW / "ourairports/airports.csv", keep_default_na=False, na_values=[""])
    a = a[a["iso_country"].isin(C.ISO2)]
    a = a[a["type"].isin(["large_airport", "medium_airport", "small_airport", "seaplane_base"])]
    a["type_"] = a["type"]
    a = a.rename(columns={"latitude_deg": "lat", "longitude_deg": "lon", "type": "kind", "iata_code": "iata", "icao_code": "icao"})
    a["country"] = a["iso_country"].map(C.ISO2)
    a["scheduled_service"] = a["scheduled_service"].eq("yes")
    a = C.attach_hex(a)
    wp, wd = pax_tables()
    a = a.merge(wp.drop_duplicates("iata"), on="iata", how="left")
    wd2 = wd.drop_duplicates("iata").set_index("iata")
    miss = a["pax_annual"].isna() & a["iata"].isin(wd2.index) & ~a["country"].isin(["IND", "PAK"])
    for c in ["pax_annual", "pax_period", "pax_source"]:
        a.loc[miss, c] = a.loc[miss, "iata"].map(wd2[c])
    a["wikidata"] = a["iata"].map(wd2["wikidata"])
    # military flag: name pattern, or near an OSM military aerodrome / military airfield land use
    infra = C.base("infrastructure")
    mil = infra[infra["class"] == "military_airport"].copy()
    lu = C.base("land_use")
    mil = pd.concat([mil, lu[(lu["subtype"] == "military") & lu["class"].isin(["airfield", "base"]) & lu["name"].fillna("").str.contains("air", case=False)]])
    cen = mil.geometry.representative_point()
    mil = pd.DataFrame({"lon": cen.x, "lat": cen.y, "mil_name": mil["name"].values})
    nj = C.nearest_join(a, mil, 3.0, ["mil_name"])
    tags_mil = a["name"].fillna("").str.contains(MIL_RE) | (a["keywords"].fillna("").str.contains(MIL_RE) & ~(a["scheduled_service"].astype(bool) & a["type_"].eq("large_airport")))
    near = nj["dist_km"].notna()
    civil_hub = a["scheduled_service"] & a["kind"].eq("large_airport")
    # big civil hubs next to an air-force station (e.g. Delhi IGI / Palam AFS) are not flagged; joint use recorded separately
    a["military"] = tags_mil | (near & ~civil_hub)
    a["military_nearby"] = near
    a["military_evidence"] = np.where(tags_mil, "name", np.where(near, "osm_military_aerodrome:" + nj["mil_name"].fillna("").astype(str), ""))
    a["id"] = "apt_" + a["ident"].astype(str)
    out = a[["id", "name", "kind", "lon", "lat", "hex_id", "country", "admin", "iata", "icao", "ident", "municipality",
             "scheduled_service", "elevation_ft", "military", "military_nearby", "military_evidence", "pax_annual", "pax_period", "pax_source",
             "wikidata", "wikipedia_link"]].copy()
    out["pax_annual"] = pd.to_numeric(out["pax_annual"], errors="coerce")
    C.write_points(out.sort_values("pax_annual", ascending=False, na_position="last"), "airports")
    print(out.kind.value_counts(), out.military.sum(), out.pax_annual.notna().sum())
    print(out.nlargest(12, "pax_annual")[["name", "iata", "pax_annual", "pax_period"]].to_string())


if __name__ == "__main__":
    main()
