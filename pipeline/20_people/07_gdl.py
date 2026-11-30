"""Global Data Lab Subnational Human Development Database (SHDI v8.x) -> regions + hexes.

The bulk CSV download on globaldatalab.org requires a login, but the public per-country
"table" pages (https://globaldatalab.org/shdi/table/<indicator>/<ISO3>/) carry the same
numbers; we parse those (cached HTML in data/raw/gdl/tables/).  Region polygons come from
the GDL Shapefiles V6.7 'small' GeoJSON used by GDL's own web map (gzip JSON asset).

Hex allocation: each hex gets the GDL region with the largest areal overlap (more robust on
coasts than centre-in-polygon; identical for interior hexes).
"""
from __future__ import annotations

import gzip
import html
import json
import re
import time

import numpy as np
import pandas as pd

from _common import H, RAW, OUT, grid, save_part

GDL = RAW / "gdl"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"
SHAPES_URL = "https://globaldatalab.org/asset/677/GDL%20Shapefiles%20V6.7%20small.json"
NPL_ADM1_URL = ("https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/"
                "NPL/ADM1/geoBoundaries-NPL-ADM1_simplified.geojson")
NPL_PROVINCES = {"Province 1": "NPLr101", "Koshi": "NPLr101", "Province 2": "NPLr102", "Madhesh": "NPLr102",
                 "Bagmati": "NPLr103", "Gandaki": "NPLr104", "Lumbini": "NPLr105", "Karnali": "NPLr106",
                 "Sudurpaschim": "NPLr107", "Sudurpashchim": "NPLr107"}
COUNTRIES = ["IND", "PAK", "BGD", "NPL", "BTN", "LKA", "MDV", "AFG", "MMR", "CHN", "IRN", "TJK"]
INDICATORS = {  # GDL code -> (output column, label, unit)
    "shdi": ("shdi", "Subnational HDI", "index 0-1"),
    "healthindex": ("health_index", "Health index", "index 0-1"),
    "edindex": ("edu_index", "Education index", "index 0-1"),
    "incindex": ("income_index", "Income index", "index 0-1"),
    "lifexp": ("life_exp", "Life expectancy at birth", "years"),
    "msch": ("mean_school_years", "Mean years of schooling (25+)", "years"),
    "esch": ("expected_school_years", "Expected years of schooling", "years"),
    "lgnic": ("lgnic", "log GNI per capita (2017 PPP $)", "ln($)"),
    "pop": ("gdl_pop_k", "Population (GDL)", "thousands"),
}


def fetch_table(ind, iso):
    import subprocess
    dest = GDL / "tables" / f"{ind}_{iso}.html"
    if dest.exists() and dest.stat().st_size > 5000:
        return dest.read_text()
    dest.parent.mkdir(parents=True, exist_ok=True)
    url = f"https://globaldatalab.org/shdi/table/{ind}/{iso}/"
    for i in range(4):
        rc = subprocess.call(["curl", "-sSL", "-f", "-m", "120", "-A", UA, "-o", str(dest), url])
        if rc == 0 and dest.exists() and dest.stat().st_size > 5000:
            time.sleep(0.5)
            return dest.read_text()
        time.sleep(3 * (i + 1))
    raise RuntimeError(url)


def parse_table(s):
    years = [int(y) for y in re.findall(r'<th class="year" title="(\d{4})">', s)]
    rows = []
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", s, flags=re.S):
        m = re.search(r'<td class="region"><span title="([^":]+): ([^"]*)">', tr)
        if not m:
            continue
        vals = re.findall(r"<td[^>]*>([^<]*)</td>", tr)[1:]  # skip the region cell
        vals = [float(v) if re.fullmatch(r"-?[\d.]+", v.strip()) else np.nan for v in vals]
        vals = (vals + [np.nan] * len(years))[: len(years)]
        rows.append([m.group(1), html.unescape(m.group(2)).strip()] + vals)
    return pd.DataFrame(rows, columns=["gdlcode", "region"] + years)


def main():
    p = H.fetch(SHAPES_URL, GDL / "GDL_Shapefiles_V6.7_small.json", min_bytes=100_000)
    raw = p.read_bytes()
    gj = json.loads(gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw)
    import geopandas as gpd
    shp = gpd.GeoDataFrame.from_features(gj["features"], crs="EPSG:4326")
    shp = shp[shp.iso_code.isin(COUNTRIES)].copy()
    # Nepal: the GDL 'small' shapes still carry the 5 old development regions while the SHDI
    # table uses the 7 post-2015 provinces under the same codes -> use geoBoundaries ADM1.
    pn = H.fetch(NPL_ADM1_URL, RAW / "geoboundaries" / "geoBoundaries-NPL-ADM1_simplified.geojson", min_bytes=10_000)
    npl = gpd.read_file(pn)[["shapeName", "geometry"]]
    npl["gdlcode"] = npl.shapeName.map(NPL_PROVINCES)
    assert npl.gdlcode.notna().all(), npl.shapeName.tolist()
    npl["iso_code"] = "NPL"; npl["region"] = npl.shapeName
    shp = pd.concat([shp[shp.iso_code != "NPL"], npl[shp.columns.intersection(npl.columns)]], ignore_index=True)
    shp = gpd.GeoDataFrame(shp, geometry="geometry", crs="EPSG:4326")

    long = []
    for iso in COUNTRIES:
        for ind in INDICATORS:
            t = parse_table(fetch_table(ind, iso), )
            t = t.melt(id_vars=["gdlcode", "region"], var_name="year", value_name="value")
            t["indicator"] = ind; t["iso3"] = iso
            long.append(t)
    long = pd.concat(long, ignore_index=True).dropna(subset=["value"])
    long.to_csv(OUT / "cache" / "gdl_shdi_long.csv", index=False)
    # latest year with SHDI per region (others taken from the same year when available)
    latest = {}
    recs = []
    for (code, region, iso), d in long.groupby(["gdlcode", "region", "iso3"]):
        rec = {"gdlcode": code, "gdl_region": region, "iso3": iso,
               "level": "national" if code.endswith("t") else "subnational"}
        sh = d[d.indicator == "shdi"]
        yr = int(sh.year.max()) if len(sh) else int(d.year.max())
        rec["year"] = yr
        for ind, (col, *_rest) in INDICATORS.items():
            di = d[d.indicator == ind]
            v = di[di.year == yr].value
            rec[col] = float(v.iloc[0]) if len(v) else (float(di.sort_values("year").value.iloc[-1]) if len(di) else np.nan)
        # SHDI 2010 for a trend column
        v10 = sh[sh.year == 2010].value
        rec["shdi_2010"] = float(v10.iloc[0]) if len(v10) else np.nan
        recs.append(rec)
    reg = pd.DataFrame(recs)
    reg["gnic_pc"] = np.exp(reg.lgnic)          # 2017 PPP $
    reg["gdl_pop"] = reg.gdl_pop_k * 1000
    reg = reg.drop(columns=["gdl_pop_k"])
    nat = reg[reg.level == "national"].set_index("iso3")
    reg["shdi_rel_national"] = reg.shdi - reg.iso3.map(nat.shdi)
    reg = reg.merge(pd.DataFrame(shp.drop(columns="geometry"))[["gdlcode"]].assign(has_polygon=True), on="gdlcode", how="left")
    reg["has_polygon"] = reg.has_polygon.fillna(False)
    reg.to_parquet(OUT / "gdl_regions.parquet", index=False)
    print(reg[reg.iso3.isin(H.SCOPE_ISO3)].groupby(["iso3", "level"]).size())
    print(reg[reg.level == "national"][["iso3", "year", "shdi", "life_exp", "mean_school_years", "gnic_pc"]])

    # ---- hexes: region with max overlap -------------------------------------------
    w = H.polygons_to_hex_weights(shp[["gdlcode", "geometry"]], "gdlcode")
    g = grid()
    w["reg_iso3"] = w.gdlcode.map(shp.set_index("gdlcode").iso_code)
    w["admin"] = w.hex_id.map(g.set_index("hex_id").admin)
    # prefer regions of the hex's de-facto admin country (disputed areas follow `admin`)
    w["same"] = (w.reg_iso3 == w.admin).astype(int)
    w = w.sort_values(["same", "frac_of_hex"], ascending=False).drop_duplicates("hex_id")
    w = w[(w.same == 1) | w.admin.isna() | ~w.admin.isin(COUNTRIES)]
    # hexes with no polygon of their admin country (tiny atolls lost in simplification,
    # border slivers): nearest GDL polygon of the same country, else the national row
    gg = g[g.admin.isin(COUNTRIES) & ~g.hex_id.isin(w.hex_id)]
    shp_al = shp.to_crs(H.CRS_PROJ4)
    fill = []
    from shapely.geometry import Point
    for iso, d in gg.groupby("admin"):
        cand = shp_al[shp_al.iso_code == iso]
        for hid, x, y in zip(d.hex_id, d.x, d.y):
            if len(cand):
                dist = cand.geometry.distance(Point(x, y))
                code = cand.gdlcode.values[int(np.argmin(dist.values))]
            else:
                code = f"{iso}t"
            fill.append((hid, code, 0.0))
    print(f"{len(fill)} hexes assigned to nearest same-country GDL polygon")
    w = pd.concat([w[["hex_id", "gdlcode", "frac_of_hex"]],
                   pd.DataFrame(fill, columns=["hex_id", "gdlcode", "frac_of_hex"])], ignore_index=True)
    # Maldives: GDL publishes no polygons -> approximate DHS regions by latitude bands
    # (North >= 5.5N, North Central 3.6-5.5N, South Central 1.7-3.6N, South < 1.7N; Male city hex)
    mdv = g[g.admin == "MDV"].set_index("hex_id")
    if len(mdv):
        lat = mdv.lat
        band = np.select([lat >= 5.5, lat >= 3.6, lat >= 1.7], ["MDVr102", "MDVr103", "MDVr105"], "MDVr106")
        band = pd.Series(band, index=mdv.index)
        male = H.lonlat_to_hex([73.509], [4.175])[0]
        if male in band.index:
            band[male] = "MDVr101"
        w = w.set_index("hex_id")
        w.loc[band.index, "gdlcode"] = band.values
        w = w.reset_index()
    # regions without SHDI data (e.g. polygon-only) -> national values
    known = set(reg.gdlcode)
    w["gdlcode"] = np.where(w.gdlcode.isin(known), w.gdlcode, w.gdlcode.str[:3] + "t")
    cols = ["gdlcode", "gdl_region", "iso3", "year", "shdi", "health_index", "edu_index", "income_index",
            "life_exp", "mean_school_years", "expected_school_years", "gnic_pc", "shdi_rel_national"]
    h = w.merge(reg[cols], on="gdlcode", how="left")
    h = h.rename(columns={"gdlcode": "gdl_code", "iso3": "gdl_iso3", "year": "gdl_year", "frac_of_hex": "gdl_overlap"})
    meta = {
        "gdl_code": {"label": "GDL region code", "unit": "code", "desc": "Global Data Lab region (state/province/division) with the largest overlap with the hex (restricted to the hex's de-facto admin country; Nepal = 7 provinces via geoBoundaries; Maldives by latitude bands).", "sources": ["gdl_shdi", "gdl_shapes", "geoboundaries_npl"]},
        "gdl_region": {"label": "GDL region", "unit": "name", "desc": "Name of the GDL region.", "sources": ["gdl_shdi"]},
        "gdl_iso3": {"label": "GDL country", "unit": "ISO3", "desc": "Country of the GDL region.", "sources": ["gdl_shdi"]},
        "gdl_year": {"label": "GDL data year", "unit": "year", "desc": "Latest year with SHDI for the region (values below refer to it).", "sources": ["gdl_shdi"]},
        "gdl_overlap": {"label": "GDL overlap", "unit": "0-1", "desc": "Fraction of hex area inside the assigned GDL region polygon (0 = filled from nearest hex).", "sources": ["gdl_shapes"]},
        "shdi": {"label": "Subnational HDI", "unit": "index 0-1", "desc": "GDL Subnational Human Development Index of the region.", "sources": ["gdl_shdi"]},
        "health_index": {"label": "Health index", "unit": "index 0-1", "desc": "GDL SHDI health dimension index.", "sources": ["gdl_shdi"]},
        "edu_index": {"label": "Education index", "unit": "index 0-1", "desc": "GDL SHDI education dimension index.", "sources": ["gdl_shdi"]},
        "income_index": {"label": "Income index", "unit": "index 0-1", "desc": "GDL SHDI standard-of-living index.", "sources": ["gdl_shdi"]},
        "life_exp": {"label": "Life expectancy", "unit": "years", "desc": "Life expectancy at birth (GDL).", "sources": ["gdl_shdi"]},
        "mean_school_years": {"label": "Mean years of schooling", "unit": "years", "desc": "Mean years of schooling of adults 25+ (GDL).", "sources": ["gdl_shdi"]},
        "expected_school_years": {"label": "Expected years of schooling", "unit": "years", "desc": "Expected years of schooling for children (GDL).", "sources": ["gdl_shdi"]},
        "gnic_pc": {"label": "GNI per capita (GDL)", "unit": "2017 PPP $", "desc": "exp(lgnic): subnational GNI per capita in 2017 PPP US$ (GDL).", "sources": ["gdl_shdi"]},
        "shdi_rel_national": {"label": "SHDI vs national", "unit": "index points", "desc": "Region SHDI minus national HDI (GDL).", "sources": ["gdl_shdi"]},
    }
    save_part(h, "gdl", meta)


if __name__ == "__main__":
    main()
