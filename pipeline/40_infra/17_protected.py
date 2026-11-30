"""Protected areas: WDPA/WD-OECM (UNEP-WCMC & IUCN, Nov 2026 public release, per-country downloads)
+ OSM protected areas (Overture base land_use subtype=protected).

India's national PA network (National Parks, Wildlife Sanctuaries, Tiger Reserves) is NOT in the public
WDPA (India's WDPA record holds mainly Reserve/Protected Forests, Ramsar, WHS and MAB sites), so for India the
core protected-area layer comes from OSM.  Reserve/Protected Forests (India WDPA) are a separate column.

-> parts/hex_protected.parquet (protected_km2, protected_frac, reserve_forest_km2, reserve_forest_frac)
-> points_protected_areas.parquet
"""
import re, zipfile, io
import numpy as np, pandas as pd, geopandas as gpd, shapely, pyogrio
import common as C
H = C.H
RAW = C.RAW
MON = "Nov2026"
BASE = "https://d1gam3xoknrgr2.cloudfront.net/current/"
PARTS = C.OUT / "parts"
EXCL_NAME = r"\besz\b|eco[- ]?sensitive|corridor|\(proposed\)|proposed |biosphere"
COLS = ["SITE_ID", "SITE_TYPE", "NAME_ENG", "DESIG_ENG", "DESIG_TYPE", "IUCN_CAT", "GIS_AREA", "REP_AREA", "STATUS", "STATUS_YR", "ISO3", "GOV_TYPE"]


GDB = {"IND", "PAK", "BGD", "NPL", "LKA"}   # BTN, MDV only publish shapefiles


def read_country(iso):
    """Return (polys, points) GeoDataFrames; File GDB where published (PAK shapefile DBF is malformed)."""
    d = RAW / "wdpa"
    if iso in GDB:
        z = H.fetch(f"{BASE}WDPA_WDOECM_{MON}_Public_{iso}.zip", d / f"WDPA_WDOECM_{MON}_Public_{iso}.zip", 1_000_000, timeout=1800)
        gdb = d / iso / f"WDPA_WDOECM_{MON}_Public_{iso}.gdb"
        if not gdb.exists():
            zipfile.ZipFile(z).extractall(d / iso)
        polys = pyogrio.read_dataframe(gdb, layer=f"WDPA_WDOECM_poly_{MON}_{iso}", columns=COLS)
        pts = pyogrio.read_dataframe(gdb, layer=f"WDPA_WDOECM_point_{MON}_{iso}", columns=[c for c in COLS if c != "GIS_AREA"])
        return polys, pts
    z = H.fetch(f"{BASE}WDPA_WDOECM_{MON}_Public_{iso}_shp.zip", d / f"WDPA_WDOECM_{MON}_Public_{iso}_shp.zip", 100_000)
    out_dir = d / iso
    if not out_dir.exists():
        out_dir.mkdir()
        zz = zipfile.ZipFile(z)
        for n in zz.namelist():
            if re.search(r"_shp_\d\.zip$", n):
                sub = out_dir / n.split("/")[-1].replace(".zip", "")
                zipfile.ZipFile(io.BytesIO(zz.read(n))).extractall(sub)
    polys, pts = [], []
    for shp in sorted(out_dir.rglob("*.shp")):
        try:
            g = pyogrio.read_dataframe(shp)
        except Exception as e:
            print("WARN unreadable", shp.name, e); continue
        g = g[[c for c in COLS if c in g.columns] + ["geometry"]]
        (polys if "poly" in shp.name else pts).append(g)
    P = pd.concat(polys, ignore_index=True) if polys else gpd.GeoDataFrame(columns=COLS + ["geometry"], geometry="geometry", crs=4326)
    Q = pd.concat(pts, ignore_index=True) if pts else gpd.GeoDataFrame(columns=COLS + ["geometry"], geometry="geometry", crs=4326)
    return gpd.GeoDataFrame(P, crs=4326), gpd.GeoDataFrame(Q, crs=4326)


def main():
    hr = C.HexRaster(500.0)
    core = hr.new(); forest = hr.new()
    pts = []
    for iso in sorted(C.SCOPE):
        polys, ppts = read_country(iso)
        polys = polys[polys.geometry.notna()]
        polys = polys[polys["STATUS"] != "Proposed"]
        is_forest = polys["DESIG_ENG"].fillna("").str.contains("Forest", case=False)
        is_int = polys["DESIG_ENG"].fillna("").str.contains("Biosphere|Eco Sensitive|Eco-Sensitive", case=False)
        if iso == "IND":
            core_sel = polys["DESIG_ENG"].fillna("").str.contains("Ramsar|World Heritage|National Park|Sanctuary|Conservation Reserve|Community Reserve", case=False)
        else:
            core_sel = ~is_forest & ~is_int
        print(iso, "WDPA polys", len(polys), "core", int(core_sel.sum()), "forest", int(is_forest.sum()), flush=True)
        if core_sel.any():
            hr.burn(core, polys[core_sel].to_crs(H.CRS_PROJ4).geometry.values)
        if is_forest.any():
            hr.burn(forest, polys[is_forest].to_crs(H.CRS_PROJ4).geometry.values)
        # points: all non-forest WDPA sites (+ forests >= 100 km2 outside India)
        keep = ~is_forest | ((polys["GIS_AREA"] >= 100) & (iso != "IND"))
        if iso == "IND":  # India's WDPA PA records are mostly forest compartments / small parcels; keep only international sites as points
            keep &= polys["DESIG_ENG"].fillna("").str.contains("Ramsar|World Heritage|Biosphere", case=False)
        sel = polys[keep]
        if len(sel):
            rp = sel.to_crs(H.CRS_PROJ4).geometry.representative_point().to_crs(4326)
            pts.append(pd.DataFrame({"id": "wdpa_" + sel["SITE_ID"].astype(str), "name": sel["NAME_ENG"], "designation": sel["DESIG_ENG"],
                                     "designation_type": sel["DESIG_TYPE"], "iucn_cat": sel["IUCN_CAT"], "area_km2": sel["GIS_AREA"].astype(float),
                                     "year": pd.to_numeric(sel["STATUS_YR"], errors="coerce").replace(0, np.nan), "status": sel["STATUS"],
                                     "lon": rp.x.values, "lat": rp.y.values, "source": "wdpa", "wdpa_iso3": iso}))
        if len(ppts):
            ppts = ppts[ppts["STATUS"] != "Proposed"]
            gg = ppts.geometry.apply(lambda g: g.geoms[0] if g.geom_type == "MultiPoint" else g)
            pts.append(pd.DataFrame({"id": "wdpa_" + ppts["SITE_ID"].astype(str), "name": ppts["NAME_ENG"], "designation": ppts["DESIG_ENG"],
                                     "designation_type": ppts["DESIG_TYPE"], "iucn_cat": ppts["IUCN_CAT"], "area_km2": pd.to_numeric(ppts["REP_AREA"], errors="coerce"),
                                     "year": pd.to_numeric(ppts["STATUS_YR"], errors="coerce").replace(0, np.nan), "status": ppts["STATUS"],
                                     "lon": gg.x.values, "lat": gg.y.values, "source": "wdpa_point", "wdpa_iso3": iso}))
    # OSM protected areas
    lu = C.base("land_use")
    o = lu[(lu["subtype"] == "protected") & ~lu["class"].isin(["aboriginal_land"]) & lu.geom_type.isin(["Polygon", "MultiPolygon"])].copy()
    o = o[~o["name"].fillna("").str.contains(EXCL_NAME, case=False, regex=True)]
    oa = o.to_crs(H.CRS_PROJ4)
    hr.burn(core, oa.geometry.values)
    o["area_km2"] = oa.area.values / 1e6
    t = o["source_tags"].map(C.tags)
    rp = oa.geometry.representative_point().to_crs(4326)
    osm = pd.DataFrame({"id": "osm_" + o["id"].values, "name": o["name"].values,
                        "designation": t.map(lambda x: x.get("protection_title") or x.get("designation")).fillna(o["class"].str.replace("_", " ")).values,
                        "designation_type": "OSM", "iucn_cat": t.map(lambda x: x.get("iucn_level")).values, "area_km2": o["area_km2"].values,
                        "year": pd.to_numeric(t.map(lambda x: str(x.get("start_date", ""))[:4]), errors="coerce").values, "status": None,
                        "lon": rp.x.values, "lat": rp.y.values, "source": "osm_overture_landuse", "wikidata": o["wikidata"].values})
    osm = osm[osm["name"].notna() & (osm["area_km2"] >= 1)]
    # name-based designation for OSM when it only says the OSM class
    nm = osm["name"].fillna("")
    for pat, lab in [(r"tiger reserve", "Tiger Reserve"), (r"national ?park|\bn\.?p\.?\b", "National Park"),
                     (r"wildlife sanctuary|\bw\.?l\.?s\b|sanctuary", "Wildlife Sanctuary"), (r"conservation reserve", "Conservation Reserve"),
                     (r"community reserve", "Community Reserve"), (r"biosphere", "Biosphere Reserve"), (r"game reserve", "Game Reserve")]:
        m = nm.str.contains(pat, case=False, regex=True) & ~osm["designation"].fillna("").str.contains(lab, case=False)
        osm.loc[m & osm["designation"].isin(["national park", "nature reserve", "species management area", "wilderness area", "protected", "protected landscape seascape", "strict nature reserve", "natural monument"]), "designation"] = lab
    osm["designation"] = osm["designation"].where(osm["designation"].str[0].str.isupper(), osm["designation"].str.title())
    P = pd.concat(pts + [osm], ignore_index=True)
    P = P[P["lon"].notna()]
    P = C.attach_hex(P, scope_only=False)
    P = C.snap_to_scope(P, 15)
    P = P[P["admin"].isin(C.SCOPE)]
    # outside India prefer WDPA; drop OSM duplicates of a WDPA site (same normalised name within 30 km)
    P["nk"] = P["name"].fillna("").str.lower().str.replace(r"national park|wildlife sanctuary|sanctuary|reserve|[^a-z]", "", regex=True)
    w = P[P["source"].str.startswith("wdpa")]
    dup = np.zeros(len(P), bool)
    from scipy.spatial import cKDTree
    if len(w):
        wx, wy = H.lonlat_to_xy(w["lon"].values, w["lat"].values)
        tr = cKDTree(np.c_[wx, wy])
        ox, oy = H.lonlat_to_xy(P["lon"].values, P["lat"].values)
        for i in np.where(P["source"].eq("osm_overture_landuse").values)[0]:
            for j in tr.query_ball_point([ox[i], oy[i]], 30000):
                if P["nk"].values[i] and P["nk"].values[i] == w["nk"].values[j]:
                    dup[i] = True; break
    P = P[~dup].drop(columns="nk")
    P["kind"] = "protected_area"
    C.write_points(P.sort_values("area_km2", ascending=False), "protected_areas")
    print(P.groupby(["admin", "source"]).size())
    print(P[P.admin == "IND"].designation.value_counts().head(12))
    hx = pd.concat([hr.per_hex_km2(core, "protected_km2"), hr.per_hex_km2(forest, "reserve_forest_km2")], axis=1).fillna(0.0)
    hx.index.name = "hex_id"
    hx = hx[hx.index.isin(C.grid()["hex_id"])]
    hx["protected_frac"] = (hx["protected_km2"] / H.HEX_AREA_KM2).clip(0, 1)
    hx["reserve_forest_frac"] = (hx["reserve_forest_km2"] / H.HEX_AREA_KM2).clip(0, 1)
    hx.reset_index().to_parquet(PARTS / "hex_protected.parquet", index=False)
    g = C.grid().set_index("hex_id")
    j = hx.join(g[["admin", "in_scope"]])
    print(j[j.in_scope].groupby("admin")[["protected_km2", "reserve_forest_km2"]].sum().round())


if __name__ == "__main__":
    main()
