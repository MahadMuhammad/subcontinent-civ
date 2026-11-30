"""Shared helpers for the nature domain (cached HTTP, Wikidata, Wikipedia, GBIF)."""
from __future__ import annotations

import hashlib
import json
import sys
import time
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))   # -> pipeline/
from lib import hexgrid as H  # noqa: E402

ROOT = H.ROOT
OUT = H.INTERIM / "nature"
CACHE = OUT / "cache"
CACHE.mkdir(parents=True, exist_ok=True)
UA = "SubcontinentCivDataPipeline/2.0 (educational open-data map; python-requests)"
S = requests.Session()
S.headers["User-Agent"] = UA
S.verify = "/root/.ccr/ca-bundle.crt"


def _key(url, params):
    raw = url + "?" + json.dumps(params, sort_keys=True, default=str)
    return hashlib.sha1(raw.encode()).hexdigest()


def get_json(url, params=None, sub="http", sleep=0.2, tries=10, timeout=120, method="GET", data=None):
    """GET (or POST) JSON with an on-disk cache under data/interim/nature/cache/<sub>/."""
    params = params or {}
    d = CACHE / sub
    d.mkdir(parents=True, exist_ok=True)
    f = d / (_key(url, [params, data]) + ".json")
    if f.exists():
        return json.loads(f.read_text())
    last = None
    for i in range(tries):
        try:
            if method == "POST":
                r = S.post(url, params=params, data=data, timeout=timeout)
            else:
                r = S.get(url, params=params, timeout=timeout)
            if r.status_code in (429, 500, 502, 503, 504):
                last = f"HTTP {r.status_code}"
                if i == tries - 1:
                    break
                time.sleep(min((30 if r.status_code == 429 else 5) * (i + 1), 180))
                continue
            if r.status_code == 404:
                f.write_text("null")
                return None
            r.raise_for_status()
            js = r.json()
            f.write_text(json.dumps(js))
            time.sleep(sleep)
            return js
        except (requests.RequestException, ValueError) as e:  # noqa: PERF203
            last = repr(e)
            time.sleep(3 * (i + 1))
    raise RuntimeError(f"failed {url} {params}: {last}")


def sparql(query, sub="wdqs"):
    js = get_json("https://query.wikidata.org/sparql", {"query": query, "format": "json"},
                  sub=sub, sleep=1.0)
    rows = []
    for b in js["results"]["bindings"]:
        rows.append({k: v["value"] for k, v in b.items()})
    return rows


def qid(uri):
    return uri.rsplit("/", 1)[-1] if uri else None


def wd_entities(qids, props=None):
    """Fetch Wikidata entities (Special:EntityData JSON, one per call, cached). Returns dict qid->entity."""
    out = {}
    for q in dict.fromkeys(q for q in qids if q):
        js = get_json(f"https://www.wikidata.org/wiki/Special:EntityData/{q}.json", sub="wdent", sleep=0.25)
        if js and "entities" in js:
            ent = next(iter(js["entities"].values()))
            out[q] = ent
    return out


def claim_values(ent, pid):
    """List of (value, qualifiers, rank) for a property."""
    res = []
    for c in ent.get("claims", {}).get(pid, []):
        ms = c.get("mainsnak", {})
        if ms.get("snaktype") != "value":
            continue
        res.append((ms["datavalue"]["value"], c.get("qualifiers", {}), c.get("rank")))
    return res


def best_claims(ent, pid):
    cl = claim_values(ent, pid)
    pref = [c for c in cl if c[2] == "preferred"]
    return pref or [c for c in cl if c[2] != "deprecated"]


def label(ent):
    return ent.get("labels", {}).get("en", {}).get("value")


def _t(title):
    from urllib.parse import quote
    return quote(title.replace(" ", "_"), safe="")


def wiki_summary(title, tries=3):
    """REST summary: {'title','extract','wikibase_item','content_urls',...} or None (None also when
    Wikipedia keeps rate-limiting us)."""
    try:
        return get_json(f"https://en.wikipedia.org/api/rest_v1/page/summary/{_t(title)}", sub="wpsum", sleep=0.3,
                        tries=tries)
    except RuntimeError:
        return None


def wiki_title_to_qid(titles):
    """Map en.wikipedia titles -> (title, QID) via WDQS sitelinks (no redirect resolution;
    titles that do not match fall back to the REST summary API, which follows redirects)."""
    out = {}
    titles = list(dict.fromkeys(t for t in titles if t))
    for i in range(0, len(titles), 80):
        chunk = titles[i:i + 80]
        vals = " ".join('"' + t.replace('\\', '').replace('"', '\\"') + '"@en' for t in chunk)
        rows = sparql(f"""SELECT ?item ?name WHERE {{ VALUES ?name {{ {vals} }}
          ?a schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?name . }}""")
        for r in rows:
            out[r["name"]] = (r["name"], qid(r["item"]))
    missing = [t for t in titles if t not in out]
    if missing:   # label match (items that have an en.wikipedia article), highest sitelinks wins
        vals = " ".join('"' + t.split(" (")[0].replace('"', '\\"') + '"@en' for t in missing)
        rows = sparql(f"""SELECT ?item ?name ?sl ?title WHERE {{ VALUES ?name {{ {vals} }}
          {{ ?item rdfs:label ?name }} UNION {{ ?item skos:altLabel ?name }}
          ?a schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title .
          ?item wikibase:sitelinks ?sl . }}""")
        best = {}
        for r in rows:
            n = r["name"]
            if n not in best or int(r["sl"]) > int(best[n]["sl"]):
                best[n] = r
        for t in missing:
            r = best.get(t.split(" (")[0])
            if r:
                out[t] = (r["title"], qid(r["item"]))
    for t in titles:
        if t not in out:
            js = wiki_summary(t, tries=2)
            out[t] = (js.get("title"), js.get("wikibase_item")) if js else (None, None)
    return out


TRIES_HTML = 12


def wiki_html(title):
    """Article HTML (/wiki/ page, REST Parsoid HTML as alternate) cached. Returns (html, None)."""
    d = CACHE / "wphtml"
    d.mkdir(parents=True, exist_ok=True)
    f = d / (_key(title, {}) + ".html")
    if f.exists():
        return f.read_text(), None
    urls = [f"https://en.wikipedia.org/wiki/{_t(title)}",          # rendered article (redirects followed)
            f"https://en.wikipedia.org/api/rest_v1/page/html/{_t(title)}"]
    for i in range(TRIES_HTML):
        r = S.get(urls[i % 2], timeout=120)
        if r.status_code == 200:
            f.write_text(r.text)
            time.sleep(1.0)
            return r.text, None
        if r.status_code == 404:
            raise RuntimeError(f"404 {title}")
        if i < TRIES_HTML - 1:
            time.sleep(min(30 * (i + 1), 180))
    raise RuntimeError(f"wiki_html failed {title}: {r.status_code}")


def write_json(path, obj):
    Path(path).write_text(json.dumps(obj, ensure_ascii=False, indent=1, default=str))


def time_year(v):
    """Wikidata time value dict -> int year."""
    t = v["time"]
    sign = -1 if t.startswith("-") else 1
    return sign * int(t[1:].split("-")[0])


def quantity(v, unit_scale=None):
    amt = float(v["amount"])
    unit = v.get("unit", "1").rsplit("/", 1)[-1]
    if unit_scale and unit in unit_scale:
        amt *= unit_scale[unit]
    return amt, unit
