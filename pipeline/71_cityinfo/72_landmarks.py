"""Step 2: Wikidata items located around each city (landmarks + institutions candidates).

For each city we ask WDQS for items with coordinates within a population-scaled radius of the
city's Wikidata coordinate, excluding items that carry a population (settlements/admin units),
with their English label, sitelink count and instance-of labels.  Classification into
landmark / institution / excluded happens in 74_build.py.

Run: cd /home/user/subcontinent-civ && python3 pipeline/71_cityinfo/72_landmarks.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import net  # noqa: E402

H = net.H

Q = """SELECT ?city ?item ?itemLabel ?sl ?coord (GROUP_CONCAT(DISTINCT ?tl;separator='|') AS ?types) WHERE {
 VALUES ?city { %s }
 ?city wdt:P625 ?c.
 SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center ?c ; wikibase:radius "%s" . }
 ?item wikibase:sitelinks ?sl . FILTER(?sl >= %d)
 FILTER NOT EXISTS { ?item wdt:P1082 [] }
 OPTIONAL { ?item wdt:P31 ?t . ?t rdfs:label ?tl . FILTER(lang(?tl)='en') }
 SERVICE wikibase:label { bd:serviceParam wikibase:language 'en'. }
} GROUP BY ?city ?item ?itemLabel ?sl ?coord"""


def radius(pop):
    if pd.isna(pop):
        return 4, 2
    if pop >= 5_000_000:
        return 15, 4
    if pop >= 1_000_000:
        return 10, 3
    if pop >= 300_000:
        return 6, 2
    return 4, 2


def main():
    d = pd.read_parquet(H.INTERIM / "cities" / "points_cities.parquet")
    pop = d["pop_official"].astype("float").fillna(d["pop_ghsl_2025"].astype("float"))
    d["rad"], d["minsl"] = zip(*[radius(p) for p in pop])
    out = []
    for (rad, minsl), g in d.groupby(["rad", "minsl"]):
        qids = g["wikidata"].dropna().tolist()
        step = 6 if rad >= 10 else 12
        for k in range(0, len(qids), step):
            chunk = qids[k:k + step]
            q = Q % (" ".join("wd:" + x for x in chunk), rad, minsl)
            key = f"around_r{rad}_s{minsl}_" + "_".join(chunk)
            rows = net.sparql(q, key)
            for r in rows:
                r["city"] = r["city"].rsplit("/", 1)[-1]
                r["item"] = r["item"].rsplit("/", 1)[-1]
                r["radius_km"] = rad
            out += rows
            print(rad, k, len(rows), flush=True)
    df = pd.DataFrame(out)
    df["sl"] = df["sl"].astype(int)
    df.to_parquet(net.RAW / "around_items.parquet", index=False)
    print(len(df), df["city"].nunique())


if __name__ == "__main__":
    main()
