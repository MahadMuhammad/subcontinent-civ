"""Gridded GDP per hex.

Spatial pattern: Kummu et al. (2025, v4 2026) downscaled admin-2 GDP per capita (PPP,
2021 international $) for 2024, multiplied pixel-by-pixel with WorldPop 2025 population
(1 km).  National totals are then rescaled to World Bank WDI 2025:
  gdp_ppp_2025  -> NY.GDP.MKTP.PP.CD (GDP, PPP, current international $)
  gdp_usd_2025  -> NY.GDP.MKTP.CD    (GDP, current US$, nominal)
Raw (pre-rescale) national sums are compared with WB NY.GDP.MKTP.PP.KD 2024 (constant
2021 intl $, same units as Kummu) -> ratio reported in NOTES.md.
Neighbour-context countries (only partly inside the grid) are not rescaled spatially; they
get the national factor WB_PP.CD_2025 / WB_PP.KD_2024 (price + growth) only.
"""
from __future__ import annotations

import json

import numpy as np
import pandas as pd

from _common import H, RAW, OUT, grid, save_part, worldbank

KUMMU = RAW / "kummu_gdppc_v4"
ZREC = "https://zenodo.org/api/records/18429133/files/{f}/content"
SCOPE = H.SCOPE_ISO3
BAND_YEAR = 2024


def fetch_inputs():
    for f in ["rast_adm2_gdp_perCapita_1990_2024.tif", "tabulated_adm0_gdp_perCapita.csv",
              "tabulated_adm1_gdp_perCapita.csv", "adm1_metaData.csv"]:
        H.fetch(ZREC.format(f=f), KUMMU / f, min_bytes=1000)


def gdppc_lookup():
    import rasterio
    from rasterio.windows import from_bounds, Window
    with rasterio.open(KUMMU / "rast_adm2_gdp_perCapita_1990_2024.tif") as s:
        band = list(s.descriptions).index(f"gdp_pc_{BAND_YEAR}") + 1
        w = from_bounds(*H.BBOX, transform=s.transform).round_offsets().round_lengths()
        a = s.read(band, window=w)
        T = s.window_transform(w)
    return a, T


def main():
    fetch_inputs()
    g = grid()
    px = pd.read_parquet(OUT / "cache" / "wp_pixels.parquet")
    a, T = gdppc_lookup()
    col = np.floor((px.lon.values - T.c) / T.a).astype(int)
    row = np.floor((px.lat.values - T.f) / T.e).astype(int)
    ok = (row >= 0) & (row < a.shape[0]) & (col >= 0) & (col < a.shape[1])
    v = np.full(len(px), np.nan)
    v[ok] = a[row[ok], col[ok]]
    # gaps (coastal pixels, small islands): national value from Kummu admin-0 table
    adm0 = pd.read_csv(KUMMU / "tabulated_adm0_gdp_perCapita.csv").set_index("iso3")[str(BAND_YEAR)]
    miss = ~np.isfinite(v)
    v[miss] = px.iso3[miss].map(adm0).values
    print(f"pixels without adm2 GDPpc filled with national value: {miss.sum():,} ({px['pop'][miss].sum():,.0f} people)")
    px["gdppc_raw"] = v
    px["gdp_raw"] = px["pop"].values * v      # 2021 intl $, 2024 per-capita x 2025 pop

    def latest(ind, upto):   # latest non-null value per country with year <= upto
        d = worldbank(ind).dropna().query("year <= @upto").sort_values("year")
        return d.groupby("iso3").value.last()
    wb_kd = latest("NY.GDP.MKTP.PP.KD", 2024)
    wb_pp = latest("NY.GDP.MKTP.PP.CD", 2025)   # AFG: 2025 missing -> 2024
    wb_cd = latest("NY.GDP.MKTP.CD", 2025)
    wb_pop = latest("SP.POP.TOTL", 2025)
    raw_nat = px.groupby("iso3").gdp_raw.sum()
    pop_nat = px.groupby("iso3")["pop"].sum()
    rows = []
    f_ppp = {}; f_usd = {}
    for c in raw_nat.index:
        if c in SCOPE:
            f_ppp[c] = wb_pp[c] / raw_nat[c]
            f_usd[c] = wb_cd[c] / raw_nat[c]
        else:  # neighbour context: only part of the country in the grid
            pp = wb_pp.get(c, np.nan); kd = wb_kd.get(c, np.nan); cd = wb_cd.get(c, np.nan)
            f_ppp[c] = pp / kd if np.isfinite(pp) and np.isfinite(kd) else 1.0
            f_usd[c] = cd / kd if np.isfinite(cd) and np.isfinite(kd) else np.nan
        rows.append(dict(iso3=c, pop_wp_2025=pop_nat[c], pop_wb_2025=wb_pop.get(c),
                         kummu_gdp_raw_2021ppp=raw_nat[c], wb_gdp_ppp_kd_2024=wb_kd.get(c),
                         ratio_raw_to_wb_kd2024=raw_nat[c] / wb_kd.get(c, np.nan),
                         wb_gdp_ppp_cd_2025=wb_pp.get(c), wb_gdp_usd_2025=wb_cd.get(c),
                         factor_ppp=f_ppp[c], factor_usd=f_usd[c]))
    chk = pd.DataFrame(rows)
    chk.to_csv(OUT / "cache" / "gdp_national_check.csv", index=False)
    with pd.option_context("display.width", 250, "display.float_format", "{:,.3f}".format):
        print(chk)

    px["gdp_ppp"] = px.gdp_raw * px.iso3.map(f_ppp)
    px["gdp_usd"] = px.gdp_raw * px.iso3.map(f_usd)
    n = len(g)
    out = pd.DataFrame({"hex_id": g.hex_id.values})
    popsum = np.bincount(px.grow, weights=px["pop"], minlength=n)
    out["gdp_ppp_2025"] = np.bincount(px.grow, weights=px.gdp_ppp, minlength=n)
    out["gdp_usd_2025"] = np.bincount(px.grow, weights=px.gdp_usd.fillna(0), minlength=n)
    # own-country-only GDP (QA I9): pixels re-assigned to the nearest hex of their own country (see 01_population)
    ga = px.grow_admin.values; ok = ga >= 0
    out["gdp_ppp_admin_2025"] = np.bincount(ga[ok], weights=px.gdp_ppp.values[ok], minlength=n)
    out["gdp_usd_admin_2025"] = np.bincount(ga[ok], weights=px.gdp_usd.fillna(0).values[ok], minlength=n)
    popadm = np.bincount(ga[ok], weights=px["pop"].values[ok], minlength=n)
    out["gdp_pc_ppp_admin_2025"] = np.where(popadm >= 1, out.gdp_ppp_admin_2025 / np.maximum(popadm, 1), np.nan)
    out["gdp_pc_ppp_2025"] = np.where(popsum >= 1, out.gdp_ppp_2025 / np.maximum(popsum, 1), np.nan)
    out["gdp_pc_usd_2025"] = np.where(popsum >= 1, out.gdp_usd_2025 / np.maximum(popsum, 1), np.nan)
    out["gdppc_kummu_2024"] = np.where(popsum >= 1, np.bincount(px.grow, weights=px.gdp_raw, minlength=n) / np.maximum(popsum, 1), np.nan)
    out = out[(popsum > 0) | (popadm > 0)]
    meta = {
        "gdp_ppp_2025": {"label": "GDP (PPP) 2025", "unit": "current international $", "year": 2025,
                         "desc": "Kummu et al. admin-2 GDP per capita (PPP, 2024) × WorldPop 2025 pixels, summed per hex, then rescaled so each country's total equals World Bank GDP PPP 2025 (NY.GDP.MKTP.PP.CD). Neighbour-context countries only price/growth adjusted.",
                         "sources": ["kummu_gdppc_v4", "worldpop_r2025a", "wb_wdi"]},
        "gdp_usd_2025": {"label": "GDP (nominal) 2025", "unit": "current US$", "year": 2025,
                         "desc": "Same spatial pattern as gdp_ppp_2025, national totals = World Bank GDP current US$ 2025 (NY.GDP.MKTP.CD).",
                         "sources": ["kummu_gdppc_v4", "worldpop_r2025a", "wb_wdi"]},
        "gdp_ppp_admin_2025": {"label": "GDP (PPP) 2025, own country", "unit": "current international $", "year": 2025,
                               "desc": "As gdp_ppp_2025 but only for the people counted in pop_admin_2025 (hex's own admin country; own-country pixels in foreign/water hexes moved to the nearest own hex). Sums by admin = World Bank national GDP PPP 2025.",
                               "sources": ["kummu_gdppc_v4", "worldpop_r2025a", "ghsl_pop_2025", "wb_wdi"]},
        "gdp_usd_admin_2025": {"label": "GDP (nominal) 2025, own country", "unit": "current US$", "year": 2025,
                               "desc": "As gdp_usd_2025 but own-country people only (see gdp_ppp_admin_2025). Sums by admin = World Bank GDP current US$ 2025.",
                               "sources": ["kummu_gdppc_v4", "worldpop_r2025a", "ghsl_pop_2025", "wb_wdi"]},
        "gdp_pc_ppp_admin_2025": {"label": "GDP per capita (PPP), own country", "unit": "current international $ / person", "year": 2025,
                                  "desc": "gdp_ppp_admin_2025 / pop_admin_2025.", "sources": ["kummu_gdppc_v4", "worldpop_r2025a", "wb_wdi"]},
        "gdp_pc_ppp_2025": {"label": "GDP per capita (PPP)", "unit": "current international $ / person", "year": 2025,
                            "desc": "gdp_ppp_2025 / WorldPop population of the hex.", "sources": ["kummu_gdppc_v4", "worldpop_r2025a", "wb_wdi"]},
        "gdp_pc_usd_2025": {"label": "GDP per capita (nominal)", "unit": "current US$ / person", "year": 2025,
                            "desc": "gdp_usd_2025 / WorldPop population of the hex.", "sources": ["kummu_gdppc_v4", "worldpop_r2025a", "wb_wdi"]},
        "gdppc_kummu_2024": {"label": "GDP per capita (Kummu raw)", "unit": "2021 international $ / person", "year": 2024,
                             "desc": "Population-weighted mean of the un-rescaled Kummu et al. admin-2 GDP per capita PPP 2024 in the hex.", "sources": ["kummu_gdppc_v4", "worldpop_r2025a"]},
    }
    save_part(out, "gdp", meta)


if __name__ == "__main__":
    main()
