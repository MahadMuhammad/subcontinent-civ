"""Fetch GBIF occurrences for the flagship species (bbox 52-104E, -7-42N, 1990+).

Sequential paging through api.gbif.org/v1/occurrence/search (300 rows/page, small sleeps).
Species with > CAP records are sampled: the cap is split over GADM level-2 units (facet
counts) proportional to their record count (min 5, max 300 per unit; first page of each unit).  Writes data/interim/nature/cache/gbif_occ/<key>.parquet (trimmed records)
and cache/gbif_occ/meta.json (match, totals, fetched counts, query date).
"""
from __future__ import annotations

import datetime as dt
import json
import math
import sys
import time
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import CACHE, S, get_json  # noqa: E402
from species_list import SPECIES  # noqa: E402

API = "https://api.gbif.org/v1/occurrence/search"
OCC = CACHE / "gbif_occ"
OCC.mkdir(parents=True, exist_ok=True)
PAGE = 300
CAP = 25000
BASIS = ["HUMAN_OBSERVATION", "OBSERVATION", "MACHINE_OBSERVATION", "PRESERVED_SPECIMEN",
         "MATERIAL_SAMPLE", "OCCURRENCE", "MATERIAL_CITATION"]   # excludes LIVING_SPECIMEN (zoos) and FOSSIL_SPECIMEN
BASE = {"decimalLatitude": "-7,42", "decimalLongitude": "52,104", "hasCoordinate": "true",
        "hasGeospatialIssue": "false", "occurrenceStatus": "PRESENT", "year": "1990,2026",
        "basisOfRecord": BASIS}
KEEP = ["key", "decimalLatitude", "decimalLongitude", "countryCode", "year", "license", "datasetKey",
        "basisOfRecord", "coordinateUncertaintyInMeters", "publishingOrgKey"]


PAGES = CACHE / "gbif_pages"
PAGES.mkdir(parents=True, exist_ok=True)


def page(params, offset, limit=PAGE):
    """One search page; results trimmed to KEEP fields and cached on disk (restart-safe)."""
    import hashlib
    import requests
    p = dict(params, offset=offset, limit=limit)
    f = PAGES / (hashlib.sha1(json.dumps(p, sort_keys=True).encode()).hexdigest() + ".json")
    if f.exists():
        return json.loads(f.read_text())
    for i in range(8):
        try:
            r = requests.get(API, params=p, timeout=(15, 90), headers={"User-Agent": S.headers["User-Agent"]},
                             verify=S.verify)
            if r.status_code == 200:
                js = r.json()
                js["results"] = trim(js.get("results", []))
                f.write_text(json.dumps(js))
                time.sleep(0.3)
                return js
            time.sleep(5 * (i + 1))
        except Exception:  # noqa: BLE001
            time.sleep(5 * (i + 1))
    raise RuntimeError(f"GBIF page failed {p}")


def trim(results):
    return [{k: rec.get(k) for k in KEEP} for rec in results]


def fetch_all(params, total):
    """All records; large result sets are split by year so offsets stay small (deep paging is slow)."""
    if total > 3000 and "," in str(params.get("year", "")):
        fc = page(dict(params, facet="year", facetLimit=100), 0, 0)
        recs = []
        for yc in fc["facets"][0]["counts"] if fc.get("facets") else []:
            recs += fetch_all(dict(params, year=yc["name"]), int(yc["count"]))
        return recs
    recs = []
    for off in range(0, min(total, 100000), PAGE):
        js = page(params, off)
        recs += trim(js["results"])
        if js.get("endOfRecords"):
            break
    return recs


def main():
    meta_f = OCC / "meta.json"
    meta = json.loads(meta_f.read_text()) if meta_f.exists() else {}
    for s in SPECIES:
        key = s["key"]
        out = OCC / f"{key}.parquet"
        m = get_json("https://api.gbif.org/v1/species/match", {"name": s["gbif_name"], "strict": "true"},
                     sub="gbif_match")
        tkey = m.get("acceptedUsageKey") or m.get("usageKey")
        if out.exists() and key in meta:
            print(key, "cached", meta[key]["fetched"]); continue
        params = dict(BASE, taxonKey=tkey)
        if s.get("countries"):
            params["country"] = s["countries"]
        cnt = page(params, 0, 0)["count"]
        sampled = cnt > CAP
        if not sampled:
            recs = fetch_all(params, cnt)
        else:
            # stratified sample: GADM level-2 units (districts), offset 0 only (deep paging is slow)
            fc = page(dict(params, facet="gadmLevel2Gid", facetLimit=5000), 0, 0)
            units = {c["name"]: c["count"] for c in fc["facets"][0]["counts"]} if fc.get("facets") else {}
            recs = []
            for j, (unit, n) in enumerate(units.items()):
                lim = int(min(PAGE, max(5, round(CAP * n / cnt)), n))
                recs += trim(page(dict(params, gadmGid=unit), 0, lim)["results"])
                if j % 50 == 0:
                    print("  ", key, j, len(units), unit, n, len(recs), flush=True)
            nounit = cnt - sum(units.values())
            print("  ", key, "units", len(units), "records outside GADM level-2 units:", nounit, flush=True)
        df = pd.DataFrame(recs, columns=KEEP).drop_duplicates("key")
        cc = [c.upper() for c in s.get("countries", [])]
        ex = [c.upper() for c in s.get("exclude", [])]
        if ex:
            df = df[~df["countryCode"].isin(ex)]
        df.to_parquet(out, index=False)
        meta[key] = {"gbif_name": s["gbif_name"], "taxon_key": tkey, "match": {k: m.get(k) for k in
                     ("scientificName", "rank", "status", "matchType", "usageKey", "acceptedUsageKey", "confidence")},
                     "gbif_total": cnt, "fetched": int(len(df)), "sampled": sampled, "countries": cc, "exclude": ex,
                     "query": {k: v for k, v in params.items()}, "query_date": dt.date.today().isoformat()}
        meta_f.write_text(json.dumps(meta, indent=1))
        print(key, tkey, cnt, "->", len(df), "sampled" if sampled else "", flush=True)


if __name__ == "__main__":
    main()
