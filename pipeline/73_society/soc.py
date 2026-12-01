"""Shared helpers for the 73_society domain (Wikidata SPARQL, Wikipedia wikitext, hexes).

SPARQL text -> pipeline/73_society/queries/<name>.rq ; raw JSON cached in
data/interim/society/raw/wikidata/<name>.json ; Wikipedia wikitext cached in
data/interim/society/raw/wikipedia/<title>.wikitext (delete to refresh).
"""
from __future__ import annotations

import json
import re
import sys
import time
import urllib.parse
from pathlib import Path

import numpy as np
import pandas as pd
import requests

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from lib import hexgrid as H  # noqa: E402

OUT = H.INTERIM / "society"
RAW = OUT / "raw"
QDIR = HERE / "queries"
RAW_WD = RAW / "wikidata"
RAW_WP = RAW / "wikipedia"
for d in (OUT, RAW, QDIR, RAW_WD, RAW_WP):
    d.mkdir(parents=True, exist_ok=True)

UA = "SubcontinentCivDataPipeline/0.1 (open-data research map; python-requests)"
S = requests.Session()
S.headers["User-Agent"] = UA
S.verify = H.requests_verify()   # proxy / custom CA if configured (see lib/hexgrid.ca_bundle)

ENDPOINT = "https://query.wikidata.org/sparql"
COUNTRIES = {"IND": "Q668", "PAK": "Q843", "BGD": "Q902", "NPL": "Q837",
             "BTN": "Q917", "LKA": "Q854", "MDV": "Q826"}
QID2ISO = {v: k for k, v in COUNTRIES.items()}
COUNTRY_VALUES = " ".join(f"wd:{q}" for q in COUNTRIES.values())
CNAME = {"IND": "India", "PAK": "Pakistan", "BGD": "Bangladesh", "NPL": "Nepal", "BTN": "Bhutan",
         "LKA": "Sri Lanka", "MDV": "Maldives"}

PREFIXES = """PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX ps: <http://www.wikidata.org/prop/statement/>
PREFIX pq: <http://www.wikidata.org/prop/qualifier/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX schema: <http://schema.org/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX bd: <http://www.bigdata.com/rdf#>
"""
_last = [0.0]


def sparql(name: str, query: str, pause: float = 2.0, retries: int = 6) -> pd.DataFrame:
    (QDIR / f"{name}.rq").write_text(query.strip() + "\n")
    cache = RAW_WD / f"{name}.json"
    if cache.exists() and cache.stat().st_size > 50:
        js = json.loads(cache.read_text())
    else:
        js = None
        for i in range(retries):
            wait = pause - (time.time() - _last[0])
            if wait > 0:
                time.sleep(wait)
            try:
                r = S.post(ENDPOINT, data={"query": PREFIXES + query},
                           headers={"Accept": "application/sparql-results+json"}, timeout=120)
                _last[0] = time.time()
                if r.status_code == 200:
                    js = r.json()
                    break
                print(f"  [{name}] HTTP {r.status_code}: {r.text[:200]!r}", file=sys.stderr)
                if r.status_code == 429:
                    time.sleep(int(r.headers.get("Retry-After", 30)) + 5)
                else:
                    time.sleep(8 * (i + 1))
            except Exception as e:
                _last[0] = time.time()
                print(f"  [{name}] error {e}", file=sys.stderr)
                time.sleep(8 * (i + 1))
        if js is None:
            raise RuntimeError(f"SPARQL failed: {name}")
        cache.write_text(json.dumps(js))
    vars_ = js["head"]["vars"]
    rows = []
    for b in js["results"]["bindings"]:
        row = {}
        for v in vars_:
            if v in b:
                val = b[v]["value"]
                if b[v]["type"] == "uri" and val.startswith("http://www.wikidata.org/entity/"):
                    val = val.rsplit("/", 1)[1]
                row[v] = val
            else:
                row[v] = None
        rows.append(row)
    return pd.DataFrame(rows, columns=vars_)


def wikitext(title: str) -> str:
    """Raw wikitext of an English Wikipedia page (cached, follows redirects)."""
    fn = RAW_WP / (re.sub(r"[^\w\-]+", "_", title) + ".wikitext")
    if fn.exists() and fn.stat().st_size > 0:
        return fn.read_text()
    url = "https://en.wikipedia.org/w/index.php?action=raw&title=" + urllib.parse.quote(title.replace(" ", "_"))
    for i in range(5):
        r = S.get(url, timeout=60)
        if r.status_code == 200:
            t = r.text
            m = re.match(r"#REDIRECT\s*\[\[([^\]#|]+)", t, re.I)
            if m:
                t = wikitext(m.group(1))
            fn.write_text(t)
            return t
        if r.status_code == 404:
            raise KeyError(title)
        time.sleep(5 * (i + 1))
    raise RuntimeError(title)


def wp_url(title: str) -> str:
    return "https://en.wikipedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_"), safe="(),'_-")


_WKT = re.compile(r"Point\(([-\d.eE]+) ([-\d.eE]+)\)")


def parse_point(wkt):
    m = _WKT.search(wkt) if isinstance(wkt, str) else None
    return (float(m.group(1)), float(m.group(2))) if m else (np.nan, np.nan)


def year_of(s):
    if not isinstance(s, str) or not s:
        return np.nan
    m = re.match(r"^(-?)(\d{1,})-", s)
    if not m:
        return np.nan
    y = int(m.group(2))
    return -y if m.group(1) else y


def to_hex(df: pd.DataFrame, keep_outside=False) -> pd.DataFrame:
    df = df.copy()
    ok = df["lon"].notna() & df["lat"].notna()
    df["hex_id"] = None
    df.loc[ok, "hex_id"] = H.lonlat_to_hex(df.loc[ok, "lon"].values, df.loc[ok, "lat"].values)
    if not keep_outside:
        df = df[df["hex_id"].notna()]
    return df


def strip_wiki(s: str) -> str:
    """Wiki markup -> plain text (links, templates, refs, bold/italic)."""
    s = re.sub(r"<ref[^>]*/>", "", s)
    s = re.sub(r"<ref[^>]*>.*?</ref>", "", s, flags=re.S)
    s = re.sub(r"<br\s*/?>", ", ", s)
    s = re.sub(r"<[^>]+>", "", s)
    for _ in range(3):
        s = re.sub(r"\{\{(?:lang|transl|nowrap|small)\|(?:[^|{}]*\|)?([^{}|]*)\}\}", r"\1", s, flags=re.I)
        s = re.sub(r"\{\{[^{}]*\}\}", "", s)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"\[https?://\S+\s+([^\]]*)\]", r"\1", s)
    s = s.replace("'''", "").replace("''", "")
    return re.sub(r"\s+", " ", s).strip(" ,;")
