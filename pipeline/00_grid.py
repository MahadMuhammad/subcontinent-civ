"""Build the canonical hex grid (data/interim/grid/grid.parquet) + disputes table.

Sources: Natural Earth 10m admin-0 (default = de facto control), NE disputed areas,
NE 'point of view' admin-0 layers (IND, PAK, CHN, NPL, BGD worldviews), NE lakes.
"""
import json
import math
import sys
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
from shapely.geometry import box
from shapely.strtree import STRtree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import hexgrid as H  # noqa: E402

NE = H.RAW / "naturalearth"
OUT = H.INTERIM / "grid"
OUT.mkdir(parents=True, exist_ok=True)
NEIGHBOURS = ["AFG", "IRN", "CHN", "MMR", "TJK", "TKM", "UZB", "KGZ", "KAZ", "THA", "LAO", "OMN", "ARE"]
CONTEXT_RINGS = 28
WATER_RINGS = 10
LAND_MIN = 0.20


def ne(name):
    return gpd.read_file(NE / name).to_crs(H.CRS_PROJ4)


def main():
    countries = ne("ne_10m_admin_0_countries")
    countries = countries[countries.ADM0_A3.isin(H.SCOPE_ISO3 + NEIGHBOURS)][["ADM0_A3", "geometry"]]
    disputed = ne("ne_10m_admin_0_disputed_areas")
    disputed = disputed.cx[3.0e6 * -1:3.0e6, -3.0e6:3.0e6]
    # keep disputes that involve a scope country
    def involves(note):
        return any(k in (note or "") for k in ["India", "Pakistan", "Nepal", "Bhutan", "Bangladesh", "Sri Lanka", "Maldives"])
    disputed = disputed[disputed.NOTE_BRK.apply(involves)].copy()
    disputed["dispute_id"] = disputed["BRK_A3"]
    lakes = ne("ne_10m_lakes")
    # Areas Natural Earth leaves out of every admin-0 polygon (Siachen Glacier, "Indeterminate") are still land:
    # add them as their own pseudo-country so the hexes are land, in scope and hatched, never assigned to a neighbour.
    indet = disputed[disputed.TYPE.str.contains("Indeterminate", na=False)][["geometry"]].copy()
    indet["ADM0_A3"] = "DSP"
    countries = pd.concat([countries, indet], ignore_index=True)

    # candidate hexes covering bbox
    minx, miny, maxx, maxy = gpd.GeoSeries([box(*H.BBOX)], crs="EPSG:4326").to_crs(H.CRS_PROJ4).total_bounds
    rmin = int(math.floor(miny / (H.HEX_D * H.SQ3 / 2))) - 1
    rmax = int(math.ceil(maxy / (H.HEX_D * H.SQ3 / 2))) + 1
    qs, rs = [], []
    for r in range(rmin, rmax + 1):
        q0 = int(math.floor(minx / H.HEX_D - r / 2)) - 1
        q1 = int(math.ceil(maxx / H.HEX_D - r / 2)) + 1
        qs.extend(range(q0, q1 + 1)); rs.extend([r] * (q1 - q0 + 1))
    qs = np.array(qs); rs = np.array(rs)
    print("candidate hexes", len(qs))

    # overlap of every candidate hex with every country
    cparts = countries.explode(index_parts=False).reset_index(drop=True)
    tree = STRtree(cparts.geometry.values)
    hex_area = (math.sqrt(3) / 2) * H.HEX_D ** 2
    cx, cy = H.hex_center_xy(qs, rs)
    # quick prefilter: any country part within 1 hex of centre
    from shapely import points
    pts = points(cx, cy)
    near = tree.query(pts, predicate="dwithin", distance=H.HEX_D)
    cand = np.unique(near[0])
    print("near-land candidates", len(cand))
    overlap = {}  # (i, iso) -> area
    for i in cand:
        poly = H.hex_polygon_xy(qs[i], rs[i])
        for j in tree.query(poly, predicate="intersects"):
            a = poly.intersection(cparts.geometry.values[j]).area
            if a > 0:
                k = (i, cparts.ADM0_A3.values[j])
                overlap[k] = overlap.get(k, 0) + a
    ov = pd.Series(overlap).rename("a").reset_index()
    ov.columns = ["i", "iso", "a"]
    land = ov.groupby("i").a.sum() / hex_area
    best = ov.sort_values("a").groupby("i").tail(1).set_index("i").iso

    # small islands: make sure every small land part of a scope country gets a hex
    forced = {}
    scope_parts = cparts[cparts.ADM0_A3.isin(H.SCOPE_ISO3)]
    for iso, geom in zip(scope_parts.ADM0_A3, scope_parts.geometry):
        if geom.area < 3 * hex_area:
            p = geom.representative_point()
            q, r = H.xy_to_qr(p.x, p.y)
            forced[(int(q), int(r))] = iso
    print("forced island hexes", len(forced))

    df = pd.DataFrame({"q": qs, "r": rs})
    df["land_frac"] = 0.0
    df.loc[land.index, "land_frac"] = land.clip(upper=1.0).values
    df["admin"] = None
    df.loc[best.index, "admin"] = best.values
    key = list(zip(df.q, df.r))
    df["forced_island"] = [k in forced for k in key]
    for idx in np.nonzero(df.forced_island.values)[0]:
        df.iat[idx, df.columns.get_loc("admin")] = forced[key[idx]]
    df["is_land"] = (df.land_frac >= LAND_MIN) | df.forced_island

    # disputes: assign hex to dispute polygon with largest overlap (>= 35% of hex land)
    df["dispute_id"] = None
    dtree = STRtree(disputed.geometry.values)
    land_idx = np.nonzero(df.is_land.values)[0]
    for i in land_idx:
        poly = H.hex_polygon_xy(df.q.values[i], df.r.values[i])
        bestd, besta = None, 0
        for j in dtree.query(poly, predicate="intersects"):
            a = poly.intersection(disputed.geometry.values[j]).area
            if a > besta:
                bestd, besta = disputed.dispute_id.values[j], a
        if bestd is not None and besta >= 0.35 * df.land_frac.values[i] * hex_area:
            df.iat[i, df.columns.get_loc("dispute_id")] = bestd

    # every dispute gets at least its best-overlapping land hex (small areas like Kalapani)
    for did, geom in zip(disputed.dispute_id.values, disputed.geometry.values):
        if (df.dispute_id == did).any():
            continue
        best_i, best_a = None, 0
        for i in land_idx:
            pass
        cands = [i for i in land_idx if df.dispute_id.values[i] is None]
        pts_q, pts_r = df.q.values, df.r.values
        minx_, miny_, maxx_, maxy_ = geom.bounds
        for i in cands:
            hx_, hy_ = H.hex_center_xy(pts_q[i], pts_r[i])
            if not (minx_ - H.HEX_D <= hx_ <= maxx_ + H.HEX_D and miny_ - H.HEX_D <= hy_ <= maxy_ + H.HEX_D):
                continue
            a = H.hex_polygon_xy(pts_q[i], pts_r[i]).intersection(geom).area
            if a > best_a:
                best_i, best_a = i, a
        if best_i is not None:
            df.iat[best_i, df.columns.get_loc("dispute_id")] = did
    # hexes of indeterminate areas: admin 'DSP' (disputed, no administrator in NE)
    in_scope = df.is_land & (df.admin.isin(H.SCOPE_ISO3 + ["DSP"]) | df.dispute_id.notna())
    df["in_scope"] = in_scope

    # ring distance from in-scope land (BFS over axial neighbours)
    pos = {k: i for i, k in enumerate(key)}
    dist = np.full(len(df), 99, dtype=int)
    frontier = list(np.nonzero(in_scope.values)[0])
    for i in frontier:
        dist[i] = 0
    d = 0
    while frontier and d < max(CONTEXT_RINGS, WATER_RINGS):
        d += 1
        nxt = []
        for i in frontier:
            for nb in H.neighbors(df.q.values[i], df.r.values[i]):
                j = pos.get(nb)
                if j is not None and dist[j] > d:
                    dist[j] = d; nxt.append(j)
        frontier = nxt
    df["ring"] = dist
    keep = in_scope | (df.is_land & (dist <= CONTEXT_RINGS)) | (~df.is_land & (dist <= WATER_RINGS))
    df = df[keep].copy()
    df["is_water"] = ~df.is_land
    df.loc[df.is_water, "admin"] = None

    # lakes (hexes mostly covered by a NE lake become lake water)
    df["is_lake"] = False
    ltree = STRtree(lakes.geometry.values)
    for i in np.nonzero(df.is_land.values)[0]:
        poly = H.hex_polygon_xy(df.q.values[i], df.r.values[i])
        a = sum(poly.intersection(lakes.geometry.values[j]).area for j in ltree.query(poly, predicate="intersects"))
        if a > 0.5 * hex_area:
            df.iat[i, df.columns.get_loc("is_lake")] = True

    # worldviews: which country each land hex belongs to under each POV layer
    for pov, fname in [("ind", "ne_10m_admin_0_countries_ind"), ("pak", "ne_10m_admin_0_countries_pak"),
                       ("chn", "ne_10m_admin_0_countries_chn"), ("npl", "ne_10m_admin_0_countries_nep"),
                       ("bgd", "ne_10m_admin_0_countries_bdg")]:
        pv = ne(fname)
        pv = pv[pv.ADM0_A3.isin(H.SCOPE_ISO3 + NEIGHBOURS)][["ADM0_A3", "geometry"]]
        cx_, cy_ = H.hex_center_xy(df.q.values, df.r.values)
        pts = gpd.GeoDataFrame(geometry=gpd.points_from_xy(cx_, cy_), crs=H.CRS_PROJ4)
        j = gpd.sjoin(pts, pv, how="left", predicate="within")
        j = j[~j.index.duplicated()]
        col = j.ADM0_A3.values
        # fall back to de facto admin when the centre misses the polygon (coast slivers)
        col = np.where(pd.isna(col), df.admin.values, col)
        df[f"pov_{pov}"] = np.where(df.is_land, col, None)

    x, y = H.hex_center_xy(df.q.values, df.r.values)
    lon, lat = H.xy_to_lonlat(x, y)
    df["x"], df["y"], df["lon"], df["lat"] = x, y, lon, lat
    df["hex_id"] = H.qr_to_id(df.q.values, df.r.values)
    cols = ["hex_id", "q", "r", "x", "y", "lon", "lat", "land_frac", "is_land", "is_water", "is_lake",
            "in_scope", "admin", "dispute_id", "ring", "forced_island",
            "pov_ind", "pov_pak", "pov_chn", "pov_npl", "pov_bgd"]
    df = df[cols].reset_index(drop=True)
    df.to_parquet(OUT / "grid.parquet", index=False)

    # disputes table
    dd = disputed.copy()
    dd["area_km2"] = (dd.geometry.area / 1e6).round()
    note = dd.NOTE_BRK.fillna("")
    recs = []
    for _, row in dd.iterrows():
        n = row.NOTE_BRK or ""
        adm = None
        if n.startswith("Admin. by "):
            adm = n.split(";")[0].replace("Admin. by ", "").strip()
        claims = [c.strip() for part in n.split(";") if "Claimed by" in part
                  for c in part.split("Claimed by")[1].replace(" and ", ",").split(",") if c.strip()]
        nm = {"Near Om Parvat": "Kalapani–Lipulekh (near Om Parvat)", "Shaksam Valley": "Shaksgam Valley"}.get(row.BRK_NAME, row.BRK_NAME)
        recs.append({"dispute_id": row.dispute_id, "name": nm, "administered_by": adm,
                     "claimed_by": claims, "note": n, "area_km2": float(row.area_km2),
                     "n_hexes": int((df.dispute_id == row.dispute_id).sum())})
    (OUT / "disputes.json").write_text(json.dumps(recs, indent=1))

    s = df[df.in_scope]
    print("in-scope land hexes:", len(s))
    print(s.groupby("admin").size())
    print("disputed hexes:", s.dispute_id.notna().sum())
    print("context land:", (df.is_land & ~df.in_scope).sum(), " water:", df.is_water.sum(), " lakes:", df.is_lake.sum())


if __name__ == "__main__":
    main()
