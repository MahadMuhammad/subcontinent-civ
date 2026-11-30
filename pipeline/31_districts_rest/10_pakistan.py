"""Pakistan districts: Census 2023 (PBS) for the 4 provinces + ICT, AJK & GB from their own
2023 figures (Wikipedia mirror of AJK/GB P&D 'at a Glance' reports).  Geometry = HDX COD-AB
adm3 (tehsils, valid 2022-09) dissolved into 2023 census districts (crosswalk below).
Output: data/interim/districts/rest/_work/PAK.gpkg"""
import re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import hexgrid as H  # noqa
import numpy as np, pandas as pd, geopandas as gpd
import pak_parse as P
import wikitable as W

OUT = H.INTERIM / "districts" / "rest"
RAW = OUT / "raw"
WORK = OUT / "_work"; WORK.mkdir(parents=True, exist_ok=True)

# census-2023 name -> HDX adm2 name (where different)
CENSUS_TO_HDX = {
    "DERA ISMAIL KHAN": "D. I. Khan", "KARACHI CENTRAL": "Central Karachi", "KARACHI EAST": "East Karachi",
    "KARACHI SOUTH": "South Karachi", "KARACHI WEST": "West Karachi", "KORANGI": "Korangi Karachi",
    "MALIR": "Malir Karachi", "SHAHEED BENAZIRABAD": "Shaheed Benazir Abad", "LAYYAH": "Leiah",
    "TORGHAR": "Tor Ghar", "LOWER CHITRAL": "Chitral Lower", "UPPER CHITRAL": "Chitral Upper",
    "LOWER KOHISTAN": "Kohistan Lower", "UPPER KOHISTAN": "Kohistan Upper", "SURAB": "Shaheed Sikandarabad",
}
# adm3 (tehsil) overrides: HDX adm3 pcode -> census district (2023)
ADM3_OVERRIDE = {
    "PK21801": "KACHHI",    # Bhag (HDX adm2 'Lehri') -> Bhag sub-division of Kachhi (census 2023)
    "PK21802": "SIBI",      # Lehri (HDX adm2 'Lehri') -> Lehri sub-division of Sibi (census 2023)
    "PK72101": "KEAMARI",   # Kemari Town (HDX: South Karachi)  -> Keamari district (created 2020)
    "PK72901": "KEAMARI",   # Baldia Town (HDX: West Karachi)
    "PK72903": "KEAMARI",   # Site Town   (HDX: West Karachi)
}
KEAMARI_ID = "PAK-PK7KEA"   # project code: Keamari has no pcode in COD-AB (2022-09)
# AJK / GB: Wikipedia district name -> HDX adm2 names merged into it
AJK = {"Mirpur": ["Mirpur"], "Kotli": ["Kotli"], "Bhimber": ["Bhimber"], "Muzaffarabad": ["Muzaffarabad"],
       "Hattian": ["Jhelum Valley"], "Neelam Valley": ["Neelum"], "Poonch": ["Poonch"], "Haveli": ["Haveli"],
       "Bagh": ["Bagh"], "Sudhanoti": ["Sudhnoti"]}
GB = {"Ghanche": ["Ghanche"], "Shigar": ["Shigar"], "Kharmang": ["Kharmang"], "Skardu": ["Skardu", "Rondu"],
      "Gilgit": ["Gilgit"], "Ghizer": ["Ghizer", "Gupis-Yasin"], "Hunza": ["Hunza"], "Nagar": ["Nagar"],
      "Diamer": ["Diamir", "Darel", "Tangir"], "Astore": ["Astore"]}


def wiki_table(page, key, popcol):
    for t in W.tables((RAW / "wikipedia" / f"{page}.wikitext").read_text()):
        if any(key in " ".join(r) for r in t):
            return t
    raise KeyError(page)


def ajk_gb():
    out = []
    t = wiki_table("Azad_Kashmir", "Bhimber", None)
    for r in t:
        if len(r) >= 4 and r[-4] in AJK:              # [.., district, area, pop, HQ]
            out.append(dict(wname=r[-4], admin1="Azad Jammu and Kashmir", pop_total=W.num(r[-2]),
                            x_area_census_km2=W.num(r[-3]), x_pop_source="AJK at a Glance 2025 (AJK P&D Bureau of Statistics), via Wikipedia"))
    t = wiki_table("Gilgit-Baltistan", "Astore", None)
    for r in t:
        if len(r) >= 4 and r[-4] in GB:               # [.., district, area, capital, pop]
            out.append(dict(wname=r[-4], admin1="Gilgit-Baltistan", pop_total=W.num(r[-1]),
                            x_area_census_km2=W.num(r[-3]), x_pop_source="GB at a Glance 2024 (GB P&D Statistical & Research Cell), via Wikipedia"))
    d = pd.DataFrame(out)
    assert len(d) == 20, d
    return d


def main():
    zp = RAW / "hdx" / "pak" / "pak_admin_boundaries.shp.zip"
    a3 = gpd.read_file(f"zip://{zp}!pak_admin3.shp")[["adm3_pcode", "adm3_name", "adm2_name", "adm2_pcode", "adm1_name", "geometry"]]
    hdx_to_census = {v: k for k, v in CENSUS_TO_HDX.items()}
    cen = P.load_all(RAW / "pbs2023")
    cen_names = set(cen.census_name)

    def target(row):
        if row.adm3_pcode in ADM3_OVERRIDE:
            return ADM3_OVERRIDE[row.adm3_pcode]
        if row.adm1_name in ("Azad Kashmir", "Gilgit Baltistan"):
            m = AJK if row.adm1_name == "Azad Kashmir" else GB
            for k, v in m.items():
                if row.adm2_name in v:
                    return "W:" + k
            raise KeyError(row.adm2_name)
        n = hdx_to_census.get(row.adm2_name, row.adm2_name.upper())
        return n

    a3["target"] = a3.apply(target, axis=1)
    bad = set(a3.target[~a3.target.str.startswith("W:")]) - cen_names
    assert not bad, f"unmatched HDX->census: {bad}"
    missing = cen_names - set(a3.target)
    assert not missing, f"census districts without geometry: {missing}"
    # pcode for each target = HDX adm2 pcode of the main (largest-area) contributing adm2 sharing the name
    a3["a"] = a3.to_crs(H.CRS_PROJ4).area
    geo = a3.dissolve(by="target", aggfunc={"a": "sum"}).reset_index()
    main = (a3.sort_values("a", ascending=False)
            .assign(same=lambda d: d.apply(lambda r: target_name_match(r), axis=1))
            .sort_values(["same", "a"], ascending=False).drop_duplicates("target"))
    pc = dict(zip(main.target, main.adm2_pcode))
    pc["KEAMARI"] = KEAMARI_ID.split("-", 1)[1]
    geo["district_id"] = "PAK-" + geo.target.map(pc)
    assert geo.district_id.is_unique

    cen = cen.rename(columns={"census_name": "target"})
    cen["admin1"] = cen.province
    cen["name"] = cen.target.str.title().str.replace(r"\bKhan\b", "Khan", regex=True)
    cen["census_year"] = 2023
    cen["rel_year"] = 2023
    cen["x_pop_source"] = "PBS Census 2023 Table 1"
    w = ajk_gb()
    w["target"] = "W:" + w.wname
    allm = AJK | GB
    w["name"] = [allm[n][0] if len(allm[n]) == 1 else n for n in w.wname]   # COD-AB spelling unless merged
    w["census_year"] = 2023
    w["x_disputed"] = True
    w["x_note"] = ("Pakistani-administered part of the disputed former princely state of Jammu & Kashmir "
                   "(claimed by India). Not covered by PBS Census-2023 headline tables; population from the "
                   "territory's own statistical yearbook.")
    cen["x_disputed"] = False
    df = pd.concat([cen.drop(columns=["province"]), w.drop(columns=["wname"])], ignore_index=True)
    g = geo[["target", "district_id", "geometry"]].merge(df, on="target", how="inner")
    assert len(g) == len(geo) == len(df), (len(g), len(geo), len(df))
    g["country"] = "PAK"
    g["sex_ratio"] = 1000 * g.pop_female / g.pop_male
    g["work_participation"] = 100 * g.workers_total / g.pop_total
    agri = g.x_emp_own_account_agri + g.x_emp_unpaid_helper_agri
    g["w_cultivators"] = agri / g.workers_total
    g["x_crosswalk"] = g.target.map(CROSSWALK_NOTE).fillna("")
    g = g.drop(columns=["target"])
    g.to_file(WORK / "PAK.gpkg", driver="GPKG")
    print("PAK", len(g), "rows; pop", g.pop_total.sum())


def target_name_match(r):
    return 1 if (CENSUS_TO_HDX.get(r.target, r.target.title()) == r.adm2_name or r.adm2_name.upper() == r.target
                 or r.target.startswith("W:") and r.adm2_name in (AJK | GB).get(r.target[2:], [])[:1]) else 0


CROSSWALK_NOTE = {
    "SIBI": "COD-AB Sibi + Lehri tehsil (COD-AB adm2 'Lehri' split: Lehri->Sibi, Bhag->Kachhi per census 2023 sub-divisions)",
    "KACHHI": "COD-AB Kachhi + Bhag tehsil (from COD-AB adm2 'Lehri')",
    "KEAMARI": "Built from COD-AB 2001-era Karachi towns Kemari + Baldia + SITE (census 2023 Keamari = Baldia, Keamari, Mauripur, SITE sub-divisions); approximate",
    "KARACHI WEST": "COD-AB West Karachi minus Baldia & SITE towns (= Orangi town polygon; approximate)",
    "KARACHI SOUTH": "COD-AB South Karachi minus Kemari town (approximate)",
    "W:Diamer": "COD-AB Diamir + Darel + Tangir (newer districts merged to match 10-district GB figures)",
    "W:Ghizer": "COD-AB Ghizer + Gupis-Yasin merged",
    "W:Skardu": "COD-AB Skardu + Rondu merged",
}

if __name__ == "__main__":
    main()
