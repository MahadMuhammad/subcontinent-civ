"""India districts — extras: employment by NIC division (Census B-18), NFHS-5 (2019-21)
health indicators crosswalked to 2011 districts, mother tongue (Census C-16).
Reads core.parquet (from 01_core.py), writes districts.parquet + nfhs5_crosswalk.csv."""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE))
from lib import hexgrid as H  # noqa: E402
import nada  # noqa: E402
from b18_parse import parse_b18  # noqa: E402

import numpy as np
import pandas as pd
import geopandas as gpd

OUT = H.INTERIM / "districts" / "india"
RAW = OUT / "raw"

# ----------------------------------------------------------------- employment (B-18)
# NIC-2008 division ranges -> emp_<sector>.  Universe: main + marginal workers OTHER THAN
# cultivators & agricultural labourers (i.e. household-industry + other workers).
EMP_SECTORS = {
    "agri_allied": (range(1, 4), "Agriculture-allied: plantations, livestock, agri services, forestry, fishing (NIC 01-03; excludes cultivators & agricultural labourers)"),
    "mining": (range(5, 10), "Mining & quarrying (NIC 05-09)"),
    "mfg_food": (range(10, 13), "Manufacturing: food, beverages, tobacco incl. bidi (NIC 10-12)"),
    "mfg_textiles": (range(13, 15), "Manufacturing: textiles & wearing apparel (NIC 13-14)"),
    "mfg_leather": (range(15, 16), "Manufacturing: leather & footwear (NIC 15)"),
    "mfg_wood_paper": (range(16, 19), "Manufacturing: wood, paper, printing (NIC 16-18)"),
    "mfg_chemicals": (range(19, 21), "Manufacturing: coke, refined petroleum, chemicals (NIC 19-20)"),
    "mfg_pharma": (range(21, 22), "Manufacturing: pharmaceuticals (NIC 21)"),
    "mfg_rubber_plastics": (range(22, 23), "Manufacturing: rubber & plastics (NIC 22)"),
    "mfg_nonmetallic": (range(23, 24), "Manufacturing: non-metallic minerals - bricks, cement, glass, ceramics (NIC 23)"),
    "mfg_metals": (range(24, 26), "Manufacturing: basic metals & fabricated metal products (NIC 24-25)"),
    "mfg_electronics": (range(26, 28), "Manufacturing: computers, electronics, electrical equipment (NIC 26-27)"),
    "mfg_machinery": (range(28, 29), "Manufacturing: machinery & equipment n.e.c. (NIC 28)"),
    "mfg_vehicles": (range(29, 31), "Manufacturing: motor vehicles & other transport equipment (NIC 29-30)"),
    "mfg_other": (range(31, 34), "Manufacturing: furniture, jewellery & other manufacturing, repair/installation of machinery (NIC 31-33)"),
    "utilities": (range(35, 40), "Electricity, gas, water supply, sewerage, waste (NIC 35-39)"),
    "construction": (range(41, 44), "Construction (NIC 41-43)"),
    "trade": (range(45, 48), "Wholesale & retail trade, motor vehicle repair (NIC 45-47)"),
    "transport": (range(49, 54), "Transport, storage, post & courier (NIC 49-53)"),
    "hotels_restaurants": (range(55, 57), "Accommodation & food service (NIC 55-56)"),
    "media_telecom": (range(58, 62), "Publishing, film/TV, broadcasting, telecommunications (NIC 58-61)"),
    "it_services": (range(62, 64), "Computer programming, consultancy, information services (NIC 62-63)"),
    "finance": (range(64, 67), "Finance & insurance (NIC 64-66)"),
    "real_estate_business": (range(68, 83), "Real estate, professional/scientific/technical, administrative & support services (NIC 68-82)"),
    "public_admin": (range(84, 85), "Public administration & defence (NIC 84)"),
    "education": (range(85, 86), "Education (NIC 85)"),
    "health": (range(86, 89), "Human health & social work (NIC 86-88)"),
    "arts_recreation": (range(90, 94), "Arts, entertainment, recreation (NIC 90-93)"),
    "other_services": (range(94, 99), "Membership orgs, repair of household goods, personal services, domestic workers in households (NIC 94-98)"),
    "unclassified": (range(99, 100), "Blank / incomplete description / extraterritorial (census division 99; ~all unclassifiable)"),
}


def load_b18():
    files = nada.download_table("b18", "division", "B-18: Industrial classification of main workers and marginal workers other than cultivators and agricultural labourers by sex and by section, division and class (total)")
    fr = []
    for state, p in files:
        if state == "India":
            continue
        d = parse_b18(p)
        fr.append(d[d.census_code > 0])
    a = pd.concat(fr)
    a["w"] = a.main.fillna(0) + a.marginal.fillna(0)
    piv = a.pivot_table(index="census_code", columns="division", values="w", aggfunc="sum").fillna(0)
    out = pd.DataFrame(index=piv.index)
    out["emp_nonfarm_total"] = piv[0]
    for k, (rng, _) in EMP_SECTORS.items():
        cols = [c for c in rng if c in piv.columns]
        out[f"emp_{k}"] = piv[cols].sum(axis=1)
    out["emp_manufacturing"] = piv[[c for c in range(10, 34) if c in piv.columns]].sum(axis=1)
    out["x_emp_main_nonfarm"] = a[a.division == 0].set_index("census_code").main
    return out


# ----------------------------------------------------------------- language (C-16)
def load_c16():
    files = nada.download_table("c16", "mother tongue", "C-16: Population by mother tongue")
    fr = []
    for state, p in files:
        if state == "India":
            continue
        x = pd.read_excel(p, header=None, dtype=str)
        x = x[x[0].astype(str).str.match(r"^C\d{4}")]
        x = x[(x[2].str.strip() != "000") & (x[3].str.strip().isin(["00000", "0"]))]
        fr.append(pd.DataFrame({"census_code": pd.to_numeric(x[2]), "mt_code": x[5].str.strip(),
                                "name": x[6].str.strip(), "p": pd.to_numeric(x[7], errors="coerce")}))
    a = pd.concat(fr)
    a = a[~a.mt_code.str.endswith("999")]                      # "Others" residual rows
    lang = a[a.mt_code.str.endswith("000")].copy()
    lang["name"] = lang.name.str.replace(r"^\d+\s+", "", regex=True).str.title()
    lang = lang[lang.name != "Others"]
    mt = a[~a.mt_code.str.endswith("000")].copy()

    def top(df, k):
        df = df.sort_values(["census_code", "p"], ascending=[True, False])
        g = df.groupby("census_code")
        return g.nth(k).set_index("census_code")[["name", "p"]]

    out = pd.DataFrame(index=sorted(a.census_code.unique()))
    l1, l2 = top(lang, 0), top(lang, 1)
    out["lang_main"] = l1.name
    out["_lang_main_p"] = l1.p
    out["x_lang_second"] = l2.name
    out["_lang_second_p"] = l2.p
    m1 = top(mt, 0)
    out["x_mother_tongue_main"] = m1.name
    out["_mt_main_p"] = m1.p
    out["x_lang_count_1pct"] = lang.assign(tot=lang.groupby("census_code").p.transform("sum")) \
        .query("p >= 0.01 * tot").groupby("census_code").size()
    return out


# ----------------------------------------------------------------- NFHS-5
NFHS_IND = {  # x_ column: (indicator text, is_percent)
    "x_nfhs_stunting": "Children under 5 years who are stunted (height for age) (%)",
    "x_nfhs_wasting": "Children under 5 years who are wasted (weight for height) (%)",
    "x_nfhs_underweight": "Children under 5 years who are underweight (weight for age) (%)",
    "x_nfhs_child_anaemia": "Children age 6-59 months who are anaemic",
    "x_nfhs_women_anaemia": "All women age 15-49 years who are anaemic (%)",
    "x_nfhs_women_overweight": "Women who are overweight or obese",
    "x_nfhs_institutional_births": "Institutional births (%)",
    "x_nfhs_caesarean": "Births delivered by caesarean section (%)",
    "x_nfhs_full_vaccination": "Children age 12-23 months fully vaccinated based on information from either vaccination card or mother's recall (%)",
    "x_nfhs_women_literate": "Women who are literate (%)",
    "x_nfhs_women_10yr_school": "Women with 10 or more years of schooling (%)",
    "x_nfhs_child_marriage": "Women age 2024 years married before age 18 years (%)",
    "x_nfhs_pop_electricity": "Population living in households with electricity (%)",
    "x_nfhs_improved_water": "Population living in households with an improved drinkingwater source (%)",
    "x_nfhs_improved_sanitation": "Population living in households that use an improved sanitation facility (%)",
    "x_nfhs_clean_cooking_fuel": "Households using clean fuel for cooking (%)",
    "x_nfhs_health_insurance": "Households with any usual member covered under a health insurance/financing scheme (%)",
    "x_nfhs_birth_registration": "Children under age 5 years whose birth was registered with the civil authority (%)",
    "x_nfhs_pop_below15": "Population below age 15 years (%)",
    "x_nfhs_men_tobacco": "Men age 15 years and above who use any kind of tobacco (%)",
    "x_nfhs_men_alcohol": "Men age 15 years and above who consume alcohol (%)",
    "x_nfhs_women_high_bp": "Female Elevated blood pressure or taking medicine to control blood pressure (%)",
    "x_nfhs_men_high_bp": "Male Elevated blood pressure or taking medicine to control blood pressure (%)",
    "x_nfhs_sex_ratio_birth": "Sex ratio at birth for children born in the last five years (females per 1,000 males)",
}
NFHS_NOT_PCT = {"x_nfhs_sex_ratio_birth"}

# Districts created after 2011 (no 2011 name in the source) -> principal 2011 parent
# (state code 2011, census district name as in the 2011 boundary file).
NFHS_PARENT = {
    ("Arunachal Pradesh", "Kra Daadi"): (12, "Kurung Kumey"),
    ("Arunachal Pradesh", "Longding"): (12, "Tirap"),
    ("Arunachal Pradesh", "Namsai"): (12, "Lohit"),
    ("Arunachal Pradesh", "Siang"): (12, "West Siang"),
    ("Assam", "Biswanath"): (18, "Sonitpur"),
    ("Assam", "Charaideo"): (18, "Sivasagar"),
    ("Assam", "Hojai"): (18, "Nagaon"),
    ("Assam", "Majuli"): (18, "Jorhat"),
    ("Assam", "South Salmara Mancachar"): (18, "Dhubri"),
    ("Assam", "West Karbi Anglong"): (18, "Karbi Anglong"),
    ("Chhattisgarh", "Balod"): (22, "Durg"),
    ("Chhattisgarh", "Baloda Bazar"): (22, "Raipur"),
    ("Chhattisgarh", "Balrampur"): (22, "Surguja"),
    ("Chhattisgarh", "Bemetara"): (22, "Durg"),
    ("Chhattisgarh", "Gariyaband"): (22, "Raipur"),
    ("Chhattisgarh", "Kodagaon"): (22, "Bastar"),
    ("Chhattisgarh", "Mungeli"): (22, "Bilaspur"),
    ("Chhattisgarh", "Sukma"): (22, "Dakshin Bastar Dantewada"),
    ("Chhattisgarh", "Surajpur"): (22, "Surguja"),
    ("Gujarat", "Aravali"): (24, "Sabar Kantha"),
    ("Gujarat", "Botad"): (24, "Bhavnagar"),
    ("Gujarat", "Chhota Udaipur"): (24, "Vadodara"),
    ("Gujarat", "Devbhumi Dwarka"): (24, "Jamnagar"),
    ("Gujarat", "Gir Somnath"): (24, "Junagadh"),
    ("Gujarat", "Mahisagar"): (24, "Panch Mahals"),
    ("Gujarat", "Morbi"): (24, "Rajkot"),
    ("Haryana", "Dadri"): (6, "Bhiwani"),
    ("Madhya Pradesh", "Agar Malwa"): (23, "Shajapur"),
    ("Maharashtra", "Palghar"): (27, "Thane"),
    ("Meghalaya", "North Garo Hills"): (17, "East Garo Hills"),
    ("Meghalaya", "South West Garo Hills"): (17, "West Garo Hills"),
    ("Meghalaya", "South West Khasi Hills"): (17, "West Khasi Hills"),
    ("Meghalaya", "West Garo Hills"): (17, "West Garo Hills"),
    ("Meghalaya", "West Jaintia Hills"): (17, "Jaintia Hills"),
    ("Meghalaya", "East Jaintia Hills"): (17, "Jaintia Hills"),
    ("NCT of Delhi", "Shahdara"): (7, "East"),
    ("NCT of Delhi", "South East"): (7, "South"),
    ("Punjab", "Fazilka"): (3, "Firozpur"),
    ("Punjab", "Pathankot"): (3, "Gurdaspur"),
    ("Telangana", "Bhadradri Kothagudem"): (28, "Khammam"),
    ("Telangana", "Jagitial"): (28, "Karimnagar"),
    ("Telangana", "Jangoan"): (28, "Warangal"),
    ("Telangana", "Jayashankar Bhupalapally"): (28, "Warangal"),
    ("Telangana", "Jogulamba Gadwal"): (28, "Mahbubnagar"),
    ("Telangana", "Kamareddy"): (28, "Nizamabad"),
    ("Telangana", "Komaram Bheem Asifabad"): (28, "Adilabad"),
    ("Telangana", "Mahabubabad"): (28, "Warangal"),
    ("Telangana", "Mancherial"): (28, "Adilabad"),
    ("Telangana", "MedchalMalkajgiri"): (28, "Rangareddy"),
    ("Telangana", "Nagarkurnool"): (28, "Mahbubnagar"),
    ("Telangana", "Nirmal"): (28, "Adilabad"),
    ("Telangana", "Peddapalli"): (28, "Karimnagar"),
    ("Telangana", "Rajanna Sircilla"): (28, "Karimnagar"),
    ("Telangana", "Sangareddy"): (28, "Medak"),
    ("Telangana", "Siddipet"): (28, "Medak"),
    ("Telangana", "Suryapet"): (28, "Nalgonda"),
    ("Telangana", "Vikarabad"): (28, "Rangareddy"),
    ("Telangana", "Wanaparthy"): (28, "Mahbubnagar"),
    ("Telangana", "Yadadri Bhuvanagiri"): (28, "Nalgonda"),
    ("Tripura", "Gomati"): (16, "South Tripura"),
    ("Tripura", "Khowai"): (16, "West Tripura"),
    ("Tripura", "Sepahijala"): (16, "West Tripura"),
    ("Tripura", "Unakoti"): (16, "North Tripura"),
    ("Uttar Pradesh", "Amethi"): (9, "Sultanpur"),
    ("Uttar Pradesh", "Hapur"): (9, "Ghaziabad"),
    ("Uttar Pradesh", "Sambhal"): (9, "Moradabad"),
    ("Uttar Pradesh", "Shamli"): (9, "Muzaffarnagar"),
    ("West Bengal", "Purba Barddhaman"): (19, "Barddhaman"),   # source mis-tags it as Paschim Medinipur
}


NAME_ALIAS = {"nellore": "sripottisriramulunellore", "cuddapah": "ysr", "eastsikkim": "east",
              "dholpur": "dhaulpur", "jhunjhunu": "jhunjhunun", "dantewada": "dakshinbastardantewada"}


def _norm(s):
    return re.sub(r"[^a-z]", "", str(s).lower())


def load_nfhs():
    p = H.fetch("https://raw.githubusercontent.com/SaiSiddhardhaKalla/NFHS/main/India.csv",
                RAW / "nfhs5" / "India.csv", min_bytes=1_000_000)
    d = pd.read_csv(p, low_memory=False)
    d["State"] = d.State.str.strip()
    d["District"] = d.District.str.strip()
    d = d[d.District != "Data Not Available"]
    d["DISTRICT"] = d.DISTRICT.fillna("")
    # the mirror has a few stray rows with a wrong 2011 tag and one block (Saraikela-Kharsawan)
    # under a wrong district label: key each NFHS district by (State, District, 2011 tag) and
    # keep only keys that carry a full factsheet (>= 50 indicator rows).
    n = d.groupby(["State", "District", "DISTRICT"]).Indicator.transform("size")
    d = d[n >= 50].copy()
    d["key"] = d.State + "|" + d.District + "|" + d.DISTRICT
    shp = gpd.read_file(RAW / "datameet_maps" / "2011_Dist.shp", ignore_geometry=True)
    shp = shp[shp.censuscode > 0]
    lut = {(int(r.ST_CEN_CD), _norm(r.DISTRICT)): int(r.censuscode) for r in shp.itertuples()}
    keys = d[["key", "State", "ST_CEN_CD", "District", "DISTRICT"]].drop_duplicates("key")
    rows = []
    for r in keys.itertuples():
        st = 28 if r.State == "Telangana" else int(r.ST_CEN_CD)
        if (r.State, r.District) in NFHS_PARENT:
            st2, nm = NFHS_PARENT[(r.State, r.District)]
            code, how = lut.get((st2, _norm(nm))), "post-2011 district -> principal 2011 parent"
        elif r.DISTRICT:
            code = None
            for nm in (r.DISTRICT.rsplit("_", 1)[0], r.District):
                n_ = _norm(nm)
                code = lut.get((st, n_)) or lut.get((st, NAME_ALIAS.get(n_, n_)))
                if code:
                    break
            how = "same/renamed district (2011 name from source)"
        else:
            code, how = None, "unmatched"
        name = r.District if not r.DISTRICT.lower().startswith("saraikela") else "Saraikela-Kharsawan"
        rows.append((r.key, r.State, name, code, how))
    cw = pd.DataFrame(rows, columns=["key", "nfhs_state", "nfhs_district", "census_code", "method"])
    assert cw.census_code.notna().all(), cw[cw.census_code.isna()]
    cw["census_code"] = cw.census_code.astype(int)
    cw["n_nfhs_in_2011"] = cw.groupby("census_code").nfhs_district.transform("count")
    cw.drop(columns="key").to_csv(OUT / "nfhs5_crosswalk.csv", index=False)

    inv = {v: k for k, v in NFHS_IND.items()}
    d = d[d.Indicator.isin(inv)].copy()
    d["col"] = d.Indicator.map(inv)
    d["val"] = pd.to_numeric(d["NFHS 5"], errors="coerce")
    d = d.merge(cw[["key", "census_code"]], on="key")
    # first average duplicate rows of the same NFHS district, then simple-average NFHS districts
    # that map to the same 2011 district
    per = d.groupby(["census_code", "key", "col"]).val.mean().reset_index()
    out = per.groupby(["census_code", "col"]).val.mean().unstack()
    for c in out.columns:
        if c not in NFHS_NOT_PCT:
            out[c] = out[c] / 100.0
    out["x_nfhs_n_districts"] = cw.groupby("census_code").size()
    return out, cw


def main():
    core = pd.read_parquet(OUT / "core.parquet").set_index("census_code")
    b18 = load_b18()
    c16 = load_c16()
    nf, cw = load_nfhs()
    df = core.join(b18).join(c16).join(nf)
    # agriculture total incl. cultivators/ag labourers from PCA, for a full worker composition
    df["emp_cultivators"] = (df.workers_total * df.w_cultivators).round()
    df["emp_ag_labourers"] = (df.workers_total * df.w_ag_labourers).round()
    df["emp_agriculture"] = df.emp_cultivators + df.emp_ag_labourers + df.emp_agri_allied
    df["lang_main_share"] = df._lang_main_p / df.pop_total
    df["x_lang_second_share"] = df._lang_second_p / df.pop_total
    df["x_mother_tongue_main_share"] = df._mt_main_p / df.pop_total
    df = df.drop(columns=[c for c in df.columns if c.startswith("_")])
    df = df.reset_index()
    df.to_parquet(OUT / "districts.parquet", index=False)
    print(df.shape, "nfhs 2011 districts covered:", df.x_nfhs_stunting.notna().sum(),
          "b18:", df.emp_nonfarm_total.notna().sum(), "c16:", df.lang_main.notna().sum())


if __name__ == "__main__":
    main()
