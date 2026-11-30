"""OSM land use (via Overture base) -> per-hex areas (military, industrial, mines/quarries, salt pans,
commercial) + points_military, points_dams.  Polygons are unioned per class before intersecting hexes
so overlapping OSM features are not double counted.

-> parts/hex_landuse.parquet, points_military.parquet, points_dams.parquet
"""
import numpy as np, pandas as pd, shapely, geopandas as gpd
import common as C
H = C.H
PARTS = C.OUT / "parts"; PARTS.mkdir(exist_ok=True)


def area_per_hex(gdf, col):
    g = gdf[gdf.geom_type.isin(["Polygon", "MultiPolygon"])].copy()
    if len(g) == 0:
        return pd.Series(dtype=float, name=col)
    g = g.to_crs(H.CRS_PROJ4)
    g["geometry"] = shapely.make_valid(g.geometry.values)
    u = shapely.union_all(g.geometry.values, grid_size=1.0)
    parts = gpd.GeoDataFrame({"pid": range(len(shapely.get_parts(u)))}, geometry=shapely.get_parts(u), crs=H.CRS_PROJ4)
    parts = parts[parts.geom_type.isin(["Polygon", "MultiPolygon"])]
    w = H.polygons_to_hex_weights(parts, "pid")
    return w.groupby("hex_id")["area_km2"].sum().rename(col)


def main():
    lu = C.base("land_use")
    lu = lu[lu.geom_type.isin(["Polygon", "MultiPolygon"])]
    sel = {
        "military_area_km2": lu["subtype"].eq("military") & ~lu["class"].isin(["trench", "obstacle_course"]),
        "industrial_area_km2": lu["subtype"].eq("developed") & lu["class"].isin(["industrial", "works"]),
        "commercial_area_km2": lu["subtype"].eq("developed") & lu["class"].isin(["commercial", "retail"]),
        "mine_area_km2": lu["subtype"].eq("resource_extraction") & lu["class"].eq("quarry"),
        "saltpan_area_km2": lu["subtype"].eq("resource_extraction") & lu["class"].eq("salt_pond"),
        "aquaculture_area_km2": lu["subtype"].eq("aquaculture"),
        "osm_protected_area_km2": lu["subtype"].eq("protected"),
    }
    t = lu["source_tags"].map(C.tags)
    res = (t.map(lambda x: (x.get("resource") or "") + " " + (x.get("name") or ""))).str.lower()
    sel["mine_area_coal_km2"] = sel["mine_area_km2"] & (res.str.contains("coal|lignite|colliery") | lu["name"].fillna("").str.contains("coal|colliery|OCP|lignite", case=False))
    series = []
    for col, m in sel.items():
        s = area_per_hex(lu[m], col); print(col, round(s.sum()), flush=True)
        series.append(s)
    hx = pd.concat(series, axis=1).fillna(0.0)
    # infrastructure counts
    inf = C.base("infrastructure")
    pt = inf.geometry.representative_point()
    inf = inf.assign(lon=pt.x.values, lat=pt.y.values)
    ih = C.attach_hex(pd.DataFrame(inf.drop(columns="geometry")), scope_only=False)
    for col, m in {"n_dams": ih["class"].eq("dam"), "n_weirs": ih["class"].eq("weir"), "n_piers": ih["class"].isin(["pier", "quay"]),
                   "n_ferry_terminals": ih["class"].eq("ferry_terminal"), "n_substations": ih["class"].eq("substation"),
                   "n_border_posts": ih["class"].eq("border_control")}.items():
        hx = hx.join(ih[m].groupby("hex_id").size().rename(col), how="outer")
    hx = hx.fillna(0.0)
    hx.index.name = "hex_id"
    hx = hx[hx.index.isin(C.grid()["hex_id"])]
    hx.reset_index().to_parquet(PARTS / "hex_landuse.parquet", index=False)
    print(hx.sum().round().to_string())

    # ---- points_military: OSM military land use polygons (named or >= 0.1 km2), OSM military aerodromes, Overture places military_site (named, conf>=0.6)
    mil = lu[sel["military_area_km2"]].copy()
    ma = mil.to_crs(H.CRS_PROJ4)
    mil["area_km2"] = ma.area.values / 1e6
    cc = ma.geometry.representative_point().to_crs(4326)
    mil["lon"] = cc.x.values; mil["lat"] = cc.y.values
    mil = mil[mil["name"].notna() | (mil["area_km2"] >= 0.1)]
    a = pd.DataFrame({"id": "osmlu_" + mil["id"].values, "name": mil["name"].values, "kind": "military_" + mil["class"].values,
                      "area_km2": mil["area_km2"].values, "lon": mil["lon"].values, "lat": mil["lat"].values, "wikidata": mil["wikidata"].values,
                      "source": "osm_overture_landuse"})
    ma2 = inf[inf["class"] == "military_airport"]
    b = pd.DataFrame({"id": "osm_" + ma2["id"].values, "name": ma2["name"].values, "kind": "military_airfield", "area_km2": np.nan,
                      "lon": ma2["lon"].values, "lat": ma2["lat"].values, "wikidata": ma2["wikidata"].values, "source": "osm_overture_infrastructure"})
    pl = pd.read_parquet(C.RAW / "overture/places_sa.parquet", columns=["id", "name", "category", "confidence", "lon", "lat"])
    pl = pl[(pl["category"] == "military_site") & (pl["confidence"] >= 0.6) & pl["name"].notna()]
    c = pd.DataFrame({"id": "ovt_" + pl["id"].values, "name": pl["name"].values, "kind": "military_site", "area_km2": np.nan,
                      "lon": pl["lon"].values, "lat": pl["lat"].values, "source": "overture_places"})
    allm = pd.concat([a, b, c], ignore_index=True)
    # drop point records lying within 1 km of a polygon record with the same/contained name
    allm = C.attach_hex(allm, scope_only=False)
    allm = C.snap_to_scope(allm, 15)
    allm = allm[allm["admin"].isin(C.SCOPE)]
    C.write_points(allm.sort_values("area_km2", ascending=False), "military")
    print(allm.kind.value_counts().head(12))

    # ---- points_dams: OSM dams (named), with height / reservoir where tagged
    d = inf[inf["class"] == "dam"].copy()
    tg = d["source_tags"].map(C.tags)
    d["height_m"] = pd.to_numeric(tg.map(lambda x: str(x.get("height", "")).replace("m", "").strip()), errors="coerce")
    d["length_km"] = d.to_crs(H.CRS_PROJ4).length.values / 1000
    d = d[d["name"].notna() | (d["length_km"] >= 1)]
    dd = pd.DataFrame({"id": "osm_" + d["id"].values, "name": d["name"].values, "kind": "dam", "lon": d["lon"].values, "lat": d["lat"].values,
                       "height_m": d["height_m"].values, "length_km": d["length_km"].round(2).values, "wikidata": d["wikidata"].values, "source": "osm_overture_infrastructure"})
    dd = C.attach_hex(dd, scope_only=False)
    dd = C.snap_to_scope(dd, 10)
    C.write_points(dd.sort_values("length_km", ascending=False), "dams")


if __name__ == "__main__":
    main()
