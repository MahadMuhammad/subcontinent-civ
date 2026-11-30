"""Parsers for PBS Census-2023 district-wise Excel tables (www.pbs.gov.pk/result-excel/)."""
import re
from pathlib import Path
import numpy as np
import pandas as pd

UNITS = ["punjab_districts", "sindh_districts", "kp_districts", "balochistan_districts", "islamabad"]
PROV = {"punjab_districts": "Punjab", "sindh_districts": "Sindh", "kp_districts": "Khyber Pakhtunkhwa",
        "balochistan_districts": "Balochistan", "islamabad": "Islamabad"}


def norm(s):
    s = re.sub(r"\s+", " ", str(s)).strip().upper()
    return s


ALIAS = {"TANDO AHYAR": "TANDO ALLAHYAR", "MALAKAND PROTECTED AREA": "MALAKAND"}


def is_district(label):
    return bool(re.search(r"\bDISTRICT$", norm(label))) or norm(label) == "MALAKAND PROTECTED AREA"


def dname(label):
    n = re.sub(r"\s*DISTRICT$", "", norm(label)).strip()
    return ALIAS.get(n, n)


def read(raw: Path, table: str, unit: str):
    return pd.read_excel(raw / f"table_{table}_{unit}.xlsx", header=None)


def blocks(df):
    """Yield (district_name, sub-dataframe of rows until next district/tehsil/sub-division header)."""
    lab = df[0].map(norm)
    starts = [i for i, v in lab.items() if is_district(v)]
    for k, i in enumerate(starts):
        j = starts[k + 1] if k + 1 < len(starts) else len(df)
        yield dname(lab[i]), i, df.iloc[i:j]


def first_row(block, label, after=0):
    lab = block[0].map(norm)
    hits = [i for n, (i, v) in enumerate(lab.items()) if n >= after and v == label]
    return block.loc[hits[0]] if hits else None


def num(v):
    try:
        f = float(v)
        return f if np.isfinite(f) else np.nan
    except Exception:
        return np.nan


def table1(raw, unit):
    df = read(raw, "1", unit); out = []
    for name, i, b in blocks(df):
        r = df.loc[i]
        urban = first_row(b, "URBAN")
        out.append(dict(census_name=name, province=PROV[unit], x_area_census_km2=num(r[1]), pop_total=num(r[2]),
                        pop_male=num(r[3]), pop_female=num(r[4]), x_pop_transgender=num(r[5]),
                        pop_urban=num(urban[2]) if urban is not None else 0.0,
                        x_avg_hh_size=num(r[9]), x_pop_2017=num(r[10]), x_growth_2017_2023=num(r[11])))
    return pd.DataFrame(out)


def table9(raw, unit):
    df = read(raw, "9", unit); out = []
    hdr = [norm(c) for c in df.iloc[1].tolist()]
    for name, i, b in blocks(df):
        r = first_row(b, "ALL SEXES")
        d = {h: num(r[k]) for k, h in enumerate(hdr) if k > 0}
        tot = d["TOTAL POPULATION"]
        hindu = d["HINDU JATI"] + d["SCHEDULED CASTES"]
        out.append(dict(census_name=name, rel_muslim=d["MUSLIM"] / tot, rel_christian=d["CHRISTIAN"] / tot,
                        rel_hindu=hindu / tot, rel_sikh=d["SIKH"] / tot, rel_buddhist=np.nan, rel_jain=np.nan,
                        rel_other=(d["QADIANI/ AHMADI"] + d["PARSI"] + d["OTHERS"]) / tot,
                        x_rel_ahmadi=d["QADIANI/ AHMADI"] / tot, x_rel_scheduled_caste=d["SCHEDULED CASTES"] / tot))
    return pd.DataFrame(out)


def table12(raw, unit):
    df = read(raw, "12", unit); out = []
    for name, i, b in blocks(df):
        r = first_row(b, "LITERATE %")
        out.append(dict(census_name=name, literacy_rate=num(r[1]), literacy_male=num(r[2]), literacy_female=num(r[3])))
    return pd.DataFrame(out)


def table14(raw, unit):
    df = read(raw, "14", unit); out = []
    for name, i, b in blocks(df):
        g = {k: first_row(b, k) for k in ["POPULATION", "EMPLOYED", "PAID EMPLOYEE", "OWN ACCOUNT (AGRI)",
                                          "OWN ACCOUNT (NON-A)", "EMPLOYER", "UNPAID F.HELPER (AGRI)",
                                          "UNPAID F.HELPER (NON-A)", "UNEMPLOYED"]}
        v = {k: (num(r[1]) if r is not None else np.nan) for k, r in g.items()}
        out.append(dict(census_name=name, x_pop10plus=v["POPULATION"], workers_total=v["EMPLOYED"],
                        x_emp_paid_employee=v["PAID EMPLOYEE"], x_emp_own_account_agri=v["OWN ACCOUNT (AGRI)"],
                        x_emp_own_account_nonagri=v["OWN ACCOUNT (NON-A)"], x_emp_employer=v["EMPLOYER"],
                        x_emp_unpaid_helper_agri=v["UNPAID F.HELPER (AGRI)"],
                        x_emp_unpaid_helper_nonagri=v["UNPAID F.HELPER (NON-A)"], x_unemployed=v["UNEMPLOYED"]))
    return pd.DataFrame(out)


def table21(raw, unit):
    df = read(raw, "21", unit); out = []
    for name, i, b in blocks(df):
        r = first_row(b, "TOTAL")
        out.append(dict(census_name=name, households=num(r[5])))
    return pd.DataFrame(out)


def housing(raw, unit, table, cols):
    df = read(raw, table, unit); out = []
    for name, i, b in blocks(df):
        r = first_row(b, "ALL LOCALITIES")
        d = dict(census_name=name)
        for k, c in cols.items():
            d[k] = num(r[c])
        out.append(d)
    return pd.DataFrame(out)


def load_all(raw):
    frames = []
    for unit in UNITS:
        t = table1(raw, unit)
        for f in [table9(raw, unit), table12(raw, unit), table14(raw, unit), table21(raw, unit),
                  housing(raw, unit, "22", {"_hh22": 1, "_elec": 2, "_solar": 3, "_gas": 5, "_lpg": 6, "_wood": 7}),
                  housing(raw, unit, "23", {"_hh23": 1, "_improved": 2, "_inside": 3, "_tap": 5}),
                  housing(raw, unit, "24", {"_hh24": 1, "_flush": 3, "_nonflush": 4, "_notoilet": 5})]:
            dup = f.census_name.duplicated()
            if dup.any():
                raise ValueError(f"duplicate district names in {unit}: {f.census_name[dup].tolist()}")
            missing = set(t.census_name) ^ set(f.census_name)
            if missing:
                print("  name mismatch", unit, sorted(missing))
            t = t.merge(f, on="census_name", how="left")
        frames.append(t)
    d = pd.concat(frames, ignore_index=True)
    d["hh_electricity"] = d._elec / d._hh22
    d["x_hh_solar_lighting"] = d._solar / d._hh22
    d["x_hh_lpg_png"] = (d._gas + d._lpg) / d._hh22
    d["x_hh_firewood"] = d._wood / d._hh22
    d["hh_tap_water"] = d._tap / d._hh23
    d["x_hh_improved_water"] = d._improved / d._hh23
    d["hh_toilet"] = (d._flush + d._nonflush) / d._hh24
    d["x_hh_flush_toilet"] = d._flush / d._hh24
    d["x_hh_open_defecation"] = d._notoilet.where(d._notoilet.notna() | ((d._flush + d._nonflush) != d._hh24), 0.0) / d._hh24
    return d.drop(columns=[c for c in d.columns if c.startswith("_")])
