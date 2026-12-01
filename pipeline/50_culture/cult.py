"""Shared helpers for the 50_culture domain (Wikidata SPARQL, Wikipedia, OpenAlex).

All SPARQL text is written to pipeline/50_culture/queries/<name>.rq and raw JSON
responses are cached in data/raw/wikidata/culture/<name>.json (delete to refresh).
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
import requests

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from lib import hexgrid as H  # noqa: E402

QDIR = HERE / "queries"
RAW = H.RAW / "wikidata" / "culture"
RAW_OA = H.RAW / "openalex"
OUT = H.INTERIM / "culture"
for d in (QDIR, RAW, RAW_OA, OUT):
    d.mkdir(parents=True, exist_ok=True)

UA = "SubcontinentCivDataPipeline/0.1 (open-data research map; python-requests)"
S = requests.Session()
S.headers["User-Agent"] = UA
S.verify = H.requests_verify()   # proxy / custom CA if configured (see lib/hexgrid.ca_bundle)

ENDPOINT = "https://query.wikidata.org/sparql"

# Wikidata items of the 7 countries
COUNTRIES = {"IND": "Q668", "PAK": "Q843", "BGD": "Q902", "NPL": "Q837",
             "BTN": "Q917", "LKA": "Q854", "MDV": "Q826"}
QID2ISO = {v: k for k, v in COUNTRIES.items()}
COUNTRY_VALUES = " ".join(f"wd:{q}" for q in COUNTRIES.values())

PREFIXES = """PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX ps: <http://www.wikidata.org/prop/statement/>
PREFIX pq: <http://www.wikidata.org/prop/qualifier/>
PREFIX psv: <http://www.wikidata.org/prop/statement/value/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX schema: <http://schema.org/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX bd: <http://www.bigdata.com/rdf#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
"""

_last = [0.0]


def sparql(name: str, query: str, save_rq: bool = True, pause: float = 1.5, retries: int = 4) -> pd.DataFrame:
    """Run (or load cached) SPARQL query; returns DataFrame of string values.

    name: file stem; the query text is saved to queries/<name>.rq.
    URIs of entities are reduced to QIDs.
    """
    if save_rq:
        (QDIR / f"{name}.rq").write_text(query.strip() + "\n")
    cache = RAW / f"{name}.json"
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
                           headers={"Accept": "application/sparql-results+json"}, timeout=90)
                _last[0] = time.time()
                if r.status_code == 200:
                    js = r.json()
                    break
                print(f"  [{name}] HTTP {r.status_code}: {r.text[:200]!r}", file=sys.stderr)
                if r.status_code == 429:
                    time.sleep(int(r.headers.get("Retry-After", 30)))
                else:
                    time.sleep(5 * (i + 1))
            except Exception as e:  # timeouts, json errors
                _last[0] = time.time()
                print(f"  [{name}] error {e}", file=sys.stderr)
                time.sleep(5 * (i + 1))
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


def sparql_values(name: str, template: str, qids, chunk: int = 300) -> pd.DataFrame:
    """Run a query template containing {VALUES} for many QIDs, chunked.

    The template is saved once as queries/<name>.rq (with {VALUES} placeholder);
    each chunk is cached by a hash of its QID list.
    """
    (QDIR / f"{name}.rq").write_text("# template: {VALUES} is replaced by 'VALUES ?item { wd:Q.. }' chunks of %d QIDs\n" % chunk
                                     + template.strip() + "\n")
    qids = sorted(set(q for q in qids if isinstance(q, str) and q.startswith("Q")), key=lambda s: int(s[1:]))
    out = []
    for i in range(0, len(qids), chunk):
        part = qids[i:i + chunk]
        h = hashlib.md5(" ".join(part).encode()).hexdigest()[:10]
        vals = "VALUES ?item { " + " ".join(f"wd:{q}" for q in part) + " }"
        df = sparql(f"{name}__{h}", template.replace("{VALUES}", vals), save_rq=False)
        out.append(df)
    if not out:
        return pd.DataFrame()
    return pd.concat(out, ignore_index=True)


_WKT = re.compile(r"Point\(([-\d.eE]+) ([-\d.eE]+)\)")


def parse_point(wkt):
    if not isinstance(wkt, str):
        return (np.nan, np.nan)
    m = _WKT.search(wkt)
    if not m:
        return (np.nan, np.nan)
    return float(m.group(1)), float(m.group(2))


def add_lonlat(df: pd.DataFrame, col="coord") -> pd.DataFrame:
    ll = df[col].map(parse_point)
    df["lon"] = [a for a, b in ll]
    df["lat"] = [b for a, b in ll]
    return df


def year_of(s):
    """Year from xsd:dateTime string (handles negative years)."""
    if not isinstance(s, str) or not s:
        return np.nan
    m = re.match(r"^(-?)(\d{1,})-", s)
    if not m:
        return np.nan
    y = int(m.group(2))
    return -y if m.group(1) else y


def num(s):
    try:
        return float(s)
    except (TypeError, ValueError):
        return np.nan


def agg_first(df: pd.DataFrame, key: str = "item", list_cols=(), max_cols=(), first_cols=None) -> pd.DataFrame:
    """Collapse multiple SPARQL rows per item: list_cols -> '; '-joined unique values,
    max_cols -> max numeric, other columns -> first non-null."""
    g = df.groupby(key, sort=False)
    parts = {}
    for c in df.columns:
        if c == key:
            continue
        if c in list_cols:
            parts[c] = g[c].agg(lambda s: "; ".join(sorted(set(x for x in s.dropna() if x))))
        elif c in max_cols:
            parts[c] = g[c].agg(lambda s: pd.to_numeric(s, errors="coerce").max())
        else:
            parts[c] = g[c].first()
    return pd.DataFrame(parts).reset_index()


def to_hex(df: pd.DataFrame, keep_outside=False) -> pd.DataFrame:
    """Attach hex_id + in_scope/admin from the canonical grid."""
    df = df[df["lon"].notna() & df["lat"].notna()].copy()
    df["hex_id"] = H.lonlat_to_hex(df["lon"].values, df["lat"].values)
    if not keep_outside:
        df = df[df["hex_id"].notna()]
    g = H.load_grid().set_index("hex_id")[["in_scope", "admin"]]
    df = df.join(g, on="hex_id")
    df["in_scope"] = df["in_scope"].fillna(False).astype(bool)
    return df


def save(df: pd.DataFrame, fname: str):
    path = OUT / fname
    df = df.reset_index(drop=True)
    for c in df.columns:
        if df[c].dtype == object:
            # make mixed object columns parquet-safe
            if df[c].map(lambda x: isinstance(x, (list, dict))).any():
                continue
            df[c] = df[c].where(df[c].isna(), df[c].astype(str))
    df.to_parquet(path, index=False)
    print(f"wrote {path} ({len(df)} rows)")
    return path


# ---------------------------------------------------------------- Wikipedia helpers
def enwiki_titles_to_qids(titles, cache_name="enwiki_titles"):
    """Resolve English Wikipedia titles -> QIDs.

    1) Wikidata SPARQL sitelink lookup (exact title; saved as queries/<cache_name>_sitelinks.rq)
    2) remaining titles (redirects) via the MediaWiki API with 429 back-off.
    """
    titles = list(dict.fromkeys(titles))
    vals = " ".join('"%s"@en' % t.replace('"', '\\"') for t in titles)
    df = sparql(f"{cache_name}_sitelinks", """SELECT ?item ?title WHERE { VALUES ?title { %s }
  ?a schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title . }""" % vals)
    known = dict(zip(df["title"], df["item"])) if len(df) else {}
    cache = RAW / f"{cache_name}_mwapi.json"
    mw = json.loads(cache.read_text()) if cache.exists() else {}
    todo = [t for t in titles if t not in known and t not in mw]
    for i in range(0, len(todo), 50):
        part = todo[i:i + 50]
        js = None
        for k in range(5):
            r = S.get("https://en.wikipedia.org/w/api.php", params={
                "action": "query", "prop": "pageprops", "ppprop": "wikibase_item", "redirects": 1,
                "titles": "|".join(part), "format": "json", "formatversion": 2, "maxlag": 5}, timeout=60)
            if r.status_code == 200:
                try:
                    js = r.json()["query"]; break
                except Exception:
                    pass
            time.sleep(10 * (k + 1))
        if js is None:
            print("  MediaWiki API unavailable (rate-limited); unresolved:", part, file=sys.stderr)
            continue
        norm = {n["from"]: n["to"] for n in js.get("normalized", [])}
        red = {n["from"]: n["to"] for n in js.get("redirects", [])}
        pages = {p["title"]: p.get("pageprops", {}).get("wikibase_item") for p in js["pages"]}
        for t in part:
            t2 = norm.get(t, t); t2 = red.get(t2, t2)
            mw[t] = pages.get(t2)
        time.sleep(1)
    cache.write_text(json.dumps(mw, indent=0))
    return {t: known.get(t) or mw.get(t) for t in titles}


def write_json(path: Path, obj):
    path.write_text(json.dumps(obj, indent=1, ensure_ascii=False, default=str))


# ---------------------------------------------------------------- generic class queries
def subclass_closure(name: str, bases: dict) -> pd.DataFrame:
    """bases: {base_qid: tag}. Returns DataFrame [cls, base, tag] for all P279* subclasses."""
    q = """SELECT ?cls ?base WHERE { VALUES ?base { %s } ?cls wdt:P279* ?base . }""" % " ".join(f"wd:{b}" for b in bases)
    df = sparql(name, q)
    df["tag"] = df["base"].map(bases)
    return df


def items_by_class(name: str, classes, extra_select: str = "", extra_where: str = "",
                   countries=None, min_sl: int = 0, chunk: int = 400) -> pd.DataFrame:
    """Items with P31 in `classes` (direct), P17 in country, with P625 + sitelinks.

    One query per country (and per chunk of classes) -> queries/<name>_<ISO>[_k].rq
    Columns: item label cls coord sl country + extra.
    """
    countries = countries or COUNTRIES
    classes = sorted(set(classes))
    out = []
    for iso, cq in countries.items():
        for k in range(0, len(classes), chunk):
            part = classes[k:k + chunk]
            suffix = f"_{iso}" + (f"_{k // chunk}" if len(classes) > chunk else "")
            q = """
SELECT ?item ?label ?mul ?cls ?coord ?sl %s WHERE {
  VALUES ?cls { %s }
  ?item wdt:P31 ?cls ; wdt:P17 wd:%s ; wdt:P625 ?coord ; wikibase:sitelinks ?sl .
  %s
  OPTIONAL { ?item rdfs:label ?label FILTER(lang(?label)="en") }
  OPTIONAL { ?item rdfs:label ?mul FILTER(lang(?mul)="mul") }
  %s
}""" % (extra_select, " ".join(f"wd:{c}" for c in part), cq,
        f"FILTER(?sl >= {min_sl})" if min_sl else "", extra_where)
            df = sparql(name + suffix, q)
            df["country"] = iso
            out.append(df)
    df = pd.concat(out, ignore_index=True)
    df["label"] = df["label"].fillna(df["mul"])
    return df.drop(columns=["mul"])


def labels(name: str, qids) -> dict:
    df = sparql_values(name, """SELECT ?item ?l WHERE { {VALUES} OPTIONAL { ?item rdfs:label ?l FILTER(lang(?l)="en") } }""", qids)
    if df.empty:
        return {}
    df = df.dropna(subset=["l"])
    return dict(zip(df["item"], df["l"]))
