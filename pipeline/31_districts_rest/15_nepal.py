"""Nepal: 77 districts, National Population and Housing Census 2021 (NSO/CBS Nepal).
censusnepal.cbs.gov.np resets TLS connections from the pipeline network, so the census figures are
taken from Wikipedia mirrors: 2021 population from 'List of districts of Nepal' (cites CBS), and
literacy / sex ratio / municipal (urban) population / religion / main language from the
standardised Demographics section of each district article (cites Census 2021 tables).
Geometry: HDX COD-AB adm2.  Output: _work/NPL.gpkg"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import hexgrid as H  # noqa
import numpy as np, pandas as pd, geopandas as gpd
import npl_wiki_parse as N
from npl_names import title

OUT = H.INTERIM / "districts" / "rest"; WIKI = OUT / "raw" / "wikipedia"; WORK = OUT / "_work"
LIST_NAME = {"Chitawan": "Chitwan District", "Dhanusa": "Dhanusha District", "Kapilbastu": "Kapilvastu District",
             "Terhathum": "Tehrathum District", "Tanahu": "Tanahun District", "Nawalparasi East": "Nawalpur District",
             "Nawalparasi West": "Nawalparasi (West of Bardaghat Susta) District",
             "Rukum East": "Eastern Rukum District", "Rukum West": "Western Rukum District"}
NAME_EN = {"Chitawan": "Chitwan", "Dhanusa": "Dhanusha", "Kapilbastu": "Kapilvastu", "Terhathum": "Tehrathum",
           "Tanahu": "Tanahun", "Nawalparasi East": "Nawalpur (Nawalparasi East)",
           "Nawalparasi West": "Parasi (Nawalparasi West)", "Rukum East": "Rukum East", "Rukum West": "Rukum West"}


def main():
    zp = OUT / "raw" / "hdx" / "npl" / "npl_admin_boundaries.shp.zip"
    g = gpd.read_file(f"zip://{zp}!npl_admin2.shp")[["adm2_pcode", "adm2_name", "adm1_name", "geometry"]]
    L = N.list_page_populations((WIKI / "List_of_districts_of_Nepal.wikitext").read_text())
    rows = []
    for _, r in g.iterrows():
        n = r.adm2_name
        t = title(n).replace(" ", "_")
        f = WIKI / f"{t}.wikitext"
        p = N.parse(f.read_text()) if f.exists() else {"religion": {}}
        pop = L[LIST_NAME.get(n, f"{n} District")]
        if n == "Rolpa" and p.get("pop_total") == 234793:
            # 'List of districts of Nepal' shows 224,506 (typo); the district article's census figure
            # 234,793 makes the 77-district sum equal the official 29,164,578 exactly.
            pop = 234793.0
        rel = p.get("religion", {})
        s = sum(rel.values()) or np.nan
        sh = lambda k: rel.get(k, 0.0) / s if rel else np.nan
        rows.append(dict(district_id="NPL-" + r.adm2_pcode, name=NAME_EN.get(n, n), admin1=r.adm1_name + " Province",
                         pop_total=pop, x_pop_wiki_article=p.get("pop_total"),
                         pop_male=p.get("pop_male"), pop_female=p.get("pop_female"),
                         pop_urban=p.get("pop_urban"), literacy_rate=p.get("literacy_rate"), sex_ratio=p.get("sex_ratio"),
                         households=p.get("households_infobox"),
                         rel_hindu=sh("hindu"), rel_buddhist=sh("buddhist"), rel_muslim=sh("muslim"),
                         rel_christian=sh("christian"),
                         rel_sikh=sh("sikh") if "sikh" in rel else np.nan, rel_jain=sh("jain") if "jain" in rel else np.nan,
                         rel_other=(sh("kirat") + sh("prakriti") + sh("bon") + sh("other") + (0 if "sikh" in rel else 0)
                                    + (0 if "jain" in rel else 0)) if rel else np.nan,
                         x_rel_kirat=sh("kirat"), x_rel_prakriti=sh("prakriti"), x_rel_bon=sh("bon"),
                         lang_main=p.get("lang_main"), x_lang_main_share=(p.get("lang_main_pct") or np.nan) / 100,
                         x_wiki_article=t if f.exists() else None, geometry=r.geometry))
    d = gpd.GeoDataFrame(rows, geometry="geometry", crs=g.crs)
    for c in ["pop_urban", "literacy_rate", "sex_ratio", "households", "x_pop_wiki_article", "pop_male", "pop_female"]:
        d[c] = pd.to_numeric(d[c], errors="coerce")
    # pop_urban: Wikipedia articles give municipal population (Nepal's 2021 urban definition)
    bad = d.pop_urban > d.pop_total * 1.001
    d.loc[bad, "pop_urban"] = np.nan
    d["country"] = "NPL"; d["census_year"] = 2021; d["rel_year"] = 2021; d["x_disputed"] = False
    d.to_file(WORK / "NPL.gpkg", driver="GPKG")
    print("NPL", len(d), "rows; pop", d.pop_total.sum(), "| coverage:",
          {c: int(d[c].notna().sum()) for c in ["pop_urban", "literacy_rate", "sex_ratio", "rel_hindu", "lang_main", "households"]})


if __name__ == "__main__":
    main()
