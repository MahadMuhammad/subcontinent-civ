"""Hazards: USGS earthquakes, NCEI significant earthquakes & tsunami run-ups, IBTrACS North Indian
cyclones, Dartmouth Flood Observatory archive -> per-hex hazard table + points/lines + notable list."""
import json
import os
import sys
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
import requests
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa: E402

RAW = H.RAW / "hazards"; RAW.mkdir(parents=True, exist_ok=True)
OUT = H.INTERIM / "hazards"; OUT.mkdir(parents=True, exist_ok=True)
BB = dict(minlat=-3, maxlat=39, minlon=58, maxlon=100)
UA = {"User-Agent": "SubcontinentCiv research pipeline"}
SCOPE_NAMES = ["INDIA", "PAKISTAN", "BANGLADESH", "NEPAL", "BHUTAN", "SRI LANKA", "MALDIVES"]


def get_json(url, dest):
    p = RAW / dest
    if not p.exists():
        r = requests.get(url, headers=UA, timeout=300); r.raise_for_status()
        p.write_text(r.text)
    return json.loads(p.read_text())


def usgs():
    frames = []
    for y0 in range(1900, 2030, 10):
        p = RAW / f"usgs_{y0}.csv"
        if not p.exists():
            url = ("https://earthquake.usgs.gov/fdsnws/event/1/query?format=csv&minmagnitude=5"
                   f"&starttime={y0}-01-01&endtime={y0+10}-01-01&minlatitude={BB['minlat']}&maxlatitude={BB['maxlat']}"
                   f"&minlongitude={BB['minlon']}&maxlongitude={BB['maxlon']}&orderby=time-asc")
            r = requests.get(url, headers=UA, timeout=300); r.raise_for_status(); p.write_text(r.text)
        if p.stat().st_size > 50:
            frames.append(pd.read_csv(p))
    q = pd.concat(frames, ignore_index=True)
    q = q.rename(columns={"latitude": "lat", "longitude": "lon", "depth": "depth_km"})
    q["time"] = q.time.str[:10]
    q["name"] = "M" + q.mag.round(1).astype(str) + " " + q.place.fillna("")
    q["kind"] = "earthquake"
    q = H.points_to_hex_df(q.rename(columns={"id": "usgs_id"}), only_grid=False)
    q["in_scope"] = q.hex_id.isin(set(H.load_grid().query("in_scope").hex_id))
    q["id"] = q.usgs_id
    return q[["id", "name", "kind", "lon", "lat", "hex_id", "in_scope", "time", "mag", "depth_km", "place"]]


def ncei_quakes():
    url = ("https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1/earthquakes?minYear=1900"
           f"&minLatitude={BB['minlat']}&maxLatitude={BB['maxlat']}&minLongitude={BB['minlon']}&maxLongitude={BB['maxlon']}")
    items = []
    page = 1
    while True:
        j = get_json(url + f"&page={page}", f"ncei_eq_{page}.json")
        items += j.get("items", [])
        if page >= j.get("totalPages", 1):
            break
        page += 1
    d = pd.DataFrame(items)
    return d


def ncei_tsunami():
    url = ("https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1/tsunamis/runups?minYear=1900"
           f"&minLatitude={BB['minlat']}&maxLatitude={BB['maxlat']}&minLongitude={BB['minlon']}&maxLongitude={BB['maxlon']}")
    items = []; page = 1
    while True:
        j = get_json(url + f"&page={page}", f"ncei_ts_{page}.json")
        items += j.get("items", [])
        if page >= j.get("totalPages", 1):
            break
        page += 1
    return pd.DataFrame(items)


def ibtracs():
    p = H.fetch("https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.NI.list.v04r01.csv",
                RAW / "ibtracs.NI.list.v04r01.csv")
    t = pd.read_csv(p, skiprows=[1], low_memory=False, usecols=["SID", "SEASON", "NAME", "ISO_TIME", "LAT", "LON", "WMO_WIND", "USA_WIND", "DIST2LAND"])
    t = t[t.SEASON >= 1970]
    for c in ["WMO_WIND", "USA_WIND", "LAT", "LON", "DIST2LAND"]:
        t[c] = pd.to_numeric(t[c], errors="coerce")
    t["wind"] = t[["WMO_WIND", "USA_WIND"]].max(axis=1)
    return t


def dfo():
    p = H.fetch("https://data.humdata.org/dataset/1fd855de-57c6-42b3-83e1-9cf989b0f70d/resource/984cc240-b2b7-4266-9f61-5715a9e10ff5/download/wlf_nhr_fl_dfomasterlist_20190418.zip",
                RAW / "dfo_masterlist.zip")
    import geopandas as gpd
    with zipfile.ZipFile(p) as z:
        names = z.namelist()
        z.extractall(RAW / "dfo")
    shp = [n for n in names if n.endswith(".shp")]
    if shp:
        g = gpd.read_file(RAW / "dfo" / shp[0])
        d = pd.DataFrame(g.drop(columns="geometry"))
    else:
        x = [n for n in names if n.endswith((".xlsx", ".xls", ".csv"))][0]
        d = pd.read_excel(RAW / "dfo" / x) if not x.endswith(".csv") else pd.read_csv(RAW / "dfo" / x)
    d.columns = [c.lower() for c in d.columns]
    ren = {"centroid_x": "lon", "centroid_y": "lat", "country__c": "country", "main_cause": "maincause", "severity__": "severity", "affected_s": "area", "register__": "id"}
    d = d.rename(columns={k: v for k, v in ren.items() if k in d.columns})
    return d


def main():
    grid = H.load_grid()
    gx, gy = grid.x.values, grid.y.values
    tree = cKDTree(np.c_[gx, gy])
    hz = pd.DataFrame(index=grid.hex_id.values)

    # ---------------- earthquakes
    q = usgs(); q.to_parquet(OUT / "points_earthquakes.parquet", index=False)
    qx, qy = H.lonlat_to_xy(q.lon.values, q.lat.values)
    qt = cKDTree(np.c_[qx, qy])
    n50 = np.array([len(v) for v in qt.query_ball_point(np.c_[gx, gy], 50_000)])
    near100 = qt.query_ball_point(np.c_[gx, gy], 100_000)
    mags = q.mag.values
    hz["eq_n_m5"] = n50
    hz["eq_max_mag_100km"] = [mags[v].max() if len(v) else np.nan for v in near100]
    print("quakes", len(q))

    # ---------------- cyclones
    t = ibtracs()
    feats = []
    hits = [set() for _ in range(len(grid))]
    maxw = np.zeros(len(grid))
    for sid, s in t.groupby("SID"):
        s = s.dropna(subset=["LAT", "LON"])
        if len(s) < 2:
            continue
        w = s.wind.max()
        cat = ("Super cyclonic storm" if w >= 120 else "Extremely severe" if w >= 90 else "Very severe" if w >= 64 else
               "Severe cyclonic storm" if w >= 48 else "Cyclonic storm" if w >= 34 else "Depression")
        name = s.NAME.iloc[0] if isinstance(s.NAME.iloc[0], str) and s.NAME.iloc[0] != "NOT_NAMED" else "Unnamed"
        feats.append({"type": "Feature", "properties": {"name": f"{name.title()} ({int(s.SEASON.iloc[0])})", "sid": sid, "year": int(s.SEASON.iloc[0]),
                                                         "max_wind_kt": None if pd.isna(w) else float(w), "category": cat},
                      "geometry": {"type": "LineString", "coordinates": [[round(a, 2), round(b, 2)] for a, b in zip(s.LON, s.LAT)]}})
        if pd.isna(w) or w < 34:
            continue
        # densify track to ~10 km and find hexes within 100 km
        x, y = H.lonlat_to_xy(s.LON.values, s.LAT.values)
        ww = s.wind.fillna(0).values
        px, py, pw = [], [], []
        for i in range(len(x) - 1):
            n = max(1, int(np.hypot(x[i + 1] - x[i], y[i + 1] - y[i]) / 10_000))
            f = np.linspace(0, 1, n, endpoint=False)
            px += list(x[i] + f * (x[i + 1] - x[i])); py += list(y[i] + f * (y[i + 1] - y[i])); pw += list(ww[i] + f * (ww[i + 1] - ww[i]))
        for (xx, yy, wv) in zip(px, py, pw):
            for k in tree.query_ball_point([xx, yy], 100_000):
                hits[k].add(sid)
                if wv > maxw[k]:
                    maxw[k] = wv
    hz["cyclone_n_tracks_100km"] = [len(h) for h in hits]
    hz["cyclone_max_wind_kt"] = np.where(maxw > 0, maxw, np.nan)
    (OUT / "lines_cyclones.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": [f for f in feats if (f["properties"]["max_wind_kt"] or 0) >= 48]}))
    print("cyclone tracks", len(feats))

    # ---------------- floods (DFO)
    try:
        d = dfo()
        d = d[(d.lon.between(58, 100)) & (d.lat.between(-3, 39))].copy()
        area = pd.to_numeric(d["area"], errors="coerce").fillna(10_000) if "area" in d.columns else pd.Series(10_000, index=d.index)
        rad = np.clip(np.sqrt(area / np.pi), 25, 300) * 1000
        fx, fy = H.lonlat_to_xy(d.lon.values, d.lat.values)
        cnt = np.zeros(len(grid))
        for xx, yy, rr in zip(fx, fy, rad):
            for k in tree.query_ball_point([xx, yy], rr):
                cnt[k] += 1
        hz["flood_n_events"] = cnt
        d["dead"] = pd.to_numeric(d["dead"], errors="coerce") if "dead" in d.columns else np.nan; d["displaced"] = pd.to_numeric(d["displaced"], errors="coerce") if "displaced" in d.columns else np.nan
        d["began"] = d["began"].astype(str).str[:10]
        d["name"] = "Flood " + d.began.str[:4] + " — " + d.get("country", pd.Series("", index=d.index)).astype(str)
        d["kind"] = "flood"
        d["id"] = d.get("id", pd.Series(range(len(d)), index=d.index)).astype(str)
        d = H.points_to_hex_df(d, only_grid=False)
        d["in_scope"] = d.hex_id.isin(set(grid.query("in_scope").hex_id))
        keep = [c for c in ["id", "name", "kind", "lon", "lat", "hex_id", "in_scope", "began", "ended", "dead", "displaced", "severity", "area", "maincause", "country"] if c in d.columns]
        d[keep].to_parquet(OUT / "points_floods.parquet", index=False)
        print("floods", len(d))
    except Exception as e:
        # floods feed the hazard score: fail loudly unless a partial build is explicitly allowed
        if os.environ.get("SCC_ALLOW_PARTIAL") != "1":
            raise RuntimeError("DFO flood archive failed (set SCC_ALLOW_PARTIAL=1 to build without floods)") from e
        print("WARNING DFO failed, floods left unknown:", e); hz["flood_n_events"] = np.nan; d = pd.DataFrame()

    # ---------------- tsunami runups
    ts = ncei_tsunami()
    ts = ts.rename(columns={"latitude": "lat", "longitude": "lon", "runupHt": "runup_m"})
    ts = ts.dropna(subset=["lat", "lon"])
    ts["deaths"] = pd.to_numeric(ts.get("deaths"), errors="coerce")
    ts["name"] = ts.get("locationName", "").astype(str).str.title() + " (" + ts.year.astype(str) + ")"
    ts["kind"] = "tsunami runup"; ts["id"] = ts["id"].astype(str)
    ts = H.points_to_hex_df(ts, only_grid=False)
    ts["in_scope"] = ts.hex_id.isin(set(grid.query("in_scope").hex_id))
    ts[["id", "name", "kind", "lon", "lat", "hex_id", "in_scope", "year", "runup_m", "deaths"]].to_parquet(OUT / "points_tsunami.parquet", index=False)
    tx, ty = H.lonlat_to_xy(ts.lon.values, ts.lat.values)
    tt = cKDTree(np.c_[tx, ty]); rv = ts.runup_m.fillna(0).values
    hz["tsunami_max_runup_m"] = [rv[v].max() if len(v) else np.nan for v in tt.query_ball_point(np.c_[gx, gy], 40_000)]
    print("tsunami runups", len(ts))

    # ---------------- composite score
    eq = 0.5 * np.minimum(1, hz.eq_n_m5 / 20) + 0.5 * np.clip((hz.eq_max_mag_100km.fillna(5) - 5) / 3, 0, 1)
    cy = np.minimum(1, hz.cyclone_n_tracks_100km / 30) * np.clip((hz.cyclone_max_wind_kt.fillna(0) - 34) / 86, 0.3, 1)
    cy = np.where(hz.cyclone_n_tracks_100km > 0, cy, 0)
    fl = np.minimum(1, hz.flood_n_events.fillna(0) / 15)
    tsn = np.minimum(1, hz.tsunami_max_runup_m.fillna(0) / 10)
    hz["hazard_score"] = np.round(100 * (1 - (1 - eq) * (1 - cy) * (1 - fl) * (1 - tsn)), 1)
    hz.index.name = "hex_id"
    hz.reset_index().to_parquet(OUT / "hex_hazards.parquet", index=False)

    # ---------------- notable disasters (deaths >= 1000)
    notable = []
    eqn = ncei_quakes()
    if len(eqn):
        eqn["deaths"] = pd.to_numeric(eqn.get("deathsTotal", eqn.get("deaths")), errors="coerce")
        eqn = eqn[eqn.country.isin(SCOPE_NAMES) & (eqn.deaths >= 1000)]
        for _, r in eqn.iterrows():
            notable.append({"name": f"{str(r.locationName).title()} earthquake (M{r.get('eqMagnitude', '?')})", "type": "earthquake",
                            "year": int(r.year), "date": f"{int(r.year)}-{int(r.month or 1):02d}-{int(r.day or 1):02d}" if pd.notna(r.get("month")) else str(int(r.year)),
                            "lon": r.longitude, "lat": r.latitude, "deaths": int(r.deaths), "source": "ncei_hazards",
                            "description": f"Magnitude {r.get('eqMagnitude', '?')}; {int(r.deaths):,} deaths (NOAA NCEI)."})
    tsd = ts.groupby("year").deaths.sum()
    if 2004 in tsd.index:
        notable.append({"name": "Indian Ocean tsunami", "type": "tsunami", "year": 2004, "date": "2004-12-26", "lon": 80.0, "lat": 9.5,
                        "deaths": int(tsd[2004]), "source": "ncei_hazards", "description": f"Run-ups on the coasts of Sri Lanka, India and the Maldives; {int(tsd[2004]):,} deaths at run-up locations in the region (NOAA NCEI)."})
    if len(d) and "dead" in d.columns:
        dd = d[d.in_scope & (d.dead >= 1000)]
        for _, r in dd.iterrows():
            notable.append({"name": f"{r.get('maincause', 'Flood')} — {r.get('country', '')}".strip(" —"), "type": "flood", "year": int(str(r.began)[:4]),
                            "date": str(r.began), "lon": r.lon, "lat": r.lat, "deaths": int(r.dead),
                            "displaced": None if pd.isna(r.get("displaced")) else int(r.displaced), "source": "dfo",
                            "description": f"{int(r.dead):,} dead" + (f", {int(r.displaced):,} displaced" if pd.notna(r.get("displaced")) else "") + " (Dartmouth Flood Observatory)."})
    for n in notable:
        n["hex_id"] = H.lonlat_to_hex([n["lon"]], [n["lat"]])[0]
    notable.sort(key=lambda n: -n["deaths"])
    (OUT / "disasters_notable.json").write_text(json.dumps(notable, indent=1, default=float))
    print("notable", len(notable), [(n["year"], n["name"][:40], n["deaths"]) for n in notable[:8]])

    cols = {"hex_hazards.parquet": {
        "eq_n_m5": {"label": "M5+ earthquakes within 50 km (1900–2026)", "unit": "count", "sources": ["usgs_comcat"]},
        "eq_max_mag_100km": {"label": "Largest earthquake within 100 km", "unit": "magnitude", "sources": ["usgs_comcat"]},
        "cyclone_n_tracks_100km": {"label": "Cyclone tracks (≥34 kt) within 100 km since 1970", "unit": "count", "sources": ["ibtracs"]},
        "cyclone_max_wind_kt": {"label": "Strongest cyclone wind within 100 km", "unit": "kt", "sources": ["ibtracs"]},
        "flood_n_events": {"label": "Large flood events covering the hex (1985–2019)", "unit": "count", "sources": ["dfo"]},
        "tsunami_max_runup_m": {"label": "Highest tsunami run-up within 40 km", "unit": "m", "sources": ["ncei_hazards"]},
        "hazard_score": {"label": "Disaster risk score", "unit": "0–100", "sources": ["usgs_comcat", "ibtracs", "dfo", "ncei_hazards"],
                         "desc": "100×(1−Π(1−cᵢ)) of four components in 0–1: earthquakes ½·min(1,n/20)+½·clip((Mmax−5)/3); cyclones min(1,tracks/30)×wind factor; floods min(1,events/15); tsunami min(1,run-up/10 m)."}}}
    (OUT / "columns.json").write_text(json.dumps(cols, indent=1))
    src = [
        {"id": "usgs_comcat", "name": "USGS ANSS Comprehensive Earthquake Catalog (ComCat), M≥5.0 1900–2026", "publisher": "U.S. Geological Survey", "url": "https://earthquake.usgs.gov/fdsnws/event/1/", "license": "Public domain", "year": 2026, "used_for": "Earthquake points, quake counts per hex"},
        {"id": "ncei_hazards", "name": "NCEI/WDS Global Significant Earthquake Database & Tsunami Runup Database", "publisher": "NOAA National Centers for Environmental Information", "url": "https://www.ngdc.noaa.gov/hazel/", "license": "Public domain", "year": 2026, "used_for": "Earthquake deaths, tsunami run-ups (2004 Indian Ocean tsunami)"},
        {"id": "ibtracs", "name": "International Best Track Archive for Climate Stewardship (IBTrACS) v04r01, North Indian basin", "publisher": "NOAA NCEI", "url": "https://www.ncei.noaa.gov/products/international-best-track-archive", "license": "Public domain", "year": 2026, "used_for": "Cyclone tracks since 1970, cyclone exposure per hex"},
        {"id": "dfo", "name": "Global Active Archive of Large Flood Events 1985–2019 (via HDX)", "publisher": "Dartmouth Flood Observatory, University of Colorado", "url": "https://data.humdata.org/dataset/global-active-archive-of-large-flood-events-dfo", "license": "Free for non-commercial use with attribution", "year": 2019, "used_for": "Flood events, deaths and displacement"},
    ]
    (H.ROOT / "pipeline" / "sources" / "hazards.json").write_text(json.dumps(src, indent=1))
    print(hz.describe().T[["mean", "max"]])


if __name__ == "__main__":
    main()
