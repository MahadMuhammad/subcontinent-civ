"""Assemble the 6 country tables (_work/<ISO3>.gpkg) into the shared district schema.
Outputs (data/interim/districts/rest/): districts.parquet, districts.geojson (EPSG:4326, simplified
0.002 deg), hex_district_weights.parquet, validation.json"""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa
import numpy as np, pandas as pd, geopandas as gpd

OUT = H.INTERIM / "districts" / "rest"; WORK = OUT / "_work"
ISO = ["PAK", "BGD", "NPL", "LKA", "BTN", "MDV"]
FIRST = ["district_id", "name", "admin1", "country", "census_year", "pop_total", "pop_male", "pop_female",
         "pop_urban", "area_km2", "households", "literacy_rate", "literacy_male", "literacy_female", "sex_ratio",
         "rel_hindu", "rel_muslim", "rel_christian", "rel_sikh", "rel_buddhist", "rel_jain", "rel_other",
         "rel_year", "workers_total", "work_participation", "w_cultivators", "w_ag_labourers",
         "w_household_industry", "w_other", "hh_electricity", "hh_tap_water", "hh_toilet"]
STR_COLS = {"district_id", "name", "admin1", "country", "lang_main"}
# official national census totals used for validation
OFFICIAL = {
    "PAK": (241_499_431, "PBS Census 2023 national total (excl. AJK & GB)"),
    "BGD": (165_158_616, "BBS PHC 2022 enumerated population (adjusted after PEC: 169,828,911)"),
    "NPL": (29_164_578, "NSO Nepal Census 2021 final total"),
    "LKA": (21_781_800, "DCS CPH 2024 total"),
    "BTN": (727_145, "NSB PHCB 2017 total"),
    "MDV": (515_132, "MBS Census 2022 resident population incl. foreigners"),
}


def main():
    parts = [gpd.read_file(WORK / f"{c}.gpkg") for c in ISO if (WORK / f"{c}.gpkg").exists()]
    g = pd.concat([p.to_crs(4326) for p in parts], ignore_index=True)
    g = gpd.GeoDataFrame(g, geometry="geometry", crs=4326)
    g["geometry"] = g.geometry.make_valid()
    assert g.district_id.is_unique, g.district_id[g.district_id.duplicated()]
    # extras (_work/extras_*.parquet keyed by district_id): fill schema columns that are NaN, add x_ columns
    for f in sorted(WORK.glob("extras_*.parquet")):
        e = pd.read_parquet(f).set_index("district_id")
        assert e.index.isin(g.district_id).all(), f
        for c in e.columns:
            v = g.district_id.map(e[c])
            if c in g.columns:
                g[c] = g[c].where(g[c].notna(), v)
            else:
                g[c] = v
    alb = g.to_crs(H.CRS_PROJ4)
    g["area_km2"] = alb.geometry.area / 1e6
    rp = alb.geometry.representative_point().to_crs(4326)
    g["x_lon"] = rp.x.round(5); g["x_lat"] = rp.y.round(5)
    for c in FIRST:
        if c not in g.columns:
            g[c] = np.nan
    g["x_pop_density"] = g.pop_total / g.area_km2
    g["x_urban_share"] = g.pop_urban / g.pop_total
    g["x_hh_size"] = g.pop_total / g.households
    if "x_disputed" in g:
        g["x_disputed"] = g.x_disputed.fillna(False).astype(bool)
    rest = sorted(c for c in g.columns if c not in FIRST and c != "geometry")
    df = pd.DataFrame(g[FIRST + rest])
    for c in df.columns:
        if c in STR_COLS or df[c].dtype == object and c.startswith("x_") and df[c].map(lambda v: isinstance(v, str)).any():
            df[c] = df[c].astype("string")
        elif c not in ("x_disputed",) and df[c].dtype == object:
            df[c] = pd.to_numeric(df[c], errors="coerce")
    df["census_year"] = df.census_year.astype("Int64")
    df["rel_year"] = pd.to_numeric(df.rel_year, errors="coerce").astype("Int64")
    order = {c: i for i, c in enumerate(ISO)}
    df = df.sort_values(["country", "district_id"], key=lambda s: s.map(order) if s.name == "country" else s).reset_index(drop=True)
    df.to_parquet(OUT / "districts.parquet", index=False)

    geo = g[["district_id", "name", "admin1", "country", "geometry"]].copy()
    geo["geometry"] = geo.geometry.simplify(0.002, preserve_topology=True)
    geo.to_file(OUT / "districts.geojson", driver="GeoJSON")

    w = H.polygons_to_hex_weights(g[["district_id", "geometry"]], "district_id")
    w.to_parquet(OUT / "hex_district_weights.parquet", index=False)

    val = {}
    for c in ISO:
        s = df[df.country == c]
        off, note = OFFICIAL[c]
        val[c] = {"rows": int(len(s)), "pop_sum": float(s.pop_total.sum()), "official": off, "official_note": note,
                  "diff_pct": round(100 * (s.pop_total.sum() - off) / off, 3),
                  "area_km2": round(float(s.area_km2.sum()), 1),
                  "coverage": {k: int(s[k].notna().sum()) for k in FIRST[5:]}}
    pk = df[df.country == "PAK"]
    val["PAK"]["pop_sum_excl_ajk_gb"] = float(pk[~pk.x_disputed].pop_total.sum())
    val["PAK"]["diff_pct"] = round(100 * (val["PAK"]["pop_sum_excl_ajk_gb"] - OFFICIAL["PAK"][0]) / OFFICIAL["PAK"][0], 3)
    val["hex_weights"] = {"rows": int(len(w)), "districts": int(w.district_id.nunique()),
                          "hexes": int(w.hex_id.nunique())}
    (OUT / "validation.json").write_text(json.dumps(val, indent=1))
    print(json.dumps({k: {kk: vv for kk, vv in v.items() if kk != "coverage"} for k, v in val.items()}, indent=1))


if __name__ == "__main__":
    main()
