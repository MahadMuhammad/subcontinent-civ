"""DHS Program STATcompiler API: region-level (admin-1) health indicators attached to every
district of that region (x_dhs_* columns; x_dhs_region names the survey region).
BGD 2022 DHS (divisions), NPL 2022 DHS (provinces), PAK 2017-18 DHS (provinces/regions incl. AJK,
GB, ex-FATA).  No DHS for Sri Lanka or Bhutan; Maldives 2016-17 DHS regions not mapped (region
membership of atolls not published in the API).  Output: _work/extras_dhs.parquet"""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa
import pandas as pd, geopandas as gpd

OUT = H.INTERIM / "districts" / "rest"; RAW = OUT / "raw" / "dhs"; WORK = OUT / "_work"
IND = {"CN_NUTS_C_HA2": "x_dhs_stunting_pct", "RH_DELP_C_DHF": "x_dhs_institutional_births_pct",
       "CM_ECMR_C_U5M": "x_dhs_u5_mortality"}
SURVEYS = {"BGD": "BD2022DHS", "NPL": "NP2022DHS", "PAK": "PK2017DHS"}
EX_FATA = {"BAJAUR", "KHYBER", "KURRAM", "MOHMAND", "NORTH WAZIRISTAN", "SOUTH WAZIRISTAN", "ORAKZAI"}


def fetch(survey):
    dest = RAW / f"{survey}.json"
    url = (f"https://api.dhsprogram.com/rest/dhs/data?countryIds={survey[:2]}&indicatorIds={','.join(IND)}"
           f"&surveyIds={survey}&breakdown=subnational&perpage=1000&f=json")
    H.fetch(url, dest, min_bytes=100)
    rows = json.loads(dest.read_text())["Data"]
    out = {}
    pref = {"Five years preceding the survey": 0, "Three years preceding the survey": 1,
            "Ten years preceding the survey": 0, "": 0, "Two years preceding the survey": 2}
    for r in rows:
        reg = r["CharacteristicLabel"].lstrip(".")
        k = (reg, r["IndicatorId"])
        p = pref.get(r.get("ByVariableLabel") or "", 5)
        if k not in out or p < out[k][0]:
            out[k] = (p, r["Value"])
    df = pd.DataFrame([(k[0], IND[k[1]], v[1]) for k, v in out.items()], columns=["region", "col", "val"])
    return df.pivot(index="region", columns="col", values="val")


def region_of(row):
    c, a1, name = row.country, row.admin1, str(row["name"]).upper()
    if c == "BGD":
        return a1.replace(" Division", "")
    if c == "NPL":
        return a1.replace(" Province", " province").replace("Sudur Paschim", "Sudurpashchim")
    if c == "PAK":
        if a1 == "Azad Jammu and Kashmir":
            return "Azad, Jammu and Kashmir"
        if a1 == "Gilgit-Baltistan":
            return "Gilgit Baltistan"
        if a1 == "Islamabad":
            return "Islamabad (ICT)"
        if a1 == "Punjab":
            return "Punjab excluding Islamabad (ICT)"
        if a1 == "Khyber Pakhtunkhwa" and name in EX_FATA:
            return "Federally Administered Tribal Areas"
        return a1


def main():
    frames = []
    for iso, sv in SURVEYS.items():
        t = fetch(sv)
        d = gpd.read_file(WORK / f"{iso}.gpkg", ignore_geometry=True)[["district_id", "name", "admin1", "country"]]
        d["x_dhs_region"] = d.apply(region_of, axis=1)
        miss = set(d.x_dhs_region) - set(t.index)
        assert not miss, (iso, miss, list(t.index))
        d = d.join(t, on="x_dhs_region")
        d["x_dhs_survey"] = sv
        frames.append(d.drop(columns=["name", "admin1", "country"]))
    e = pd.concat(frames, ignore_index=True)
    e.to_parquet(WORK / "extras_dhs.parquet", index=False)
    print(e.groupby("x_dhs_survey").size(), e.describe().T)


if __name__ == "__main__":
    main()
