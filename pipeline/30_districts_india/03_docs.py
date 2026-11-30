"""Write columns.json for the India district outputs (run after 02_extras.py)."""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent)); sys.path.insert(0, str(HERE))
import importlib
import pandas as pd
from lib import hexgrid as H  # noqa: E402

ex = importlib.import_module("02_extras")
core = importlib.import_module("01_core")
OUT = H.INTERIM / "districts" / "india"

PCA = ["census2011_pca", "pigshell_mirror"]
REL = ["census2011_c01", "danofer_mirror"]
HL = ["census2011_hlpca", "pigshell_mirror"]
B18 = ["census2011_b18"]
C16 = ["census2011_c16"]
NF = ["nfhs5_district", "nfhs5_mirror"]
GEO = ["datameet_census2011_districts"]


def c(label, unit, desc, sources, year=2011):
    return {"label": label, "unit": unit, "desc": desc, "year": year, "sources": sources}


M = {
    "district_id": c("District ID", "", "IND-2011-<Census 2011 district code (1-640)>", PCA),
    "census_code": c("Census 2011 district code", "", "Census of India 2011 all-India district code (1-640)", PCA),
    "name": c("District", "", "Census 2011 district name", PCA),
    "admin1": c("State/UT (2011)", "", "State or Union Territory as of Census 2011 (Telangana inside Andhra Pradesh; Ladakh inside Jammu & Kashmir)", PCA),
    "country": c("Country", "ISO3", "IND", []),
    "census_year": c("Census year", "year", "Year of population figures", PCA),
    "state_code": c("Census 2011 state code", "", "", PCA),
    "pop_total": c("Population", "persons", "Total population, Census 2011 PCA", PCA),
    "pop_male": c("Male population", "persons", "", PCA),
    "pop_female": c("Female population", "persons", "", PCA),
    "pop_urban": c("Urban population", "persons", "Population of statutory + census towns", PCA),
    "area_km2": c("Area", "km²", "Area of the boundary polygon in Albers equal-area (not the census-reported area; Leh polygon includes Aksai Chin, see NOTES)", GEO),
    "households": c("Households", "count", "Number of households (PCA No_HH)", PCA),
    "literacy_rate": c("Literacy rate", "%", "Literates / population aged 7+", PCA),
    "literacy_male": c("Male literacy", "%", "Male literates / males aged 7+", PCA),
    "literacy_female": c("Female literacy", "%", "Female literates / females aged 7+", PCA),
    "sex_ratio": c("Sex ratio", "females per 1000 males", "", PCA),
    "rel_hindu": c("Hindu", "share 0-1", "Share of population, Census 2011 C-01", REL),
    "rel_muslim": c("Muslim", "share 0-1", "", REL),
    "rel_christian": c("Christian", "share 0-1", "", REL),
    "rel_sikh": c("Sikh", "share 0-1", "", REL),
    "rel_buddhist": c("Buddhist", "share 0-1", "", REL),
    "rel_jain": c("Jain", "share 0-1", "", REL),
    "rel_other": c("Other / not stated", "share 0-1", "Other religions & persuasions + religion not stated (so rel_* sum to 1)", REL),
    "rel_year": c("Religion data year", "year", "", REL),
    "x_rel_other_religions": c("Other religions", "share 0-1", "Other religions & persuasions (incl. tribal religions e.g. Sarna, Donyi-Polo)", REL),
    "x_rel_not_stated": c("Religion not stated", "share 0-1", "", REL),
    "workers_total": c("Workers", "persons", "Main + marginal workers", PCA),
    "work_participation": c("Work participation rate", "%", "Workers / total population", PCA),
    "w_cultivators": c("Cultivators", "share of workers 0-1", "Main+marginal cultivators / all workers", PCA),
    "w_ag_labourers": c("Agricultural labourers", "share of workers 0-1", "", PCA),
    "w_household_industry": c("Household industry workers", "share of workers 0-1", "", PCA),
    "w_other": c("Other workers", "share of workers 0-1", "All other workers (industry, services, plantations, etc.)", PCA),
    "hh_electricity": c("Electric lighting", "share of households 0-1", "Main source of lighting: electricity (HLPCA)", HL),
    "hh_tap_water": c("Tap water", "share of households 0-1", "Main source of drinking water: tap water from treated + untreated source (any location)", HL),
    "hh_toilet": c("Latrine within premises", "share of households 0-1", "Households having a latrine facility within the premises", HL),
    "x_urban_share": c("Urban share", "share 0-1", "pop_urban / pop_total", PCA),
    "x_sc_share": c("Scheduled Castes", "share 0-1", "SC population / total", PCA),
    "x_st_share": c("Scheduled Tribes", "share 0-1", "ST population / total", PCA),
    "x_child_0_6_share": c("Children 0-6", "share 0-1", "Population aged 0-6 / total", PCA),
    "x_child_sex_ratio": c("Child sex ratio (0-6)", "girls per 1000 boys", "", PCA),
    "x_main_workers": c("Main workers", "persons", "Worked 6+ months in reference year", PCA),
    "x_marginal_workers": c("Marginal workers", "persons", "Worked < 6 months", PCA),
    "x_female_work_participation": c("Female work participation", "%", "Female workers / female population", PCA),
    "x_hh_size": c("Persons per household", "persons", "pop_total / households", PCA),
    "x_pop_density": c("Population density", "persons/km²", "pop_total / area_km2 (polygon area)", PCA + GEO),
    "x_name_map": c("Name in boundary file", "", "District name as spelled in the datameet boundary file", GEO),
    "x_lon": c("Longitude (interior point)", "deg", "Representative interior point of the polygon", GEO),
    "x_lat": c("Latitude (interior point)", "deg", "", GEO),
    "lang_main": c("Main language", "", "Language (Census 'language' grouping of mother tongues, e.g. Hindi incl. Bhojpuri) with most speakers as mother tongue, C-16", C16),
    "lang_main_share": c("Main language share", "share 0-1", "Speakers of lang_main / total population", C16),
    "x_lang_second": c("Second language", "", "Second-largest language group (mother tongue)", C16),
    "x_lang_second_share": c("Second language share", "share 0-1", "", C16),
    "x_mother_tongue_main": c("Main mother tongue", "", "Most common individual mother tongue (finer than language, e.g. Bhojpuri, Bauti)", C16),
    "x_mother_tongue_main_share": c("Main mother tongue share", "share 0-1", "", C16),
    "x_lang_count_1pct": c("Languages >= 1%", "count", "Number of language groups each spoken by >= 1% of the district as mother tongue", C16),
    "emp_nonfarm_total": c("Non-farm workers", "persons", "B-18 universe: main + marginal workers other than cultivators and agricultural labourers (= household industry + other workers)", B18),
    "emp_manufacturing": c("Manufacturing workers", "persons", "NIC 2008 divisions 10-33, main + marginal, incl. household industry", B18),
    "x_emp_main_nonfarm": c("Non-farm main workers", "persons", "Main workers only in the B-18 universe", B18),
    "emp_cultivators": c("Cultivators", "persons", "Main+marginal cultivators (PCA)", PCA),
    "emp_ag_labourers": c("Agricultural labourers", "persons", "Main+marginal agricultural labourers (PCA)", PCA),
    "emp_agriculture": c("Agriculture workers (all)", "persons", "Cultivators + agricultural labourers (PCA) + agri-allied NIC 01-03 workers (B-18)", PCA + B18),
    "x_nfhs_n_districts": c("NFHS-5 districts averaged", "count", "Number of NFHS-5 (2019-21) districts mapped to this 2011 district (simple average when > 1)", NF, 2020),
}
HL_LABELS = {
    "x_hh_tap_treated": "Tap water from treated source", "x_hh_water_within_premises": "Drinking water within premises",
    "x_hh_handpump_tubewell": "Handpump / tubewell water", "x_hh_open_defecation": "No latrine: open defecation",
    "x_hh_flush_toilet": "Flush/pour-flush latrine", "x_hh_lpg_png": "Cooking with LPG/PNG", "x_hh_firewood": "Cooking with firewood",
    "x_hh_kerosene_lighting": "Kerosene lighting", "x_hh_banking": "Availing banking services", "x_hh_tv": "Television",
    "x_hh_radio": "Radio/transistor", "x_hh_computer_internet": "Computer/laptop with internet", "x_hh_computer": "Computer/laptop (any)",
    "x_hh_phone_any": "Telephone (landline or mobile)", "x_hh_mobile": "Mobile phone", "x_hh_bicycle": "Bicycle",
    "x_hh_two_wheeler": "Scooter/motorcycle/moped", "x_hh_car": "Car/jeep/van", "x_hh_no_assets": "None of the specified assets",
    "x_hh_owned": "Owned house", "x_hh_rented": "Rented house", "x_hh_concrete_roof": "Concrete roof",
    "x_hh_permanent_house": "Permanent (pucca) house", "x_hh_good_condition": "House in good condition",
    "x_hh_closed_drainage": "Closed drainage", "x_hh_bathroom": "Bathroom within premises",
}


def main():
    df = pd.read_parquet(OUT / "districts.parquet")
    cols = {}
    for k, v in core.HL_MAP.items():
        if k in HL_LABELS:
            M[k] = c(HL_LABELS[k], "share of households 0-1", f"HLPCA (HH-14 summary) field(s) {'+'.join(v)} / 100", HL)
    for k, (rng, desc) in ex.EMP_SECTORS.items():
        M[f"emp_{k}"] = c(desc.split(" (")[0], "persons", desc + "; main + marginal workers; Census 2011 B-18", B18)
    for k, ind in ex.NFHS_IND.items():
        unit = "females per 1000 males" if k in ex.NFHS_NOT_PCT else "share 0-1"
        M[k] = c(ind.replace(" (%)", ""), unit, f"NFHS-5 (2019-21) district factsheet: '{ind}'. NFHS-5 districts (2017 boundaries) mapped to 2011 districts via nfhs5_crosswalk.csv; simple average when several", NF, 2020)
    for col in df.columns:
        m = dict(M.get(col, c(col, "", "", [])))
        m["coverage"] = round(float(df[col].notna().mean()), 4)
        cols[col] = m
    missing = [k for k in df.columns if k not in M]
    assert not missing, missing
    out = {"districts.parquet": cols,
           "hex_district_weights.parquet": {
               "hex_id": c("Hex", "", "grid hex", GEO), "district_id": c("District", "", "", GEO),
               "area_km2": c("Overlap area", "km²", "Area of hex ∩ district polygon (Albers)", GEO),
               "frac_of_hex": c("Fraction of hex", "0-1", "overlap / hex area", GEO),
               "frac_of_poly": c("Fraction of district", "0-1", "overlap / district polygon area", GEO)},
           "districts.geojson": {"district_id": c("District", "", "EPSG:4326 polygons simplified 0.002°; props district_id,name,admin1", GEO)},
           "nfhs5_crosswalk.csv": {"nfhs_district": c("NFHS-5 district", "", "707 NFHS-5 districts -> census_code (2011)", NF, 2020)}}
    (OUT / "columns.json").write_text(json.dumps(out, indent=1, ensure_ascii=False))
    print(len(cols), "columns documented")


if __name__ == "__main__":
    main()
