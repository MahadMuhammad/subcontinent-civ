"""India districts (Census 2011 vintage) — core table: boundaries + PCA + religion + housing.

Outputs (data/interim/districts/india/):
  core.parquet            core columns (re-used by 02_extras.py)
  districts.parquet       full table (rewritten by 02_extras.py when extras are added)
  districts.geojson       EPSG:4326, simplified ~0.002 deg
  hex_district_weights.parquet
Raw downloads are cached in data/interim/districts/india/raw/ (this agent may only write
inside its own folders; the contract's data/raw/<source_id>/ would be the usual place).
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa: E402

import numpy as np
import pandas as pd
import geopandas as gpd

OUT = H.INTERIM / "districts" / "india"
RAW = OUT / "raw"
RAW_GH = "https://raw.githubusercontent.com"

STATES_2011 = {
    1: "Jammu & Kashmir", 2: "Himachal Pradesh", 3: "Punjab", 4: "Chandigarh", 5: "Uttarakhand",
    6: "Haryana", 7: "NCT of Delhi", 8: "Rajasthan", 9: "Uttar Pradesh", 10: "Bihar", 11: "Sikkim",
    12: "Arunachal Pradesh", 13: "Nagaland", 14: "Manipur", 15: "Mizoram", 16: "Tripura",
    17: "Meghalaya", 18: "Assam", 19: "West Bengal", 20: "Jharkhand", 21: "Odisha",
    22: "Chhattisgarh", 23: "Madhya Pradesh", 24: "Gujarat", 25: "Daman & Diu",
    26: "Dadra & Nagar Haveli", 27: "Maharashtra", 28: "Andhra Pradesh", 29: "Karnataka", 30: "Goa",
    31: "Lakshadweep", 32: "Kerala", 33: "Tamil Nadu", 34: "Puducherry",
    35: "Andaman & Nicobar Islands",
}


def download():
    for ext in ["shp", "shx", "dbf", "prj"]:
        H.fetch(f"{RAW_GH}/datameet/maps/master/Districts/Census_2011/2011_Dist.{ext}",
                RAW / "datameet_maps" / f"2011_Dist.{ext}")
    for f in ["pca-full.csv", "pca-colnames.csv", "hlpca-full.csv"]:
        H.fetch(f"{RAW_GH}/pigshell/india-census-2011/master/{f}", RAW / "pigshell" / f)
    H.fetch(f"{RAW_GH}/nishusharma1608/India-Census-2011-Analysis/master/india-districts-census-2011.csv",
            RAW / "kaggle_danofer" / "india-districts-census-2011.csv")


def load_pca():
    p = pd.read_csv(RAW / "pigshell" / "pca-full.csv", dtype={"State": str, "District": str})
    p["code"] = p["District"].astype(int)
    tot = p[p.TRU == "Total"].set_index("code")
    urb = p[p.TRU == "Urban"].set_index("code")
    df = pd.DataFrame(index=tot.index)
    df["census_name"] = tot["Name"]
    df["state_code"] = tot["State"].astype(int)
    df["pop_total"] = tot.TOT_P
    df["pop_male"] = tot.TOT_M
    df["pop_female"] = tot.TOT_F
    df["pop_urban"] = urb.TOT_P.reindex(df.index).fillna(0)
    df["households"] = tot.No_HH
    pop7 = tot.TOT_P - tot.P_06
    df["literacy_rate"] = 100 * tot.P_LIT / pop7
    df["literacy_male"] = 100 * tot.M_LIT / (tot.TOT_M - tot.M_06)
    df["literacy_female"] = 100 * tot.F_LIT / (tot.TOT_F - tot.F_06)
    df["sex_ratio"] = 1000 * tot.TOT_F / tot.TOT_M
    df["workers_total"] = tot.TOT_WORK_P
    df["work_participation"] = 100 * tot.TOT_WORK_P / tot.TOT_P
    w = tot.TOT_WORK_P
    df["w_cultivators"] = (tot.MAIN_CL_P + tot.MARG_CL_P) / w
    df["w_ag_labourers"] = (tot.MAIN_AL_P + tot.MARG_AL_P) / w
    df["w_household_industry"] = (tot.MAIN_HH_P + tot.MARG_HH_P) / w
    df["w_other"] = (tot.MAIN_OT_P + tot.MARG_OT_P) / w
    # extras from PCA
    df["x_urban_share"] = df.pop_urban / df.pop_total
    df["x_sc_share"] = tot.P_SC / tot.TOT_P
    df["x_st_share"] = tot.P_ST / tot.TOT_P
    df["x_child_0_6_share"] = tot.P_06 / tot.TOT_P
    df["x_child_sex_ratio"] = 1000 * tot.F_06 / tot.M_06
    df["x_main_workers"] = tot.MAINWORK_P
    df["x_marginal_workers"] = tot.MARGWORK_P
    df["x_female_work_participation"] = 100 * tot.TOT_WORK_F / tot.TOT_F
    df["x_hh_size"] = tot.TOT_P / tot.No_HH
    return df


def load_religion():
    d = pd.read_csv(RAW / "kaggle_danofer" / "india-districts-census-2011.csv").set_index("District code")
    pop = d.Population
    r = pd.DataFrame(index=d.index)
    r["rel_hindu"] = d.Hindus / pop
    r["rel_muslim"] = d.Muslims / pop
    r["rel_christian"] = d.Christians / pop
    r["rel_sikh"] = d.Sikhs / pop
    r["rel_buddhist"] = d.Buddhists / pop
    r["rel_jain"] = d.Jains / pop
    r["rel_other"] = (d.Others_Religions + d.Religion_Not_Stated) / pop
    r["x_rel_other_religions"] = d.Others_Religions / pop
    r["x_rel_not_stated"] = d.Religion_Not_Stated / pop
    r["rel_year"] = 2011
    r["_pop_check"] = pop
    return r


HL_MAP = {  # HLPCA (HH-14 summary) percentages of households, Total (rural+urban)
    "hh_electricity": ["MSL_Electricty"],
    "hh_tap_water": ["DW_TFTS", "DW_TFUS"],
    "hh_toilet": ["Latrine_premise"],
    "x_hh_tap_treated": ["DW_TFTS"],
    "x_hh_water_within_premises": ["Within_premises"],
    "x_hh_handpump_tubewell": ["DW_Handpump", "DW_TB"],
    "x_hh_open_defecation": ["Alternative_Source_Open"],
    "x_hh_flush_toilet": ["Latrine_PSS", "Latrine_ST", "Latrine_OS"],
    "x_hh_lpg_png": ["Cooking_LPG_PNG"],
    "x_hh_firewood": ["Cooking_FW"],
    "x_hh_kerosene_lighting": ["MSL_Kerosene"],
    "x_hh_banking": ["TNHAB"],
    "x_hh_tv": ["assets_Tel"],
    "x_hh_radio": ["assets_RT"],
    "x_hh_computer_internet": ["assets_CL_WI"],
    "x_hh_computer": ["assets_CL_WI", "assets_CLWI"],
    "x_hh_phone_any": ["assets_TM_LO", "assets_TM_MO", "assets_TM_Both"],
    "x_hh_mobile": ["assets_TM_MO", "assets_TM_Both"],
    "x_hh_bicycle": ["assets_Bicycle"],
    "x_hh_two_wheeler": ["assets_SMM"],
    "x_hh_car": ["assets_CJV"],
    "x_hh_no_assets": ["None_AS"],
    "x_hh_owned": ["O_status_O"],
    "x_hh_rented": ["O_status_R"],
    "x_hh_concrete_roof": ["Material_Roof_Concrete"],
    "x_hh_permanent_house": ["Permanents"],
    "x_hh_good_condition": ["Total Number of Good"],
    "x_hh_closed_drainage": ["Waste_water_CD"],
    "x_hh_bathroom": ["Households_Bathroom"],
}


def load_hlpca():
    h = pd.read_csv(RAW / "pigshell" / "hlpca-full.csv", dtype=str)
    h = h[h["Rural/Urban"] == "Total"].copy()
    h["code"] = h["District Code"].astype(int)
    h = h.set_index("code")
    out = pd.DataFrame(index=h.index)
    for k, cols in HL_MAP.items():
        out[k] = sum(pd.to_numeric(h[c], errors="coerce") for c in cols) / 100.0
    return out


def load_boundaries():
    g = gpd.read_file(RAW / "datameet_maps" / "2011_Dist.shp")
    g = g[g.censuscode > 0].copy()          # drop code 0 = "Data Not Available" (J&K areas not enumerated)
    g["geometry"] = g.geometry.make_valid()
    g = g.dissolve(by="censuscode", as_index=False)[["censuscode", "DISTRICT", "geometry"]]
    g["area_km2"] = g.to_crs(H.CRS_PROJ4).geometry.area / 1e6
    c = g.to_crs(H.CRS_PROJ4).geometry.representative_point()
    lon, lat = H.xy_to_lonlat(c.x.values, c.y.values)
    g["lon"], g["lat"] = lon, lat
    return g


def main():
    download()
    pca = load_pca()
    rel = load_religion()
    hl = load_hlpca()
    g = load_boundaries()
    assert len(pca) == 640 and set(pca.index) == set(rel.index) == set(hl.index) == set(g.censuscode)
    assert (rel["_pop_check"].reindex(pca.index) == pca.pop_total).all(), "religion/PCA population mismatch"
    df = pca.join(rel.drop(columns="_pop_check")).join(hl)
    df = df.join(g.set_index("censuscode")[["DISTRICT", "area_km2", "lon", "lat"]])
    df.index.name = "census_code"
    df = df.reset_index()
    df["district_id"] = "IND-2011-" + df.census_code.astype(str)
    df["name"] = (df.census_name.str.replace(r"\s+", " ", regex=True).str.strip()
                  .str.replace("Leh(Ladakh)", "Leh (Ladakh)", regex=False))
    df["admin1"] = df.state_code.map(STATES_2011)
    df["country"] = "IND"
    df["census_year"] = 2011
    df["x_pop_density"] = df.pop_total / df.area_km2
    df = df.rename(columns={"DISTRICT": "x_name_map", "lon": "x_lon", "lat": "x_lat"})
    first = ["district_id", "name", "admin1", "country", "census_year", "pop_total", "pop_male",
             "pop_female", "pop_urban", "area_km2", "households", "literacy_rate", "literacy_male",
             "literacy_female", "sex_ratio", "rel_hindu", "rel_muslim", "rel_christian", "rel_sikh",
             "rel_buddhist", "rel_jain", "rel_other", "rel_year", "workers_total", "work_participation",
             "w_cultivators", "w_ag_labourers", "w_household_industry", "w_other", "hh_electricity",
             "hh_tap_water", "hh_toilet"]
    rest = [c for c in df.columns if c not in first and c not in ("census_name",)]
    df = df[first + rest].sort_values("census_code").reset_index(drop=True)
    OUT.mkdir(parents=True, exist_ok=True)
    df.to_parquet(OUT / "core.parquet", index=False)
    df.to_parquet(OUT / "districts.parquet", index=False)

    gg = g.merge(df[["census_code", "district_id", "name", "admin1"]], left_on="censuscode",
                 right_on="census_code")[["district_id", "name", "admin1", "geometry"]]
    simp = gg.copy()
    simp["geometry"] = simp.geometry.simplify(0.002, preserve_topology=True)
    simp.to_file(OUT / "districts.geojson", driver="GeoJSON", COORDINATE_PRECISION=5)

    w = H.polygons_to_hex_weights(gg, "district_id")
    w.to_parquet(OUT / "hex_district_weights.parquet", index=False)
    print("rows", len(df), "pop", int(df.pop_total.sum()), "weights", len(w))


if __name__ == "__main__":
    main()
