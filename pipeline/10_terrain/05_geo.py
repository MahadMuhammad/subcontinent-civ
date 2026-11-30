"""Coast distance, reefs, natural-region and marine names per hex (Natural Earth 10m).

dist_coast_km : distance from hex centre to the nearest NE 10m coastline (land + minor
                islands outlines densified to ~500 m), for land and water hexes alike.
has_reef      : hex polygon intersects an NE 10m reef line (Maldives / Lakshadweep atoll rims).
region_name   : most specific NE geography_regions polygon (highest scalerank, then smallest
                area) covering the hex centre or >=25% of the hex; continents and
                sub-continental peninsulas (Asia, India, Arabian/Indochina Peninsula,
                Malay Archipelago) are excluded.
region_broad  : least specific such region (e.g. HIMALAYAS, DECCAN PLATEAU, GANGES PLAIN).
marine_name   : most specific NE marine polygon containing the hex centre (water hexes;
                nearest polygon otherwise).
Output: data/interim/terrain/parts/geo.parquet
"""
import geopandas as gpd
import numpy as np
import pandas as pd
from scipy.spatial import cKDTree
from shapely import segmentize
from shapely.geometry import Point, box

from _common import H, PARTS

NE = H.RAW / "naturalearth"
EXCLUDE = {"ASIA", "INDIA", "ARABIAN PENINSULA", "INDOCHINA PENINSULA", "MALAY ARCHIPELAGO",
           "GREATER SUNDA ISLANDS",
           "Vale of Kashmir"}   # NE polygon is misplaced (covers Zanskar/Kishtwar, not the Srinagar valley)


def nice(s):
    if s is None or (isinstance(s, float) and np.isnan(s)):
        return None
    s = str(s).strip()
    if s.isupper():
        s = " ".join(w if w in {"RA.", "MTS."} else w.capitalize() for w in s.split())
        s = s.replace("RA.", "Ra.").replace("MTS.", "Mts.")
    return s.replace("Nägpur", "Nagpur").replace("Arvalli", "Aravalli").replace(" .", ".")


def main():
    g = H.load_grid().copy()
    bb = box(*H.BBOX)
    pts = gpd.GeoSeries(gpd.points_from_xy(g.x, g.y), crs=H.CRS_PROJ4)

    # ---- coastline distance
    land = gpd.read_file(NE / "ne_10m_land")
    minor = gpd.read_file(NE / "ne_10m_minor_islands")
    coast = pd.concat([land.geometry, minor.geometry])
    coast = gpd.GeoSeries(coast[coast.intersects(box(50, -10, 108, 45))].values, crs="EPSG:4326")
    coast = coast.to_crs(H.CRS_PROJ4).boundary.explode(index_parts=False)
    coast = segmentize(coast.values, 500)
    cxy = np.vstack([np.asarray(c.coords) for c in coast if not c.is_empty])
    d, _ = cKDTree(cxy[:, :2]).query(np.c_[g.x, g.y])
    g["dist_coast_km"] = d / 1000.0

    # ---- reefs
    reefs = gpd.read_file(NE / "ne_10m_reefs")
    reefs = reefs[reefs.intersects(bb)].to_crs(H.CRS_PROJ4)
    hexpolys = gpd.GeoSeries([H.hex_polygon_xy(q, r) for q, r in zip(g.q, g.r)], crs=H.CRS_PROJ4)
    hit = gpd.sjoin(gpd.GeoDataFrame(geometry=hexpolys), gpd.GeoDataFrame(geometry=reefs.geometry.values, crs=H.CRS_PROJ4), predicate="intersects")
    g["has_reef"] = False
    g.loc[g.index[np.unique(hit.index.values)], "has_reef"] = True

    # ---- natural regions
    reg = gpd.read_file(NE / "ne_10m_geography_regions_polys")
    reg = reg[reg.intersects(bb) & ~reg.NAME.isin(EXCLUDE) & (reg.FEATURECLA != "Continent")].copy()
    reg["rid"] = np.arange(len(reg))
    reg = reg.to_crs(H.CRS_PROJ4)
    reg["area"] = reg.area
    w = H.polygons_to_hex_weights(reg[["rid", "geometry"]], "rid")
    cen = gpd.sjoin(gpd.GeoDataFrame({"hex_id": g.hex_id}, geometry=pts), reg[["rid", "geometry"]], predicate="within")
    cand = pd.concat([w[w.frac_of_hex >= 0.25][["hex_id", "rid"]], cen[["hex_id", "rid"]]]).drop_duplicates()
    cand = cand.merge(reg[["rid", "NAME", "SCALERANK", "area", "FEATURECLA"]], on="rid")
    spec = cand.sort_values(["SCALERANK", "area"], ascending=[False, True]).drop_duplicates("hex_id")
    broad = cand.sort_values(["SCALERANK", "area"], ascending=[True, False]).drop_duplicates("hex_id")
    g = g.merge(spec[["hex_id", "NAME", "FEATURECLA"]].rename(columns={"NAME": "region_name", "FEATURECLA": "region_type"}), on="hex_id", how="left")
    g = g.merge(broad[["hex_id", "NAME"]].rename(columns={"NAME": "region_broad"}), on="hex_id", how="left")
    g["region_name"] = g.region_name.map(nice); g["region_broad"] = g.region_broad.map(nice)

    # ---- marine names
    mar = gpd.read_file(NE / "ne_10m_geography_marine_polys")
    mar = mar[mar.intersects(box(50, -10, 108, 45))].to_crs(H.CRS_PROJ4)
    mar["area"] = mar.area
    mj = gpd.sjoin(gpd.GeoDataFrame({"hex_id": g.hex_id}, geometry=pts), mar[["name", "scalerank", "area", "geometry"]], predicate="within")
    mj = mj.sort_values(["scalerank", "area"], ascending=[False, True]).drop_duplicates("hex_id")
    g = g.merge(mj[["hex_id", "name"]].rename(columns={"name": "marine_name"}), on="hex_id", how="left")
    miss = g.is_water & g.marine_name.isna()
    if miss.any():
        nn = gpd.sjoin_nearest(gpd.GeoDataFrame({"hex_id": g.hex_id[miss].values}, geometry=pts[miss.values].values, crs=H.CRS_PROJ4),
                               mar[["name", "geometry"]], how="left").drop_duplicates("hex_id")
        g.loc[miss, "marine_name"] = nn.set_index("hex_id").loc[g.hex_id[miss], "name"].values
    g.loc[g.is_lake, "marine_name"] = None
    g["marine_name"] = g.marine_name.map(nice)

    out = g[["hex_id", "dist_coast_km", "has_reef", "region_name", "region_type", "region_broad", "marine_name"]]
    out.to_parquet(PARTS / "geo.parquet", index=False)
    print(out.region_name.value_counts().to_string())
    print(out.marine_name.value_counts().to_string())
    print("reef hexes", int(out.has_reef.sum()))
    print(out.dist_coast_km.describe())


if __name__ == "__main__":
    main()
