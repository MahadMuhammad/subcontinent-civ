"""Small cached clients for the English Wikipedia action API and Wikidata SPARQL."""
import hashlib
import json
import os
import subprocess
import time
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "data" / "raw" / "wikipedia_history"
WDCACHE = ROOT / "data" / "raw" / "wikidata_history"
UA = "SubcontinentCivDataPipeline/1.0 (open-data research project)"


WP_TRIES = int(os.environ.get("HIST_WP_TRIES", "3"))


def _get(url, dest, tries=40):
    if dest.exists() and dest.stat().st_size > 20:
        try:
            return json.loads(dest.read_text())
        except json.JSONDecodeError:
            pass
    dest.parent.mkdir(parents=True, exist_ok=True)
    for i in range(tries):
        r = subprocess.run(["curl", "-sS", "-m", "120", "-A", UA, "-H", "Accept: application/json", url],
                           capture_output=True, text=True)
        if r.returncode == 0:
            try:
                d = json.loads(r.stdout)
                dest.write_text(r.stdout)
                time.sleep(1.0)
                return d
            except json.JSONDecodeError:
                print("  non-JSON reply:", r.stdout[:120].replace("\n", " "), flush=True)
        else:
            print("  curl error:", r.stderr[:200], flush=True)
        time.sleep(min(120, 15 * (i + 1)))
    raise RuntimeError(f"failed: {url[:200]}")


def wp_query(titles, extracts=True):
    """Return {requested_title: {title, extract, qid, disambiguation, missing}} (batched, cached)."""
    out = {}
    titles = list(dict.fromkeys(t for t in titles if t))
    step = 20 if extracts else 50
    for i in range(0, len(titles), step):
        chunk = titles[i:i + step]
        params = {"action": "query", "format": "json", "formatversion": "2", "redirects": "1",
                  "prop": "pageprops" + ("|extracts" if extracts else ""),
                  "ppprop": "wikibase_item|disambiguation", "titles": "|".join(chunk)}
        if extracts:
            params.update({"exintro": "1", "explaintext": "1", "exlimit": "20", "exsentences": "4"})
        url = "https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode(params)
        key = hashlib.sha1(url.encode()).hexdigest()[:16]
        try:
            d = _get(url, CACHE / f"q_{key}.json", tries=WP_TRIES)
        except RuntimeError:
            print(f"  Wikipedia API unavailable (rate-limited); Wikidata SPARQL fallback for {len(chunk)} titles",
                  flush=True)
            out.update(_wd_titles(chunk))
            continue
        q = d.get("query", {})
        norm = {x["from"]: x["to"] for x in q.get("normalized", [])}
        redir = {x["from"]: x["to"] for x in q.get("redirects", [])}
        pages = {p["title"]: p for p in q.get("pages", [])}
        for t in chunk:
            t2 = norm.get(t, t)
            t3 = redir.get(t2, t2)
            p = pages.get(t3, {})
            pp = p.get("pageprops", {})
            out[t] = {"title": p.get("title", t3), "extract": p.get("extract", ""),
                      "qid": pp.get("wikibase_item"), "disambiguation": "disambiguation" in pp,
                      "missing": bool(p.get("missing")) or not p}
    return out


def _wd_titles(titles):
    """Fallback: exact enwiki title -> QID + English description via Wikidata SPARQL (no redirects)."""
    vals = " ".join(json.dumps(t, ensure_ascii=False) + "@en" for t in titles)
    rows = sparql(f"""SELECT ?name ?item ?desc ?dis WHERE {{ VALUES ?name {{ {vals} }}
      ?a schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?name .
      OPTIONAL {{ ?item schema:description ?desc FILTER(lang(?desc) = "en") }}
      BIND(EXISTS {{ ?item wdt:P31 wd:Q4167410 }} AS ?dis) }}""", "enwiki_titles")
    got = {}
    for r in rows:
        got[r["name"]["value"]] = {"title": r["name"]["value"], "extract": "",
                                   "description": r.get("desc", {}).get("value", ""),
                                   "qid": r["item"]["value"].rsplit("/", 1)[1],
                                   "disambiguation": r.get("dis", {}).get("value") == "true", "missing": False}
    return {t: got.get(t, {"title": t, "extract": "", "qid": None, "disambiguation": False, "missing": True})
            for t in titles}


def sparql(query, name):
    url = "https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(query)
    key = hashlib.sha1(query.encode()).hexdigest()[:12]
    (WDCACHE / f"{name}_{key}.rq").parent.mkdir(parents=True, exist_ok=True)
    (WDCACHE / f"{name}_{key}.rq").write_text(query)
    d = _get(url, WDCACHE / f"{name}_{key}.json")
    return d["results"]["bindings"]
