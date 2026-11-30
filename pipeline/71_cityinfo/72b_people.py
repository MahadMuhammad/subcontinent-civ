"""Step 2b: notable people born in each city (Wikidata P19 place of birth = city item), ranked by sitelinks.

Run: cd /home/user/subcontinent-civ && python3 pipeline/71_cityinfo/72b_people.py
"""
from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import net  # noqa: E402

H = net.H
Q = """SELECT ?city ?p ?pLabel ?sl ?desc ?born WHERE {
 VALUES ?city { %s }
 ?p wdt:P19 ?city ; wdt:P31 wd:Q5 ; wikibase:sitelinks ?sl .
 FILTER(?sl >= 8)
 OPTIONAL { ?p schema:description ?desc FILTER(lang(?desc)='en') }
 OPTIONAL { ?p wdt:P569 ?born }
 SERVICE wikibase:label { bd:serviceParam wikibase:language 'en'. }
}"""


def main():
    d = pd.read_parquet(H.INTERIM / "cities" / "points_cities.parquet")
    qids = d["wikidata"].dropna().tolist()
    out = []
    for k in range(0, len(qids), 40):
        chunk = qids[k:k + 40]
        rows = net.sparql(Q % " ".join("wd:" + q for q in chunk), "born_" + "_".join(chunk[:3]) + f"_{len(chunk)}_{k}")
        for r in rows:
            r["city"] = r["city"].rsplit("/", 1)[-1]
            r["p"] = r["p"].rsplit("/", 1)[-1]
        out += rows
        print(k, len(rows), flush=True)
    df = pd.DataFrame(out)
    df["sl"] = df["sl"].astype(int)
    df = df.sort_values(["city", "sl"], ascending=[True, False]).drop_duplicates(["city", "p"])
    df.to_parquet(net.RAW / "born_people.parquet", index=False)
    print(len(df), df["city"].nunique())


if __name__ == "__main__":
    main()
