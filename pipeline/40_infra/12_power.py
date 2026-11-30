"""Power plants: WRI Global Power Plant Database v1.3 (capacity ~2019-2021) augmented with
OSM power=plant features (via Overture base/infrastructure) that carry a capacity tag
(plant:output:electricity >= 5 MW) and are not within 5 km of a GPPD plant of the same fuel.

-> data/interim/infra/points_power.parquet
"""
import re, zipfile
import numpy as np, pandas as pd
import common as C
H = C.H
RAW = C.RAW
URL = "https://wri-dataportal-prod.s3.amazonaws.com/manual/global_power_plant_database_v_1_3.zip"
FUEL_MAP = {"solar": "Solar", "hydro": "Hydro", "coal": "Coal", "gas": "Gas", "oil": "Oil", "diesel": "Oil", "nuclear": "Nuclear",
            "wind": "Wind", "biomass": "Biomass", "biogas": "Biomass", "biofuel": "Biomass", "waste": "Waste", "battery": "Storage",
            "geothermal": "Geothermal"}


def mw(s):
    if not isinstance(s, str):
        return np.nan
    m = re.match(r"\s*([\d.,]+)\s*(gw|mw|kw|w)?", s.strip(), re.I)
    if not m:
        return np.nan
    try:
        v = float(m.group(1).replace(",", ""))
    except ValueError:
        return np.nan
    u = (m.group(2) or "mw").lower()
    return v * {"gw": 1000, "mw": 1, "kw": 1e-3, "w": 1e-6}[u]


def main():
    z = H.fetch(URL, RAW / "wri_gppd/gppd.zip", 1_000_000)
    csv = RAW / "wri_gppd/global_power_plant_database.csv"
    if not csv.exists():
        zipfile.ZipFile(z).extractall(RAW / "wri_gppd")
    d = pd.read_csv(csv, low_memory=False)
    d = d[d["country"].isin(C.SCOPE) | ((d.longitude.between(60, 98)) & d.latitude.between(-1, 37.5))]
    # known GPPD duplicate: Kudankulam listed twice (2000 MW each); 'KUNDANKULAM' row has a wrong longitude (77.13E, inland)
    d = d[~((d["name"] == "KUNDANKULAM") & (d["longitude"] < 77.5))]
    gen = [c for c in d.columns if c.startswith("generation_gwh_")]
    est = [c for c in d.columns if c.startswith("estimated_generation_gwh_")]
    last_gen = d[gen].ffill(axis=1).iloc[:, -1]
    last_gen_year = d[gen].notna().iloc[:, ::-1].idxmax(axis=1).str[-4:].where(d[gen].notna().any(axis=1))
    p = pd.DataFrame({"id": "gppd_" + d["gppd_idnr"], "name": d["name"], "kind": d["primary_fuel"].str.lower(),
                      "fuel": d["primary_fuel"], "other_fuel": d[["other_fuel1", "other_fuel2", "other_fuel3"]].fillna("").agg("|".join, axis=1).str.strip("|"),
                      "capacity_mw": d["capacity_mw"], "commissioning_year": d["commissioning_year"].round(),
                      "owner": d["owner"], "lon": d["longitude"], "lat": d["latitude"],
                      "generation_gwh": last_gen, "generation_year": pd.to_numeric(last_gen_year, errors="coerce"),
                      "est_generation_gwh_2017": d["estimated_generation_gwh_2017"],
                      "capacity_year": d["year_of_capacity_data"], "source": "wri_gppd", "src_url": d["url"], "country_src": d["country"]})
    # OSM plants
    g = C.base("infrastructure")
    g = g[g["class"] == "plant"].copy()
    t = g["source_tags"].map(C.tags)
    g["src"] = t.map(lambda x: (x.get("plant:source") or "").split(";")[0])
    g["mw"] = t.map(lambda x: mw(x.get("plant:output:electricity")))
    g["operator"] = t.map(lambda x: x.get("operator"))
    g["start"] = t.map(lambda x: x.get("start_date"))
    g = g[(g["mw"] >= 5) & (g["mw"] < 20000)]
    cen = g.to_crs(H.CRS_PROJ4).geometry.centroid.to_crs(4326)
    o = pd.DataFrame({"id": "osm_" + g["id"].values, "name": g["name"].values, "fuel": g["src"].map(FUEL_MAP).fillna("Other").values,
                      "capacity_mw": g["mw"].values, "owner": g["operator"].values, "lon": cen.x.values, "lat": cen.y.values,
                      "commissioning_year": pd.to_numeric(g["start"].str[:4], errors="coerce").values,
                      "wikidata": g["wikidata"].values, "source": "osm_overture"})
    o["kind"] = o["fuel"].str.lower()
    o = o[o["fuel"] != "Nuclear"]  # GPPD nuclear list is complete; OSM 'nuclear' plants here are fuel-cycle sites (e.g. Khushab)
    keep = np.ones(len(o), bool)
    for f in o["fuel"].unique():
        m = (o["fuel"] == f).values
        nj = C.nearest_join(o[m], p[p["fuel"] == f], 5.0, ["id"])
        keep[np.where(m)[0]] = nj["dist_km"].isna().values
    o = o[keep]
    allp = pd.concat([p, o], ignore_index=True)
    allp = C.attach_hex(allp, scope_only=False)
    allp = C.snap_to_scope(allp, 25)
    allp = allp[allp["admin"].isin(C.SCOPE)]
    C.write_points(allp.sort_values("capacity_mw", ascending=False), "power")
    print(allp.groupby(["source", "fuel"]).capacity_mw.agg(["count", "sum"]).round())
    print(allp.nlargest(15, "capacity_mw")[["name", "fuel", "capacity_mw", "source"]].to_string())


if __name__ == "__main__":
    main()
