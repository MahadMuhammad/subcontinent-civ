"""Fill missing official city populations from Wikidata (P1082 with point in time), only for items that are
settlements (city/town/municipality/census town/urban area), never for administrative areas such as upazilas.
Output: data/interim/cities/pop_fill.parquet (id, pop_fill, pop_fill_year, wd_class, is_settlement)."""
import hashlib, json, sys, time
from pathlib import Path
import pandas as pd, requests
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa: E402

C = pd.read_parquet(H.INTERIM / "cities" / "points_cities.parquet")
miss = C[C.pop_official.isna() & C.wikidata.notna()]
qids = " ".join(f"wd:{q}" for q in miss.wikidata.unique())
q = f"""SELECT ?item ?pop ?t (GROUP_CONCAT(DISTINCT ?clsLabel; separator='|') AS ?cls) WHERE {{
  VALUES ?item {{ {qids} }}
  OPTIONAL {{ ?item p:P1082 ?st . ?st ps:P1082 ?pop . OPTIONAL {{ ?st pq:P585 ?t }} }}
  OPTIONAL {{ ?item wdt:P31 ?c . ?c rdfs:label ?clsLabel FILTER(lang(?clsLabel)='en') }}
}} GROUP BY ?item ?pop ?t"""


def sparql_json(query, dest, tries=6):
    """POST the query to WDQS with retries/back-off; cache the JSON response (reruns are reproducible)."""
    if dest.exists() and dest.stat().st_size > 0:
        return json.loads(dest.read_text())
    dest.parent.mkdir(parents=True, exist_ok=True)
    for i in range(tries):
        try:
            r = requests.post("https://query.wikidata.org/sparql", data={"query": query, "format": "json"},
                              headers={"User-Agent": "SubcontinentCiv/1.0 (research pipeline)"}, timeout=120,
                              verify=H.requests_verify())
            if r.status_code == 200:
                js = r.json()
                dest.write_text(json.dumps(js))
                return js
            print(f"  WDQS HTTP {r.status_code}, retry {i + 1}/{tries}", file=sys.stderr)
        except (requests.RequestException, ValueError) as e:
            print(f"  WDQS error {e}, retry {i + 1}/{tries}", file=sys.stderr)
        time.sleep(15 * (i + 1))
    raise RuntimeError(f"Wikidata SPARQL failed after {tries} tries -> {dest}")


rows = []
for b in sparql_json(q, H.RAW / "wikidata" / f"cities_pop_fill_{hashlib.md5(q.encode()).hexdigest()[:10]}.json")["results"]["bindings"]:
    rows.append({"wikidata": b["item"]["value"].rsplit("/", 1)[1], "pop": float(b["pop"]["value"]) if "pop" in b else None,
                 "year": int(b["t"]["value"][:4]) if "t" in b else None, "cls": b.get("cls", {}).get("value", "")})
W = pd.DataFrame(rows)
SETTLE = ("city", "town", "municipal", "metropol", "urban", "census town", "nagar", "cantonment", "megacity", "big city", "human settlement", "paurashava", "pourashava")
ADMIN = ("upazila", "district", "tehsil", "taluka", "division", "subdistrict", "union council", "thana")
out = []
for qid, g in W.groupby("wikidata"):
    cls = "|".join(g.cls.unique()).lower()
    settle = any(k in cls for k in SETTLE) and not any(k in cls for k in ADMIN)
    g2 = g.dropna(subset=["pop"]).sort_values("year", na_position="first")
    pop, yr = (g2["pop"].iloc[-1], g2["year"].iloc[-1]) if len(g2) else (None, None)
    out.append({"wikidata": qid, "pop_fill": pop, "pop_fill_year": yr, "wd_class": cls[:200], "is_settlement": settle})
O = miss[["id", "name", "country", "wikidata"]].merge(pd.DataFrame(out), on="wikidata", how="left")
O.to_parquet(H.INTERIM / "cities" / "pop_fill.parquet", index=False)
print(O[["name", "country", "pop_fill", "pop_fill_year", "is_settlement", "wd_class"]].to_string())
