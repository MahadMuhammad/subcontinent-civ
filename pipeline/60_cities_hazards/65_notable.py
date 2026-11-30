"""Post-process data/interim/hazards/disasters_notable.json (run AFTER 64_hazards.py).

1. Clean the NCEI/DFO event names (e.g. "Pakistan:  Muzaffarabad, Uri, ..." -> "2005 Kashmir earthquake").
2. Add the deadliest tropical cyclones of the region since 1900 from English Wikipedia's
   "List of deadliest tropical cyclones" (North Indian Ocean rows whose affected areas include
   one of the 7 countries; >= 1,000 deaths by the list's definition).  Each cyclone is located at
   its landfall point from IBTrACS v04r01 (first 6-hourly track point inside an in-scope land hex
   of an affected country; otherwise the track point closest to that country's land), with the
   storm matched by date.  The original references cited by Wikipedia for each death toll are
   registered in pipeline/sources/hazards.json (ids tc_ref_*).
3. Drop DFO flood rows that duplicate an added cyclone (same country, cause "cyclone", +-20 days).
4. Write numbers as numbers, add hex_id, sort by deaths.  Idempotent (re-running re-derives everything).
"""
from __future__ import annotations

import html
import json
import re
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa: E402

RAW = H.RAW / "hazards"
OUT = H.INTERIM / "hazards"
SRC = H.ROOT / "pipeline" / "sources" / "hazards.json"
UA = "SubcontinentCiv-data-pipeline/0.1 (research)"
WP_TITLE = "List_of_deadliest_tropical_cyclones"
WP_URL = f"https://en.wikipedia.org/w/index.php?title={WP_TITLE}&action=raw"
ISO = {"Bangladesh": "BGD", "India": "IND", "Pakistan": "PAK", "Sri Lanka": "LKA", "Maldives": "MDV",
       "Nepal": "NPL", "Bhutan": "BTN", "East Pakistan": "BGD", "Ceylon": "LKA"}
MONTHS = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September",
          "October", "November", "December"]

# events with no IBTrACS track: place named by the Wikipedia season article (approximate)
FALLBACK = {"19651215": ("Karachi", 67.01, 24.86),
            "19110400": ("the Meghna estuary coast (Bhola/Noakhali)", 90.9, 22.6),
            "19190500": ("the Meghna estuary coast (Bhola/Noakhali)", 90.9, 22.6),
            "19190900": ("the Meghna estuary coast (Bhola/Noakhali)", 90.9, 22.6),
            "19601005": ("the Meghna estuary coast (Bhola/Noakhali)", 90.9, 22.6)}

# canonical names of the NCEI earthquakes / DFO floods (key: (type, year, month)) -> English Wikipedia article titles
CANON = {
    ("earthquake", 2005, 10): "2005 Kashmir earthquake", ("earthquake", 1935, 5): "1935 Quetta earthquake",
    ("earthquake", 2001, 1): "2001 Gujarat earthquake", ("earthquake", 1905, 4): "1905 Kangra earthquake",
    ("earthquake", 1993, 9): "1993 Latur earthquake", ("earthquake", 1934, 1): "1934 Nepal–Bihar earthquake",
    ("earthquake", 2015, 4): "April 2015 Nepal earthquake", ("earthquake", 1974, 12): "1974 Hunza earthquake",
    ("earthquake", 1991, 10): "1991 Uttarkashi earthquake", ("earthquake", 1950, 8): "1950 Assam–Tibet earthquake",
    ("earthquake", 1945, 11): "1945 Balochistan earthquake", ("earthquake", 1897, 6): "1897 Assam earthquake",
    ("earthquake", 1931, 8): "1931 Mach earthquake", ("earthquake", 2013, 9): "2013 Balochistan earthquakes",
    ("earthquake", 1999, 3): "1999 Chamoli earthquake", ("earthquake", 1967, 12): "1967 Koynanagar earthquake",
    ("earthquake", 1988, 8): "1988 Nepal earthquake", ("earthquake", 1956, 7): "1956 Anjar earthquake",
    ("tsunami", 2004, 12): "2004 Indian Ocean earthquake and tsunami",
    ("flood", 2010, 7): "2010 Pakistan floods", ("flood", 2007, 7): "2007 South Asian floods (Bangladesh)",
    ("flood", 2008, 9): "2008 India floods (dam releases and heavy rain, Odisha)",
}


def curl(url, dest: Path):
    if dest.exists() and dest.stat().st_size > 1000:
        return dest.read_text()
    for i in range(6):
        r = subprocess.run(["curl", "-sSL", "-f", "-m", "120", "-A", UA, "-o", str(dest) + ".part", url])
        if r.returncode == 0:
            Path(str(dest) + ".part").rename(dest)
            return dest.read_text()
        time.sleep(20 * (i + 1))
    raise RuntimeError(f"download failed: {url}")


# ------------------------------------------------------------------ Wikipedia table
def _plain(s):
    s = re.sub(r"<ref[^>]*/>|<ref[^>]*>.*?</ref>", "", s, flags=re.S)
    s = re.sub(r"\{\{sort\|[^|}]*\|([^}]*)\}\}", r"\1", s, flags=re.I)
    s = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"\{\{[^}]*\}\}", "", s)
    return html.unescape(re.sub(r"\s+", " ", s.replace("'''", ""))).strip()


def _cite_fields(txt):
    f = {}
    for k in ("title", "publisher", "work", "journal", "website", "url", "date", "year", "author", "author1", "last", "first", "agency", "newspaper"):
        m = re.search(r"\|\s*%s\s*=\s*([^|}]*)" % k, txt)
        if m and m.group(1).strip():
            f[k] = _plain(m.group(1).strip())
    return f


def parse_cyclones(wt: str):
    named = {}
    for m in re.finditer(r'<ref name\s*=\s*"?([^">/]+?)"?\s*>(.*?)</ref>', wt, flags=re.S):
        named.setdefault(m.group(1).strip(), m.group(2))
    rows = []
    for r in wt.split("\n|-\n"):
        cells = [c.strip() for c in re.split(r"\n\|(?!\})\s?", "\n" + r) if c.strip()]
        if len(cells) < 5 or "North Indian" not in cells[2]:
            continue
        m = re.search(r"\{\{sort\|(\d{8})", cells[1], re.I)
        if not m:
            continue
        key = m.group(1)
        y, mo, dd = int(key[:4]), int(key[4:6]), int(key[6:8])
        if y < 1900:
            continue
        areas = _plain(cells[3])
        hits = sorted((m.start(), v) for k, v in ISO.items() for m in [re.search(r"\b%s\b" % k, areas)] if m)
        isos = list(dict.fromkeys(v for _, v in hits))   # in the order listed (first = main country)
        if not isos:
            continue
        dm = re.search(r"\{\{sort\|(\d+)\|", cells[4], re.I)
        deaths = int(dm.group(1)) if dm else int(re.sub(r"[^\d]", "", _plain(cells[4])) or 0)
        link = re.search(r"\[\[([^|\]]+)(?:\|([^\]]+))?\]\]", cells[0])
        target = link.group(1).replace("_", " ") if link else None
        refs = []
        reftxt = cells[5] if len(cells) > 5 else ""
        for rm in re.finditer(r'<ref(?: name\s*=\s*"?([^">/]+?)"?)?\s*(/>|>(.*?)</ref>)', reftxt, flags=re.S):
            nm, body = (rm.group(1) or "").strip(), rm.group(3)
            if body is None:
                body = named.get(nm, "")
            f = _cite_fields(body)
            if f.get("title") or f.get("url"):
                refs.append({"name": nm or f"{key}", "fields": f})
        title = (target or "")
        for pat, iso in ((r"Odisha|Orissa|Andhra|Gujarat|Rameswaram|Tamil|Madras|Bengal\b(?! cyclone)", "IND"), (r"Bangladesh|Bhola", "BGD"),
                         (r"Pakistan", "PAK"), (r"Sri Lanka", "LKA")):
            if re.search(pat, title) and iso in isos:
                isos = [iso] + [x for x in isos if x != iso]
                break
        rows.append({"key": key, "year": y, "month": mo, "day": dd, "areas": areas, "isos": isos,
                     "deaths": deaths, "link": target, "refs": refs})
    return rows


def cyclone_name(r):
    t = r["link"]
    season = (not t) or "cyclone season" in t.lower() or "cyclone seasons" in t.lower()
    if not season:
        t = re.sub(r"\s*\(\d{4}\)$", "", t)
        return t if re.match(r"^\d{4}\b", t) else f"{r['year']} {t}"
    main = [k for k, v in ISO.items() if v == r["isos"][0] and k not in ("East Pakistan", "Ceylon")][0]
    if r["isos"] == ["BGD"] and r["year"] < 1947:
        main = "Bengal"
    return f"{MONTHS[r['month']] + ' ' if r['month'] else ''}{r['year']} {main} cyclone".strip()


# ------------------------------------------------------------------ IBTrACS landfall
def load_tracks():
    t = pd.read_csv(RAW / "ibtracs.NI.list.v04r01.csv", skiprows=[1], low_memory=False,
                    usecols=["SID", "SEASON", "NAME", "ISO_TIME", "LAT", "LON", "WMO_WIND", "USA_WIND", "NEWDELHI_WIND"])
    t["time"] = pd.to_datetime(t["ISO_TIME"])
    for c in ("LAT", "LON", "WMO_WIND", "USA_WIND", "NEWDELHI_WIND"):
        t[c] = pd.to_numeric(t[c], errors="coerce")
    t["wind"] = t[["WMO_WIND", "USA_WIND", "NEWDELHI_WIND"]].max(axis=1)
    t["hex_id"] = H.lonlat_to_hex(t["LON"].values, t["LAT"].values)
    g = H.load_grid().set_index("hex_id")
    t["admin"] = t["hex_id"].map(g["admin"])
    # "landfall" land = in-scope hexes that are at least half land and not tiny forced islands (Lakshadweep etc.)
    t["land"] = t["hex_id"].map(g["in_scope"] & ~g["is_water"] & (g["land_frac"] >= 0.5) & ~g["forced_island"].fillna(False).astype(bool)).fillna(False).astype(bool)
    return t.sort_values(["SID", "time"])


def locate(r, T, land_xy):
    from scipy.spatial import cKDTree
    if r["day"]:
        d0 = pd.Timestamp(r["year"], r["month"], r["day"])
        lo, hi = d0 - pd.Timedelta(days=6), d0 + pd.Timedelta(days=10)
    elif r["month"]:
        d0 = pd.Timestamp(r["year"], r["month"], 15)
        lo, hi = pd.Timestamp(r["year"], r["month"], 1) - pd.Timedelta(days=3), d0 + pd.Timedelta(days=20)
    else:
        d0 = pd.Timestamp(r["year"], 7, 1)
        lo, hi = pd.Timestamp(r["year"], 1, 1), pd.Timestamp(r["year"], 12, 31)
    w = T[(T.time >= lo) & (T.time <= hi)]
    best = None
    trees = {iso: cKDTree(np.c_[land_xy[iso]]) for iso in r["isos"] if iso in land_xy}
    primary = r["isos"][0]
    for sid, s in w.groupby("SID"):
        s = T[T.SID == sid]
        coast = None
        hit = s[s.land & (s.admin == primary)]
        pen = 0.0
        if not len(hit):
            hit = s[s.land & s.admin.isin(r["isos"])]
            pen = 5.0
        if len(hit):
            p = hit.iloc[0]; dist = 0.0
        else:
            x, y = H.lonlat_to_xy(s.LON.values, s.LAT.values)
            dd, ii = trees[primary].query(np.c_[x, y]) if primary in trees else (np.full(len(s), np.inf), None)
            k = int(np.argmin(dd)); dist = float(dd[k]) / 1000
            if dist > 400:
                continue
            p = s.iloc[k]
            cx, cy = land_xy[primary][ii[k]]
            coast = tuple(float(v) for v in H.xy_to_lonlat(cx, cy))
            pen = 2.0
        dt = abs((p.time - d0).total_seconds()) / 86400
        score = pen + dist / 50 + (dt if r["day"] else 0) - (s.wind.max() / 40 if np.isfinite(s.wind.max()) else 0)
        if best is None or score < best[0]:
            best = (score, sid, p, dist, s, coast)
    if best is None:
        return None
    _, sid, p, dist, s, coast = best
    lon, lat = coast if coast else (float(p.LON), float(p.LAT))
    return {"sid": sid, "lon": lon, "lat": lat, "time": p.time, "dist_km": dist,
            "max_wind_kt": None if not np.isfinite(s.wind.max()) else float(s.wind.max()),
            "ib_name": s.NAME.iloc[0]}


TSU_TITLE = "2004_Indian_Ocean_earthquake_and_tsunami"


def tsunami_2004_tolls():
    """Per-country deaths from the casualty table of the English Wikipedia article (estimated, else confirmed)."""
    wt = curl(f"https://en.wikipedia.org/w/index.php?title={TSU_TITLE}&action=raw", RAW / "wikipedia_2004_indian_ocean_tsunami.wiki")
    out = {}
    for row in wt.split("\n|-\n"):
        m = re.search(r"\{\{flagdeco\|([^}]+)\}\}", row)
        if not m or m.group(1) not in ("Sri Lanka", "India", "Maldives", "Bangladesh"):
            continue
        nums = [int(x.replace(",", "")) if x else None for x in re.findall(r"\{\{nts\|([\d,]*)\}\}", row)]
        if len(nums) >= 2:
            out[m.group(1)] = {"confirmed": nums[0], "estimated": nums[1] or nums[0]}
    return out


# ------------------------------------------------------------------ main
def clean_name(n):
    try:
        y = int(n["year"]); m = int(str(n.get("date", ""))[5:7] or 0)
    except ValueError:
        y, m = int(n["year"]), 0
    c = CANON.get((n["type"], y, m))
    if c:
        return c
    nm = str(n["name"])
    if n["type"] == "earthquake":
        if re.match(r"^\d{4} ", nm) and ":" not in nm:
            return nm
        place = re.sub(r"\(M[^)]*\)|earthquake", "", nm).split(";")[0]
        bits = [b.strip() for b in re.split(r":|,", place) if b.strip()]
        loc = bits[1] if len(bits) > 1 else (bits[0] if bits else "")
        return f"{y} {loc.title()} earthquake".replace("  ", " ")
    if n["type"] == "flood":
        if re.match(r"^\d{4} ", nm):
            return nm
        cause, _, ctry = nm.partition(" — ")
        cause = re.sub(r"\s+", " ", cause).strip().lower()
        return f"{y} {ctry.strip() or 'South Asia'} floods ({cause})"
    return nm


def main():
    notable = json.loads((OUT / "disasters_notable.json").read_text())
    if isinstance(notable, dict):
        notable = notable.get("disasters") or notable.get("items") or []
    base = [n for n in notable if n.get("type") != "cyclone"]
    for n in base:
        for k in ("year", "deaths", "displaced"):
            if n.get(k) not in (None, "", "nan"):
                n[k] = int(float(n[k]))
        for k in ("lon", "lat"):
            n[k] = float(n[k])
        n["name"] = clean_name(n)

    RAW.mkdir(parents=True, exist_ok=True)
    # 2004 tsunami: replace the NCEI run-up sum with the per-country totals (Wikipedia casualty table)
    tt = tsunami_2004_tolls()
    for n in base:
        if n["type"] == "tsunami" and int(n["year"]) == 2004 and tt:
            tot = sum(v["estimated"] for v in tt.values())
            n["deaths"] = tot
            n["lon"], n["lat"] = 81.83, 7.72   # Batticaloa coast, eastern Sri Lanka (hardest-hit country in the region)
            n["description"] = ("Tsunami from the M9.1 Sumatra–Andaman earthquake; " + ", ".join(
                f"{k} {v['estimated']:,}" for k, v in sorted(tt.items(), key=lambda kv: -kv[1]["estimated"]))
                + f" deaths (estimated, incl. missing; {tot:,} in the region). Source: English Wikipedia casualty table, citing national figures.")
            n["source"] = "wikipedia_2004_tsunami;ncei_hazards"
            n["deaths_by_country"] = {k: v["estimated"] for k, v in tt.items()}
    wt = curl(WP_URL, RAW / "wikipedia_list_of_deadliest_tropical_cyclones.wiki")
    cyc = parse_cyclones(wt)
    T = load_tracks()
    g = H.load_grid()
    gl = g[g.in_scope & ~g.is_water]
    land_xy = {iso: (gl.x.values[gl.admin == iso], gl.y.values[gl.admin == iso]) for iso in gl.admin.unique()}
    land_xy = {k: np.c_[v[0], v[1]] for k, v in land_xy.items()}
    refs_all = {}
    added = []
    for r in cyc:
        loc = locate(r, T, {k: v for k, v in land_xy.items()})
        name = cyclone_name(r)
        ref_ids = []
        for rf in r["refs"]:
            rid = "tc_ref_" + re.sub(r"\W+", "_", rf["name"].lower()).strip("_")
            refs_all.setdefault(rid, rf["fields"])
            ref_ids.append(rid)
        approx = False
        if loc is None and r["key"] in FALLBACK:
            fb = FALLBACK[r["key"]]
            loc = {"sid": None, "lon": fb[1], "lat": fb[2], "dist_km": 0.0, "max_wind_kt": None, "ib_name": None, "place": fb[0]}
            approx = True
        if loc is None:
            print("  not located:", name, r["areas"], file=sys.stderr)
            continue
        where = [k for k, v in ISO.items() if v == r["isos"][0] and k not in ("East Pakistan", "Ceylon")][0]
        head = (f"Tropical cyclone that struck {r['areas']}; {r['deaths']:,} deaths (English Wikipedia, List of deadliest "
                f"tropical cyclones). ")
        if approx:
            desc = head + f"No matching IBTrACS track; marker placed at {loc['place']} (approximate)."
        else:
            desc = (head + f"Marker at the landfall of IBTrACS storm {loc['sid']}"
                    + (f" ({loc['ib_name'].title()})" if isinstance(loc['ib_name'], str) and loc['ib_name'] != "UNNAMED" else "")
                    + (f"; the track's closest point is {loc['dist_km']:.0f} km from land, so the marker is on the nearest {where} coast" if loc["dist_km"] > 0 else "") + ".")
        date = f"{r['year']}-{r['month']:02d}-{r['day']:02d}" if r["day"] else (f"{r['year']}-{r['month']:02d}" if r["month"] else str(r["year"]))
        added.append({"name": name, "type": "cyclone", "year": r["year"], "date": date,
                      "lon": round(loc["lon"], 3), "lat": round(loc["lat"], 3), "deaths": r["deaths"],
                      "description": desc, "source": ";".join(["wikipedia_deadliest_tc"] + ([] if approx else ["ibtracs"]) + ref_ids),
                      "ibtracs_sid": loc["sid"], "max_wind_kt": loc["max_wind_kt"], "countries": r["isos"]})
    from collections import Counter
    cnt = Counter(a["name"] for a in added)
    for a in added:
        if cnt[a["name"]] > 1 and len(a["date"]) == 10:
            y, m, d = a["date"].split("-")
            a["name"] = f"{int(d)} {MONTHS[int(m)]} {y}" + a["name"].split(y, 1)[1]
    # drop DFO duplicates of cyclones
    keep = []
    for n in base:
        dup = False
        if n["type"] == "flood" and "cyclone" in str(n.get("name", "")).lower() + str(n.get("description", "")).lower():
            dn = pd.Timestamp(str(n["date"])[:10])
            for c in added:
                try:
                    dc = pd.Timestamp(c["date"] if len(c["date"]) == 10 else c["date"] + "-15")
                except ValueError:
                    continue
                if abs((dn - dc).days) <= 20:
                    dup = True
        if not dup:
            keep.append(n)
    out = keep + added
    for n in out:
        n["hex_id"] = H.lonlat_to_hex([n["lon"]], [n["lat"]])[0]
        n.setdefault("description", "")
    out.sort(key=lambda n: -(n.get("deaths") or 0))
    (OUT / "disasters_notable.json").write_text(json.dumps(out, indent=1, ensure_ascii=False, default=lambda o: None if o is None else (o.item() if hasattr(o, "item") else str(o))))
    print(f"notable: {len(out)} ({len(added)} cyclones added, {len(base) - len(keep)} DFO duplicates dropped)")
    for n in out[:40]:
        print(f"  {n['year']} {n['type']:10s} {n['deaths']:>7,}  {n['name']}  [{n['hex_id']}]")

    # ---- sources
    src = json.loads(SRC.read_text()) if SRC.exists() else []
    src = [s for s in src if not (s["id"].startswith("tc_ref_") or s["id"] in ("wikipedia_deadliest_tc", "wikipedia_2004_tsunami"))]
    src.append({"id": "wikipedia_2004_tsunami", "name": "2004 Indian Ocean earthquake and tsunami — casualties table (English Wikipedia)",
                "publisher": "Wikipedia contributors (citing national governments, e.g. India NDM, Sri Lanka)", "url": "https://en.wikipedia.org/wiki/2004_Indian_Ocean_earthquake_and_tsunami",
                "license": "CC BY-SA 4.0", "year": 2026, "used_for": "Per-country death tolls of the 2004 tsunami (Sri Lanka, India incl. Andaman & Nicobar, Maldives)",
                "notes": "Estimated deaths column (includes missing) used; wikitext via index.php?action=raw."})
    src.append({"id": "wikipedia_deadliest_tc", "name": "List of deadliest tropical cyclones (English Wikipedia)",
                "publisher": "Wikipedia contributors", "url": "https://en.wikipedia.org/wiki/List_of_deadliest_tropical_cyclones",
                "license": "CC BY-SA 4.0", "year": 2026,
                "used_for": "Names, dates and death tolls of North Indian Ocean cyclones since 1900 (notable disasters list)",
                "notes": "Wikitext fetched via index.php?action=raw; each row's original reference is registered as tc_ref_*."})
    for rid, f in refs_all.items():
        author = f.get("author") or f.get("author1") or " ".join(x for x in (f.get("first"), f.get("last")) if x)
        pub = f.get("publisher") or f.get("journal") or f.get("work") or f.get("website") or f.get("newspaper") or f.get("agency") or ""
        src.append({"id": rid, "name": f.get("title", rid), "publisher": (pub or author or "cited by Wikipedia"),
                    "url": f.get("url", ""), "license": "Cited fact (death toll); see original", "year": f.get("year") or f.get("date", ""),
                    "used_for": "Cyclone death toll as cited by Wikipedia's list of deadliest tropical cyclones",
                    "notes": (f"Author: {author}. " if author else "") + "Original source as cited by English Wikipedia; not downloaded."})
    SRC.write_text(json.dumps(src, indent=1, ensure_ascii=False))
    print("sources:", len(src))


if __name__ == "__main__":
    main()
