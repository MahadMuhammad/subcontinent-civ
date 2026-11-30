"""Small cached helpers for Wikipedia (parse API) and Wikidata (SPARQL)."""
from __future__ import annotations
import json, subprocess, time, urllib.parse, hashlib
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H

RAW_WP = H.RAW / "wikipedia_cities"
RAW_WD = H.RAW / "wikidata"
UA = "SubcontinentCiv-data-pipeline/0.1 (research; contact via project)"


def _curl(url, dest, data=None):
    dest = Path(dest)
    if dest.exists() and dest.stat().st_size > 0:
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    cmd = ["curl", "-sSL", "-f", "-m", "300", "-A", UA, "-o", str(dest) + ".part"]
    if data is not None:
        cmd += ["--data-urlencode", data, "-H", "Accept: application/sparql-results+json"]
    cmd.append(url)
    for i in range(8):
        if subprocess.call(cmd) == 0:
            part = Path(str(dest) + ".part")
            txt = part.read_text(errors="ignore")
            ok = True
            if data is None and str(dest).endswith(".json"):
                try:
                    j = json.loads(txt); ok = ("parse" in j) or ("query" in j) or ("entities" in j)
                except Exception:
                    ok = False
            if ok:
                part.rename(dest)
                return dest
        time.sleep(15 * (i + 1))
    raise RuntimeError(f"failed: {url}")


def wp_html(title: str) -> str:
    """Rendered HTML of an English Wikipedia page (cached, revision noted in sidecar)."""
    safe = title.replace("/", "_").replace(" ", "_")
    dest = RAW_WP / f"{safe}.json"
    url = ("https://en.wikipedia.org/w/api.php?action=parse&format=json&redirects=1&prop=text|revid&page="
           + urllib.parse.quote(title))
    _curl(url, dest)
    j = json.loads(dest.read_text())
    return j["parse"]["text"]["*"]


def wp_revid(title: str):
    safe = title.replace("/", "_").replace(" ", "_")
    j = json.loads((RAW_WP / f"{safe}.json").read_text())
    return j["parse"].get("revid")


def wp_titles_info(titles, tag="titles"):
    """coordinates + wikidata QID for article titles (follows redirects). Returns {input_title: {...}}"""
    out = {}
    titles = list(dict.fromkeys(t for t in titles if t))
    for i in range(0, len(titles), 50):
        chunk = titles[i:i + 50]
        h = hashlib.md5("|".join(chunk).encode()).hexdigest()[:16]
        dest = RAW_WP / "info" / f"{tag}_{h}.json"
        url = ("https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=coordinates|pageprops"
               "&ppprop=wikibase_item&colimit=max&titles=" + urllib.parse.quote("|".join(chunk)))
        _curl(url, dest)
        j = json.loads(dest.read_text())["query"]
        norm = {n["from"]: n["to"] for n in j.get("normalized", [])}
        redir = {n["from"]: n["to"] for n in j.get("redirects", [])}
        pages = {p["title"]: p for p in j.get("pages", {}).values()}
        for t in chunk:
            t2 = norm.get(t, t); t3 = redir.get(t2, t2)
            p = pages.get(t3)
            if not p or "missing" in p:
                continue
            co = (p.get("coordinates") or [{}])[0]
            out[t] = {"title": t3, "qid": p.get("pageprops", {}).get("wikibase_item"),
                      "lat": co.get("lat"), "lon": co.get("lon")}
    return out


def sparql(query: str, name: str):
    dest = RAW_WD / f"{name}.json"
    _curl("https://query.wikidata.org/sparql", dest, data="query=" + query)
    return json.loads(dest.read_text())["results"]["bindings"]
