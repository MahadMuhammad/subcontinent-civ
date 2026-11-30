"""Step 1b: for cities whose own article gives no founding/first-mention date, fetch the article of the
surrounding admin unit (Bangladesh upazila, Pakistan tehsil/district, India district) as a secondary text
source.  Only city-specific founding sentences / municipal-establishment sentences are used from it (74_build).

Run after a first 74_build: python3 pipeline/71_cityinfo/71b_secondary.py
"""
import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import net  # noqa: E402

H = net.H


def candidates(name, country):
    base = name.split(",")[0].strip()
    if country == "BGD":
        return [f"{base} Upazila", f"{base} Sadar Upazila", f"{base} District"]
    if country == "PAK":
        return [f"{base} Tehsil", f"{base} District"]
    if country == "IND":
        return [f"{base} district"]
    if country == "NPL":
        return [f"{base} Municipality"]
    if country == "BTN":
        return [f"{base} District"]
    return []


def main():
    info = pd.read_parquet(H.INTERIM / "cityinfo" / "city_info.parquet")
    gap = info[info["founded_year"].isna()]
    rows = []
    for _, r in gap.iterrows():
        for t in candidates(r["name"], r["country"]):
            rows.append({"key": r["key"], "title": t})
    titles = sorted({x["title"] for x in rows})
    for k in range(0, len(titles), 20):
        net.wp_wikitext_batch(titles[k:k + 20], "secondary")
        print(k, flush=True)
    out = pd.DataFrame(rows)
    prev = net.RAW / "secondary_titles.csv"
    if prev.exists():  # keep earlier rows so cities resolved by a secondary article stay resolved
        out = pd.concat([pd.read_csv(prev), out]).drop_duplicates()
    out.to_csv(prev, index=False)
    print("done", len(rows))


if __name__ == "__main__":
    main()
