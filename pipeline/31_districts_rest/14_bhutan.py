"""Bhutan: 20 dzongkhags, Population & Housing Census of Bhutan 2017 (NSB) population via the
Wikipedia 'Districts of Bhutan' table (nsb.gov.bt not reachable from the pipeline network).
Geometry HDX COD-AB adm1.  Output: _work/BTN.gpkg"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import hexgrid as H  # noqa
import numpy as np, pandas as pd, geopandas as gpd
import wikitable as W

OUT = H.INTERIM / "districts" / "rest"; WORK = OUT / "_work"
WIKI_TO_HDX = {"Mongar": "Monggar", "Samdrup Jongkhar": "Samdrupjongkhar", "Trashiyangtse": "Yangtse",
               "Wangdue Phodrang": "Wangduephodrang"}


def main():
    wt = (OUT / "raw" / "wikipedia" / "Districts_of_Bhutan.wikitext").read_text()
    tab = next(t for t in W.tables(wt) if any("Gasa" in " ".join(r) for r in t))
    rows = []
    for r in tab:
        if len(r) >= 3 and r[0] and r[0] != "Bhutan" and r[1].isdigit():
            rows.append(dict(name=WIKI_TO_HDX.get(r[0], r[0]), wiki_name=r[0], pop_total=float(r[1]),
                             x_area_official_km2=W.num(r[2])))
    d = pd.DataFrame(rows)
    assert len(d) == 20 and d.pop_total.sum() == 727145, (len(d), d.pop_total.sum())
    zp = OUT / "raw" / "hdx" / "btn" / "btn_admin_boundaries.shp.zip"
    g = gpd.read_file(f"zip://{zp}!btn_admin1.shp")[["adm1_pcode", "adm1_name", "geometry"]]
    g["district_id"] = "BTN-" + g.adm1_pcode
    m = g.merge(d, left_on="adm1_name", right_on="name", how="outer", indicator=True)
    assert (m._merge == "both").all(), m[m._merge != "both"]
    m["name"] = m.wiki_name.replace({"Chhukha": "Chhukha"})
    m["admin1"] = m["name"] + " Dzongkhag"
    m["country"] = "BTN"; m["census_year"] = 2017; m["x_disputed"] = False
    m["x_pop_source"] = "PHCB 2017 (NSB), via Wikipedia 'Districts of Bhutan'"
    m = gpd.GeoDataFrame(m.drop(columns=["_merge", "adm1_pcode", "adm1_name", "wiki_name"]), geometry="geometry", crs=g.crs)
    m.to_file(WORK / "BTN.gpkg", driver="GPKG")
    print("BTN", len(m), "rows; pop", m.pop_total.sum())


if __name__ == "__main__":
    main()
