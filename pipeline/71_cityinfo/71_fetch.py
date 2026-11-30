"""Step 1: download (and cache) Wikidata entities + Wikipedia summary/extract/wikitext for every city.

Run: cd /home/user/subcontinent-civ && python3 pipeline/71_cityinfo/71_fetch.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import net  # noqa: E402

H = net.H
CITIES = H.INTERIM / "cities" / "points_cities.parquet"


def titles_table():
    d = pd.read_parquet(CITIES)
    ents = net.wd_entities(d["wikidata"].dropna().tolist(), tag="city")
    rows = []
    for _, c in d.iterrows():
        e = ents.get(c["wikidata"], {})
        sl = (e.get("sitelinks") or {}).get("enwiki", {}).get("title")
        title = c["article"] if isinstance(c["article"], str) and c["article"] else sl
        rows.append({"id": c["id"], "name": c["name"], "qid": c["wikidata"], "title": title,
                     "enwiki_sitelink": sl})
    t = pd.DataFrame(rows)
    out = net.RAW / "titles.csv"
    t.to_csv(out, index=False)
    return t, ents


def search_missing(t):
    """Cities with no enwiki article/sitelink: search English Wikipedia for '<name> <admin1>' and accept the
    top hit only if its coordinates are within 15 km of the city point."""
    import math
    d = pd.read_parquet(CITIES).set_index("id")
    found = {}
    for cid in t.loc[t["title"].isna(), "id"]:
        c = d.loc[cid]
        q = f"{c['name']} {c['admin1'] or ''}".strip()
        j = net.get_json("wp_search", f"s_{cid}", net.WP_API, params={
            "action": "query", "format": "json", "formatversion": 2, "list": "search", "srsearch": q,
            "srlimit": 3, "srnamespace": 0})
        hits = [h["title"] for h in j.get("query", {}).get("search", [])]
        if not hits:
            continue
        j2 = net.get_json("wp_search", f"c_{cid}", net.WP_API, params={
            "action": "query", "format": "json", "formatversion": 2, "redirects": 1, "prop": "coordinates|pageprops",
            "ppprop": "wikibase_item", "titles": "|".join(hits)})
        for p in j2.get("query", {}).get("pages", []):
            co = (p.get("coordinates") or [{}])[0]
            if "lat" not in co:
                continue
            dist = 111 * math.hypot(co["lat"] - c["lat"], (co["lon"] - c["lon"]) * math.cos(math.radians(c["lat"])))
            if dist <= 15 and c["name"].split()[0].lower() in p["title"].lower():
                found[cid] = p["title"]
                break
    return found


def main():
    t, ents = titles_table()
    extra = search_missing(t)
    print("search-resolved", extra)
    t["search_title"] = t["id"].map(extra)
    t["title"] = t["title"].fillna(t["search_title"])
    t.to_csv(net.RAW / "titles.csv", index=False)
    print("cities", len(t), "with title", t["title"].notna().sum(),
          "article!=sitelink", (t["title"] != t["enwiki_sitelink"]).sum())
    titles = [x for x in t["title"].dropna().unique()]
    # Batched requests only (the shared IP is rate-limited by Wikipedia): wikitext 20/req, intro 20/req.
    for k in range(0, len(titles), 20):
        net.wp_wikitext_batch(titles[k:k + 20], "city")
        net.wp_intro_batch(titles[k:k + 20], "city")
        print(k, flush=True)
    print("done")


if __name__ == "__main__":
    main()
