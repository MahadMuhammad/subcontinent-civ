"""Cities: fill missing official (census) populations and project official figures to 2025.

Used by 62_cities_build.py (QA I14 / C5):
  * fill_missing_official(c): for cities whose pop_official is NaN, look up census figures on Wikidata
    (P1082 statements with point-in-time P585 / determination method P459) and in the English Wikipedia
    infobox (population_total + population_as_of).  Only figures dated to a census year of that country
    (or flagged as census on Wikidata) are accepted; estimates / undated values are ignored.  The latest
    accepted census wins (Wikidata census-method statement first on ties).
  * project_2025(c): pop_official_2025_est = pop_official x prod_{y=year+1..2025}(1 + g_y/100) with g_y
    the World Bank urban population growth (SP.URB.GROW, annual %) of the city's country; years without
    a WB value use the latest available year.
All downloads are cached (data/raw/wikidata, data/raw/wikipedia_cities/info, data/raw/worldbank).
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
import urllib.parse
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import hexgrid as H  # noqa: E402
import wiki, wdq  # noqa: E402

CENSUS_YEARS = {"IND": {2011, 2001}, "PAK": {2023, 2017, 1998}, "BGD": {2022, 2011}, "NPL": {2021, 2011},
                "LKA": {2024, 2012, 2001}, "BTN": {2017, 2005}, "MDV": {2022, 2014}}
WB_GROW_URL = ("https://api.worldbank.org/v2/country/IND;PAK;BGD;NPL;BTN;LKA;MDV/indicator/SP.URB.GROW"
               "?format=json&date=1995:2025&per_page=1000")


def _num(s):
    if not isinstance(s, str):
        return np.nan
    if re.search(r"estimat|approx|\bc\.\s*\d|projected", s, re.I):
        return np.nan
    s = re.sub(r"<ref.*", "", s)
    m = re.match(r"\s*([\d][\d,\.]*)", s)
    if not m:
        return np.nan
    try:
        return float(m.group(1).replace(",", ""))
    except ValueError:
        return np.nan


def _year(s):
    if not isinstance(s, str):
        return np.nan
    m = re.search(r"(19|20)\d\d", s)
    return int(m.group(0)) if m else np.nan


def _key(qids):
    return hashlib.md5(" ".join(sorted(qids)).encode()).hexdigest()[:12]


def wikidata_pops(qids):
    vals = " ".join("wd:" + q for q in qids)
    q = f"""SELECT ?item ?pop ?date ?method ?article WHERE {{
 VALUES ?item {{ {vals} }}
 ?item p:P1082 ?st. ?st ps:P1082 ?pop.
 OPTIONAL {{ ?st pq:P585 ?date }} OPTIONAL {{ ?st pq:P459 ?method }}
 OPTIONAL {{ ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/> }} }}"""
    d = wdq.sparql_df(q, f"cities_fill_pops_{_key(qids)}")
    q2 = f"""SELECT ?item ?article WHERE {{ VALUES ?item {{ {vals} }}
 ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/> }}"""
    a = wdq.sparql_df(q2, f"cities_fill_articles_{_key(qids)}")
    for x in (d, a):
        x["item"] = x["item"].str.split("/").str[-1]
    a["title"] = a["article"].map(lambda u: urllib.parse.unquote(u.split("/wiki/")[-1]).replace("_", " "))
    return d, a.drop_duplicates("item").set_index("item")["title"].to_dict()


def infobox_pops(titles):
    out = {}
    titles = list(dict.fromkeys(t for t in titles if t))
    for k in range(0, len(titles), 40):
        b = titles[k:k + 40]
        dest = wiki.RAW_WP / "info" / f"fill_pops_{_key(b)}.json"
        url = ("https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=revisions"
               "&rvprop=content&rvslots=main&titles=" + urllib.parse.quote("|".join(b)))
        wiki._curl(url, dest)
        j = json.loads(dest.read_text())["query"]
        red = {r["from"]: r["to"] for r in j.get("redirects", [])}
        norm = {r["from"]: r["to"] for r in j.get("normalized", [])}
        pages = {p["title"]: p for p in j["pages"].values()}
        for t in b:
            tt = norm.get(t, t)
            p = pages.get(red.get(tt, tt))
            if not p or "revisions" not in p:
                continue
            txt = p["revisions"][0]["slots"]["main"]["*"]
            pt = re.search(r"\|\s*population_total\s*=\s*([^\n|]*)", txt)
            pa = re.search(r"\|\s*population_as_of\s*=\s*([^\n|]*)", txt)
            out[t] = (pt.group(1).strip() if pt else None, pa.group(1).strip() if pa else None, p["title"])
    return out


def fill_missing_official(c: pd.DataFrame) -> pd.DataFrame:
    c = c.copy()
    if "pop_official_src" not in c:
        c["pop_official_src"] = np.where(c.pop_official.notna(), c.get("source"), None)
    miss = c.pop_official.isna() & c.wikidata.notna()
    qids = sorted(c.loc[miss, "wikidata"].unique().tolist())
    if not qids:
        return c
    d, art = wikidata_pops(qids)
    ib = infobox_pops([art.get(q) for q in qids])
    d["year"] = d["date"].map(_year)
    d["census"] = d["method"].fillna("").str.endswith("/Q39825")
    filled = []
    for i in c.index[miss]:
        iso, q = c.at[i, "country"], c.at[i, "wikidata"]
        cy = CENSUS_YEARS.get(iso, set())
        cand = []
        for r in d[d["item"] == q].itertuples():
            if r.census or (r.year in cy):
                cand.append((r.year if np.isfinite(r.year) else 0, 1 if r.census else 0, float(r.pop),
                             f"wikidata:{q}", "city/town (census, via Wikidata)"))
        t = art.get(q)
        if t in ib:
            v, asof, title = ib[t]
            y = _year(asof)
            val = _num(v)
            if np.isfinite(val) and (y in cy or (isinstance(asof, str) and "census" in asof.lower() and np.isfinite(y))):
                cand.append((y, 0, val, f"wikipedia:{title}", "city/town (census, via Wikipedia)"))
        cand = [x for x in cand if x[0] and x[2] > 0]
        if not cand:
            continue
        y, _, v, src, typ = sorted(cand, key=lambda x: (x[0], x[1]))[-1]
        c.at[i, "pop_official"] = v
        c.at[i, "pop_official_year"] = y
        c.at[i, "pop_official_type"] = typ
        c.at[i, "pop_official_src"] = src
        filled.append((c.at[i, "name"], iso, int(v), y, src))
    print(f"official population filled for {len(filled)} of {miss.sum()} cities:")
    for f in filled:
        print("   ", f)
    still = c[c.pop_official.isna() & c.capital.notna()]
    print("capitals still without official pop:", still[["name", "country"]].values.tolist())
    return c


def urban_growth():
    p = H.fetch(WB_GROW_URL, H.RAW / "worldbank" / "SP.URB.GROW_1995_2025_scope7.json", min_bytes=200, timeout=120)
    j = json.loads(Path(p).read_text())
    g = pd.DataFrame([(r["countryiso3code"], int(r["date"]), r["value"]) for r in j[1]],
                     columns=["iso3", "year", "g"]).dropna()
    return g


def project_2025(c: pd.DataFrame) -> pd.DataFrame:
    c = c.copy()
    g = urban_growth()
    fac = {}
    for iso, gg in g.groupby("iso3"):
        s = gg.set_index("year")["g"].sort_index()
        last = s.iloc[-1]
        for y0 in range(1995, 2026):
            f = 1.0
            for y in range(y0 + 1, 2026):
                f *= 1 + (s.get(y, last if y > s.index.max() else np.nan)) / 100
            fac[(iso, y0)] = f
    yr = pd.to_numeric(c.pop_official_year, errors="coerce")
    f = [fac.get((iso, int(y)), np.nan) if np.isfinite(y) else np.nan for iso, y in zip(c.country, yr)]
    c["pop_official_growth_factor"] = np.round(f, 4)
    c["pop_official_2025_est"] = (pd.to_numeric(c.pop_official, errors="coerce") * c.pop_official_growth_factor).round()
    print("WB urban growth factor to 2025 by country (from census year):",
          {f"{k[0]}{k[1]}": round(v, 3) for k, v in fac.items() if k[1] in (2011, 2012, 2017, 2021, 2022, 2023, 2024)
           and k[1] in CENSUS_YEARS.get(k[0], ())})
    return c
