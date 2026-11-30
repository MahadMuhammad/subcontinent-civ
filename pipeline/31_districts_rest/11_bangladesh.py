"""Bangladesh zilas: Population & Housing Census 2022 (BBS) district dataset published on HDX by
UNRCO Bangladesh; geometry HDX COD-AB adm2.  Output: _work/BGD.gpkg"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa
import numpy as np, pandas as pd, geopandas as gpd

OUT = H.INTERIM / "districts" / "rest"; RAW = OUT / "raw" / "hdx" / "bgd"; WORK = OUT / "_work"


def main():
    x = pd.read_excel(RAW / "bgd_bbs_census2022_admin02.xlsx")
    x.columns = [str(c).strip() for c in x.columns]
    c = lambda s: x[s].astype(float)
    pct = lambda s: x[s].astype(float) / 100.0
    d = pd.DataFrame({"district_id": "BGD-BD" + x.Division_Geocode.astype(int).map("{:02d}".format)
                      + x.District_Geocode.astype(int).map("{:02d}".format)})
    d["name"] = x.District.str.strip(); d["admin1"] = x.Division.str.strip() + " Division"
    d["country"] = "BGD"; d["census_year"] = 2022
    d["pop_total"] = c("Population_Total")
    d["pop_male"] = c("Population by Sex, Dist & Loca_Population_Male_#")
    d["pop_female"] = c("Population by Sex, Dist & Loca_Population_Female_#")
    d["x_pop_hijra"] = c("Population by Sex, Dist & Loca_Population_Hijra_#")
    d["pop_urban"] = c("Population by Sex, Dist & Loca_Population_Urban_Total_#")
    d["households"] = c("Household_Total")
    d["literacy_rate"] = c("Literacy Rate_7year+_Overall")
    d["literacy_male"] = c("Literacy Rate_7year+_Male")
    d["literacy_female"] = c("Literacy Rate_7year+_Female")
    d["sex_ratio"] = 1000 * d.pop_female / d.pop_male
    rt = sum(c(f"Population by Religion, Sex_# Total_{r}") for r in ["Muslim", "Hindu", "Christian", "Buddhist", "Others"])
    for r, col in [("muslim", "Muslim"), ("hindu", "Hindu"), ("christian", "Christian"), ("buddhist", "Buddhist"), ("other", "Others")]:
        d[f"rel_{r}"] = c(f"Population by Religion, Sex_# Total_{col}") / rt
    d["rel_sikh"] = np.nan; d["rel_jain"] = np.nan; d["rel_year"] = 2022
    emp = c("Total_Employed_Population_#")
    d["workers_total"] = emp
    d["work_participation"] = 100 * emp / d.pop_total
    ag = c("Employed Population by Sector_Total_Agriculture_#")
    ind = c("Employed Population by Sector_Total_Industry_#")
    srv = c("Employed Population by Sector_Total_Service_#")
    tot = ag + ind + srv
    d["w_cultivators"] = ag / tot
    d["w_ag_labourers"] = np.nan
    d["w_household_industry"] = np.nan
    d["w_other"] = (ind + srv) / tot
    # emp_* are COUNTS of employed persons (QA I15; shares were stored before 2026-11-26)
    d["emp_agriculture"] = ag; d["emp_industry"] = ind; d["emp_services"] = srv
    d["hh_electricity"] = 1 - pct("Main Source of Electricity_No Electricity Connection_%")
    d["x_hh_grid_electricity"] = pct("Main Source of Electricity_National Grid_%")
    d["x_hh_solar_electricity"] = pct("Main Source of Electricity_Solar Power_%")
    d["hh_tap_water"] = pct("Main Source of Drinking Water_Tap/pipe (Supply)_%")
    d["x_hh_tubewell_water"] = pct("Main Source of Drinking Water_Tube-well (Deep/Shallow)_%")
    d["hh_toilet"] = 1 - pct("Toilet Facilities_Open Defecation/ No Latrine Available_%")
    safe = [k for k in x.columns if k.startswith("Toilet Facilities_Safe Disposal")]
    assert len(safe) == 3, safe
    d["x_hh_improved_toilet"] = sum(pct(k) for k in safe)
    d["x_hh_open_defecation"] = pct("Toilet Facilities_Open Defecation/ No Latrine Available_%")
    d["x_hh_firewood"] = pct("Main Source of Cooking Fuel_Wood/ Chalk/ Chopped Wood_%")
    d["x_hh_lpg_png"] = pct("Main Source of Cooking Fuel_Supply Gas_%") + pct("Main Source of Cooking Fuel_ LP Gas_%")
    d["x_hh_pucca_house"] = pct("Household by Structure_Pucca_%")
    d["x_internet_use_5plus"] = pct("%_Inernet_Total_5year+")
    d["x_mobile_phone_5plus"] = pct("%_Mobile Phone_Total_5year+")
    d["x_financial_account"] = pct("%_Have financial account_Overall")
    d["x_ethnic_pop_share"] = c("# Overall_Ethnic Population") / d.pop_total
    d["x_pop_slum"] = c("Population_Slum"); d["x_pop_floating"] = c("Population_Floating")
    d["x_disputed"] = False

    zp = OUT / "raw" / "hdx" / "bgd" / "bgd_admin_boundaries.shp.zip"
    g = gpd.read_file(f"zip://{zp}!bgd_admin2.shp")[["adm2_pcode", "adm2_name", "geometry"]]
    g["district_id"] = "BGD-" + g.adm2_pcode
    m = g[["district_id", "adm2_name", "geometry"]].merge(d, on="district_id", how="outer", indicator=True)
    bad = m[m._merge != "both"]
    assert bad.empty, bad[["district_id", "adm2_name", "name", "_merge"]]
    m = gpd.GeoDataFrame(m.drop(columns=["_merge", "adm2_name"]), geometry="geometry", crs=g.crs)
    m.to_file(WORK / "BGD.gpkg", driver="GPKG")
    print("BGD", len(m), "rows; pop", m.pop_total.sum())


if __name__ == "__main__":
    main()
