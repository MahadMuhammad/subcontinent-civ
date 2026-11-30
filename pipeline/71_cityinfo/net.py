"""Polite cached HTTP helpers for the cityinfo domain (Wikipedia + Wikidata).

* every raw response is cached under data/raw/cityinfo/<bucket>/<key>.json
* <= ~4 requests/s globally, exponential back-off on 429/5xx (shared IP with other agents)
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
import time
import urllib.parse
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa: E402

RAW = H.RAW / "cityinfo"
UA = "SubcontinentCiv-data-pipeline/0.2 (research/education; cityinfo encyclopedia)"
CA = "/root/.ccr/ca-bundle.crt"
_S = requests.Session()
_S.headers.update({"User-Agent": UA, "Accept-Encoding": "gzip"})
_S.verify = CA
_last = [0.0]
MIN_GAP = 0.25  # seconds between requests (<= 4 req/s)


def _safe(key: str) -> str:
    k = re.sub(r"[^A-Za-z0-9_.,()'-]+", "_", key)
    if len(k) > 120:
        k = k[:100] + "_" + hashlib.md5(key.encode()).hexdigest()[:12]
    return k


def get_json(bucket: str, key: str, url: str, params=None, data=None, accept=None,
             ok_404=False, tries=8):
    dest = RAW / bucket / (_safe(key) + ".json")
    if dest.exists() and dest.stat().st_size > 0:
        return json.loads(dest.read_text())
    dest.parent.mkdir(parents=True, exist_ok=True)
    headers = {"Accept": accept} if accept else {}
    for i in range(tries):
        gap = time.time() - _last[0]
        if gap < MIN_GAP:
            time.sleep(MIN_GAP - gap)
        _last[0] = time.time()
        try:
            if data is not None:
                r = _S.post(url, data=data, headers=headers, timeout=300)
            else:
                r = _S.get(url, params=params, headers=headers, timeout=120)
        except requests.RequestException as e:
            print("net error", url[:80], e, file=sys.stderr)
            time.sleep(5 * (i + 1))
            continue
        if r.status_code == 404 and ok_404:
            out = {"_status": 404}
            dest.write_text(json.dumps(out))
            return out
        if r.status_code in (429, 500, 502, 503, 504):
            ra = r.headers.get("Retry-After")
            wait = max(int(ra), 15) if ra and ra.isdigit() else 10 * 2 ** min(i, 4)
            print(f"  {r.status_code} backoff {wait}s {url[:80]}", file=sys.stderr)
            time.sleep(wait)
            continue
        if r.status_code != 200:
            print("  HTTP", r.status_code, url[:100], r.text[:200], file=sys.stderr)
            time.sleep(5 * (i + 1))
            continue
        try:
            j = r.json()
        except ValueError:
            time.sleep(5 * (i + 1))
            continue
        dest.write_text(json.dumps(j, ensure_ascii=False))
        return j
    raise RuntimeError(f"failed {url} {params}")


WP_API = "https://en.wikipedia.org/w/api.php"
WD_API = "https://www.wikidata.org/w/api.php"
SPARQL = "https://query.wikidata.org/sparql"


def wp_summary(title):
    t = urllib.parse.quote(title.replace(" ", "_"), safe="")
    return get_json("wp_summary", title, f"https://en.wikipedia.org/api/rest_v1/page/summary/{t}?redirect=true",
                    ok_404=True)


def wp_extract(title):
    """Full plain-text article with == Section == markers (action=query&prop=extracts)."""
    return get_json("wp_extract", title, WP_API, params={
        "action": "query", "format": "json", "formatversion": 2, "redirects": 1, "prop": "extracts|info",
        "inprop": "url", "explaintext": 1, "exsectionformat": "wiki", "titles": title})


def wp_wikitext(title):
    return get_json("wp_wikitext", title, WP_API, params={
        "action": "query", "format": "json", "formatversion": 2, "redirects": 1, "prop": "revisions",
        "rvprop": "content|ids|timestamp", "rvslots": "main", "titles": title})


def wp_wikitext_batch(titles, tag):
    """Wikitext of up to 50 pages in one request (formatversion=2, follows redirects)."""
    h = hashlib.md5("|".join(titles).encode()).hexdigest()[:16]
    return get_json("wp_wikitext_b", f"{tag}_{h}", WP_API, params={
        "action": "query", "format": "json", "formatversion": 2, "redirects": 1, "prop": "revisions|info",
        "inprop": "url", "rvprop": "content|ids|timestamp", "rvslots": "main", "titles": "|".join(titles)})


def wp_intro_batch(titles, tag):
    """Plain-text lead sections of up to 20 pages (exintro allows multi-page)."""
    h = hashlib.md5("|".join(titles).encode()).hexdigest()[:16]
    return get_json("wp_intro_b", f"{tag}_{h}", WP_API, params={
        "action": "query", "format": "json", "formatversion": 2, "redirects": 1, "prop": "extracts|description",
        "exintro": 1, "explaintext": 1, "exlimit": 20, "titles": "|".join(titles)})


def wd_entities(ids, props="labels|descriptions|claims|sitelinks", tag="ent"):
    """wbgetentities in chunks of 50 -> {qid: entity}."""
    out = {}
    ids = sorted(set(i for i in ids if i))
    for k in range(0, len(ids), 50):
        chunk = ids[k:k + 50]
        h = hashlib.md5(("|".join(chunk) + props).encode()).hexdigest()[:16]
        j = get_json("wd_entities", f"{tag}_{h}", WD_API, params={
            "action": "wbgetentities", "format": "json", "ids": "|".join(chunk), "props": props,
            "languages": "en", "sitefilter": "enwiki"})
        out.update(j.get("entities", {}))
    return out


def sparql(q, key):
    j = get_json("sparql", key, SPARQL, data={"query": q, "format": "json"},
                 accept="application/sparql-results+json")
    rows = []
    for b in j["results"]["bindings"]:
        rows.append({k: v["value"] for k, v in b.items()})
    return rows
