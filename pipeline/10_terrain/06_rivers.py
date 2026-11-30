"""Rivers per hex + major-river polylines from HydroRIVERS v1.0 (Asia), named by seeds.

Per hex (all HydroRIVERS reaches with long-term mean discharge >= 1 m3/s, sampled every ~1 km):
  river_dis_max_cms   max DIS_AV_CMS of reaches crossing the hex
  river_ord_max       max Strahler order (ORD_STRA) in hex
  river_ord_clas_min  min ORD_CLAS (1 = main stem reaching the sea) in hex
  has_major_river     river_dis_max_cms >= MAJOR_DIS
  river_name          name of the highest-discharge *named* reach in the hex (else NaN)

Naming: HydroRIVERS has no names.  For each river in SPECS we snap seed points (lon/lat on
the river) to the highest-discharge reach within RADIUS km, walk UPSTREAM along the
predecessor with the largest upstream area (main stem to source; only from the first,
most upstream seed) and DOWNSTREAM via
NEXT_DOWN until the river joins a reach already claimed by an earlier (larger) river or
reaches the sea.  Country-dependent names (Padma, Jamuna, Yarlung Tsangpo, Karnali...) are
applied using the grid's `admin` of the hex each reach falls in.
Natural Earth ne_10m_rivers_lake_centerlines names are used to cross-check (NE_CHECK).

Lines: data/interim/terrain/lines_rivers.geojson = reaches with DIS_AV_CMS >= LINE_DIS plus
all named main stems, dissolved per (name or MAIN_RIV), simplified (~1 km).
"""
import json
from collections import defaultdict

import geopandas as gpd
import numpy as np
import pandas as pd
import pyogrio
import shapely
from shapely.geometry import Point, mapping
from shapely.ops import linemerge

from _common import H, OUT, PARTS, RAW

URL = "https://data.hydrosheds.org/file/HydroRIVERS/HydroRIVERS_v10_as_shp.zip"
SHP = RAW / "hydrosheds" / "HydroRIVERS_v10_as_shp" / "HydroRIVERS_v10_as.shp"
MIN_DIS = 1.0
MAJOR_DIS = 150.0
LINE_DIS = 150.0
RADIUS_KM = 12.0

# name, seeds [(lon, lat)], walk upstream?, {admin ISO3: alternative name}, override_down
SPECS = [
    ("Indus", [(80.08, 32.50), (71.0, 31.8), (68.37, 25.4)], True, {"CHN": "Indus (Sengge Zangbo)"}, False),
    ("Ganges", [(78.32, 30.10), (83.02, 25.30), (87.0, 25.27)], True, {"BGD": "Padma"}, False),
    ("Brahmaputra", [(88.88, 29.28), (95.33, 28.07), (91.74, 26.19)], True, {"CHN": "Yarlung Tsangpo", "BGD": "Jamuna"}, False),
    ("Meghna", [(90.99, 24.05)], False, {}, True),
    ("Godavari", [(77.30, 19.15), (80.89, 17.67)], True, {}, False),
    ("Krishna", [(74.57, 16.85), (80.62, 16.50)], True, {}, False),
    ("Narmada", [(77.72, 22.76), (73.00, 21.70)], True, {}, False),
    ("Tapti", [(76.23, 21.30), (72.85, 21.20)], True, {}, False),
    ("Mahanadi", [(83.91, 20.84)], True, {}, False),
    ("Kaveri", [(77.78, 12.12), (78.69, 10.86)], True, {}, False),
    ("Mahaweli", [(80.63, 7.27), (81.20, 7.90)], True, {}, False),
    ("Penner", [(79.97, 14.45)], True, {}, False),
    ("Sabarmati", [(72.58, 23.03)], True, {}, False),
    ("Mahi", [(73.15, 22.42)], True, {}, False),
    ("Barak", [(92.80, 24.83)], True, {"BGD": "Surma"}, False),
    ("Chenab", [(74.73, 32.90), (72.98, 31.72)], True, {}, False),
    ("Sutlej", [(77.63, 31.45), (76.52, 30.97), (71.70, 29.40)], True, {"CHN": "Sutlej (Langqen Zangbo)"}, False),
    ("Jhelum", [(74.80, 34.07), (73.73, 32.93)], True, {}, False),
    ("Ravi", [(74.28, 31.62)], True, {}, False),
    ("Beas", [(76.93, 31.71)], True, {}, False),
    ("Kabul", [(70.45, 34.42), (71.90, 34.00)], True, {}, False),
    ("Yamuna", [(77.59, 30.44), (77.25, 28.60), (79.02, 26.77)], True, {}, False),
    ("Ghaghara", [(81.27, 28.64), (82.20, 26.80)], True, {"NPL": "Karnali", "CHN": "Karnali"}, False),
    ("Gandaki", [(84.42, 27.68)], True, {"IND": "Gandak"}, False),
    ("Kosi", [(87.16, 26.87), (86.70, 25.90)], True, {"CHN": "Arun"}, False),
    ("Teesta", [(88.47, 26.90), (89.30, 25.90)], True, {}, False),
    ("Chambal", [(75.83, 25.18)], True, {}, False),
    ("Son", [(84.18, 24.91)], True, {}, False),
    ("Gomti", [(80.95, 26.85)], True, {}, False),
    ("Damodar", [(87.30, 23.50)], True, {}, False),
    ("Tungabhadra", [(76.47, 15.34)], True, {}, False),
    ("Bhima", [(75.33, 17.67)], True, {}, False),
    ("Wainganga", [(79.65, 21.17)], True, {}, False),
    ("Puna Tsang Chhu", [(89.86, 27.58)], True, {"IND": "Sankosh"}, False),
    ("Manas", [(90.95, 26.75)], True, {}, False),
]


def load():
    H.fetch(URL, RAW / "hydrosheds" / "HydroRIVERS_v10_as_shp.zip", min_bytes=50_000_000)
    if not SHP.exists():
        import zipfile
        zipfile.ZipFile(RAW / "hydrosheds" / "HydroRIVERS_v10_as_shp.zip").extractall(RAW / "hydrosheds")
    r = pyogrio.read_dataframe(SHP, bbox=(57.5, -2.5, 100.5, 38.5), where=f"DIS_AV_CMS >= {MIN_DIS}")
    return r.reset_index(drop=True)


def main():
    rv = load()
    print("reaches", len(rv))
    grid = H.load_grid().set_index("hex_id")
    # ---- per-hex sampling (~1 km)
    seg = shapely.segmentize(rv.geometry.values, 0.01)
    xy, idx = shapely.get_coordinates(seg, return_index=True)
    hid = H.lonlat_to_hex(xy[:, 0], xy[:, 1])
    s = pd.DataFrame({"hex_id": hid, "i": idx}).dropna().drop_duplicates()
    s["dis"] = rv.DIS_AV_CMS.values[s.i]; s["ord"] = rv.ORD_STRA.values[s.i]; s["cls"] = rv.ORD_CLAS.values[s.i]
    # reach -> admin of its midpoint hex (for country-specific names)
    mid = shapely.line_interpolate_point(rv.geometry.values, 0.5, normalized=True)
    mh = H.lonlat_to_hex(shapely.get_x(mid), shapely.get_y(mid))
    adm = pd.Series(mh).map(grid["admin"]).values

    # ---- topology
    ids = rv.HYRIV_ID.values
    pos = {h: k for k, h in enumerate(ids)}
    down = np.array([pos.get(n, -1) for n in rv.NEXT_DOWN.values])
    ups = defaultdict(list)
    for k, dn in enumerate(down):
        if dn >= 0:
            ups[dn].append(k)
    upl = rv.UPLAND_SKM.values; dis = rv.DIS_AV_CMS.values
    sidx = shapely.STRtree(rv.geometry.values)

    owner = np.full(len(rv), -1)
    name_of = []
    report = []
    for si, (name, seeds, up, alt, override) in enumerate(SPECS):
        name_of.append(name)
        nreach = 0
        for seed_no, (lon, lat) in enumerate(seeds):
            buf = Point(lon, lat).buffer(RADIUS_KM / 111.0)
            cand = sidx.query(buf, predicate="intersects")
            if len(cand) == 0:
                print("  !! no reach near seed", name, lon, lat); continue
            k0 = cand[np.argmax(dis[cand])]
            if owner[k0] not in (-1, si):
                print(f"  !! seed of {name} snapped to reach owned by {name_of[owner[k0]]}", lon, lat)
                continue
            # downstream
            k = k0
            while k >= 0:
                if owner[k] not in (-1, si):
                    if override:
                        owner[k] = si; nreach += 1; k = down[k]; continue
                    break
                if owner[k] == -1:
                    owner[k] = si; nreach += 1
                k = down[k]
            # upstream along largest upstream area
            if up and seed_no == 0:   # only from the most upstream seed
                k = k0
                while True:
                    pr = ups.get(k, [])
                    if not pr:
                        break
                    k = max(pr, key=lambda j: upl[j])
                    if owner[k] not in (-1, si):
                        break
                    if owner[k] == -1:
                        owner[k] = si; nreach += 1
        report.append((name, nreach))
    names = np.array([None] * len(rv), dtype=object)
    for k in np.nonzero(owner >= 0)[0]:
        nm, _, _, alt, _ = SPECS[owner[k]]
        names[k] = alt.get(adm[k], nm) if isinstance(adm[k], str) else nm
    rv["name"] = names
    # Padma below the Jamuna confluence stays Padma; the Meghna (override_down) takes the estuary.
    print(pd.DataFrame(report, columns=["river", "reaches"]).to_string(index=False))

    # ---- per-hex table
    s["name"] = rv.name.values[s.i]
    agg = s.groupby("hex_id").agg(river_dis_max_cms=("dis", "max"), river_ord_max=("ord", "max"),
                                  river_ord_clas_min=("cls", "min"))
    nm = s.dropna(subset=["name"]).sort_values("dis", ascending=False).drop_duplicates("hex_id").set_index("hex_id")["name"]
    agg["river_name"] = nm
    agg["has_major_river"] = agg.river_dis_max_cms >= MAJOR_DIS
    agg = agg.reindex(grid.index)
    agg["has_major_river"] = agg.has_major_river.fillna(False).astype(bool)
    agg.index.name = "hex_id"
    agg.reset_index().to_parquet(PARTS / "rivers.parquet", index=False)
    print("hexes with any river", int(agg.river_dis_max_cms.notna().sum()), "major", int(agg.has_major_river.sum()),
          "named", int(agg.river_name.notna().sum()))

    # ---- lines
    sel = rv[(rv.DIS_AV_CMS >= LINE_DIS) | rv.name.notna()].copy()
    sel["key"] = np.where(sel.name.notna(), "n:" + sel.name.astype(str), "m:" + sel.MAIN_RIV.astype(str))
    feats = []
    for key, grp in sel.groupby("key"):
        geom = shapely.union_all(grp.geometry.values)
        if geom.geom_type == "MultiLineString":
            geom = linemerge(geom)
        geom = shapely.simplify(geom, 0.008, preserve_topology=False)
        if geom.is_empty:
            continue
        nm_ = key[2:] if key.startswith("n:") else None
        feats.append({"type": "Feature", "geometry": mapping(geom), "properties": {
            "name": nm_, "main_riv": int(grp.MAIN_RIV.iloc[0]),
            "dis_max_cms": round(float(grp.DIS_AV_CMS.max()), 1),
            "dis_mouth_cms": round(float(grp.loc[grp.DIST_DN_KM.idxmin(), "DIS_AV_CMS"]), 1),
            "ord_stra_max": int(grp.ORD_STRA.max()), "length_km": round(float(grp.LENGTH_KM.sum()), 1),
            "n_reaches": int(len(grp)), "source": "hydrorivers"}})
    feats.sort(key=lambda f: -f["properties"]["dis_max_cms"])
    with open(OUT / "lines_rivers.geojson", "w") as fh:
        json.dump({"type": "FeatureCollection", "features": feats}, fh)
    print("line features", len(feats), "named", sum(1 for f in feats if f["properties"]["name"]))
    nm_tab = sel[sel.name.notna()].groupby("name").agg(km=("LENGTH_KM", "sum"), dis_max=("DIS_AV_CMS", "max"))
    print(nm_tab.round(0).to_string())
    ne_check(sel)


def ne_check(sel):
    """Fraction of each NE-named river line lying within 5 km of a HydroRIVERS reach we named the same."""
    ne = gpd.read_file(RAW / "naturalearth" / "ne_10m_rivers_lake_centerlines")
    ne = ne[ne.intersects(shapely.box(60, 5, 98, 37))]
    alias = {"Ganges": "Ganges|Padma", "Ghäghara": "Ghaghara|Karnali", "Godävari": "Godavari", "Cauvery": "Kaveri",
             "Tapi": "Tapti", "Mahäna Nadï": "Mahanadi", "Tista": "Teesta", "Gandak": "Gandaki|Gandak",
             "Brahmaputra": "Brahmaputra|Jamuna", "Yarlung": "Yarlung Tsangpo", "Sapt": "Kosi"}
    named = sel[sel.name.notna()]
    rows = []
    for nm in sorted(set(ne.name.dropna())):
        mine = alias.get(nm, nm)
        m = named[named.name.str.fullmatch(mine) | named.name.str.startswith(nm + " (")]
        if m.empty:
            continue
        geom = shapely.union_all(ne[ne.name == nm].geometry.values)
        pts = shapely.get_coordinates(shapely.segmentize(geom, 0.02))
        near = shapely.dwithin(shapely.points(pts), shapely.union_all(m.geometry.values), 0.05)
        rows.append((nm, round(float(near.mean()), 2)))
    print("NE cross-check (share of NE line within ~5 km of our same-named reaches):")
    print(pd.DataFrame(rows, columns=["ne_name", "share"]).to_string(index=False))


if __name__ == "__main__":
    main()
