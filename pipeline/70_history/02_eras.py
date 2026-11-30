"""Assign every grid hex the polity ruling it at each snapshot year.

Outputs (data/interim/history/):
  hex_eras.parquet          hex_id + y_<year> (polity_id or null)
  hex_eras_source.parquet   hex_id + s_<year> provenance code (see SRC below)
  eras_coverage.json        per-snapshot coverage stats (used in NOTES.md)
  _polity_names.parquet     every (polity_id, source name, wikidata, wikipedia, years) seen (for 03)

Method (in order, later steps only touch hexes still empty unless marked OVERRIDE):
 1. Cliopatria (Seshat, CC BY 4.0): rows with Type == POLITY, FromYear <= year <= ToYear.
    Aggregate "(Parent)" rows are used only where no component row covers the hex.  The hex
    centre must lie inside the polygon; where polygons overlap (colonial enclaves such as
    Danish Serampore inside Nawabi Bengal) the SMALLEST polygon wins (the more specific one).
 2. Coastal snap: land hexes whose centre falls just offshore take the nearest Cliopatria
    polygon within 12 km.
 3. ADMIN_RULES: re-label Cliopatria polygons by modern country where Cliopatria lumps
    separately-governed territories (Ceylon under the VOC / the Crown).
 4. OVERRIDE Kingdom of Kandy (historical-basemaps polygon) inside Sri Lanka 1600-1800.
 5. OVERRIDE Bangladesh in 1972 (independent 16 Dec 1971; Cliopatria starts it in 1973).
 6. Manual fills: Ahom kingdom (Assam districts), Maldives (all MDV hexes).
 7. historical-basemaps fill (allow-listed names, polity absent from the Cliopatria snapshot,
    inside its historical date window).
"""
import json
import sys
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
import shapely
from shapely.strtree import STRtree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
import hist_config as C  # noqa: E402

OUT = H.INTERIM / "history"
OUT.mkdir(parents=True, exist_ok=True)
CLIO = H.RAW / "cliopatria" / "cliopatria.geojson"
HBM = H.RAW / "historical_basemaps"

SRC = {"clio": "Cliopatria polygon contains hex centre",
       "clio_parent": "Cliopatria aggregate (parent) polygon",
       "clio_snap": "nearest Cliopatria polygon within 12 km (coastal hex)",
       "rule": "Cliopatria polygon re-labelled by modern-country rule",
       "kandy": "Kingdom of Kandy override (historical-basemaps polygon)",
       "bgd1972": "Bangladesh 1972 override (modern BGD hexes)",
       "ahom": "Ahom kingdom manual extent (Assam districts)",
       "maldives": "Maldives manual (all MDV hexes)",
       "hbm": "historical-basemaps fill"}


def slug(s):
    import re
    import unicodedata
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-zA-Z0-9]+", "_", s).strip("_").lower()
    return s


def pid_for(name):
    return C.CLIO_MAP.get(name) or slug(name.strip("()"))


def load_clio():
    g = gpd.read_file(CLIO, bbox=H.BBOX)
    g = g[g.Type == "POLITY"].copy()
    g = g.to_crs(H.CRS_PROJ4)
    g["geometry"] = g.geometry.make_valid()
    g["parent"] = g.Name.str.startswith("(")
    g["polity_id"] = g.Name.map(pid_for)
    return g.reset_index(drop=True)


def load_basemap(year):
    idx = {d["year"]: d["filename"] for d in json.loads((HBM / "index.json").read_text())["years"]}
    b = gpd.read_file(HBM / idx[year], bbox=H.BBOX)
    b = b[b.NAME.notna()].to_crs(H.CRS_PROJ4)
    b["geometry"] = b.geometry.make_valid()
    return b.reset_index(drop=True)


def main():
    grid = H.load_grid()
    n = len(grid)
    pts = shapely.points(grid.x.values, grid.y.values)
    admin = grid.admin.fillna("").values
    land = (grid.land_frac.values > 0)
    hid = grid.hex_id.values
    g = load_clio()
    print("cliopatria rows in bbox:", len(g))

    # Ahom district -> hexes (dominant district per hex)
    w = pd.read_parquet(H.INTERIM / "districts" / "india" / "hex_district_weights.parquet")
    d = pd.read_parquet(H.INTERIM / "districts" / "india" / "districts.parquet")[["district_id", "name", "admin1"]]
    w = w.merge(d, on="district_id")
    w = w.sort_values("frac_of_hex").groupby("hex_id").last()
    assam = w[w.admin1 == "Assam"]
    hex_pos = pd.Series(np.arange(n), index=hid)

    eras = {"hex_id": hid}
    srcs = {"hex_id": hid}
    names_seen = []
    coverage = []
    bm_cache = {}
    for y in C.SNAPSHOTS:
        pid = np.full(n, None, dtype=object)
        src = np.full(n, None, dtype=object)
        clio_name = np.full(n, None, dtype=object)
        s = g[(g.FromYear <= y) & (g.ToYear >= y)].reset_index(drop=True)
        names_seen.append(s.drop(columns="geometry").assign(snapshot=y))
        # 1. leaves then parents
        for is_parent, code in [(False, "clio"), (True, "clio_parent")]:
            ss = s[s.parent == is_parent].reset_index(drop=True)
            if not len(ss):
                continue
            pi, gi = STRtree(ss.geometry.values).query(pts, predicate="within")
            df = pd.DataFrame({"p": pi, "area": ss.Area.values[gi], "pid": ss.polity_id.values[gi],
                               "name": ss.Name.values[gi]})
            best = df.sort_values("area").groupby("p").first()
            m = np.array([pid[p] is None for p in best.index], dtype=bool)
            idx = best.index.values[m]
            pid[idx] = best.pid.values[m]
            src[idx] = code
            if not is_parent:
                clio_name[best.index.values] = best.name.values
        # 2. coastal snap
        leaves = s[~s.parent].reset_index(drop=True)
        miss = np.where((pid == None) & land)[0]  # noqa: E711
        if len(miss) and len(leaves):
            tree = STRtree(leaves.geometry.values)
            qi, gi = tree.query_nearest(pts[miss], max_distance=12_000, all_matches=False)
            pid[miss[qi]] = leaves.polity_id.values[gi]
            src[miss[qi]] = "clio_snap"
            clio_name[miss[qi]] = leaves.Name.values[gi]
        clio_ids = set(pid[pid != None])  # noqa: E711
        # 2b. Cliopatria's 'Gorkha Kingdom' covers most of present-day Nepal from 1588; before
        #     unification (1768) only the area near Gorkha town is the Gorkha kingdom proper.
        if y < 1768:
            gx, gy = H.lonlat_to_xy(*C.GORKHA_TOWN)
            far = np.hypot(grid.x.values - gx, grid.y.values - gy) > C.GORKHA_RADIUS_M
            m = (pid == "gorkha") & far
            pid[m] = "nepal_principalities"
            src[m] = "rule"
        # 3. admin rules
        for nm, iso, y0, y1, new in C.ADMIN_RULES:
            if y0 <= y <= y1:
                m = (clio_name == nm) & (admin == iso)
                pid[m] = new
                src[m] = "rule"
        # 4. Kandy override (inside Sri Lanka)
        if y in C.KANDY_BASEMAP:
            by = C.KANDY_BASEMAP[y]
            b = bm_cache.setdefault(by, load_basemap(by))
            kb = b[b.NAME == "Kandy"]
            if len(kb):
                inside = shapely.contains_xy(kb.geometry.union_all(), grid.x.values, grid.y.values)
                m = inside & (admin == "LKA")
                pid[m] = "kandy"
                src[m] = "kandy"
        # 5. Bangladesh 1972
        if 1971 < y < 1973:
            m = (admin == "BGD") & ((pid == "pakistan") | (src == "clio_snap"))
            pid[m] = "bangladesh"
            src[m] = "bgd1972"
        # 6. manual fills
        if y in C.AHOM_BY_YEAR:
            hx = assam[assam.name.isin(C.AHOM_BY_YEAR[y])].index
            ii = hex_pos.reindex(hx).dropna().astype(int).values
            ii = ii[pid[ii] == None]  # noqa: E711
            pid[ii] = "ahom"
            src[ii] = "ahom"
        for y0, y1, mid in C.MALDIVES:
            if y0 <= y < y1:
                m = (admin == "MDV") & (pid == None)  # noqa: E711
                pid[m] = mid
                src[m] = "maldives"
        # 7. basemap fill
        if y in C.BASEMAP_FOR:
            by = C.BASEMAP_FOR[y]
            b = bm_cache.setdefault(by, load_basemap(by))
            b = b[b.NAME.isin(C.BASEMAP_FILL)].copy()
            b["pid"] = b.NAME.map(C.BASEMAP_FILL)
            ok = []
            for p in b.pid:
                w0, w1 = C.POLITY_WINDOWS.get(p, (-9999, 9999))
                ok.append((w0 <= y <= w1) and p not in clio_ids)
            b = b[np.array(ok, dtype=bool)].reset_index(drop=True)
            miss = np.where((pid == None) & land)[0]  # noqa: E711
            if len(b) and len(miss):
                qi, gi = STRtree(b.geometry.values).query(pts[miss], predicate="within")
                dd = pd.DataFrame({"q": qi, "pid": b.pid.values[gi]}).groupby("q").first()
                pid[miss[dd.index.values]] = dd.pid.values
                src[miss[dd.index.values]] = "hbm"
        eras[f"y_{y}"] = pid
        srcs[f"s_{y}"] = src
        sc = grid.in_scope.values
        vc = pd.Series(pid[sc]).value_counts()
        coverage.append({"year": y, "in_scope_assigned": int((pid[sc] != None).sum()),  # noqa: E711
                         "in_scope_total": int(sc.sum()),
                         "all_land_assigned": int(((pid != None) & land).sum()),  # noqa: E711
                         "all_land_total": int(land.sum()),
                         "n_polities_in_scope": int(len(vc)),
                         "top": {k: int(v) for k, v in vc.head(8).items()},
                         "by_source_in_scope": {k: int(v) for k, v in pd.Series(src[sc]).value_counts().items()}})
        print(y, coverage[-1]["in_scope_assigned"], "/", coverage[-1]["in_scope_total"], dict(vc.head(6)))

    eras = pd.DataFrame(eras)
    srcs = pd.DataFrame(srcs)
    eras.to_parquet(OUT / "hex_eras.parquet", index=False)
    srcs.to_parquet(OUT / "hex_eras_source.parquet", index=False)
    (OUT / "eras_coverage.json").write_text(json.dumps({"snapshots": C.SNAPSHOTS, "source_codes": SRC,
                                                         "coverage": coverage}, indent=1))
    ns = pd.concat(names_seen)
    used = set(pd.unique(eras.drop(columns="hex_id").values.ravel()))
    ns = ns[ns.polity_id.isin(used)]
    agg = ns.groupby(["polity_id", "Name"]).agg(
        clio_from=("FromYear", "min"), clio_to=("ToYear", "max"), wikidata=("Wikidata", "first"),
        wikipedia=("Wikipedia", "first"), seshat=("SeshatID", "first")).reset_index()
    agg.to_parquet(OUT / "_polity_names.parquet", index=False)
    # full year range per Cliopatria name (not just snapshot rows)
    full = g.groupby("Name").agg(clio_from_all=("FromYear", "min"), clio_to_all=("ToYear", "max")).reset_index()
    agg.merge(full, on="Name", how="left").to_parquet(OUT / "_polity_names.parquet", index=False)
    print("polity ids used:", len(used - {None}))


if __name__ == "__main__":
    main()
