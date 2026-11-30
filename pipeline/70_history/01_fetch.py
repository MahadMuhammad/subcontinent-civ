"""Download raw inputs for the history domain (cached, idempotent).

* Seshat Cliopatria (CC BY 4.0) from raw.githubusercontent.com (zip of cliopatria.geojson)
* aourednik/historical-basemaps (GPL-3.0) world_<year>.geojson files used for gap filling
* Wikidata: archaeological sites of the Indus Valley Civilisation (P2596 culture = Q42534)
"""
import json
import sys
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
import hist_config as C  # noqa: E402

RAW = H.RAW
CLIO = RAW / "cliopatria"
HBM = RAW / "historical_basemaps"
WD = RAW / "wikidata_history"


def fetch_cliopatria():
    z = H.fetch("https://raw.githubusercontent.com/Seshat-Global-History-Databank/cliopatria/main/cliopatria.geojson.zip",
                CLIO / "cliopatria.geojson.zip", min_bytes=10_000_000)
    H.fetch("https://raw.githubusercontent.com/Seshat-Global-History-Databank/cliopatria/main/README.md",
            CLIO / "README.md")
    H.fetch("https://raw.githubusercontent.com/Seshat-Global-History-Databank/cliopatria/main/LICENSE.md",
            CLIO / "LICENSE.md")
    gj = CLIO / "cliopatria.geojson"
    if not gj.exists():
        with zipfile.ZipFile(z) as zf:
            zf.extract("cliopatria.geojson", CLIO)
    return gj


def fetch_basemaps():
    base = "https://raw.githubusercontent.com/aourednik/historical-basemaps/master/"
    H.fetch(base + "index.json", HBM / "index.json")
    H.fetch(base + "LICENSE", HBM / "LICENSE")
    idx = {d["year"]: d["filename"] for d in json.loads((HBM / "index.json").read_text())["years"]}
    years = set(C.BASEMAP_FOR.values()) | set(C.KANDY_BASEMAP.values())
    for y in sorted(years):
        H.fetch(base + "geojson/" + idx[y], HBM / idx[y], min_bytes=1000)


IVC_QUERY = """
SELECT ?site ?siteLabel ?coord ?sitelinks WHERE {
  ?site wdt:P2596 wd:Q42534 ; wdt:P625 ?coord .
  OPTIONAL { ?site wikibase:sitelinks ?sitelinks }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}"""


def fetch_ivc_sites():
    import subprocess
    import urllib.parse
    dest = WD / "ivc_sites.json"
    if dest.exists() and dest.stat().st_size > 100:
        return dest
    WD.mkdir(parents=True, exist_ok=True)
    url = "https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(IVC_QUERY)
    subprocess.check_call(["curl", "-sS", "-f", "-m", "120", "-A", "SubcontinentCivDataPipeline/1.0 (research)",
                           "-H", "Accept: application/sparql-results+json", "-o", str(dest), url])
    (WD / "ivc_sites.rq").write_text(IVC_QUERY)
    return dest


if __name__ == "__main__":
    print(fetch_cliopatria())
    fetch_basemaps()
    print(fetch_ivc_sites())
