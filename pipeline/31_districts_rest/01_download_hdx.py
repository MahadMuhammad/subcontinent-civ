"""Download HDX COD-AB boundaries and COD-PS population tables for PAK/BGD/NPL/LKA/BTN/MDV.
Resolves current resource URLs via the HDX CKAN API (cached into data/raw/districts_rest_hdx/)."""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H

RAW = H.INTERIM / "districts" / "rest" / "raw" / "hdx"
RAW.mkdir(parents=True, exist_ok=True)
API = "https://data.humdata.org/api/3/action/package_show?id="
FAILED = []

def pkg(pid):
    dest = RAW / f"{pid}.json"
    H.fetch(API + pid, dest)
    return json.loads(dest.read_text())["result"]

for iso in ["pak", "bgd", "npl", "lka", "btn", "mdv"]:
    for pid, want in [(f"cod-ab-{iso}", lambda r: r["name"].endswith(".shp.zip") or r["name"].endswith(".xlsx")),
                      (f"cod-ps-{iso}", lambda r: r["format"] in ("CSV", "XLSX", "XLS"))]:
        p = pkg(pid)
        for r in p["resources"]:
            if want(r):
                dest = RAW / iso / r["url"].rsplit("/", 1)[-1]
                try:
                    H.fetch(r["url"], dest)
                    print("ok", dest.relative_to(RAW), dest.stat().st_size)
                except Exception as e:
                    print("FAIL", r["url"], e)
                    FAILED.append(r["url"])

# extra census datasets on HDX
EXTRA = {
    "bgd/bgd_bbs_census2022_admin02.xlsx": "https://data.humdata.org/dataset/a6fedebe-72fe-4fc2-8657-1580acfa32c6/resource/72eaaa6c-6a30-4efd-bad9-02133b316ea8/download/bangladesh_bbs_population-and-housing-census-dataset_2022_admin-02.xlsx",
    "bgd/bgd_bbs_census2022_indicator_def.xlsx": "https://data.humdata.org/dataset/a6fedebe-72fe-4fc2-8657-1580acfa32c6/resource/039caab2-cde2-4093-a199-c712114789d6/download/indicator-definition_bangladesh_bbs_population-and-housing-census-dataset_admin-02.xlsx",
    "lka/lka_pop_censusproj2022_wfpocha.xlsx": "https://data.humdata.org/dataset/788f4aa4-2209-4cf8-aaa5-9970f5703f57/resource/035e7759-538f-4ed0-bed5-96aee6311f41/download/lka_pop_censusproj2022_wfpocha.xlsx",
}
for rel, url in EXTRA.items():
    H.fetch(url, RAW / rel)
    print("ok", rel)

if FAILED:   # every table above is used downstream: stop the run instead of failing later with a missing file
    sys.exit(f"{len(FAILED)} download(s) failed: " + ", ".join(FAILED))
