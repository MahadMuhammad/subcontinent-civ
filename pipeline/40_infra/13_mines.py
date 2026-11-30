"""Mines & minerals: USGS Mineral Facilities of Asia & Pacific (minfac, ~2007-2010) + USGS MRDS
(producers / plants) + OSM quarries & salt pans (Overture base land_use, resource_extraction).

-> data/interim/infra/points_mines.parquet
-> data/raw/overture/_mine_polys.parquet is NOT written; per-hex mine areas are computed in 30_hex.py from Overture land use.
"""
import re, zipfile
import numpy as np, pandas as pd
import common as C
H = C.H
RAW = C.RAW
COUNTRIES = {"India": "IND", "Pakistan": "PAK", "Bangladesh": "BGD", "Nepal": "NPL", "Bhutan": "BTN", "Sri Lanka": "LKA", "Maldives": "MDV"}

GROUPS = [  # (group, regex) first match wins
    ("oil_gas", r"petroleum|natural gas|gas: natural|\bgas\b|\boil\b|crude"),
    ("coal", r"coal|lignite|colliery|\bocp\b|\bugp\b|opencast"),
    ("uranium", r"uranium"),
    ("iron", r"iron|steel|ferro|pig"),
    ("bauxite_aluminium", r"bauxite|alumin"),
    ("copper", r"copper"),
    ("zinc_lead", r"zinc|lead"),
    ("gold", r"gold"),
    ("manganese", r"manganese"),
    ("chromite", r"chrom"),
    ("limestone_cement", r"cement|limestone|lime\b|dolomite|clinker"),
    ("salt", r"salt|halite"),
    ("gems", r"gem|ruby|sapphire|emerald|diamond|jade|beryl"),
    ("marble_stone", r"marble|granite|dimension|sandstone|slate|stone"),
    ("phosphate_fertilizer", r"phosph|fertili|potash"),
    ("titanium_mineral_sands", r"ilmenite|rutile|titanium|zircon|monazite|mineral sand"),
    ("mica", r"mica"),
    ("clay_brick", r"clay|brick|kiln"),
    ("aggregate", r"aggregate|sand|gravel|laterite|murram|quarry"),
]


def group(s):
    s = s.lower() if isinstance(s, str) else ""
    for g, rx in GROUPS:
        if re.search(rx, s):
            return g
    return "other" if s else "unknown"


def main():
    z = H.fetch("https://mrdata.usgs.gov/minfac/minfac-csv.zip", RAW / "usgs_minfac/minfac-csv.zip", 100_000)
    if not (RAW / "usgs_minfac/minfac.csv").exists():
        zipfile.ZipFile(z).extractall(RAW / "usgs_minfac")
    z = H.fetch("https://mrdata.usgs.gov/mrds/mrds-csv.zip", RAW / "usgs_mrds/mrds-csv.zip", 1_000_000)
    if not (RAW / "usgs_mrds/mrds.csv").exists():
        zipfile.ZipFile(z).extractall(RAW / "usgs_mrds")
    rows = []
    m = pd.read_csv(RAW / "usgs_minfac/minfac.csv", encoding="latin1")
    m = m[m["country"].isin(COUNTRIES)]
    rows.append(pd.DataFrame({"id": "minfac_" + m["rec_id"].astype(str), "name": m["fac_name"], "lon": m["longitude"], "lat": m["latitude"],
                              "kind": m["fac_type"].str.lower().str.replace(", ", "_"), "commodity": m["commodity"],
                              "commodity_group": m["commodity"].map(group), "status": m["status"], "operator": m["op_comp"],
                              "capacity": m["capacity"].astype(str) + " " + m["units"].fillna(""), "year": m["year"],
                              "location_precision": m["precision"], "source": "usgs_minfac"}))
    d = pd.read_csv(RAW / "usgs_mrds/mrds.csv", low_memory=False)
    d = d[d["country"].isin(COUNTRIES) & d["dev_stat"].isin(["Producer", "Past Producer", "Plant"])]
    com = d[["commod1", "commod2", "commod3"]].fillna("").agg(", ".join, axis=1).str.strip(", ")
    rows.append(pd.DataFrame({"id": "mrds_" + d["dep_id"].astype(str), "name": d["site_name"], "lon": d["longitude"], "lat": d["latitude"],
                              "kind": np.where(d["dev_stat"].eq("Plant"), "plant", "mine"), "commodity": com,
                              "commodity_group": [group(c) if group(c) not in ("unknown",) else group(n) for c, n in zip(d["commod1"], d["site_name"])],
                              "status": d["dev_stat"], "operator": None,
                              "capacity": d["prod_size"], "year": pd.to_numeric(d["yr_lst_prd"], errors="coerce"),
                              "location_precision": None, "source": "usgs_mrds"}))
    # OSM quarries / mines (large or tagged with a resource or named)
    g = C.base("land_use")
    g = g[(g["subtype"] == "resource_extraction") & g["class"].isin(["quarry", "salt_pond"])].copy()
    t = g["source_tags"].map(C.tags)
    g["resource"] = t.map(lambda x: x.get("resource") or x.get("mineral") or x.get("material"))
    ga = g.to_crs(H.CRS_PROJ4)
    g["area_km2"] = ga.area.values / 1e6
    cen = ga.geometry.representative_point().to_crs(4326)
    g["lon"] = cen.x.values; g["lat"] = cen.y.values
    txt = g["resource"].fillna("") + " " + g["name"].fillna("")
    g["commodity_group"] = np.where(g["class"].eq("salt_pond"), "salt", txt.map(group))
    g.loc[g["commodity_group"].eq("unknown"), "commodity_group"] = "unspecified_quarry"
    keep = (g["area_km2"] >= 0.25) | (g["resource"].notna() & ~g["resource"].fillna("").str.contains("clay")) | g["name"].notna()
    keep &= ~(g["class"].eq("salt_pond") & (g["area_km2"] < 1))
    o = g[keep]
    rows.append(pd.DataFrame({"id": "osm_" + o["id"].values, "name": o["name"].values, "lon": o["lon"].values, "lat": o["lat"].values,
                              "kind": np.where(o["class"].eq("salt_pond"), "salt_pan", "quarry_or_mine"), "commodity": o["resource"].values,
                              "commodity_group": o["commodity_group"].values, "status": None, "operator": None, "capacity": None,
                              "year": np.nan, "location_precision": None, "source": "osm_overture", "area_km2": o["area_km2"].values}))
    p = pd.concat(rows, ignore_index=True)
    p = p[p["lon"].notna() & p["lat"].notna()]
    p = C.attach_hex(p, scope_only=False)
    p = C.snap_to_scope(p, 15)
    p = p[p["admin"].isin(C.SCOPE)]
    C.write_points(p, "mines")
    print(pd.crosstab(p["commodity_group"], p["source"]))


if __name__ == "__main__":
    main()
