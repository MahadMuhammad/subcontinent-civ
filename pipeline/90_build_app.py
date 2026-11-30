"""Integration: domain outputs -> Civ translation -> app/public/data/*.json

Runs with whatever domain outputs exist (falls back to placeholders so the front end
always has schema-valid data).  The Civ translation rules live in pipeline/rules.py.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import hexgrid as H  # noqa: E402
import rules as R  # noqa: E402
import encyclopedia as EN  # noqa: E402
import extras as EX  # noqa: E402

OUT = H.ROOT / "app" / "public" / "data"
OUT.mkdir(parents=True, exist_ok=True)
I = H.INTERIM


def jdump(obj, name):
    def default(o):
        if isinstance(o, (np.integer,)):
            return int(o)
        if isinstance(o, (np.floating,)):
            return None if not np.isfinite(o) else float(o)
        if isinstance(o, (np.bool_,)):
            return bool(o)
        if isinstance(o, np.ndarray):
            return o.tolist()
        if o is pd.NA or o is pd.NaT:
            return None
        if isinstance(o, pd.Timestamp):
            return str(o)[:10]
        raise TypeError(type(o))
    def san(o):
        if o is pd.NA or o is pd.NaT:
            return None
        if isinstance(o, float):
            return o if math.isfinite(o) else None
        if isinstance(o, np.floating):
            return float(o) if np.isfinite(o) else None
        if isinstance(o, dict):
            return {k: san(v) for k, v in o.items()}
        if isinstance(o, (list, tuple)):
            return [san(v) for v in o]
        return o
    if not isinstance(obj, dict) or "cols" not in obj:
        obj = san(obj)
    s = json.dumps(obj, default=default, separators=(",", ":"), allow_nan=False)
    (OUT / name).write_text(s)
    print(f"  wrote {name}: {len(s)/1e6:.2f} MB")


def clean_col(a, nd=None):
    """numpy/pandas column -> JSON-safe list (NaN -> None, round floats)."""
    s = pd.Series(a)
    if str(s.dtype) in ("Int64", "Int32", "Int16", "Int8", "Float64", "Float32", "boolean"):
        s = s.astype("float64")
    if s.dtype == object:
        sample = s.dropna()
        if len(sample) and all(isinstance(v, (int, float, np.integer, np.floating, bool, np.bool_)) for v in sample.values[:200]):
            s = pd.to_numeric(s, errors="coerce")
    if s.dtype.kind == "f":
        if nd is not None:
            s = s.round(nd)
        return [None if not np.isfinite(v) else (int(v) if nd == 0 else float(v)) for v in s.values]
    if s.dtype.kind == "M":
        return [None if pd.isna(v) else str(v)[:10] for v in s.values]
    if s.dtype.kind in "iu":
        return s.astype(int).tolist()
    if s.dtype.kind == "b":
        return s.astype(int).tolist()
    return [None if (v is None or v is pd.NA or (isinstance(v, float) and math.isnan(v))) else (v.item() if hasattr(v, "item") else v) for v in s.values]


def read_opt(path):
    p = I / path
    if p.exists():
        if p.suffix == ".parquet":
            return pd.read_parquet(p)
        if p.suffix in (".json", ".geojson"):
            return json.loads(p.read_text())
    return None


def deep_prune(o):
    """Recursively drop None/NaN/empty-string/'nan' values and empty lists/dicts (the app hides missing data)."""
    if isinstance(o, dict):
        out = {}
        for k, v in o.items():
            v = deep_prune(v)
            if R._empty(v):
                continue
            out[k] = v
        return out
    if isinstance(o, list):
        return [x for x in (deep_prune(v) for v in o) if not R._empty(x)]
    if isinstance(o, float) and not math.isfinite(o):
        return None
    return o


EXTRA_LAYER_DESC = {"peaks": "Highest peaks with elevation, prominence and first ascent (Wikipedia list of highest mountains, Wikidata).",
                    "wildlife": "Wildlife sanctuaries and national parks known for flagship species.",
                    "architecture": "Landmark buildings by architectural style (Wikidata).",
                    "gi": "Geographical Indications: products legally tied to their place of origin (national GI registries)."}


PLACEHOLDER_SRC = {  # generic ids used by v2 builders -> real ids of that domain's sources file (pipeline/sources/<domain>.json)
    "society": "society", "cityinfo": "cityinfo", "history": "history", "nature": "nature", "gbif": ["gbif_occurrences"],
    "osm_overture": ["osm", "overture_2026_11"], "kummu_gdp": ["kummu_gdppc_v4"], "worldpop": ["worldpop_r2025a"],
    "mapspam": ["mapspam2010"], "overture": ["overture_2026_11"], "copernicus_dem": ["copernicus_dem_glo90"],
    "esa_worldcover": ["esa_worldcover_2021"], "worldclim": ["worldclim_2_1"], "wdpa": ["wdpa_2026_11"], "worldbank_wdi": ["wb_wdi"],
}


def resolve_source_ids(sources, lenses, coldict, features, wonders, pedia, eras=None):
    """Every cited source id must exist in sources.json (CONTRACT: every number traces to a source). Placeholder ids
    are mapped to the real ids of their domain; anything still unknown is dropped and reported."""
    known = {s["id"] for s in sources}
    by_dom = {}
    for s_ in sources:
        by_dom.setdefault(s_.get("domain"), []).append(s_["id"])
    missing = set()

    def fix(lst):
        if not isinstance(lst, list):
            return lst
        out = []
        for x in lst:
            if x in known:
                out.append(x); continue
            m = PLACEHOLDER_SRC.get(x) or (x if x in by_dom else None)  # a domain name stands for its registry
            if isinstance(m, str):
                m = by_dom.get(m, [])[:4] or ["wikipedia", "wikidata"]  # domain registry not written yet
            m = [y for y in (m or []) if y in known]
            if not m:
                missing.add(x)
            out += m
        return list(dict.fromkeys(out))
    for L in lenses:
        L["sources"] = fix(L.get("sources") or [])
    for v in coldict.values():
        if "sources" in v:
            v["sources"] = fix(v["sources"])
    for lay in features["layers"].values():
        lay["sources"] = fix(lay.get("sources") or [])
    for w in wonders:
        if "sources" in w:
            w["sources"] = fix(w["sources"])
    for t in pedia.get("topics", []):
        for sec in t.get("sections", []):
            sec["sources"] = fix(sec.get("sources") or [])
    for p_ in (eras or {}).get("polities", []):
        p_["sources"] = fix(p_.get("sources") or [])
    for ev in (eras or {}).get("timeline", []):
        if isinstance(ev.get("sources"), list):
            ev["sources"] = fix(ev["sources"])
    if missing:
        print("WARNING unknown source ids dropped:", sorted(missing))


def main():
    grid = H.load_grid().copy()
    # Show only the 7 countries (incl. disputed areas they claim) and their surrounding sea; neighbouring
    # countries are not drawn (the front end renders everything else as unexplored fog).
    grid = grid[grid.in_scope | (grid.is_water & (grid.ring <= 6))].reset_index(drop=True)
    print("grid", len(grid))
    ctx = R.Context(grid=grid, interim=I)
    hexes = R.build_hexes(ctx)
    districts = R.build_districts(ctx)
    hexes["district"] = R.hex_district_assignment(ctx, hexes, ctx.cache.get("_D"), ctx.cache.get("_W"))
    districts = R.district_aggregates(ctx, districts, hexes)
    cities = R.build_cities(ctx)
    hexes = R.assign_territory(ctx, hexes, cities)
    wonders = R.build_wonders(ctx)
    R.apply_wonder_faith(hexes, wonders)
    R.city_details(ctx, hexes, cities, districts, wonders)
    R.finalize_cities(cities, wonders)
    cityinfo = EN.build_cityinfo(ctx, cities)
    ctx.cache["_cityinfo"] = cityinfo
    cities += EN.neighbour_cities(ctx, len(cities))
    for c in cities:
        if c.get("neighbour"):
            i = hexes.index[hexes.id == c["hex"]]
            if len(i) and hexes.at[i[0], "city"] < 0:
                hexes.at[i[0], "city"] = c["id"]
    hexes = EN.extra_hex_columns(ctx, hexes, cities)
    districts = EN.extra_district_columns(ctx, districts)
    features = R.build_features(ctx)
    features["layers"].update(EN.extra_layers(ctx))
    lines = R.build_lines(ctx)
    idset = set(hexes.id.values)
    land_in = set(hexes.id[(hexes.scope == 1) & (hexes.water == 0)].values)
    for k in ("peaks", "natural"):  # border summits (Everest, Lhotse, K2…) sit in a China-administered hex: use the adjacent in-scope hex
        for it in features["layers"].get(k, {}).get("items", []):
            if it.get("hex") not in idset and isinstance(it.get("hex"), str):
                q, r = H.id_to_qr(it["hex"])
                nb = [f"{a}_{b}" for a, b in H.neighbors(q, r) if f"{a}_{b}" in land_in]
                if nb:
                    it["hex"] = nb[0]
    for key, lay in features["layers"].items():
        lay.setdefault("sources", R.LAYER_SRC.get(key, []))
        if not lay.get("desc"):
            lay["desc"] = EXTRA_LAYER_DESC.get(key, "")
    for k, lay in features["layers"].items():
        lay["items"] = [it for it in lay["items"] if it.get("hex") in idset]
    for w in wonders:  # border wonders (Everest, Lhotse…) → adjacent in-scope hex
        if w.get("hex") not in idset and isinstance(w.get("hex"), str):
            q, r = H.id_to_qr(w["hex"])
            nb = [f"{a}_{b}" for a, b in H.neighbors(q, r) if f"{a}_{b}" in land_in]
            if nb:
                w["hex"] = nb[0]
        nm = w.get("name") or ""
        if " — " in nm:  # "World Heritage — Taj Mahal" -> "Taj Mahal" (the category is shown separately)
            w["name"] = nm.split(" — ", 1)[1]
    wonders = [w for w in wonders if w.get("hex") in idset]
    for w_i, w in enumerate(wonders):
        w["id"] = w_i
    for c in cities:  # the ★ capital badge already says it
        if (c.get("epithet") or "").startswith("Capital of"):
            c.pop("epithet", None); c.pop("epithet_why", None)
        c["wonders"] = [x for x in c.get("wonders", []) if any(w["name"] == x.get("name", "").split(" — ", 1)[-1] for w in wonders)]
        for x in c["wonders"]:
            x["name"] = x["name"].split(" — ", 1)[-1]
            x["id"] = next(w["id"] for w in wonders if w["name"] == x["name"])
    lenses, coldict = R.build_lenses(ctx, hexes, districts)
    lenses += EN.extra_lenses(ctx, hexes, districts)
    for c, lab in [("wild_species", "Flagship species recorded"), ("wild_obs", "GBIF occurrences (flagship species)"),
                   ("wild_flagship", "Most-recorded flagship species"), ("city_founded", "Founding year of the working city")]:
        if c in hexes.columns:
            base = {"label": lab, "unit": "", "nd": 0 if c != "wild_flagship" else None, "table": "hex",
                    "format": "text" if c == "wild_flagship" else ("year" if c == "city_founded" else "int"), "group": "Nature" if c.startswith("wild") else "History",
                    "sources": ["gbif_occurrences"] if c.startswith("wild") else ["wikipedia", "wikidata"]}
            coldict[c] = {**base, **{k: v for k, v in coldict.get(c, {}).items() if k in ("label", "unit", "desc", "sources") and v}}
    for c, lab in [("lang_family", "Language family"), ("script", "Writing script")]:
        if districts is not None and c in districts.columns:
            coldict[c] = {"label": lab, "unit": "", "nd": None, "table": "district", "format": "text", "group": "Language",
                          "sources": coldict.get(c, {}).get("sources") or ["glottolog", "wikipedia"], "desc": coldict.get(c, {}).get("desc", "")}
    adm = dict(zip(hexes.id, hexes.admin))
    for w in wonders:
        if adm.get(w["hex"]):
            w["country"] = adm[w["hex"]]
    eras = EN.build_eras(ctx, hexes, districts)
    pedia = EN.build_encyclopedia(ctx, eras, cities, wonders)
    for t in pedia.get("topics", []):  # refs must point at mapped hexes
        for sec in t.get("sections", []):
            keep = []
            for it in sec.get("items", []):
                ref = it.get("ref")
                if ref and ref.get("type") == "hex" and ref.get("id") not in idset:
                    q, r = H.id_to_qr(ref["id"])
                    nb = [f"{a}_{b}" for a, b in H.neighbors(q, r) if f"{a}_{b}" in land_in]
                    if nb:
                        ref["id"] = nb[0]
                    elif t["key"] == "mountains" and sec.get("title") == "Highest peaks":
                        continue  # a peak outside the seven countries
                    else:
                        it.pop("ref")
                keep.append(it)
            sec["items"] = keep
    pedia = EN.fix_section_sources(pedia, wonders)
    pedia = EN.clean_pedia(pedia, set(hexes.id.values), len(cities), land_in)
    cityinfo = deep_prune(cityinfo)
    advisors = R.build_advisors(ctx, hexes, districts, cities, wonders)
    for a in advisors["advisors"]:
        for rk in a.get("rankings", []):
            for k in ("unit", "column"):
                if not rk.get(k):
                    rk.pop(k, None)
            for row in rk.get("rows", []):
                if row.get("ref") is None:
                    row.pop("ref", None)
        for it in a.get("insights", []):
            if it.get("ref") is None:
                it.pop("ref", None)
    sources = R.collect_sources(ctx)
    meta = R.build_meta(ctx, hexes, cities, districts)
    resolve_source_ids(sources, lenses, coldict, features, wonders, pedia, eras)
    R.print_checks(hexes, districts, cities, wonders)
    hexes = hexes.drop(columns=[c for c in hexes.columns if c.startswith("_")])
    # ---- write
    jdump(meta, "meta.json")
    cols = {}
    for c in hexes.columns:
        nd = coldict.get(c, {}).get("nd", None)
        cols[c] = clean_col(hexes[c].values, nd)
    jdump({"n": len(hexes), "cols": cols}, "hexes.json")
    dcols = {c: clean_col(districts[c].values, coldict.get(c, {}).get("nd", 4)) for c in districts.columns}
    jdump({"n": len(districts), "cols": dcols}, "districts.json")
    jdump(cities, "cities.json")
    jdump(wonders, "wonders.json")
    jdump(features, "features.json")
    jdump(lines, "lines.json")
    jdump(lenses, "lenses.json")
    jdump({k: {kk: vv for kk, vv in v.items() if kk != "nd"} for k, v in coldict.items()}, "columns.json")
    jdump(advisors, "advisors.json")
    jdump(sources, "sources.json")
    jdump(eras or {"years": [], "polities": [], "grid": {}, "labels": {}, "timeline": []}, "eras.json")
    jdump(pedia, "encyclopedia.json")
    jdump(cityinfo, "cityinfo.json")
    # ---- wow features (monsoon animation, "Did you know?" cards, guided tour) — computed from the final tables
    monsoon = EX.build_monsoon(ctx, hexes)
    jdump(monsoon, "monsoon.json")
    facts = EX.build_facts(ctx, hexes, districts, cities, wonders, features, eras, pedia, sources, coldict, meta)
    jdump(facts, "facts.json")
    jdump(EX.build_tour(ctx, hexes, cities, features, eras, lenses, pedia, meta), "tour.json")
    EX.review(OUT, sources)
    about = (H.ROOT / "pipeline" / "about.md")
    (OUT / "about.md").write_text(about.read_text() if about.exists() else "# Subcontinent Civ\n")


if __name__ == "__main__":
    main()
