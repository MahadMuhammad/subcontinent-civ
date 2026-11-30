"""Sri Lanka districts: Census of Population and Housing 2024 (DCS) district tables; geometry HDX COD-AB adm2.
Output: _work/LKA.gpkg"""
import re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa
import numpy as np, pandas as pd, geopandas as gpd

OUT = H.INTERIM / "districts" / "rest"; RAW = OUT / "raw" / "lka_cph2024"; WORK = OUT / "_work"
ALIAS = {"Moneragala": "Monaragala", "Rathnapura": "Ratnapura", "Nuwaraeliya": "Nuwara Eliya", "Nuwara-Eliya": "Nuwara Eliya",
         "Mulativu": "Mullaitivu", "Mullativu": "Mullaitivu", "Hambanthota": "Hambantota", "Kegale": "Kegalle",
         "Ampare": "Ampara", "Puttlam": "Puttalam", "Trinco": "Trincomalee"}


def eng(v):
    if not isinstance(v, str):
        return None
    m = re.findall(r"[A-Za-z][A-Za-z \-]*", v)
    if not m:
        return None
    n = m[-1].strip()
    n = ALIAS.get(n, n)
    n = ALIAS.get(n.replace(" ", ""), n)
    return n


def district_rows(table, ncols):
    """Rows of a CPH2024 district table keyed by English district name (count rows, not % rows)."""
    x = pd.read_excel(RAW / f"{table}.xlsx", header=None)
    out = {}
    for _, r in x.iterrows():
        n = eng(r[0])
        if not n or n in ("District", "Sri Lanka"):
            continue
        vals = pd.to_numeric(r.iloc[1:], errors="coerce").dropna().values
        if len(vals) >= ncols:
            out[n] = vals[:ncols]
    return out


def main():
    a1 = district_rows("PopulationA_A1", 3)            # total, male, female
    a3 = district_rows("PopulationA_A3", 7)            # total, Buddhist, Hindu, Islam, RC, other Christian, other
    a2 = district_rows("PopulationA_A2", 11)           # total, Sinhalese, SL Tamil, Indian Tamil, Moor, Burgher, Malay, Chetty, Bharatha, Veddah, other
    a5 = district_rows("HousingA_A5", 16)              # households + 15 water sources
    a7 = district_rows("HousingA_A7", 8)               # households + 7 lighting
    a8 = district_rows("HousingA_A8", 8)               # households + 7 toilet
    a6 = district_rows("HousingA_A6", 9)               # households + firewood, kerosene, gas, electricity, sawdust, biogas, other, not relevant
    names = sorted(a1)
    assert len(names) == 25, names
    for t in (a2, a3, a5, a6, a7, a8):
        assert set(t) == set(names), set(t) ^ set(names)
    rows = []
    for n in names:
        p, r, e, w, l, t, ck = a1[n], a3[n], a2[n], a5[n], a7[n], a8[n], a6[n]
        eth = dict(zip(["Sinhalese", "Sri Lankan Tamil", "Indian Tamil", "Sri Lankan Moor", "Burgher", "Malay",
                        "Sri Lankan Chetty", "Bharatha", "Veddah", "Other"], e[1:]))
        rows.append(dict(
            name=n, pop_total=p[0], pop_male=p[1], pop_female=p[2], households=l[0],
            rel_buddhist=r[1] / r[0], rel_hindu=r[2] / r[0], rel_muslim=r[3] / r[0], rel_christian=(r[4] + r[5]) / r[0],
            rel_other=r[6] / r[0], rel_sikh=np.nan, rel_jain=np.nan, x_rel_roman_catholic=r[4] / r[0],
            hh_electricity=(l[1] + l[3] + l[4]) / l[0], x_hh_grid_electricity=l[1] / l[0],
            hh_tap_water=(w[6] + w[7] + w[8] + w[9]) / w[0],
            x_hh_protected_well_water=w[1] / w[0],
            hh_toilet=(t[0] - t[7]) / t[0], x_hh_toilet_exclusive=(t[1] + t[3]) / t[0],
            x_hh_open_defecation=t[7] / t[0], x_hh_firewood=ck[1] / ck[0], x_hh_lpg_png=ck[3] / ck[0],
            x_eth_sinhalese=e[1] / e[0], x_eth_sl_tamil=e[2] / e[0], x_eth_indian_tamil=e[3] / e[0], x_eth_moor=e[4] / e[0],
            x_ethnic_majority=max(eth, key=eth.get)))
    d = pd.DataFrame(rows)
    # urban population: GN-level sector table aggregated to district (Urban incl. Estate Urban)
    gn = pd.read_excel(RAW / "GNLevel_GN_Level_Population_by_Sector.xlsx", header=None, skiprows=8)
    gn = gn[pd.to_numeric(gn[4], errors="coerce").notna()]         # GN rows only
    gn[0] = gn[0].astype(int)
    urb = gn.groupby(0)[[6, 7, 9]].sum()
    urb.index = "LKA-LK" + urb.index.astype(str)
    # geometry
    zp = OUT / "raw" / "hdx" / "lka" / "lka_admin_boundaries.shp.zip"
    g = gpd.read_file(f"zip://{zp}!lka_admin2.shp")[["adm2_pcode", "adm2_name", "adm1_name", "geometry"]]
    g = g.rename(columns={"adm2_name": "name", "adm1_name": "admin1"})
    g["admin1"] = g.admin1 + " Province"
    g["district_id"] = "LKA-" + g.adm2_pcode
    m = g.merge(d, on="name", how="outer", indicator=True)
    assert (m._merge == "both").all(), m[m._merge != "both"][["name", "_merge"]]
    m = m.drop(columns=["_merge", "adm2_pcode"])
    m["pop_urban"] = m.district_id.map(urb[7])
    chk = (m.district_id.map(urb[6]) - m.pop_total).abs().max()
    assert chk < 5, f"GN sector totals disagree with A1 by {chk}"
    m["x_pop_estate"] = m.district_id.map(urb[9])
    m["country"] = "LKA"; m["census_year"] = 2024; m["rel_year"] = 2024
    m["sex_ratio"] = 1000 * m.pop_female / m.pop_male
    m["x_disputed"] = False
    m = gpd.GeoDataFrame(m, geometry="geometry", crs=g.crs)
    m.to_file(WORK / "LKA.gpkg", driver="GPKG")
    print("LKA", len(m), "rows; pop", m.pop_total.sum(), "urban", m.pop_urban.sum())


if __name__ == "__main__":
    main()
