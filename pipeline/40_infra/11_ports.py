"""Seaports: NGA World Port Index (Pub 150, 2017 shapefile via HDX mirror; msi.nga.mil returned 503)
+ OSM port areas (HOT export) for ports missing in WPI + annual cargo TRAFFIC (handled tonnage, with fiscal year)
from the ports' Wikipedia article infoboxes (which cite port-authority / Ministry of Ports traffic reports).

-> data/interim/infra/points_ports.parquet
"""
import io, re, zipfile
import numpy as np, pandas as pd, geopandas as gpd
import common as C
H = C.H
RAW = C.RAW

WPI_URL = "https://data.humdata.org/dataset/3f976f27-2566-4ea7-b29e-7fc6ebc90aab/resource/060abaf3-8c9f-4df4-b7e3-5335a15c6247/download/world_port_index.zip"
SIZE = {"L": "large", "M": "medium", "S": "small", "V": "very_small"}
TYPE = {"CN": "coastal_natural", "CB": "coastal_breakwater", "CT": "coastal_tide_gate", "RN": "river_natural", "RB": "river_basin",
        "RT": "river_tide_gate", "LC": "lake_or_canal", "OR": "open_roadstead", "TH": "typhoon_harbor"}
# Cargo TRAFFIC (tonnage actually handled in a year, not capacity) from each port's Wikipedia article infobox
# ("Annual cargo tonnage"), whose figures cite the port authority / Ministry of Ports annual traffic reports.
# NB the "Cargo handled in MTPA (FY2022-23)" column of "List of ports in India" holds CAPACITIES (Paradip 289.75,
# Kandla 269.1 MTPA) and is no longer used (QA C6).
# page -> ("wpi", index) | ("osm", name substring) ; None = no point to attach to
PORT_PAGES = {
    "Mundra_Port": ("wpi", 48617), "Deendayal_Port": ("wpi", 48630), "Paradip_Port": ("wpi", 49535),
    "Jawaharlal_Nehru_Port": ("wpi", 48845), "Visakhapatnam_Port": ("wpi", 49480), "Mumbai_Port": ("wpi", 48840),
    "Chennai_Port": ("wpi", 49450), "Kamarajar_Port": ("wpi", 49454), "Cochin_Port": ("wpi", 49130),
    "Haldia_Dock_Complex": ("wpi", 49555), "Kolkata_Port": ("wpi", 49560), "V._O._Chidambaranar_Port": ("wpi", 49320),
    "New_Mangalore_Port": ("wpi", 49030), "Mormugao_Port": ("wpi", 48970), "Gangavaram_Port": ("osm", "gangavaram"),
    "Krishnapatnam_Port": ("osm", "krishnapatnam"), "Kakinada_Port": ("osm", "kakinada port"), "Dhamra_Port": None,
    "Port_of_Karachi": ("wpi", 48600), "Port_Qasim": ("wpi", 48605), "Gwadar_Port": ("wpi", 48590),
    "Port_of_Chittagong": ("wpi", 49590), "Port_of_Mongla": ("wpi", 49580), "Payra_Port": ("osm", "payra"),
    "Port_of_Colombo": ("wpi", 49240), "Hambantota_International_Port": ("osm", "magampura"),
    "Port_of_Trincomalee": ("wpi", 49290), "Port_of_Galle": ("wpi", 49250)}
MIN_YEAR = 2019          # traffic figures for periods ending before 2019 are too stale -> cargo_mt NaN (noted)
# Documented per-port fixes of the infobox text (see NOTES.md):
CARGO_FIX = {
    # infobox puts the tonnage under "Annual container volume"; article text: "132.3 million metric tonnes of cargo in 2023-24"
    "Deendayal_Port": {"use_key": "annual container volume"},
    # infobox lists "Bulk: 7.07 Mt, Container: 78.05 Mt (2023-24)" -> total = sum (JNPA traffic report FY2023-24)
    "Jawaharlal_Nehru_Port": {"sum_all": True},
    # infobox year typo "(2024-23)"; the cited source is the VOC Port Authority Administration Report 2022-23
    # (the figure may be the report's FY2021-22 comparison year) -> labelled "c. FY2022-23"
    "V._O._Chidambaranar_Port": {"period": "c. FY2022-23", "end_year": 2023},
    # "8.5 million TEU (2022-23)" is implausible for Krishnapatnam (India's total is ~22 M TEU) -> TEU dropped
    "Krishnapatnam_Port": {"drop_teu": True},
    # Kolkata_Port infobox = Syama Prasad Mookerjee Port total (Kolkata Dock System + Haldia Dock Complex), FY2025-26;
    # the Calcutta point gets the Kolkata Dock System share = total - Haldia (same FY)
    "Kolkata_Port": {"minus_page": "Haldia_Dock_Complex"},
    # Karachi infobox: 65.25 Mt with no year or citation -> kept, labelled "year not stated"
    "Port_of_Karachi": {"period": "year not stated", "allow_no_year": True},
}


def fetch():
    z = H.fetch(WPI_URL, RAW / "nga_wpi/world_port_index.zip", 100_000)
    if not (RAW / "nga_wpi/WPI.shp").exists():
        zipfile.ZipFile(z).extractall(RAW / "nga_wpi")
    for p in PORT_PAGES:
        H.fetch(f"https://en.wikipedia.org/w/index.php?title={p}&action=render", RAW / f"wikipedia/port_{p}.html", 5_000)
    for c in ["IND", "PAK", "BGD", "LKA", "MDV"]:
        H.fetch(f"https://production-raw-data-api.s3.amazonaws.com/ISO3/{c}/_layers/osm/sea_ports.parquet", RAW / f"hotosm/{c}_sea_ports.parquet", 1000)


def norm_period(y):
    """'2023–24' -> 'FY2023-24' ; '2025-2026' -> 'FY2025-26' ; '2019' -> '2019'. Returns (label, end_year)."""
    y = y.replace("–", "-").replace(" ", "")
    m = re.match(r"(?:FY)?((?:19|20)\d\d)-(\d{2,4})$", y)
    if m:
        a = int(m.group(1)); b = m.group(2)
        b = int(b) if len(b) == 4 else (a // 100) * 100 + int(b)
        return f"FY{a}-{str(b)[-2:]}", b
    m = re.match(r"((?:19|20)\d\d)$", y)
    if m:
        return m.group(1), int(m.group(1))
    return y, None


def num_million(txt, sum_all=False):
    """'65.25 million Metric tons' -> 65.25 ; '100M (2019–20)' -> 100 ; '1,258,000 TEUs' -> 1.258 ;
    '6.4 crore tonnes (64 mtpa)' -> 64 ; 'Bulk: 7.07 million tonnes ... Container: 78.05 million tonnes' (sum_all) -> 85.12"""
    t = txt.replace(",", "")
    yr = re.search(r"\(\s*(?:FY\s*)?((?:19|20)\d\d(?:\s*[–-]\s*\d{2,4})?)\s*\)", t)
    period = yr.group(1) if yr else None
    body = t[:yr.start()] if (yr and not sum_all) else re.sub(r"\([^)]*\)", " ", t)
    m = re.search(r"([\d.]+)\s*crore", body, re.I)
    if m:
        return float(m.group(1)) * 10, period
    vals = [(float(x.group(1)), x.group(2)) for x in re.finditer(r"([\d.]+)\s*(million|M\b)?", body, re.I) if x.group(1) not in (".",)]
    if not vals:
        return np.nan, period
    if sum_all:
        return round(sum(v for v, u in vals if u), 3), period
    v, unit = vals[0]
    if not unit and v > 10000:
        v = v / 1e6
    return v, period


def wiki_infobox(page):
    from bs4 import BeautifulSoup
    s = BeautifulSoup(open(RAW / f"wikipedia/port_{page}.html", encoding="utf-8").read(), "lxml")
    ib = s.find("table", class_=re.compile("infobox"))
    out = {}
    if ib is None:
        return out
    fix = CARGO_FIX.get(page, {})
    for tr in ib.find_all("tr"):
        th, td = tr.find("th"), tr.find("td")
        if not (th and td):
            continue
        k = th.get_text(" ", strip=True).lower(); v = td.get_text(" ", strip=True)
        v = re.sub(r"\[[^\]]*\]", "", v)
        if "cargo tonnage" in k or k == fix.get("use_key"):
            out["cargo_mt"], out["cargo_raw_period"] = num_million(v, fix.get("sum_all", False))
            out["cargo_raw"] = v[:120]
        elif "container volume" in k and ("teu" in v.lower() or re.search(r"\d,\d{3},\d{3}", v)) and not fix.get("drop_teu"):
            out["teu_m"], tp = num_million(v)
            if out["teu_m"] > 20:      # e.g. Mumbai Port "552 TEU": unit ambiguous -> unknown
                out["teu_m"] = np.nan; tp = None
            out["teu_period"] = norm_period(tp)[0] if tp else None
    return out


def port_cargo(page):
    """-> dict(cargo_mt, cargo_period, cargo_note) or {} ; applies MIN_YEAR and CARGO_FIX rules."""
    ib = wiki_infobox(page)
    fix = CARGO_FIX.get(page, {})
    out = {k: ib[k] for k in ("teu_m", "teu_period") if k in ib and pd.notna(ib[k])}
    if not np.isfinite(ib.get("cargo_mt", np.nan)):
        return out
    v = float(ib["cargo_mt"])
    if fix.get("period"):
        per, end = fix["period"], fix.get("end_year", norm_period(fix["period"])[1])
    elif ib.get("cargo_raw_period"):
        per, end = norm_period(ib["cargo_raw_period"])
    else:
        per, end = None, None
    note = f"Wikipedia infobox: '{ib['cargo_raw']}'"
    if fix.get("minus_page"):
        sub = wiki_infobox(fix["minus_page"])
        note += f"; minus {fix['minus_page']} {sub['cargo_mt']} Mt (same FY) = Kolkata Dock System only"
        v = v - float(sub["cargo_mt"])
    if per is None and not fix.get("allow_no_year"):
        out["cargo_note"] = note + " -> dropped (no year)"
        return out
    if end is not None and end < MIN_YEAR:
        out["cargo_note"] = note + f" -> dropped (period {per} older than {MIN_YEAR})"
        return out
    out.update(cargo_mt=round(v, 2), cargo_period=per, cargo_note=note, cargo_source=f"wikipedia:{page}")
    return out


def main():
    fetch()
    w = gpd.read_file(RAW / "nga_wpi/WPI.shp")
    w = w.cx[60:98, -1:37.5]
    p = pd.DataFrame({"id": "wpi_" + w["INDEX_NO"].astype(int).astype(str), "wpi_index": w["INDEX_NO"].astype(int),
                      "name": w["PORT_NAME"].str.title(), "lon": w.geometry.x, "lat": w.geometry.y,
                      "harbor_size": w["HARBORSIZE"].map(SIZE), "harbor_type": w["HARBORTYPE"].map(TYPE),
                      "max_vessel": w["MAX_VESSEL"], "channel_depth_code": w["CHAN_DEPTH"], "drydock": w["DRYDOCK"],
                      "railway": w["RAILWAY"], "source": "nga_wpi"})
    p["kind"] = "seaport"
    p["cargo_mt"] = np.nan; p["cargo_period"] = None; p["teu_m"] = np.nan; p["teu_period"] = None
    p["cargo_source"] = None; p["cargo_note"] = None
    # OSM port areas (industrial=port / landuse=port / harbour) not in WPI -> add named ones > 5 km from any WPI port
    osm = []
    for c in ["IND", "PAK", "BGD", "LKA", "MDV"]:
        o = gpd.read_parquet(RAW / f"hotosm/{c}_sea_ports.parquet") if False else pd.read_parquet(RAW / f"hotosm/{c}_sea_ports.parquet")
        import shapely
        g = shapely.from_wkb(o["geom"].values)
        o["lon"] = shapely.get_x(shapely.centroid(g)); o["lat"] = shapely.get_y(shapely.centroid(g))
        o["area_km2"] = gpd.GeoSeries(g, crs=4326).to_crs(H.CRS_PROJ4).area.values / 1e6
        o["country_src"] = c
        osm.append(o)
    osm = pd.concat(osm, ignore_index=True)
    isport = (osm["industrial"].eq("port") | osm["landuse"].eq("port") | osm["port"].notna() | osm["harbour"].notna())
    o = osm[isport & osm["name"].notna()].copy()
    o = o.sort_values("area_km2", ascending=False)
    nj = C.nearest_join(o, p, 5.0, ["id"])
    o = o[nj["dist_km"].isna().values]
    # dedupe OSM by name within 5 km
    o["nk"] = o["name"].str.lower().str.replace(r"[^a-z]", "", regex=True)
    o = o.drop_duplicates("nk")
    o = o[o["area_km2"] >= 0.2]
    op = pd.DataFrame({"id": "osmport_" + o["id"].astype(str), "name": o["name"], "lon": o["lon"], "lat": o["lat"],
                       "kind": "seaport", "harbor_size": None, "source": "osm_hot_export", "osm_area_km2": o["area_km2"]})
    p = pd.concat([p, op], ignore_index=True)
    # cargo traffic from Wikipedia port articles
    for page, tgt in PORT_PAGES.items():
        if tgt is None:
            continue
        c = port_cargo(page)
        if not c:
            continue
        kind, key = tgt
        m = (p["wpi_index"] == key) if kind == "wpi" else (p["name"].str.lower().str.contains(key) & p["source"].eq("osm_hot_export"))
        if not m.any():
            print("no port point for", page); continue
        i = p[m].index[0]
        for k, v in c.items():
            p.loc[i, k] = v
    assert not (p["cargo_mt"].notna() & p["cargo_period"].isna()).any()
    # attach hexes: snap coastal points to nearest in-scope hex within 25 km
    p = C.attach_hex(p, scope_only=False)
    p = C.snap_to_scope(p, 25)
    p = p[p["admin"].isin(C.SCOPE)]
    C.write_points(p.sort_values("cargo_mt", ascending=False), "ports")
    print(p[p.cargo_mt.notna() | p.cargo_note.notna()][["name", "cargo_mt", "cargo_period", "teu_m", "teu_period", "cargo_note"]].to_string())
    print(p.source.value_counts())


if __name__ == "__main__":
    main()
