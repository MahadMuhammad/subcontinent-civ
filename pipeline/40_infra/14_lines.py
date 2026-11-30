"""Rail, major roads and HV power lines from Overture (OSM-derived) -> simplified GeoJSON lines and
per-hex lengths (segments densified to <=1 km pieces, each piece assigned to the hex of its midpoint).

-> lines_rail.geojson, lines_roads.geojson, lines_powerlines.geojson
-> parts/hex_lines.parquet (rail_km, rail_km_construction, metro_km, road_km_motorway/trunk/primary,
   road_km_major, road_km_all, road_km_<class> for all OSM road classes, powerline_km)
"""
import json
import numpy as np, pandas as pd, shapely
import geopandas as gpd
import common as C
H = C.H
RAW = C.RAW
PARTS = C.OUT / "parts"; PARTS.mkdir(exist_ok=True)


def hex_lengths(geoms_albers, keys):
    """Sum length (km) per (hex_id, key) for Albers line geometries."""
    g = shapely.segmentize(geoms_albers, 1000.0)
    xy, idx = shapely.get_coordinates(g, return_index=True)
    same = idx[1:] == idx[:-1]
    mx = (xy[1:, 0] + xy[:-1, 0]) / 2; my = (xy[1:, 1] + xy[:-1, 1]) / 2
    L = np.hypot(xy[1:, 0] - xy[:-1, 0], xy[1:, 1] - xy[:-1, 1]) / 1000
    mx, my, L, k = mx[same], my[same], L[same], np.asarray(keys)[idx[1:][same]]
    q, r = H.xy_to_qr(mx, my)
    df = pd.DataFrame({"q": q, "r": r, "key": k, "km": L}).groupby(["q", "r", "key"], as_index=False)["km"].sum()
    df["hex_id"] = H.qr_to_id(df["q"].values, df["r"].values)
    return df.pivot_table(index="hex_id", columns="key", values="km", aggfunc="sum", fill_value=0.0)


def merged_lines(gdf, group_cols, tol_m, min_km=0.0):
    """line_merge per group, simplify in Albers, return GeoDataFrame EPSG:4326."""
    gdf = gdf.copy()
    for c in group_cols:
        gdf[c] = gdf[c].fillna("")
    out = []
    for key, sub in gdf.groupby(group_cols, sort=False):
        m = shapely.line_merge(shapely.multilinestrings(sub.geometry.values)) if len(sub) > 1 else sub.geometry.values[0]
        m = shapely.simplify(m, tol_m, preserve_topology=False)
        parts = shapely.get_parts(m)
        for p in parts:
            if p.is_empty or p.length / 1000 < min_km:
                continue
            out.append(dict(zip(group_cols, key if isinstance(key, tuple) else (key,)), geometry=p, length_km=round(p.length / 1000, 2)))
    res = gpd.GeoDataFrame(out, geometry="geometry", crs=H.CRS_PROJ4).to_crs(4326)
    res["geometry"] = shapely.set_precision(res.geometry.values, 0.0001)
    return res[~res.geometry.is_empty]


def write_geojson(gdf, name):
    p = C.OUT / f"lines_{name}.geojson"
    gdf.to_file(p, driver="GeoJSON", COORDINATE_PRECISION=4)
    print("wrote", p, len(gdf), round(p.stat().st_size / 1e6, 1), "MB")


def in_scope_mask(gdf_albers):
    """keep lines whose representative point falls within ~1 hex of an in-scope hex"""
    g = C.grid()
    ok = set(g.loc[g["in_scope"], "hex_id"])
    pt = gdf_albers.geometry.interpolate(0.5, normalized=True)
    q, r = H.xy_to_qr(pt.x.values, pt.y.values)
    ids = H.qr_to_id(q, r)
    return np.isin(ids, list(ok))


def main():
    s = pd.read_parquet(RAW / "overture/segments_major.parquet")
    s = gpd.GeoDataFrame(s.drop(columns="geometry"), geometry=shapely.from_wkb(s["geometry"].values), crs=4326).to_crs(H.CRS_PROJ4)
    rail = s[s["subtype"] == "rail"].copy()
    dead = rail["rail_flags"].str.contains("is_abandoned|is_disused")
    constr = rail["rail_flags"].str.contains("is_under_construction")
    metro = rail["class"].isin(["subway", "light_rail", "monorail", "tram", "funicular"])
    rail["key"] = np.where(dead, "x", np.where(metro, "metro_km", np.where(constr, "rail_km_construction", "rail_km")))
    roads = s[s["subtype"] == "road"].copy()
    link = roads["subclass"].eq("link") | roads["road_flags"].str.contains("is_link")
    rc = roads["road_flags"].str.contains("is_under_construction")
    roads["key"] = np.where(link | rc, "x", "road_km_" + roads["class"])
    hl = [hex_lengths(rail.geometry.values, rail["key"].values), hex_lengths(roads.geometry.values, roads["key"].values)]
    # power lines (OSM power=line via Overture infrastructure)
    inf = C.base("infrastructure")
    pl = inf[inf["class"].isin(["power_line", "cable"]) & inf.geom_type.isin(["LineString", "MultiLineString"])].copy()
    t = pl["source_tags"].map(C.tags)
    def kv(x):
        v = str(x.get("voltage") or "").split(";")[0]
        try:
            return float(v) / 1000
        except ValueError:
            return np.nan
    pl["voltage_kv"] = t.map(kv)
    pl["operator"] = t.map(lambda x: x.get("operator"))
    pl = pl.to_crs(H.CRS_PROJ4)
    hl.append(hex_lengths(pl.geometry.values, np.where(pl["voltage_kv"] >= 220, "powerline_km_220kv", "powerline_km_other")))
    # all roads (from cell aggregation of every road segment, midpoint of 0.01-deg cells)
    cells = pd.read_parquet(RAW / "overture/roads_all_cells.parquet")
    cells["hex_id"] = H.lonlat_to_hex((cells["cx"].values + 0.5) / 100, (cells["cy"].values + 0.5) / 100)
    cells = cells[cells["hex_id"].notna()]
    allr = cells.pivot_table(index="hex_id", columns="cls", values="km", aggfunc="sum", fill_value=0.0)
    allr.columns = ["roadall_km_" + c for c in allr.columns]
    allr["road_km_all"] = allr.sum(axis=1)
    hx = pd.concat(hl + [allr], axis=1).fillna(0.0)
    hx = hx.drop(columns=[c for c in hx.columns if c == "x"], errors="ignore")
    hx["road_km_major"] = hx[[c for c in ["road_km_motorway", "road_km_trunk", "road_km_primary"] if c in hx]].sum(axis=1)
    hx["powerline_km"] = hx[["powerline_km_220kv", "powerline_km_other"]].sum(axis=1)
    hx.index.name = "hex_id"
    g = C.grid().set_index("hex_id")
    hx = hx[hx.index.isin(g.index)]
    hx.reset_index().to_parquet(PARTS / "hex_lines.parquet", index=False)
    print(hx.sum().round().to_string())

    # ---- line layers for the map
    r = rail[~dead & ~metro].copy()
    r["status"] = np.where(constr[~dead & ~metro], "construction", "active")
    r["freight"] = r["rail_flags"].str.contains("is_freight")
    r = r[in_scope_mask(r)]
    lr = merged_lines(r.rename(columns={"class": "gauge_class"}), ["name", "gauge_class", "status"], 250, 0.5)
    write_geojson(lr, "rail")
    rd = roads[~link & ~rc].copy()
    rd = rd[in_scope_mask(rd)]
    rd["ref"] = rd["ref"].str.split("|").str[0]
    ld = merged_lines(rd.rename(columns={"class": "road_class"}), ["road_class", "ref"], 400, 1.0)
    # attach a representative name per (class, ref)
    nm = rd.groupby(["road_class" if "road_class" in rd else "class", "ref"])["name"].agg(lambda x: x.dropna().mode().iloc[0] if x.notna().any() else "") if False else None
    ld["name"] = np.where(ld["ref"] != "", ld["ref"], "")
    write_geojson(ld, "roads")
    hv = pl[(pl["voltage_kv"] >= 220) & in_scope_mask(pl)].copy()
    hv["voltage_kv"] = hv["voltage_kv"].round()
    lp = merged_lines(hv, ["voltage_kv"], 400, 1.0)
    lp["name"] = lp["voltage_kv"].astype(int).astype(str) + " kV"
    write_geojson(lp, "powerlines")


if __name__ == "__main__":
    main()
