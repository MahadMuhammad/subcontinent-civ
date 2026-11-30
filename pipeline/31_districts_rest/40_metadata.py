"""Write pipeline/sources/districts_rest.json and data/interim/districts/rest/columns.json."""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa
import pandas as pd

OUT = H.INTERIM / "districts" / "rest"
SRC = H.ROOT / "pipeline" / "sources" / "districts_rest.json"

SOURCES = [
 {"id": "pbs_census2023", "name": "7th Population and Housing Census 2023 - detailed district tables (Tables 1, 9, 12, 14, 21-24)",
  "publisher": "Pakistan Bureau of Statistics (PBS)", "url": "https://www.pbs.gov.pk/result-excel/", "license": "Public government statistics",
  "year": 2023, "used_for": "Pakistan (4 provinces + ICT): population, sex, urban, households, religion, literacy (10+), employment, lighting, drinking water, toilets",
  "notes": "Excel files downloaded from www.pbs.gov.pk/wp-content/uploads/2020/07/table_<n>_<province>_districts.xlsx. Excludes AJK and Gilgit-Baltistan."},
 {"id": "ajk_glance2025", "name": "Azad Jammu & Kashmir at a Glance 2025 (district population, 2023 census preliminary)",
  "publisher": "AJ&K Bureau of Statistics, Planning & Development Department (mirror: English Wikipedia 'Azad Kashmir')",
  "url": "https://en.wikipedia.org/wiki/Azad_Kashmir", "license": "Originator: public government statistics; mirror text CC BY-SA 4.0",
  "year": 2023, "used_for": "AJK district population and official area",
  "notes": "Originator PDF https://pndajk.gov.pk/uploadfiles/downloads/AJK%20At%20a%20Glance%202025.pdf not reachable from the pipeline network. Wikipedia table header says '2017 Census' but the district values sum to 4,333,467 which the same article (and the cited report) gives as the 2023 census result; the 2017 AJK total was 4,045,366."},
 {"id": "gb_glance2024", "name": "Gilgit-Baltistan at a Glance 2024 (district population 2023)",
  "publisher": "Planning & Development Department, Statistical & Research Cell, Government of Gilgit-Baltistan (mirror: English Wikipedia 'Gilgit-Baltistan')",
  "url": "https://en.wikipedia.org/wiki/Gilgit-Baltistan", "license": "Originator: public government statistics; mirror text CC BY-SA 4.0",
  "year": 2023, "used_for": "GB district population (10 districts) and official area",
  "notes": "Originator PDF on portal.pnd.gog.pk not reachable from the pipeline network."},
 {"id": "bbs_phc2022_hdx", "name": "Bangladesh Population and Housing Census 2022 - district (zila) dataset",
  "publisher": "Bangladesh Bureau of Statistics (BBS); published on HDX by UN Resident Coordinator's Office Bangladesh",
  "url": "https://data.humdata.org/dataset/populationa-and-housing-census-dataset", "license": "HDX dataset (BBS public statistics)",
  "year": 2022, "used_for": "Bangladesh: population, sex, urban, households, religion, literacy (7+), employment by sector, electricity, drinking water, toilets, housing, ICT use",
  "notes": "Enumerated (unadjusted) counts: national 165,158,616. BBS's PEC-adjusted national population 169,828,911 is not published by district. BBS district reports are hosted on objectstorage.ap-dcc-gazipur-1.oraclecloud15.com which is blocked from the pipeline network."},
 {"id": "dcs_cph2024_tables", "name": "Census of Population and Housing 2024 - basic population and housing tables by district (A1-A8 pop, A1-A16 housing, GN-level population by sector)",
  "publisher": "Department of Census and Statistics (DCS), Sri Lanka", "url": "https://www.statistics.gov.lk/Population/StaticalInformation/CPH2024",
  "license": "Public government statistics", "year": 2024,
  "used_for": "Sri Lanka: population, sex, urban, households, religion, ethnicity, lighting, drinking water, toilets, cooking fuel", "notes": ""},
 {"id": "dcs_cph2024_report", "name": "Census of Population and Housing 2024 - Final Report (English)",
  "publisher": "Department of Census and Statistics (DCS), Sri Lanka",
  "url": "https://www.statistics.gov.lk//Resource/en/Population/CPH_2024/CPH2024_Final_Eng.pdf", "license": "Public government statistics",
  "year": 2024, "used_for": "Sri Lanka: literacy in at least one language (10+, Table 7.10), computer/digital literacy (Table 7.13), employed persons & unemployment (Table 8.10)",
  "notes": "Parsed from PDF text with pypdf."},
 {"id": "mbs_census2022", "name": "Population and Housing Census 2022 - atoll-level indicator sheets and tables ED2, H7",
  "publisher": "Maldives Bureau of Statistics (MBS)", "url": "https://statisticsmaldives.gov.mv/census-2022/", "license": "Public government statistics",
  "year": 2022, "used_for": "Maldives: population by sex & nationality, literacy (10+, mother tongue), households & drinking water (inhabited islands), labour force indicators", "notes": ""},
 {"id": "maldives_constitution", "name": "Constitution of the Republic of Maldives (2008), Article 9(d)", "publisher": "Government of Maldives",
  "url": "https://en.wikipedia.org/wiki/Constitution_of_the_Maldives", "license": "Public law", "year": 2008,
  "used_for": "Maldives rel_muslim = 1.0 (citizens must be Muslim; census does not tabulate religion)", "notes": "Foreign residents (25.7% of residents) are not asked religion; shares therefore describe the citizen-legal definition, not a census count."},
 {"id": "nso_nepal_census2021_wiki", "name": "National Population and Housing Census 2021 (district results)",
  "publisher": "National Statistics Office (formerly CBS), Nepal; mirror: English Wikipedia ('List of districts of Nepal' and the 77 district articles)",
  "url": "https://en.wikipedia.org/wiki/List_of_districts_of_Nepal", "license": "Originator: public government statistics; mirror text CC BY-SA 4.0",
  "year": 2021, "used_for": "Nepal: population, literacy (5+), sex ratio, municipal (urban) population, religion shares, main mother tongue",
  "notes": "censusnepal.cbs.gov.np resets TLS connections from the pipeline network. District articles cite censusnepal.cbs.gov.np Tables 1/5 and the provincial reports. Wikipedia values checked against national census totals (see NOTES.md)."},
 {"id": "nsb_phcb2017_wiki", "name": "Population and Housing Census of Bhutan 2017 (dzongkhag population)",
  "publisher": "National Statistics Bureau (NSB), Bhutan; mirror: English Wikipedia 'Districts of Bhutan'",
  "url": "https://en.wikipedia.org/wiki/Districts_of_Bhutan", "license": "Originator: public government statistics; mirror text CC BY-SA 4.0",
  "year": 2017, "used_for": "Bhutan dzongkhag population and official area", "notes": "www.nsb.gov.bt redirects to nsb.gov.bt which is not reachable from the pipeline network."},
 {"id": "hdx_codab_pak", "name": "Pakistan - Subnational Administrative Boundaries (COD-AB) adm2/adm3", "publisher": "World Food Programme SDI; OCHA FIS / HDX",
  "url": "https://data.humdata.org/dataset/cod-ab-pak", "license": "CC BY-IGO", "year": 2022, "used_for": "Pakistan district polygons (tehsils dissolved into 2023 census districts)", "notes": "valid_on 2022-09-09; see crosswalk in NOTES.md"},
 {"id": "hdx_codab_bgd", "name": "Bangladesh - Subnational Administrative Boundaries (COD-AB) adm2", "publisher": "Bangladesh Bureau of Statistics; OCHA FIS / HDX",
  "url": "https://data.humdata.org/dataset/cod-ab-bgd", "license": "CC BY-IGO", "year": 2023, "used_for": "Bangladesh zila polygons", "notes": ""},
 {"id": "hdx_codab_npl", "name": "Nepal - Subnational Administrative Boundaries (COD-AB) adm2", "publisher": "Survey Department of Nepal, UN RCO Nepal; OCHA FIS / HDX",
  "url": "https://data.humdata.org/dataset/cod-ab-npl", "license": "CC BY-IGO", "year": 2024, "used_for": "Nepal district polygons", "notes": ""},
 {"id": "hdx_codab_lka", "name": "Sri Lanka - Subnational Administrative Boundaries (COD-AB) adm2", "publisher": "Survey Department of Sri Lanka; OCHA FIS / HDX",
  "url": "https://data.humdata.org/dataset/cod-ab-lka", "license": "CC BY-IGO", "year": 2022, "used_for": "Sri Lanka district polygons", "notes": ""},
 {"id": "hdx_codab_btn", "name": "Bhutan - Subnational Administrative Boundaries (COD-AB) adm1", "publisher": "OCHA ROAP; OCHA FIS / HDX",
  "url": "https://data.humdata.org/dataset/cod-ab-btn", "license": "CC BY-IGO", "year": 2020, "used_for": "Bhutan dzongkhag polygons", "notes": ""},
 {"id": "hdx_codab_mdv", "name": "Maldives - Subnational Administrative Boundaries (COD-AB) adm1/adm2", "publisher": "Government of the Republic of Maldives; OCHA FIS / HDX",
  "url": "https://data.humdata.org/dataset/cod-ab-mdv", "license": "CC BY-IGO", "year": 2024,
  "used_for": "Maldives atoll & Malé polygons (island polygons dissolved per atoll)", "notes": "adm1 polygons are atoll outlines incl. lagoon/ocean, so island (adm2) polygons were unioned instead."},
 {"id": "dhs_statcompiler", "name": "DHS Program API (STATcompiler) - subnational indicators", "publisher": "The DHS Program (ICF/USAID); surveys by NIPORT Bangladesh, MoHP Nepal, NIPS Pakistan",
  "url": "https://api.dhsprogram.com/rest/dhs/data", "license": "DHS Program terms of use (aggregate indicators public)",
  "year": 2022, "used_for": "Region-level stunting, institutional births, under-5 mortality (BD 2022 DHS, NP 2022 DHS, PK 2017-18 DHS)",
  "notes": "Values are for the survey region (division/province) and repeated for every district in it; see x_dhs_region."},
]

C = {}
def col(name, label, unit, desc, sources, years, note=None):
    C[name] = {"label": label, "unit": unit, "desc": desc, "year": max(years.values()) if years else None,
               "years_by_country": years, "sources": sources}
    if note:
        C[name]["coverage_note"] = note

Y = {"PAK": 2023, "BGD": 2022, "NPL": 2021, "LKA": 2024, "BTN": 2017, "MDV": 2022}
S_POP = ["pbs_census2023", "ajk_glance2025", "gb_glance2024", "bbs_phc2022_hdx", "nso_nepal_census2021_wiki", "dcs_cph2024_tables", "nsb_phcb2017_wiki", "mbs_census2022"]
S_GEO = ["hdx_codab_pak", "hdx_codab_bgd", "hdx_codab_npl", "hdx_codab_lka", "hdx_codab_btn", "hdx_codab_mdv"]


def build_columns(df):
    def yrs(c):
        return {k: v for k, v in Y.items() if df.loc[df.country == k, c].notna().any()}
    col("district_id", "District ID", "", "<ISO3>-<COD-AB pcode>; PAK-PK7KEA is a project code for Keamari (Karachi), absent from COD-AB 2022", S_GEO, {})
    col("name", "District", "", "English name (census spelling where different from COD-AB)", S_POP, {})
    col("admin1", "Province / division", "", "First-level unit (province, division, AJK/GB, atoll, dzongkhag)", S_GEO, {})
    col("country", "Country", "ISO3", "De facto administering country", S_GEO, {})
    col("census_year", "Census year", "year", "Reference year of pop_total for the row", S_POP, Y)
    col("pop_total", "Population", "persons", "Census population (PAK/BGD/LKA/MDV/BTN/NPL census counts; AJK/GB from their own 2023 figures)", S_POP, Y)
    col("pop_male", "Male population", "persons", "Males (PAK excl. transgender, BGD excl. hijra)", S_POP, yrs("pop_male"),
        "Missing: BTN (not in mirror), NPL except Darchula")
    col("pop_female", "Female population", "persons", "Females", S_POP, yrs("pop_female"), "Missing: BTN, NPL except Darchula")
    col("pop_urban", "Urban population", "persons", "PAK: census urban areas; BGD: urban (city corp./paurashava/other urban); LKA: Urban + Estate Urban sector; NPL: population of municipalities (Nepal's 2021 urban definition)", S_POP, yrs("pop_urban"),
        "Missing: BTN, MDV, AJK/GB, 4 NPL districts where Wikipedia count and % disagree")
    col("area_km2", "Area", "km2", "Polygon area in the project Albers equal-area projection (MDV: land area of islands)", S_GEO, {})
    col("households", "Households", "households", "PAK: Table 21 total (regular+institutional+homeless); BGD: all households incl. slum/floating; LKA: households (Table A7); MDV: Malé + inhabited-island households; NPL: infobox where available", S_POP, yrs("households"),
        "Missing: BTN, AJK/GB, 66 NPL districts")
    col("literacy_rate", "Literacy rate", "%", "PAK: age 10+; BGD: age 7+; NPL: age 5+; LKA: age 10+ literate in at least one language; MDV: age 10+ literate in mother tongue (atolls: inhabited islands only)",
        ["pbs_census2023", "bbs_phc2022_hdx", "nso_nepal_census2021_wiki", "dcs_cph2024_report", "mbs_census2022"], yrs("literacy_rate"), "Missing: BTN, AJK/GB, Taplejung & Darchula (NPL)")
    col("literacy_male", "Male literacy", "%", "Same age bases as literacy_rate", ["pbs_census2023", "bbs_phc2022_hdx", "mbs_census2022"], yrs("literacy_male"), "PAK, BGD, MDV only")
    col("literacy_female", "Female literacy", "%", "Same age bases as literacy_rate", ["pbs_census2023", "bbs_phc2022_hdx", "mbs_census2022"], yrs("literacy_female"), "PAK, BGD, MDV only")
    col("sex_ratio", "Sex ratio", "females per 1000 males", "Computed from counts (NPL: as published)", S_POP, yrs("sex_ratio"), "Missing: BTN, AJK/GB")
    rel_src = ["pbs_census2023", "bbs_phc2022_hdx", "nso_nepal_census2021_wiki", "dcs_cph2024_tables", "maldives_constitution"]
    for r, lab, d in [("hindu", "Hindu", "PAK: Hindu (jati) + Scheduled Castes"), ("muslim", "Muslim", "PAK: Muslim (Ahmadis counted under rel_other); LKA: Islam"),
                      ("christian", "Christian", "LKA: Roman Catholic + other Christian"), ("sikh", "Sikh", "Only PAK (and MDV=0) enumerate Sikhs separately; NaN where Sikhs are inside 'others'"),
                      ("buddhist", "Buddhist", "NaN for PAK (not a census category; inside 'others')"), ("jain", "Jain", "NaN except MDV (0)"),
                      ("other", "Other religions", "PAK: Ahmadi+Parsi+others; BGD: others; NPL: Kirat+Prakriti+Bon+others; LKA: other; MDV: 0")]:
        col(f"rel_{r}", f"{lab} share", "share 0-1", d, rel_src, yrs(f"rel_{r}"), "No district religion data for BTN or AJK/GB")
    col("rel_year", "Religion data year", "year", "Year of the religion figures", rel_src, yrs("rel_year"))
    col("workers_total", "Employed persons", "persons", "PAK: employed aged 10+ (Table 14); BGD: employed aged 5+ (by sector table); LKA: employed in labour force aged 15+ (Final Report Table 8.10)",
        ["pbs_census2023", "bbs_phc2022_hdx", "dcs_cph2024_report"], yrs("workers_total"), "Missing: NPL, BTN, MDV, AJK/GB")
    col("work_participation", "Work participation", "% of total population", "workers_total / pop_total x 100 (India definition)", ["pbs_census2023", "bbs_phc2022_hdx", "dcs_cph2024_report"], yrs("work_participation"))
    col("w_cultivators", "Cultivators / agriculture share", "share of workers 0-1",
        "Not the India cultivator category. PAK: own-account agricultural workers + unpaid family helpers in agriculture (Table 14; paid agricultural labour is inside 'paid employees' and cannot be separated). BGD: ALL employed in agriculture sector (cultivators + agricultural labourers + fishing/livestock)",
        ["pbs_census2023", "bbs_phc2022_hdx"], yrs("w_cultivators"), "PAK and BGD only")
    col("w_ag_labourers", "Agricultural labourers share", "share of workers 0-1", "Not separable in any of these censuses (NaN)", [], {})
    col("w_household_industry", "Household industry share", "share of workers 0-1", "Not tabulated (NaN)", [], {})
    col("w_other", "Other workers share", "share of workers 0-1", "BGD: industry + services sectors (= 1 - w_cultivators). PAK: NaN because paid agricultural labour cannot be separated", ["bbs_phc2022_hdx"], yrs("w_other"))
    col("hh_electricity", "Households with electricity", "share 0-1", "PAK: electricity as main lighting source; BGD: any electricity connection (grid/solar/other); LKA: grid or solar main lighting",
        ["pbs_census2023", "bbs_phc2022_hdx", "dcs_cph2024_tables"], yrs("hh_electricity"), "Missing: NPL, BTN, MDV, AJK/GB")
    col("hh_tap_water", "Households with tap water", "share 0-1", "Main drinking-water source is tap/pipe-borne supply (PAK: 'tap water'; BGD: tap/pipe supply; LKA: NWSDB + local authority + community + private pipe schemes)",
        ["pbs_census2023", "bbs_phc2022_hdx", "dcs_cph2024_tables"], yrs("hh_tap_water"), "Missing: NPL, BTN, MDV (see x_hh_safe_drinking_water), AJK/GB")
    col("hh_toilet", "Households with a toilet", "share 0-1", "1 - share with no toilet (PAK: flush + non-flush; BGD: 1 - open defecation/no latrine; LKA: 1 - 'not using a toilet')",
        ["pbs_census2023", "bbs_phc2022_hdx", "dcs_cph2024_tables"], yrs("hh_toilet"))
    X = {
     "emp_agriculture": ("Employment in agriculture", "persons", "BGD only: employed persons (5+) in agriculture, census 'Employed Population by Sector' (counts; until 2026-11-26 this column held shares). PAK/LKA/NPL/BTN/MDV: NaN - no district sector breakdown published (PBS 2023 district tables give employment status only; LKA CPH 2024 'sector' = urban/rural/estate; Nepal census site unreachable)", ["bbs_phc2022_hdx"]),
     "emp_industry": ("Employment in industry", "persons", "BGD only: employed persons (5+) in industry, census 'Employed Population by Sector' (counts)", ["bbs_phc2022_hdx"]),
     "emp_services": ("Employment in services", "persons", "BGD only: employed persons (5+) in services, census 'Employed Population by Sector' (counts)", ["bbs_phc2022_hdx"]),
     "lang_main": ("Main mother tongue", "", "Largest mother tongue in the district (NPL, Census 2021)", ["nso_nepal_census2021_wiki"]),
     "x_lang_main_share": ("Main mother tongue share", "share 0-1", "Share speaking lang_main as first language", ["nso_nepal_census2021_wiki"]),
     "x_area_census_km2": ("Official area", "km2", "Area published in the census / statistical yearbook (PAK Table 1, AJK/GB yearbooks)", ["pbs_census2023", "ajk_glance2025", "gb_glance2024"]),
     "x_area_official_km2": ("Official area", "km2", "Dzongkhag area as listed with PHCB 2017 on Wikipedia", ["nsb_phcb2017_wiki"]),
     "x_avg_hh_size": ("Average household size (census)", "persons", "PBS Table 1", ["pbs_census2023"]),
     "x_hh_size": ("Household size", "persons", "pop_total / households", S_POP),
     "x_pop_density": ("Population density", "persons/km2", "pop_total / area_km2", S_POP + S_GEO),
     "x_urban_share": ("Urban share", "share 0-1", "pop_urban / pop_total", S_POP),
     "x_lon": ("Longitude", "deg", "Representative point inside the polygon", S_GEO),
     "x_lat": ("Latitude", "deg", "Representative point inside the polygon", S_GEO),
     "x_disputed": ("Disputed territory", "bool", "True for Azad Jammu & Kashmir and Gilgit-Baltistan districts (Pakistani-administered, claimed by India)", ["ajk_glance2025", "gb_glance2024"]),
     "x_note": ("Note", "", "Free-text caveat (AJK/GB)", ["ajk_glance2025", "gb_glance2024"]),
     "x_pop_source": ("Population source", "", "Which table supplied pop_total", S_POP),
     "x_crosswalk": ("Boundary crosswalk", "", "How the polygon was assembled when the census district differs from COD-AB adm2", ["hdx_codab_pak"]),
     "x_pop_2017": ("Population 2017", "persons", "2017 census population in 2023 district boundaries (PBS Table 1)", ["pbs_census2023"]),
     "x_growth_2017_2023": ("Growth 2017-2023", "% per year", "Average annual growth rate (PBS Table 1)", ["pbs_census2023"]),
     "x_pop_transgender": ("Transgender population", "persons", "PBS Table 1", ["pbs_census2023"]),
     "x_pop_hijra": ("Hijra (third gender) population", "persons", "BBS 2022", ["bbs_phc2022_hdx"]),
     "x_rel_ahmadi": ("Ahmadi share", "share 0-1", "Qadiani/Ahmadi (PBS Table 9); included in rel_other", ["pbs_census2023"]),
     "x_rel_scheduled_caste": ("Scheduled Caste share", "share 0-1", "Scheduled Castes (PBS Table 9); included in rel_hindu", ["pbs_census2023"]),
     "x_rel_kirat": ("Kirat share", "share 0-1", "Kirat (Mundhum); included in rel_other", ["nso_nepal_census2021_wiki"]),
     "x_rel_prakriti": ("Prakriti share", "share 0-1", "Prakriti (nature worship); included in rel_other", ["nso_nepal_census2021_wiki"]),
     "x_rel_bon": ("Bon share", "share 0-1", "Bon; included in rel_other", ["nso_nepal_census2021_wiki"]),
     "x_rel_roman_catholic": ("Roman Catholic share", "share 0-1", "Included in rel_christian", ["dcs_cph2024_tables"]),
     "x_rel_note": ("Religion note", "", "Maldives religion basis", ["maldives_constitution"]),
     "x_pop10plus": ("Population 10+", "persons", "Denominator of PBS Table 14", ["pbs_census2023"]),
     "x_emp_paid_employee": ("Paid employees", "persons", "PBS Table 14 (10+)", ["pbs_census2023"]),
     "x_emp_own_account_agri": ("Own-account workers, agriculture", "persons", "PBS Table 14", ["pbs_census2023"]),
     "x_emp_own_account_nonagri": ("Own-account workers, non-agriculture", "persons", "PBS Table 14", ["pbs_census2023"]),
     "x_emp_employer": ("Employers", "persons", "PBS Table 14", ["pbs_census2023"]),
     "x_emp_unpaid_helper_agri": ("Unpaid family helpers, agriculture", "persons", "PBS Table 14", ["pbs_census2023"]),
     "x_emp_unpaid_helper_nonagri": ("Unpaid family helpers, non-agriculture", "persons", "PBS Table 14", ["pbs_census2023"]),
     "x_unemployed": ("Unemployed", "persons", "PBS Table 14 (10+)", ["pbs_census2023"]),
     "x_unemployment_rate": ("Unemployment rate", "% of labour force", "LKA: Final Report Table 8.10 (15+); MDV: atoll indicator sheet (15+)", ["dcs_cph2024_report", "mbs_census2022"]),
     "x_labour_force": ("Labour force", "persons", "LKA Final Report Table 8.10", ["dcs_cph2024_report"]),
     "x_lfpr_15plus": ("Labour force participation (15+)", "%", "MBS atoll indicator sheet", ["mbs_census2022"]),
     "x_emp_to_pop_15plus": ("Employment-to-population ratio (15+)", "%", "MBS atoll indicator sheet", ["mbs_census2022"]),
     "x_hh_solar_lighting": ("Solar lighting", "share 0-1", "Households with solar panel as main lighting (PBS Table 22)", ["pbs_census2023"]),
     "x_hh_grid_electricity": ("Grid electricity", "share 0-1", "National grid as main electricity/lighting source", ["bbs_phc2022_hdx", "dcs_cph2024_tables"]),
     "x_hh_solar_electricity": ("Solar electricity", "share 0-1", "Solar as main electricity source", ["bbs_phc2022_hdx"]),
     "x_hh_lpg_png": ("Gas for cooking", "share 0-1", "Piped natural gas or LPG as main cooking fuel", ["pbs_census2023", "bbs_phc2022_hdx", "dcs_cph2024_tables"]),
     "x_hh_firewood": ("Firewood for cooking", "share 0-1", "Firewood as main cooking fuel", ["pbs_census2023", "bbs_phc2022_hdx", "dcs_cph2024_tables"]),
     "x_hh_improved_water": ("Improved drinking water", "share 0-1", "PBS 'improved drinking water' (Table 23)", ["pbs_census2023"]),
     "x_hh_tubewell_water": ("Tube-well drinking water", "share 0-1", "BBS 2022", ["bbs_phc2022_hdx"]),
     "x_hh_protected_well_water": ("Protected-well drinking water", "share 0-1", "DCS 2024 Housing A5", ["dcs_cph2024_tables"]),
     "x_hh_safe_drinking_water": ("Safe drinking water", "share 0-1", "MBS H7 (desalinated, bottled, treated rain water); atolls: inhabited islands only", ["mbs_census2022"]),
     "x_hh_desalinated_water": ("Desalinated drinking water", "share 0-1", "MBS H7", ["mbs_census2022"]),
     "x_hh_flush_toilet": ("Flush toilet", "share 0-1", "PBS Table 24", ["pbs_census2023"]),
     "x_hh_open_defecation": ("No toilet / open defecation", "share 0-1", "PAK: no toilet; BGD: open defecation / no latrine; LKA: not using a toilet", ["pbs_census2023", "bbs_phc2022_hdx", "dcs_cph2024_tables"]),
     "x_hh_improved_toilet": ("Safe-disposal toilet", "share 0-1", "BBS: safe disposal with flushing/pouring water (3 categories)", ["bbs_phc2022_hdx"]),
     "x_hh_toilet_exclusive": ("Exclusive toilet", "share 0-1", "Toilet used exclusively by the household (inside or outside the unit)", ["dcs_cph2024_tables"]),
     "x_hh_pucca_house": ("Pucca house", "share 0-1", "BBS household structure: pucca", ["bbs_phc2022_hdx"]),
     "x_hh_scope": ("Household data scope", "", "MDV: which households are covered", ["mbs_census2022"]),
     "x_internet_use_5plus": ("Internet use (5+)", "share 0-1", "BBS 2022", ["bbs_phc2022_hdx"]),
     "x_mobile_phone_5plus": ("Mobile phone use (5+)", "share 0-1", "BBS 2022", ["bbs_phc2022_hdx"]),
     "x_financial_account": ("Has financial account", "share 0-1", "BBS 2022 (population with a bank/financial account)", ["bbs_phc2022_hdx"]),
     "x_ethnic_pop_share": ("Ethnic minority population share", "share 0-1", "BBS 2022 'ethnic population' (indigenous/small ethnic groups)", ["bbs_phc2022_hdx"]),
     "x_pop_slum": ("Slum population", "persons", "BBS 2022", ["bbs_phc2022_hdx"]),
     "x_pop_floating": ("Floating population", "persons", "BBS 2022", ["bbs_phc2022_hdx"]),
     "x_pop_estate": ("Estate (plantation) sector population", "persons", "DCS 2024 'Estate Rural' sector", ["dcs_cph2024_tables"]),
     "x_eth_sinhalese": ("Sinhalese share", "share 0-1", "DCS 2024 A2", ["dcs_cph2024_tables"]),
     "x_eth_sl_tamil": ("Sri Lankan Tamil share", "share 0-1", "DCS 2024 A2", ["dcs_cph2024_tables"]),
     "x_eth_indian_tamil": ("Indian Tamil / Malaiyaga Thamilar share", "share 0-1", "DCS 2024 A2", ["dcs_cph2024_tables"]),
     "x_eth_moor": ("Sri Lankan Moor/Muslim share", "share 0-1", "DCS 2024 A2", ["dcs_cph2024_tables"]),
     "x_ethnic_majority": ("Largest ethnic group", "", "DCS 2024 A2", ["dcs_cph2024_tables"]),
     "x_lit_sinhala": ("Literate in Sinhala (10+)", "%", "LKA Final Report Table 7.10", ["dcs_cph2024_report"]),
     "x_lit_tamil": ("Literate in Tamil (10+)", "%", "LKA Final Report Table 7.10", ["dcs_cph2024_report"]),
     "x_lit_english": ("Literate in English (10+)", "%", "LKA Final Report Table 7.10", ["dcs_cph2024_report"]),
     "x_computer_literacy": ("Computer literacy (5+)", "%", "LKA Final Report Table 7.13", ["dcs_cph2024_report"]),
     "x_digital_literacy": ("Digital literacy (5+)", "%", "LKA Final Report Table 7.13", ["dcs_cph2024_report"]),
     "x_pop_maldivian": ("Resident Maldivians", "persons", "MBS 2022", ["mbs_census2022"]),
     "x_pop_foreign": ("Resident foreigners", "persons", "MBS 2022", ["mbs_census2022"]),
     "x_foreign_share": ("Foreign residents share", "share 0-1", "MBS 2022", ["mbs_census2022"]),
     "x_maldivian_growth_2014_2022": ("Growth of Maldivian residents 2014-2022", "% per year", "MBS atoll indicator sheet", ["mbs_census2022"]),
     "x_pop_wiki_article": ("Population in district article", "persons", "Population quoted in the Nepal district article (cross-check of pop_total)", ["nso_nepal_census2021_wiki"]),
     "x_wiki_article": ("Wikipedia article", "", "Mirror article parsed for Nepal census figures", ["nso_nepal_census2021_wiki"]),
     "x_dhs_stunting_pct": ("Child stunting (region)", "% of children <5", "DHS height-for-age < -2 SD, value of the DHS survey region containing the district", ["dhs_statcompiler"]),
     "x_dhs_institutional_births_pct": ("Institutional births (region)", "% of live births", "DHS births delivered in a health facility (5-year, else 3-year reference period), survey region value", ["dhs_statcompiler"]),
     "x_dhs_u5_mortality": ("Under-5 mortality (region)", "per 1000 live births", "DHS under-5 mortality, 10 years preceding the survey, survey region value", ["dhs_statcompiler"]),
     "x_dhs_region": ("DHS region", "", "Survey region whose values are repeated for the district", ["dhs_statcompiler"]),
     "x_dhs_survey": ("DHS survey", "", "BD2022DHS / NP2022DHS / PK2017DHS", ["dhs_statcompiler"]),
    }
    for k, (lab, unit, desc, src) in X.items():
        if k in df.columns:
            col(k, lab, unit, desc, src, yrs(k))
    missing = [c for c in df.columns if c not in C]
    assert not missing, missing
    return C


def main():
    SRC.write_text(json.dumps(SOURCES, indent=1, ensure_ascii=False))
    df = pd.read_parquet(OUT / "districts.parquet")
    cols = build_columns(df)
    cov = {}
    for c in ["PAK", "BGD", "NPL", "LKA", "BTN", "MDV"]:
        s = df[df.country == c]
        cov[c] = {"rows": int(len(s)), "census_year": sorted(int(v) for v in s.census_year.dropna().unique()),
                  "columns_with_data": [k for k in df.columns if s[k].notna().any() and not k.startswith("x_")],
                  "schema_columns_missing": [k for k in df.columns[:32] if not s[k].notna().any()]}
    cov["PAK"]["note"] = ("135 Census-2023 districts (4 provinces + ICT; Keamari polygon approximated from 2001-era towns) + 10 AJK + 10 GB "
                         "districts (x_disputed=True, population only). Religion/literacy/employment/housing from PBS 2023 tables.")
    cov["BGD"]["note"] = "64 zilas, BBS PHC 2022 enumerated counts (not PEC-adjusted). Most complete country."
    cov["NPL"]["note"] = "77 districts; Census 2021 via Wikipedia mirrors; no amenities/workers (NSO site unreachable)."
    cov["LKA"]["note"] = "25 districts; Census 2024 (final) tables + final report; no sex-specific literacy, no industry split."
    cov["BTN"]["note"] = "20 dzongkhags; PHCB 2017 population only (nsb.gov.bt unreachable). Religion deliberately NaN (no dzongkhag-level source)."
    cov["MDV"]["note"] = ("20 atolls + Malé; Census 2022. Atoll rows include resort/industrial islands in population, but literacy/households/"
                         "water cover inhabited (administrative) islands only. rel_muslim=1.0 by constitutional definition.")
    out = {"districts.parquet": cols, "districts.geojson": {"district_id": cols["district_id"], "name": cols["name"],
           "admin1": cols["admin1"], "country": cols["country"]},
           "hex_district_weights.parquet": {
               "hex_id": {"label": "Hex", "unit": "", "desc": "Grid hex id", "year": None, "sources": S_GEO},
               "district_id": cols["district_id"],
               "area_km2": {"label": "Overlap area", "unit": "km2", "desc": "Area of hex ∩ district (Albers)", "year": None, "sources": S_GEO},
               "frac_of_hex": {"label": "Fraction of hex", "unit": "0-1", "desc": "overlap / hex area", "year": None, "sources": S_GEO},
               "frac_of_poly": {"label": "Fraction of district", "unit": "0-1", "desc": "overlap / district area", "year": None, "sources": S_GEO}},
           "_coverage_by_country": cov}
    (OUT / "columns.json").write_text(json.dumps(out, indent=1, ensure_ascii=False, default=str))
    print("columns:", len(cols), "sources:", len(SOURCES))


if __name__ == "__main__":
    main()
