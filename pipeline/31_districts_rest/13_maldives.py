"""Maldives: 20 administrative atolls + Malé city (Census 2022, Maldives Bureau of Statistics).
Geometry HDX COD-AB adm1 (21 units incl. 'Male' MV021).  Output: _work/MDV.gpkg"""
import re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa
import numpy as np, pandas as pd, geopandas as gpd

OUT = H.INTERIM / "districts" / "rest"; RAW = OUT / "raw" / "mdv_census2022"; WORK = OUT / "_work"
CODE = {"HA": "Haa Alifu", "HDH": "Haa Dhaalu", "SH": "Shaviyani", "N": "Noonu", "R": "Raa", "B": "Baa",
        "LH": "Lhaviyani", "K": "Kaafu", "AA": "Alifu Alifu", "ADH": "Alifu Dhaalu", "V": "Vaavu", "M": "Meemu",
        "F": "Faafu", "DH": "Dhaalu", "TH": "Thaa", "L": "Laamu", "GA": "Gaafu Alifu", "GDH": "Gaafu Dhaalu",
        "GN": "Gnaviyani", "S": "Seenu"}
MALE = "Male"


def code_of(label):
    m = re.search(r"\(([A-Za-z]+)\)\s*$", str(label))
    return CODE.get(m.group(1).upper()) if m else None


def first_block(x, labelcol, start_label):
    """rows after the row whose label == start_label, keyed by atoll (first occurrence)."""
    out = {}
    lab = x[labelcol].astype(str).str.strip()
    i0 = lab[lab.str.startswith(start_label)].index[0]
    for i in range(i0 + 1, len(x)):
        n = code_of(lab[i])
        if n is None:
            if out:
                break
            continue
        out.setdefault(n, x.loc[i])
    return out


def main():
    p = pd.read_excel(RAW / "Atoll-Level-Indicator-Sheet-Population.xlsx", header=None)
    lab = p[1].astype(str).str.strip()
    male_row = p.loc[lab[lab.str.startswith("Male' (including")].index[0]]
    atolls = first_block(p, 1, "Administrative Islands & Non-administrative")
    assert len(atolls) == 20, atolls.keys()
    rows = [dict(name=MALE, adm1=MALE, r=male_row)] + [dict(name=k, adm1=k, r=v) for k, v in atolls.items()]
    d = []
    for it in rows:
        r = it["r"]
        d.append(dict(name=it["name"], pop_total=float(r[2]), pop_male=float(r[3]), pop_female=float(r[4]),
                      x_pop_maldivian=float(r[5]), x_pop_foreign=float(r[8]),
                      x_foreign_share=float(r[8]) / float(r[2]), x_maldivian_growth_2014_2022=float(r[14])))
    d = pd.DataFrame(d)
    # literacy (mother tongue, resident pop 10+): Male' and admin-island rows by atoll
    e = pd.read_excel(RAW / "ED2.xlsx", header=None)
    el = e[0].astype(str).str.strip()
    lit = {MALE: e.loc[el[el == "Male'"].index[0]]}
    lit.update(first_block(e, 0, "Admin Islands"))
    d["literacy_rate"] = d.name.map({k: 100 * float(v[8]) / float(v[1]) for k, v in lit.items()})
    d["literacy_male"] = d.name.map({k: 100 * float(v[9]) / (float(v[3]) + float(v[6])) for k, v in lit.items()})
    d["literacy_female"] = d.name.map({k: 100 * float(v[10]) / (float(v[4]) + float(v[7])) for k, v in lit.items()})
    # households & drinking water (admin islands per atoll; Male' city row)
    h7 = pd.read_excel(RAW / "H7.xlsx", header=None)
    hl = h7[2].astype(str).str.strip()
    hh = {MALE: h7.loc[hl[hl == "Male'"].index[0]]}
    for i, r in h7.iterrows():
        c = str(r[1]).strip().upper()
        if c in CODE and CODE[c] not in hh:
            hh[CODE[c]] = r
    d["households"] = d.name.map({k: float(v[3]) for k, v in hh.items()})
    d["x_hh_safe_drinking_water"] = d.name.map({k: float(v[4]) / float(v[3]) for k, v in hh.items()})
    d["x_hh_desalinated_water"] = d.name.map({k: float(v[8]) / float(v[3]) for k, v in hh.items()})
    d["x_hh_scope"] = np.where(d.name == MALE, "all households in Male' city",
                               "households on administrative (inhabited) islands only; resort/industrial-island households (3,965 nationally) not allocated to atolls")
    emp = pd.read_excel(RAW / "Atoll-Level-Indicator-Sheet-Emp.xlsx", header=None)
    ml = emp[0].astype(str).str.strip()
    er = {MALE: emp.loc[ml[ml.str.startswith("Male'")].index[0]]}
    er.update(first_block(emp, 0, "Administrative Islands & Non-administrative"))
    d["x_lfpr_15plus"] = d.name.map({k: float(v[1]) for k, v in er.items()})
    d["x_emp_to_pop_15plus"] = d.name.map({k: float(v[4]) for k, v in er.items()})
    d["x_unemployment_rate"] = d.name.map({k: float(v[7]) for k, v in er.items()})
    d["rel_muslim"] = 1.0
    for r in ["hindu", "christian", "sikh", "buddhist", "jain", "other"]:
        d[f"rel_{r}"] = 0.0
    d["rel_year"] = 2022
    d["x_rel_note"] = ("Citizens must be Muslim (Constitution of Maldives 2008, Art. 9(d)); census does not tabulate "
                       "religion; foreign residents' religions not recorded")
    d["sex_ratio"] = 1000 * d.pop_female / d.pop_male
    d["country"] = "MDV"; d["census_year"] = 2022; d["x_disputed"] = False
    zp = OUT / "raw" / "hdx" / "mdv" / "mdv_admin_boundaries.shp.zip"
    # atoll geometry = union of its island polygons (COD-AB adm2); the adm1 layer is an atoll outline
    # that includes lagoon/ocean (~22,700 km2 vs ~250 km2 of land)
    a1 = gpd.read_file(f"zip://{zp}!mdv_admin1.shp")[["adm1_pcode", "adm1_name"]]
    a2 = gpd.read_file(f"zip://{zp}!mdv_admin2.shp")[["adm1_pcode", "geometry"]]
    a2["geometry"] = a2.geometry.make_valid()
    g = a2.dissolve(by="adm1_pcode").reset_index().merge(a1, on="adm1_pcode")
    g["district_id"] = "MDV-" + g.adm1_pcode
    m = g.merge(d, left_on="adm1_name", right_on="name", how="outer", indicator=True)
    assert (m._merge == "both").all(), m[m._merge != "both"]
    m["admin1"] = np.where(m.name == MALE, "Malé City", m.name + " Atoll")
    m["name"] = np.where(m.name == MALE, "Malé", m.name)
    m = gpd.GeoDataFrame(m.drop(columns=["_merge", "adm1_pcode", "adm1_name"]), geometry="geometry", crs=g.crs)
    m.to_file(WORK / "MDV.gpkg", driver="GPKG")
    print("MDV", len(m), "rows; pop", m.pop_total.sum())


if __name__ == "__main__":
    main()
