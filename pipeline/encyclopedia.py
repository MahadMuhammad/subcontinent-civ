"""v2 integration: eras (history slider), Civilopedia topics, city chronicles, neighbour cities,
new feature layers and lenses. Every builder tolerates missing inputs (returns empty structures)."""
from __future__ import annotations

import base64
import json
import math
import re

import numpy as np
import pandas as pd

from lib import hexgrid as H


def _j(v):
    if v is None or v is pd.NA or (isinstance(v, float) and math.isnan(v)):
        return None
    if not isinstance(v, (list, dict, str, np.ndarray)):
        try:
            if pd.isna(v):
                return None
        except (TypeError, ValueError):
            pass
    if isinstance(v, np.ndarray):
        return [_j(x) for x in v.tolist()]
    if isinstance(v, str) and v[:1] in "[{":
        try:
            return json.loads(v)
        except Exception:
            try:  # Python-repr lists/dicts written by some upstream scripts
                import ast
                return ast.literal_eval(v)
            except Exception:
                return v
    if hasattr(v, "item"):
        return v.item()
    return v


def _xy(lon, lat):
    x, y = H.lonlat_to_xy(np.asarray([lon], float), np.asarray([lat], float))
    return round(float(x[0]) / 1000, 2), round(float(y[0]) / 1000, 2)


# ------------------------------------------------------------------ eras
_ERA_CORR = H.ROOT / "pipeline" / "corrections" / "eras.json"


def correct_eras(E, hexes, districts=None):
    """Apply documented hex-mask overrides (pipeline/corrections/eras.json) to the snapshot table (index = hexes order)."""
    if not _ERA_CORR.exists():
        return E
    ops = json.loads(_ERA_CORR.read_text()).get("ops", [])
    adm = pd.Series(hexes.admin.values, index=E.index)
    scope = pd.Series((hexes.scope.values == 1) & (hexes.water.values == 0), index=E.index)
    d_idx = hexes.district.values if "district" in hexes.columns else np.full(len(hexes), -1)
    a1 = pd.Series([districts.admin1.iat[int(i)] if districts is not None and 0 <= i < len(districts) else None for i in d_idx], index=E.index)
    dn = pd.Series([districts["name"].iat[int(i)] if districts is not None and 0 <= i < len(districts) else None for i in d_idx], index=E.index)
    for op in ops:
        w = op.get("where", {})
        m = pd.Series(True, index=E.index)
        if "admin" in w:
            m &= adm.isin(w["admin"])
        if "admin1" in w:
            m &= a1.isin(w["admin1"])
        if "district" in w:
            m &= dn.isin(w["district"])
        if w.get("not"):
            m = ~m
        m &= scope
        for y in op["years"]:
            col = f"y_{y}"
            if col not in E.columns:
                continue
            mm = m & (E[col] == op["from"]) if op.get("from") else m
            E.loc[mm.values, col] = op.get("to")
            print(f"  eras correction {y}: {int(mm.sum())} hexes {op.get('from') or '*'} -> {op.get('to')}")
    return E


def build_eras(ctx, hexes, districts=None):
    P = ctx.get("history/polities.parquet")
    E = ctx.get("history/hex_eras.parquet")
    if P is None or E is None:
        return None
    E = E.drop_duplicates("hex_id").set_index("hex_id").reindex(hexes.id.values)
    E = correct_eras(E.copy(), hexes, districts)
    years = sorted(int(c[2:]) for c in E.columns if c.startswith("y_"))
    pid_to_idx = {}
    polities = []
    for _, r in P.iterrows():
        pid_to_idx[r.polity_id] = len(polities)
        x = y = None
        if pd.notna(r.get("capital_lon")) and pd.notna(r.get("capital_lat")):
            x, y = _xy(r.capital_lon, r.capital_lat)
        polities.append({"id": len(polities), "key": r.polity_id, "name": r["name"], "start": _j(r.get("start_year")), "end": _j(r.get("end_year")),
                         "type": _j(r.get("type")), "color": _j(r.get("color")) or "#888888", "capital": _j(r.get("capital")), "x": x, "y": y,
                         "summary": _j(r.get("summary")), "rulers": _j(r.get("rulers_json")) or [], "impact": _j(r.get("impact")),
                         "wikidata": _j(r.get("wikidata")), "sources": _j(r.get("sources")) or []})
    grid = {}
    for yv in years:
        col = E[f"y_{yv}"].map(lambda p: pid_to_idx.get(p, -1) if isinstance(p, str) or pd.notna(p) else -1).fillna(-1).astype("int16").values
        grid[str(yv)] = base64.b64encode(np.ascontiguousarray(col, dtype="<i2").tobytes()).decode()
    # label positions: centroid of each polity's hexes per year (for map labels)
    labels = {}
    xs, ys = hexes.x.values, hexes.y.values
    for yv in years:
        col = E[f"y_{yv}"].map(lambda p: pid_to_idx.get(p, -1) if isinstance(p, str) else -1).values
        lab = []
        for pid in np.unique(col[col >= 0]):
            m = col == pid
            if m.sum() >= 15:
                lab.append({"id": int(pid), "x": round(float(xs[m].mean()), 1), "y": round(float(ys[m].mean()), 1), "n": int(m.sum())})
        labels[str(yv)] = lab
    # which polities ever hold an in-scope land hex (neighbouring states such as Qin or Tang only exist off-map)
    landm = ((hexes.scope.values == 1) & (hexes.water.values == 0))
    on_map = set()
    for yv in years:
        col = E[f"y_{yv}"].map(lambda p: pid_to_idx.get(p, -1) if isinstance(p, str) else -1).values
        on_map.update(int(v) for v in np.unique(col[landm & (col >= 0)]))
    for p in polities:
        p["on_map"] = p["id"] in on_map
    # drop empty fields (no "impact": "", "rulers": [], capital None …) — the app shows only what exists
    polities[:] = [{k: v for k, v in p.items() if k in ("id", "name", "color", "on_map") or not (v is None or v == "" or v == [])} for p in polities]
    corr = json.loads(_ERA_CORR.read_text()) if _ERA_CORR.exists() else {}
    byk = {p["key"]: p for p in polities}
    for rc in corr.get("rulers", []):  # office-holders after the history snapshot (corrections/eras.json)
        p = byk.get(rc["polity"])
        if p is None:
            print(f"  ruler correction: no polity {rc['polity']}"); continue
        rl = p.setdefault("rulers", [])
        if "set" in rc:
            for r in rl:
                if r.get("name") == rc["name"]:
                    r.update(rc["set"])
        if "append" in rc and not any(r.get("name") == rc["append"]["name"] for r in rl):
            rl.append(dict(rc["append"]))
        if "insert" in rc and not any(r.get("name") == rc["insert"]["name"] for r in rl):
            i = next((k + 1 for k, r in enumerate(rl) if r.get("name") == rc["after"]), len(rl))
            rl.insert(i, dict(rc["insert"]))
    timeline = list(ctx.get("history/timeline.json") or [])
    for ev in corr.get("timeline", []):
        if not any(e.get("title") == ev["title"] for e in timeline):
            ev = {k: v for k, v in ev.items() if k != "as_of"}
            if ev.get("lon") is not None:
                ev["hex_id"] = H.lonlat_to_hex([ev["lon"]], [ev["lat"]])[0]
            timeline.append(ev)
    timeline.sort(key=lambda e: e.get("year", 0))  # stable: upstream order within a year is kept
    for ev in timeline:
        if ev.get("lon") is not None and ev.get("lat") is not None:
            ev["x"], ev["y"] = _xy(ev["lon"], ev["lat"])
    return {"years": years, "polities": polities, "grid": grid, "labels": labels, "timeline": timeline}


# ------------------------------------------------------------------ city chronicles
def build_cityinfo(ctx, cities):
    CI = ctx.get("cityinfo/city_info.parquet")
    if CI is None:
        return {}
    CI = CI.drop_duplicates("key").set_index("key")
    out = {}
    for c in cities:
        if c.get("neighbour") or c["key"] not in CI.index:
            continue
        r = CI.loc[c["key"]]
        rec = {}
        for k in CI.columns:
            v = _j(r[k])
            if v is None or (isinstance(v, (str, list, dict)) and len(v) == 0):
                continue
            rec[k] = v
        rec["name"] = c["name"]  # the app matches a chronicle to its city by name, so a renamed city keeps its chronicle
        if isinstance(rec.get("nicknames"), list):
            nk = [str(n).strip().strip('"“”') for n in rec["nicknames"] if isinstance(n, str)]
            nk = [n for n in nk if len(n) >= 5 and not n.startswith("(") and not (n.isupper() and " " not in n)]
            nk = [n for n in nk if not any(n != o and n.lower() in o.lower() for o in nk)]  # drop substrings of longer ones
            rec["nicknames"] = list(dict.fromkeys(nk))
            if not rec["nicknames"]:
                rec.pop("nicknames")
        fix_city_record(c, rec)
        import rules as R  # noqa: PLC0415 (keep the import local)
        lf = R.label_fixes()
        for key in ("landmarks", "institutions", "notable_people_extra"):
            for row in rec.get(key) or []:
                if isinstance(row, dict) and row.get("qid") in lf:
                    row["name"] = lf[row["qid"]]
        if isinstance(rec.get("notable_people_extra"), list):
            rec["notable_people_extra"] = R.screen_people_list(rec["notable_people_extra"])
            if not rec["notable_people_extra"]:
                rec.pop("notable_people_extra")
        fy = rec.get("founded_year")
        if isinstance(fy, (int, float)) and np.isfinite(fy):
            rec["age"] = int(2026 - fy)
            if rec.get("confidence") in AGE_OK:  # only trustworthy dates feed the City-age lens and the Oldest-cities list
                c["founded_year"] = int(fy)
        out[str(c["id"])] = rec
    return out


_CITY_CORR = H.ROOT / "pipeline" / "corrections" / "cities.json"
AGE_OK = {"archaeological", "documented founding", "first mention", "modern planned city"}
_LEGEND = re.compile(r"\b(legend\w*|myth\w*|deity|god(dess)?|epic|Mahabharata|Ramayana|Pandavas?|Puran\w*|tradition\w*|believed|according to)\b", re.I)


def _norm_nick(n):
    n = re.sub(r"\b(of|to|the|a|an)\b", " ", n.lower())
    return re.sub(r"[^a-z]+", " ", n).strip()


def fix_city_record(c, rec):
    """Founding-date and nickname hygiene (final review P0/P1); explicit fixes in pipeline/corrections/cities.json.
    Rules: legendary/mythological dates are 'tradition'; dates before 500 BCE need archaeological evidence; dates scraped
    from article free text before 1 CE, or 'archaeological' evidence that only describes the surrounding region, are
    labelled and kept out of the Oldest-cities list and the City-age lens (AGE_OK)."""
    corr = json.loads(_CITY_CORR.read_text()) if _CITY_CORR.exists() else {}
    for f in corr.get("founding", []):
        if f["name"] == c["name"] and f["country"] == c["country"]:
            for k in ("founded_year", "founded_text", "confidence"):
                if k in f:
                    rec[k] = f[k]
            rec["founded_source"] = f["source"]
            rec["founded_note"] = f["why"]
            break
    else:
        fy, conf = rec.get("founded_year"), rec.get("confidence")
        src, txt = str(rec.get("founded_source") or ""), str(rec.get("founded_text") or "")
        if isinstance(fy, (int, float)) and np.isfinite(fy):
            free = src.startswith("wikipedia_text")
            if free and " — " in txt:  # "first dated reference 7th century CE — …snippet…" -> keep the date phrase, the snippet is cut
                rec["founded_text"] = txt.split(" — ", 1)[0]
            if _LEGEND.search(txt) and (free or fy < -500):  # curated dates (wikipedia_en/infobox) may mention a legend alongside a documented year
                rec["confidence"] = "tradition (legendary)"
            elif fy < -500 and conf != "archaeological":
                rec["confidence"] = "tradition (unverified ancient date)"
            elif free and fy < 1 and conf == "archaeological":
                rec["confidence"] = "archaeological (site nearby)"
            elif free and fy < 1:
                rec["confidence"] = "earliest reference (unverified)"
    for f in corr.get("nicknames", []):
        if f["name"] == c["name"] and f["country"] == c["country"]:
            rec["nicknames"] = list(f["nicknames"])
    if isinstance(rec.get("nicknames"), list):
        # a nickname split at a line break upstream ("Queen of" + "Deccan") is dropped with its stray tail
        frag, keep_ = False, []
        for n in rec["nicknames"]:
            if frag:
                frag = False
                if isinstance(n, str) and len(n.split()) <= 2:
                    continue
            if isinstance(n, str) and re.search(r"\b(of|the|to|and)$", n.strip(), re.I):
                frag = not re.match(r"(of|the|to|and)\b", n.strip(), re.I)  # a bare connector ("of the") goes alone
                continue
            keep_.append(n)
        rec["nicknames"] = keep_
        seen, nk = set(), []
        for n in rec["nicknames"]:
            k = _norm_nick(n)
            if k and k not in seen and k != _norm_nick(c["name"]):
                seen.add(k); nk.append(n)
        rec["nicknames"] = nk
        if not nk:
            rec.pop("nicknames")
    if isinstance(rec.get("known_for"), list):
        rec["known_for"] = [k if k.count('"') % 2 == 0 and k.endswith('"') and " \"" in k else re.sub(r'^["“”]+|["“”]+$', "", k).strip()
                            if isinstance(k, str) else k for k in rec["known_for"]]
    _text_corrections(corr, c, rec)


_BROKEN_LINE = re.compile(r"\[\[|\]\]|\{\{|\b(are|is|the|of|and|by|from|with|including|includes?)\s*\.?$", re.I)


def _text_corrections(corr, c, rec):
    """Hand repairs of city text (corrections/cities.json: known_for_drop, text_edits, fields, landmarks_drop). Every entry
    must match, so a changed source text is noticed instead of silently keeping the old fault. Lines of 'known for' that
    end in a dangling word or carry wiki markup are then dropped by rule (_BROKEN_LINE)."""
    def mine(key):
        return [f for f in corr.get(key, []) if f["name"] == c["name"] and f["country"] == c["country"]]

    def fail(what):
        raise SystemExit(f"city correction for {c['name']} ({c['country']}) does not match: {what}")
    for f in mine("known_for_drop"):
        for start in f["lines"]:
            left = [k for k in rec.get("known_for") or [] if not k.startswith(start)]
            if len(left) == len(rec.get("known_for") or []):
                fail(start)
            rec["known_for"] = left
    for f in mine("text_edits"):
        v = rec.get(f["field"])
        if isinstance(v, list):
            if not any(f["find"] in k for k in v):
                fail(f["find"])
            rec[f["field"]] = [k.replace(f["find"], f["replace"]) for k in v]
        else:
            if not isinstance(v, str) or f["find"] not in v:
                fail(f["find"])
            rec[f["field"]] = v.replace(f["find"], f["replace"]).strip()
    for f in mine("fields"):
        for k, v in f["set"].items():
            if v is None:
                rec.pop(k, None)
            else:
                rec[k] = v
    for f in mine("landmarks_drop"):
        ids = {i["qid"] for i in f["items"]}
        lost = ids - {p.get("qid") for p in rec.get("landmarks") or []}
        if lost:
            fail(f"landmarks {sorted(lost)}")
        rec["landmarks"] = [p for p in rec["landmarks"] if p.get("qid") not in ids]
    if rec.get("known_for"):
        rec["known_for"] = [k for k in rec["known_for"] if not _BROKEN_LINE.search(k)]
    for k in ("known_for", "landmarks"):
        if k in rec and not rec[k]:
            rec.pop(k)


def neighbour_cities(ctx, start_id):
    return []  # neighbouring countries are not shown on the map
    N = ctx.get("cityinfo/neighbour_cities.parquet")
    if N is None or not len(N):
        return []
    N = N[N.hex_id.notna()].sort_values("pop", ascending=False)
    out = []
    for _, r in N.iterrows():
        x, y = _xy(r.lon, r.lat)
        pop = int(r["pop"]) if pd.notna(r.get("pop")) else 0
        out.append({"id": start_id + len(out), "key": f"NB-{len(out)}", "name": r["name"], "country": r.country, "admin1": None,
                    "x": x, "y": y, "hex": r.hex_id, "pop": pop, "pop_year": _j(r.get("pop_year")), "pop_source": "Wikidata",
                    "size": int(max(1, round((max(pop, 1000) / 1000) ** (1 / 2.8)))), "capital": _j(r.get("capital")),
                    "neighbour": True, "summary": _j(r.get("summary")), "wikidata": _j(r.get("wikidata")),
                    "districts": [], "citizens": [], "yields": {}, "wonders": [], "great_people": [], "companies": [], "epithet": None, "facts": []})
    return out


# ------------------------------------------------------------------ features & lenses
def extra_layers(ctx):
    from rules import layer
    L = {}
    defs = [
        ("peaks", "nature/points_peaks.parquet", "Mountain peaks", "🏔️", ["elevation_m", "prominence_m", "range", "first_ascent_year", "country"], "elevation_m", 120, "Nature"),
        ("wildlife", "nature/points_wildlife.parquet", "Wildlife sanctuaries", "🐅", ["flagship", "area_km2", "established", "designation"], None, 300, "Nature"),
        ("architecture", "society/points_architecture.parquet", "Architecture by style", "🕌", ["style", "year"], "sitelinks", 900, "Culture"),
        ("gi", "society/points_gi.parquet", "Famous products (Geographical Indications)", "🏷️", ["category", "state", "year_registered", "text"], None, 1500, "Culture"),
    ]
    for key, rel, name, icon, props, sort, lim, grp in defs:
        df = ctx.get(rel)
        if df is None or not len(df):
            continue
        if "name" not in df.columns:
            continue
        lay = layer(df, name, icon, props, limit=lim, sort=sort if sort and sort in df.columns else None, group=grp)
        if lay:
            lay["default"] = False
            L[key] = lay
    return L


def extra_hex_columns(ctx, hexes, cities):
    W = ctx.hexdf("nature/hex_wildlife.parquet")
    if len(W.columns):
        sp = [c for c in W.columns if c.startswith("sp_")]
        if "n_species" in W.columns:
            hexes["wild_species"] = W["n_species"].values
        if "gbif_occ_total" in W.columns:
            hexes["wild_obs"] = W["gbif_occ_total"].values
        if sp:
            M = W[sp].fillna(0).values
            best = M.argmax(1)
            hexes["wild_flagship"] = np.where(M.max(1) > 0, np.array([c[3:] for c in sp], dtype=object)[best], None)
    # city age lens: founding year of the city working each hex
    fy = {c["id"]: c.get("founded_year") for c in cities if c.get("founded_year") is not None}
    if fy:
        hexes["city_founded"] = [fy.get(o) if o >= 0 else None for o in hexes.owner.values]
    return hexes


def extra_district_columns(ctx, D):
    L = ctx.get("society/district_language.parquet")
    if L is not None and D is not None and len(D):
        L = L.drop_duplicates("district_id").set_index("district_id")
        for c in ["lang_family", "script"]:
            if c in L.columns:
                D[c] = D.district_id.map(L[c])
        if "lang_main" in L.columns:
            D["lang_main"] = D.district_id.map(L["lang_main"]).fillna(D.get("lang_main"))
    return D


def extra_lenses(ctx, hexes, D):
    out = []
    pal = ["#e6194b", "#3cb44b", "#ffe119", "#4363d8", "#f58231", "#911eb4", "#46f0f0", "#f032e6", "#bcf60c", "#fabebe",
           "#008080", "#e6beff", "#9a6324", "#fffac8", "#800000", "#aaffc3", "#808000", "#ffd8b1", "#000075", "#808080"]
    if D is not None and "lang_family" in D.columns and D.lang_family.notna().any():
        from rules import cat_colors
        vf_ = D.lang_family.value_counts().index
        cf_ = cat_colors(len(vf_), pal)
        cats = {k: {"label": k, "color": cf_[i]} for i, k in enumerate(vf_)}
        out.append(dict(key="lang_family", name="Language family", group="People", icon="🗣️", table="district", column="lang_family", scale="cat",
                        categories=cats, desc="Language family of each district's main language.", rule="", sources=["society"]))
    if D is not None and "script" in D.columns and D.script.notna().any():
        from rules import cat_colors
        vc_ = D.script.value_counts().index
        cols_ = cat_colors(len(vc_), pal[5:] + pal[:5])
        cats = {k: {"label": k, "color": cols_[i]} for i, k in enumerate(vc_)}
        out.append(dict(key="script", name="Writing script", group="People", icon="✍️", table="district", column="script", scale="cat",
                        categories=cats, desc="Script used to write each district's main language.", rule="", sources=["society"]))
    if "wild_species" in hexes.columns and hexes.wild_species.notna().any():
        out.append(dict(key="wildlife", name="Flagship wildlife", group="Land", icon="🐾", column="wild_species", scale="seq", palette="Greens",
                        domain=[0, 8], desc="Number of flagship species (tiger, elephant, rhino, snow leopard…) recorded in the hex since 1990 (GBIF occurrences; reflects observer effort).",
                        rule="", sources=["gbif"]))
    if "wild_flagship" in hexes.columns and hexes.wild_flagship.notna().any():
        from rules import cat_colors
        vw_ = hexes.wild_flagship.value_counts().index
        cw_ = cat_colors(len(vw_), pal)
        cats = {k: {"label": k.replace("_", " ").title(), "color": cw_[i]} for i, k in enumerate(vw_)}
        out.append(dict(key="wild_flagship", name="Iconic animal", group="Land", icon="🐅", column="wild_flagship", scale="cat", categories=cats,
                        desc="Most-recorded flagship species in each hex (GBIF occurrences since 1990).", rule="", sources=["gbif"]))
    if "city_founded" in hexes.columns and pd.Series(hexes.city_founded).notna().any():
        out.append(dict(key="city_age", name="City age", group="People", icon="🏺", column="city_founded", scale="seq", palette="YlOrBr", domain=[-1500, 1950],
                        unit="year founded", desc="Founding year (or earliest record) of the city working each hex. Negative = BCE.", rule="", sources=["cityinfo"]))
    return out


# ------------------------------------------------------------------ Civilopedia
ISO_NAME = {"IND": "India", "PAK": "Pakistan", "BGD": "Bangladesh", "NPL": "Nepal", "BTN": "Bhutan", "LKA": "Sri Lanka", "MDV": "Maldives"}
SECTION_SRC = {  # real source ids (pipeline/sources/*.json) per Civilopedia section; resolved/validated in 90_build_app
    "Ideas & inventions": ["wikipedia"], "Nobel laureates born here": ["wikidata", "wikipedia"], "Languages": ["glottolog", "census2011_c16", "pbs_census2023_t11", "wikipedia"],
    "Scripts": ["wikipedia"], "Cuisine": ["wikipedia"], "Dance": ["wikipedia"], "Music": ["wikipedia"], "Festivals": ["wikipedia"],
    "UNESCO Intangible Cultural Heritage": ["unesco_ich", "wikipedia_ich_lists"], "Crafts": ["wikipedia"], "Sports": ["wikipedia"],
    "Highest peaks": ["wikipedia_highest_mountains", "wikipedia_peak_articles"], "Great rivers": ["wikipedia_rivers"],
    "Flagship species": ["wikipedia_species", "gbif_species_api"], "National & state symbols": ["wikipedia_symbols"],
    "Oldest cities": ["cityinfo"],
}


def _items(lst, name="name", sub=None, text="text", ref=None):
    out = []
    for it in lst or []:
        sv = it.get(sub) if sub else (it.get("region") or it.get("country") or it.get("period") or "")
        if isinstance(sv, (list, tuple)):
            sv = ", ".join(ISO_NAME.get(x, str(x)) for x in sv)
        d = {"name": it.get(name) or it.get("title") or "", "sub": sv,
             "text": it.get(text) or it.get("description") or ""}
        if it.get("url"):
            d["url"] = it["url"]
        if ref and it.get(ref):
            d["ref"] = {"type": "hex", "id": it[ref]}
        elif it.get("lon") is not None and it.get("lat") is not None:
            hid = H.lonlat_to_hex([it["lon"]], [it["lat"]])[0]
            if hid:
                d["ref"] = {"type": "hex", "id": hid}
        out.append(d)
    return out


def build_encyclopedia(ctx, eras, cities, wonders):
    T = []
    cul = ctx.get("society/culture.json") or {}
    if eras and eras.get("timeline"):
        tl = sorted(eras["timeline"], key=lambda e: e.get("year", 0))
        T.append({"key": "history", "title": "History", "icon": "📜", "group": "History",
                  "intro": "From the first farmers of Mehrgarh to seven modern nations: a timeline of the subcontinent.",
                  "sections": [{"title": "Timeline", "body": "", "items": [{"name": e.get("title"), "sub": _span(e.get("year"), e.get("end_year")),
                                                                        "text": e.get("text", ""), **({"ref": {"type": "hex", "id": H.lonlat_to_hex([e['lon']], [e['lat']])[0]}} if e.get("lon") is not None else {})}
                                                                       for e in tl], "sources": ["history"]}]})
    if eras and eras.get("polities"):
        pol = sorted([p for p in eras["polities"] if p.get("summary") and p.get("on_map", True)], key=lambda p: (p.get("start") or 0))
        secs = []
        for p in pol:
            body = (p.get("summary") or "") + ("\n\n**Lasting impact:** " + p["impact"] if p.get("impact") else "")
            span = f"{_era(p.get('start'))} – {_era(p.get('end')) if p.get('end') is not None else 'today'}" if p.get("start") is not None else ""
            head = " · ".join(x for x in [span, f"capital: {p['capital']}" if p.get("capital") else ""] if x)
            if head:
                body = f"*{head}*\n\n" + body
            items = [{"name": r.get("name"), "sub": r.get("reign", ""), "text": r.get("note", "")} for r in (p.get("rulers") or [])]
            secs.append({"title": p["name"], "body": body, "items": items, "sources": p.get("sources") or ["history"]})
        T.append({"key": "empires", "title": "Empires & rulers", "icon": "👑", "group": "History",
                  "intro": "The states and dynasties that ruled the subcontinent, with notable rulers and their lasting impact. Use the Eras slider to see their extents.",
                  "sections": secs})
    if cul.get("world_impact") or cul.get("nobel"):
        T.append({"key": "impact", "title": "World impact", "icon": "🌏", "group": "History",
                  "intro": "Ideas, inventions and discoveries that travelled from the subcontinent to the world, and the region's Nobel laureates.",
                  "sections": [s for s in [
                      {"title": "Ideas & inventions", "body": "", "items": _items(cul.get("world_impact")), "sources": ["society"]} if cul.get("world_impact") else None,
                      {"title": "Nobel laureates born here", "body": "", "items": _items(cul.get("nobel")), "sources": ["society"]} if cul.get("nobel") else None] if s]})
    # cities: oldest
    ci = ctx.cache.get("_cityinfo") or {}
    aged = sorted([(int(v["founded_year"]), k, v) for k, v in ci.items() if isinstance(v.get("founded_year"), (int, float)) and v.get("confidence") in AGE_OK])
    if aged:
        cmap = {str(c["id"]): c for c in cities}
        T.append({"key": "cities", "title": "Cities through time", "icon": "🏛️", "group": "Places",
                  "intro": "The oldest cities of the subcontinent, by founding date or earliest record (approximate for ancient cities).",
                  "sections": [{"title": "Oldest cities", "body": "", "items": [{"name": cmap[k]["name"], "sub": " · ".join(x for x in [_era(fy), v.get("confidence") or ""] if x),
                                                                                "text": (v.get("summary") or "")[:300], "ref": {"type": "city", "id": int(k)}}
                                                                               for fy, k, v in aged[:80] if k in cmap], "sources": ["cityinfo"]}]})
    peaks = ctx.get("nature/points_peaks.parquet")
    rivers = ctx.get("nature/rivers.json")
    if peaks is not None or rivers:
        secs = []
        if peaks is not None and len(peaks):
            pk = peaks.sort_values("elevation_m", ascending=False).head(60)
            secs.append({"title": "Highest peaks", "body": "", "items": [{"name": r["name"], "sub": f"{r.elevation_m:,.0f} m" + (f" · {r['range']}" if isinstance(r.get('range'), str) and r['range'] else ""),
                         "text": ((f"First ascent {int(r.first_ascent_year)}. " if pd.notna(r.get("first_ascent_year")) else "") + (str(r.get("note")) if isinstance(r.get("note"), str) else "")).strip(),
                         **({"ref": {"type": "hex", "id": r.hex_id}} if isinstance(r.get("hex_id"), str) else {})} for _, r in pk.iterrows()], "sources": ["nature"]})
        if rivers:
            secs.append({"title": "Great rivers", "body": "", "items": [{"name": r.get("name"), "sub": f"{r['length_km']:,.0f} km" if isinstance(r.get("length_km"), (int, float)) else "",
                         "text": r.get("notes") or r.get("text") or (f"From {r['source']} to {r['mouth']}." if r.get("source") and r.get("mouth") else "")} for r in rivers], "sources": ["nature"]})
        T.append({"key": "mountains", "title": "Mountains & rivers", "icon": "🏔️", "group": "Places", "intro": "The roof of the world and the rivers it feeds.", "sections": secs})
    sp = ctx.get("nature/species.json")
    sym = ctx.get("nature/national_symbols.json")
    if sp or sym:
        secs = []
        if sp:
            secs.append({"title": "Flagship species", "body": "", "items": [{"name": s.get("name"), "sub": " · ".join(x for x in [s.get("scientific") or "", f"IUCN {s['iucn']}" if s.get("iucn") else ""] if x),
                                                                              "text": s.get("description", ""), **({"url": s["description_source"]} if s.get("description_source") else {})}
                                                                             for s in (sp if isinstance(sp, list) else sp.get("species", []))], "sources": ["nature"]})
        if sym:
            items = []
            for k, v in (sym.items() if isinstance(sym, dict) else []):
                if isinstance(v, dict):
                    items.append({"name": k, "sub": "", "text": "; ".join(f"{a}: {b if not isinstance(b, dict) else b.get('name')}" for a, b in v.items() if a not in ("sources",))})
            if items:
                secs.append({"title": "National & state symbols", "body": "", "items": items, "sources": ["nature"]})
        T.append({"key": "wildlife", "title": "Wildlife", "icon": "🐅", "group": "Places", "intro": "Tigers, rhinos, snow leopards and river dolphins: the region's iconic animals and where they are recorded.", "sections": secs})
    for key, title, icon, grp, intro, fields in [
        ("languages", "Languages & scripts", "🗣️", "People", "Hundreds of languages from four great families, written in a dozen scripts descended from Brahmi and Perso-Arabic.", ["languages", "scripts"]),
        ("cuisine", "Cuisine", "🍛", "Culture", "Signature dishes of the subcontinent's regions.", ["cuisine"]),
        ("arts", "Arts & festivals", "🎶", "Culture", "Classical dance and music, festivals, and UNESCO-recognised intangible heritage.", ["dance", "music", "festivals", "ich"]),
        ("crafts", "Crafts & textiles", "🧵", "Culture", "Weaves, prints and crafts famous across the world.", ["crafts"]),
        ("sports", "Sports & games", "🏏", "Culture", "From chaturanga to cricket.", ["sports"]),
    ]:
        secs = [{"title": f.replace("_", " ").title() if f != "ich" else "UNESCO Intangible Cultural Heritage", "body": "", "items": _items(cul.get(f)), "sources": ["society"]}
                for f in fields if cul.get(f)]
        if secs:
            T.append({"key": key, "title": title, "icon": icon, "group": grp, "intro": intro, "sections": secs})
    gp = ctx.get("culture/points_great_people.parquet")
    if gp is not None and len(gp):
        g = gp[gp.sitelinks.fillna(0) >= 10].sort_values("sitelinks", ascending=False)
        secs = []
        for cls in g.gp_class.value_counts().index:
            gg = g[g.gp_class == cls]
            items = []
            for _, r in gg.iterrows():
                by = r.get("birth_year")
                born = (f"b. {int(-by)} BCE" if by < 0 else f"b. {int(by)}") if pd.notna(by) else ""
                sub = " · ".join(x for x in [born, str(r.birthplace) if isinstance(r.birthplace, str) else ""] if x)
                it = {"name": r["name"], "sub": sub, "text": str(r.description) if isinstance(r.get("description"), str) else ""}
                if isinstance(r.get("hex_id"), str):
                    it["ref"] = {"type": "hex", "id": r.hex_id}
                if isinstance(r.get("wikidata"), str):
                    it["url"] = f"https://www.wikidata.org/wiki/{r.wikidata}"
                items.append(it)
            secs.append({"title": f"{cls} ({len(items):,})", "body": "", "items": items, "sources": ["wikidata"]})
        for cp in json.loads((H.ROOT / "pipeline" / "curated_people.json").read_text()) if (H.ROOT / "pipeline" / "curated_people.json").exists() else []:
            for sec in secs:
                if sec["title"].startswith(cp["class"]):
                    sec["items"].insert(0, {"name": cp["name"], "sub": f"b. {cp['born']} · {cp['city']}", "text": cp["desc"]})
        T.append({"key": "great_people", "title": "Great People", "icon": "⭐", "group": "People",
                  "intro": f"{len(g):,} notable people born in the subcontinent across all eras — from the Buddha and Ashoka to Tagore, Jinnah and today — "
                           "every person with at least 10 Wikipedia language editions (Wikidata), classed by calling. Those with a precise birthplace are on the map.",
                  "sections": secs})
    gi = ctx.get("society/points_gi.parquet")
    if gi is not None and len(gi):
        secs = []
        for cat, g in gi.groupby(gi.get("category", pd.Series("Other", index=gi.index)).fillna("Other")):
            secs.append({"title": str(cat), "body": "", "items": [{"name": r["name"], "sub": str(r.get("state") or r.get("country") or ""), "text": str(r.get("text") or ""),
                                                                   **({"ref": {"type": "hex", "id": r.hex_id}} if isinstance(r.get("hex_id"), str) else {})} for _, r in g.iterrows()],
                         "sources": ["society"]})
        T.append({"key": "famous", "title": "Famous things", "icon": "🏷️", "group": "Culture", "intro": "Geographical Indications: products whose name is legally tied to their place of origin.", "sections": secs})
    arch = ctx.get("society/points_architecture.parquet")
    if arch is not None and len(arch):
        secs = []
        for st, g in arch.groupby("style"):
            g = g.sort_values("sitelinks", ascending=False) if "sitelinks" in g.columns else g
            if len(g) < 2:
                continue
            secs.append({"title": str(st), "body": "", "items": [{"name": r["name"], "sub": str(int(r.year)) if pd.notna(r.get("year")) else "", "text": "",
                                                                  **({"ref": {"type": "hex", "id": r.hex_id}} if isinstance(r.get("hex_id"), str) else {})} for _, r in g.head(15).iterrows()],
                         "sources": ["society"]})
        T.append({"key": "architecture", "title": "Architecture & styles", "icon": "🕌", "group": "Culture", "intro": "From Dravidian temple towers to Mughal domes, Newar pagodas and Bhutanese dzongs.", "sections": secs})
    if wonders:
        secs = []
        for cat in sorted(set(w["category"] for w in wonders)):
            secs.append({"title": cat, "body": "", "items": [{"name": w["name"], "sub": w.get("metric") or "", "text": w.get("desc") or "", "ref": {"type": "hex", "id": w["hex"]}}
                                                            for w in wonders if w["category"] == cat], "sources": []})
        T.append({"key": "wonders", "title": "Wonders", "icon": "✨", "group": "Places", "intro": "Wonders are chosen by published lists and ranks; each shows its rule.", "sections": secs})
    return {"topics": T}


def _era(y):
    if y is None or (isinstance(y, float) and math.isnan(y)):
        return "?"
    y = int(y)
    return f"{-y} BCE" if y < 0 else f"{y} CE" if y < 1000 else str(y)


def clean_pedia(pedia, hex_ids, n_cities, land_ids=None):
    """No empty text/sub/body fields, no refs to hexes or cities that are not on the map (lead: hide missing data)."""
    bad = {"", "nan", "none", "null", "undefined", "?", "unknown"}
    for t in pedia.get("topics", []):
        if not t.get("intro"):
            t.pop("intro", None)
        for sec in t.get("sections", []):
            if not (sec.get("body") or "").strip():
                sec.pop("body", None)
            items = []
            for it in sec.get("items", []):
                for k in list(it):
                    v = it[k]
                    if v is None or (isinstance(v, str) and v.strip().lower() in bad) or (isinstance(v, float) and v != v):
                        del it[k]
                    elif isinstance(v, str):
                        it[k] = v.replace(" nan", "").strip()
                ref = it.get("ref")
                if ref and ref.get("type") == "hex" and ref.get("id") not in hex_ids and land_ids and isinstance(ref.get("id"), str):
                    q, r = H.id_to_qr(ref["id"])  # border summits (Everest) -> adjacent in-scope hex
                    nb = [f"{a}_{b}" for a, b in H.neighbors(q, r) if f"{a}_{b}" in land_ids]
                    if nb:
                        ref["id"] = nb[0]
                if ref and ((ref.get("type") == "hex" and ref.get("id") not in hex_ids) or
                            (ref.get("type") == "city" and not (isinstance(ref.get("id"), int) and 0 <= ref["id"] < n_cities))):
                    del it["ref"]
                if it.get("name"):
                    items.append(it)
            sec["items"] = items
        t["sections"] = [sec for sec in t.get("sections", []) if sec.get("items") or sec.get("body")]
    pedia["topics"] = [t for t in pedia.get("topics", []) if t.get("sections")]
    return pedia


def fix_section_sources(pedia, wonders):
    """Replace the generic domain placeholders with the real source ids of each section."""
    wsrc = sorted({x for w in wonders for x in (w.get("sources") or [])})
    gi = ["gi_registry_india", "wikipedia_gi_india", "wikipedia_gi_bangladesh", "ipo_pakistan", "srilanka_tea_board_eu_pgi", "nepal_trademarks", "wikipedia_products"]
    for t in pedia.get("topics", []):
        for sec in t.get("sections", []):
            if sec["title"] in SECTION_SRC:
                sec["sources"] = SECTION_SRC[sec["title"]]
            elif t["key"] == "famous":
                sec["sources"] = gi
            elif t["key"] == "architecture":
                sec["sources"] = ["wikidata", "wikipedia"]
            elif t["key"] == "wonders":
                sec["sources"] = wsrc or ["wikidata"]
    return pedia


def _span(y, e=None):
    """-7000, -2500 -> '7000–2500 BCE'; 1947 -> '1947'; -300, 200 -> '300 BCE – 200 CE'."""
    if not isinstance(y, (int, float)) or (isinstance(y, float) and math.isnan(y)):
        return ""
    if not isinstance(e, (int, float)) or (isinstance(e, float) and math.isnan(e)) or int(e) == int(y):
        return _era(y)
    y, e = int(y), int(e)
    if y < 0 and e < 0:
        return f"{-y}–{-e} BCE"
    if y >= 0 and e >= 0:
        return f"{_era(y)}–{_era(e)}" if y < 1000 else f"{y}–{e}"
    return f"{_era(y)} – {_era(e)}"
