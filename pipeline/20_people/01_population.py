"""Population per hex from WorldPop Global2 R2025A (2025, 1 km, constrained, UN-adjusted)
+ GHSL degree of urbanisation (SMOD E2025) population shares and GHSL built-up surface.

Outputs
  parts/pop.parquet            hex_id, pop_2025, pop_density_km2, smod shares, urban_class, built_*
  cache/wp_pixels.parquet      de-duplicated WorldPop pixels (lon, lat, pop, iso3, grow) reused
                               by later scripts (GDP, RWI weighting)
Disputed areas: each country raster covers that country's *claimed or administered* land;
where two rasters both have a value for the same 30" pixel we keep the raster of the
de-facto administering country of the hex (grid `admin`), otherwise the larger value.

India re-allocation (QA I10): WorldPop R2025A's *within-India* allocation disagrees badly with Census 2011
district shares (Mumbai 0.23-0.28x, Chennai 0.25x, Kolkata 0.33x, New Delhi 4.8x, Gautam Buddha Nagar 3.7x;
median |log ratio| 0.16, only 64 % of districts within +-25 %), whereas GHSL GHS-POP E2025 (R2023A, 30")
tracks them (median |log ratio| 0.055, 93 % within +-25 %).  So for pixels of the IND raster the value is
replaced by GHS-POP E2025 sampled at the WorldPop pixel centre (nearest 30" cell) and rescaled so India's
total stays the WorldPop (UN-adjusted) national total.  Other countries keep WorldPop, which matches their
recent censuses (district ratio medians 0.97-1.00).  `pop_worldpop_raw_2025` keeps the unmodified WorldPop sum.

Cross-border leakage (QA I9): `pop_2025` counts everybody living in the hex (any country raster);
`pop_admin_2025` counts only pixels of the hex's own `admin` country raster; own-country pixels that
fall in a hex administered by another country (or in a water hex) are moved to the nearest hex of their
own country, so sums of pop_admin_2025 by admin equal the national raster totals exactly.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from _common import H, RAW, OUT, WP_COUNTRIES, grid, lonlat_to_gridrow, raster_pixels, save_part

YEAR = 2025
WP_DIR = RAW / "worldpop_r2025a"
WP_URL = ("https://data.worldpop.org/GIS/Population/Global_2015_2030/R2025A/{y}/{C}/v1/1km_ua/"
          "constrained/{c}_pop_{y}_CN_1km_R2025A_UA_v1.tif")
GHSL = RAW / "ghsl"
SMOD_URL = ("https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_SMOD_GLOBE_R2023A/"
            "GHS_SMOD_E2025_GLOBE_R2023A_54009_1000/V2-0/GHS_SMOD_E2025_GLOBE_R2023A_54009_1000_V2_0.zip")
BUILT_URL = ("https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_BUILT_S_GLOBE_R2023A/"
             "GHS_BUILT_S_E2025_GLOBE_R2023A_54009_1000/V1-0/GHS_BUILT_S_E2025_GLOBE_R2023A_54009_1000_V1_0.zip")
GHS_POP_URL = ("https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_POP_GLOBE_R2023A/"
               "GHS_POP_E2025_GLOBE_R2023A_4326_30ss/V1-0/GHS_POP_E2025_GLOBE_R2023A_4326_30ss_V1_0.zip")
GHS_POP_TIF = "GHS_POP_E2025_GLOBE_R2023A_4326_30ss_V1_0.tif"
GHS_POP_COUNTRIES = ["IND"]     # countries whose WorldPop allocation is replaced by GHS-POP (see docstring)
CACHE = OUT / "cache"
CACHE.mkdir(exist_ok=True)
RES = 1 / 120.0


def fetch_inputs():
    for C in WP_COUNTRIES:
        c = C.lower()
        H.fetch(WP_URL.format(y=YEAR, C=C, c=c), WP_DIR / f"{c}_pop_{YEAR}_CN_1km_R2025A_UA_v1.tif", min_bytes=10_000)
    import zipfile
    for url, tif in [(GHS_POP_URL, GHS_POP_TIF), (SMOD_URL, "GHS_SMOD_E2025_GLOBE_R2023A_54009_1000_V2_0.tif"),
                     (BUILT_URL, "GHS_BUILT_S_E2025_GLOBE_R2023A_54009_1000_V1_0.tif")]:
        if not (GHSL / tif).exists():
            z = H.fetch(url, GHSL / url.rsplit("/", 1)[1], min_bytes=1_000_000)
            zipfile.ZipFile(z).extractall(GHSL)


def worldpop_pixels() -> pd.DataFrame:
    g = grid()
    admin = g.admin.values
    parts = []
    for C in WP_COUNTRIES:
        f = WP_DIR / f"{C.lower()}_pop_{YEAR}_CN_1km_R2025A_UA_v1.tif"
        px = raster_pixels(f, valid_fn=lambda a: a > 0)
        px["grow"] = lonlat_to_gridrow(px.lon.values, px.lat.values)
        px = px[px.grow >= 0]
        # global 30" pixel key (all WorldPop rasters share the global grid)
        gc = np.round((px.lon.values + 180) / RES - 0.5).astype(np.int64)
        gr = np.round((90 - px.lat.values) / RES - 0.5).astype(np.int64)
        px["key"] = gr * 43200 + gc
        px["iso3"] = C
        px["pref"] = (admin[px.grow.values] == C).astype(np.int8)
        print(C, f"{px.value.sum():,.0f} people in grid, {len(px):,} px")
        parts.append(px[["key", "lon", "lat", "value", "iso3", "grow", "pref"]])
    px = pd.concat(parts, ignore_index=True)
    n0 = len(px)
    dup = px.duplicated("key", keep=False)
    print(f"overlapping pixels: {dup.sum():,} rows ({px[dup].value.sum():,.0f} people incl. duplicates)")
    if dup.any():
        print(px[dup].groupby("iso3").value.agg(["size", "sum"]))
    px = px.sort_values(["key", "pref", "value"], ascending=[True, False, False])
    px = px.drop_duplicates("key", keep="first").rename(columns={"value": "pop"})
    print(f"dedup {n0:,} -> {len(px):,} pixels")
    return px.drop(columns=["pref"]).reset_index(drop=True)


def ghsl_reallocate(px: pd.DataFrame) -> pd.DataFrame:
    """Replace pixel values of GHS_POP_COUNTRIES by GHS-POP E2025 at the pixel centre, rescaled to the
    country's WorldPop total. Keeps the original WorldPop value in `pop_wp`."""
    from _common import read_window_4326
    px = px.copy()
    px["pop_wp"] = px["pop"]
    a, T = read_window_4326(GHSL / GHS_POP_TIF)
    a = np.nan_to_num(a, nan=0.0); a[a < 0] = 0
    for C in GHS_POP_COUNTRIES:
        m = (px.iso3 == C).values
        col = np.floor((px.lon.values[m] - T.c) / T.a).astype(int)
        row = np.floor((px.lat.values[m] - T.f) / T.e).astype(int)
        ok = (row >= 0) & (row < a.shape[0]) & (col >= 0) & (col < a.shape[1])
        v = np.zeros(m.sum()); v[ok] = a[row[ok], col[ok]]
        tot_wp = px.loc[m, "pop"].sum()
        f = tot_wp / v.sum()
        px.loc[m, "pop"] = v * f
        print(f"{C}: pixels re-allocated with GHS-POP E2025 (raw sum {v.sum():,.0f}, scaled x{f:.4f} to WorldPop {tot_wp:,.0f})")
    del a
    return px


def admin_rows(px: pd.DataFrame, g: pd.DataFrame) -> np.ndarray:
    """Grid row each pixel counts towards for *_admin_* columns: its own hex if the hex's admin is the pixel's
    country, else the nearest hex (by centre distance) administered by the pixel's country (border towns
    across the line, coastal pixels in water hexes). Pixels of countries with no admin hex -> -1."""
    from scipy.spatial import cKDTree
    adm = g.admin.values
    grow_a = px.grow.values.copy()
    bad = adm[grow_a] != px.iso3.values
    x, y = H.lonlat_to_xy(px.lon.values[bad], px.lat.values[bad])
    iso = px.iso3.values[bad]
    res = np.full(bad.sum(), -1, dtype=np.int64)
    for C in np.unique(iso):
        rows = np.nonzero(adm == C)[0]
        m = iso == C
        if len(rows) == 0:
            continue
        _, k = cKDTree(np.c_[g.x.values[rows], g.y.values[rows]]).query(np.c_[x[m], y[m]])
        res[m] = rows[k]
    grow_a[bad] = res
    print(f"admin re-assignment: {bad.sum():,} pixels ({px['pop'].values[bad].sum():,.0f} people) moved to nearest own-country hex")
    return grow_a


def sample_raster_at(path, lon, lat):
    """Nearest-pixel sample of a (projected) raster at lon/lat points."""
    import rasterio
    from pyproj import Transformer
    with rasterio.open(path) as src:
        tr = Transformer.from_crs("EPSG:4326", src.crs, always_xy=True)
        X, Y = tr.transform(lon, lat)
        rows, cols = rasterio.transform.rowcol(src.transform, X, Y)
        rows = np.asarray(rows); cols = np.asarray(cols)
        r0, r1 = rows.min(), rows.max() + 1; c0, c1 = cols.min(), cols.max() + 1
        from rasterio.windows import Window
        a = src.read(1, window=Window(c0, r0, c1 - c0, r1 - r0))
        return a[rows - r0, cols - c0], src.nodata


def main():
    fetch_inputs()
    g = grid()
    px = worldpop_pixels()
    px = ghsl_reallocate(px)
    px["grow_admin"] = admin_rows(px, g)
    px.to_parquet(CACHE / "wp_pixels.parquet", index=False)

    # national totals by raster country (whole raster, also outside grid) for NOTES
    n = len(g)
    pop = np.bincount(px.grow.values, weights=px["pop"].values, minlength=n)
    out = pd.DataFrame({"hex_id": g.hex_id.values, "pop_2025": pop})
    ga = px.grow_admin.values
    out["pop_admin_2025"] = np.bincount(ga[ga >= 0], weights=px["pop"].values[ga >= 0], minlength=n)
    out["pop_worldpop_raw_2025"] = np.bincount(px.grow.values, weights=px["pop_wp"].values, minlength=n)
    out["pop_density_km2"] = out.pop_2025 / H.HEX_AREA_KM2
    land_km2 = np.clip(g.land_frac.values, 0, 1) * H.HEX_AREA_KM2
    out["pop_density_land_km2"] = np.where(land_km2 > 1, out.pop_2025 / np.maximum(land_km2, 1), np.nan)
    # share of hex population counted from a raster of a different country than hex admin
    other = px.iso3.values != g.admin.values[px.grow.values]
    out["pop_other_country_share"] = np.where(pop > 0, np.bincount(px.grow.values, weights=px["pop"].values * other, minlength=n) / np.maximum(pop, 1e-9), np.nan)

    # --- GHSL SMOD population shares (pop-weighted) -------------------------------
    smod, nd = sample_raster_at(GHSL / "GHS_SMOD_E2025_GLOBE_R2023A_54009_1000_V2_0.tif", px.lon.values, px.lat.values)
    groups = {"urban_centre": [30], "urban_cluster": [21, 22, 23], "rural": [10, 11, 12, 13]}
    shares = {}
    for k, cls in groups.items():
        w = np.isin(smod, cls) * px["pop"].values
        shares[k] = np.bincount(px.grow.values, weights=w, minlength=n)
    tot = sum(shares.values())
    for k in groups:
        out[f"pop_share_{k}"] = np.where(tot > 0, shares[k] / np.maximum(tot, 1e-9), np.nan)
    sh = out[[f"pop_share_{k}" for k in groups]].to_numpy()
    lab = np.array(list(groups))
    cls = np.where(np.isnan(sh).all(1), None, lab[np.nan_to_num(sh, nan=-1).argmax(1)])
    out["urban_class"] = np.where(out.pop_2025 >= 1, cls, None)
    out["urban_pop_2025"] = out.pop_2025 * (out.pop_share_urban_centre.fillna(0) + out.pop_share_urban_cluster.fillna(0))

    # SMOD area shares (unweighted) for urban-centre footprint
    sm = H.raster_to_hex(GHSL / "GHS_SMOD_E2025_GLOBE_R2023A_54009_1000_V2_0.tif", how="cat",
                         categories=[30, 23, 22, 21, 13, 12, 11, 10], nodata=-200)
    area_uc = sm["cat_30"]
    area_urb = sm[["cat_30", "cat_23", "cat_22", "cat_21"]].sum(axis=1)
    out["area_share_urban_centre"] = out.hex_id.map(area_uc)
    out["area_share_urban"] = out.hex_id.map(area_urb)

    # --- GHSL built-up surface ------------------------------------------------------
    bpath = GHSL / "GHS_BUILT_S_E2025_GLOBE_R2023A_54009_1000_V1_0.tif"
    if bpath.exists():
        b = H.raster_to_hex(bpath, how="sum")
        out["built_km2"] = out.hex_id.map(b["value"] / 1e6)   # m2 of built surface per 1 km cell
        out["built_share"] = out.built_km2 / H.HEX_AREA_KM2

    out = out[(out.pop_2025 > 0) | g.in_scope.values | g.is_land.values]
    meta = {
        "pop_2025": {"label": "Population 2025", "unit": "people", "year": 2025,
                     "desc": "All people living in the hex, whatever their country (any country raster; overlapping disputed pixels de-duplicated by de-facto admin). WorldPop Global2 R2025A 1 km constrained UN-adjusted counts; for India the pixel values are GHSL GHS-POP E2025 rescaled to WorldPop's India total (WorldPop's within-India allocation contradicts Census 2011 district shares, e.g. Mumbai 0.25x).",
                     "sources": ["worldpop_r2025a", "ghsl_pop_2025"]},
        "pop_admin_2025": {"label": "Population 2025 (own country)", "unit": "people", "year": 2025,
                           "desc": "People of the hex's own admin country only (excludes neighbours' border towns, e.g. Indian Duars pixels in Bhutanese hexes); own-country pixels that fall in a foreign-administered or water hex are added to the nearest hex of their own country. Sums by admin = national totals. Use this for per-country figures and Civ yields.",
                           "sources": ["worldpop_r2025a", "ghsl_pop_2025"]},
        "pop_worldpop_raw_2025": {"label": "Population 2025 (WorldPop raw)", "unit": "people", "year": 2025,
                                  "desc": "Unmodified WorldPop R2025A sum (all country rasters), before the India GHS-POP re-allocation; for comparison only.",
                                  "sources": ["worldpop_r2025a"]},
        "pop_density_km2": {"label": "Population density", "unit": "people/km²", "year": 2025,
                            "desc": "pop_2025 / hex area (346.4 km²).", "sources": ["worldpop_r2025a"]},
        "pop_density_land_km2": {"label": "Population density (land)", "unit": "people/km²", "year": 2025,
                                 "desc": "pop_2025 / land area of hex (land_frac × 346.4 km²); NaN for hexes with <1 km² land.", "sources": ["worldpop_r2025a"]},
        "pop_other_country_share": {"label": "Share of pop from a different country", "unit": "0-1", "year": 2025,
                                    "desc": "Fraction of hex population taken from a WorldPop raster of a country other than the hex's admin (border hexes).", "sources": ["worldpop_r2025a"]},
        "pop_share_urban_centre": {"label": "Pop share in urban centres", "unit": "0-1", "year": 2025,
                                   "desc": "Share of hex population living in GHSL SMOD class 30 (urban centre: ≥50k people, ≥1500/km²).", "sources": ["ghsl_smod_2025", "worldpop_r2025a"]},
        "pop_share_urban_cluster": {"label": "Pop share in towns / urban clusters", "unit": "0-1", "year": 2025,
                                    "desc": "Share of hex population in SMOD classes 21–23 (suburban, semi-dense and dense urban clusters).", "sources": ["ghsl_smod_2025", "worldpop_r2025a"]},
        "pop_share_rural": {"label": "Pop share rural", "unit": "0-1", "year": 2025,
                            "desc": "Share of hex population in SMOD classes 10–13 (rural cluster, low / very low density rural).", "sources": ["ghsl_smod_2025", "worldpop_r2025a"]},
        "urban_class": {"label": "Degree of urbanisation", "unit": "category", "year": 2025,
                        "desc": "Class holding the largest population share: urban_centre / urban_cluster / rural (None if pop<1).", "sources": ["ghsl_smod_2025"]},
        "urban_pop_2025": {"label": "Urban population", "unit": "people", "year": 2025,
                           "desc": "pop_2025 × (urban centre + urban cluster shares).", "sources": ["ghsl_smod_2025", "worldpop_r2025a"]},
        "area_share_urban_centre": {"label": "Area share urban centre", "unit": "0-1", "year": 2025,
                                    "desc": "Share of 1 km SMOD cells in the hex classed urban centre.", "sources": ["ghsl_smod_2025"]},
        "area_share_urban": {"label": "Area share urban", "unit": "0-1", "year": 2025,
                             "desc": "Share of 1 km SMOD cells classed 21–30 (any urban).", "sources": ["ghsl_smod_2025"]},
        "built_km2": {"label": "Built-up surface", "unit": "km²", "year": 2025,
                      "desc": "GHSL GHS-BUILT-S E2025 built-up surface summed per hex.", "sources": ["ghsl_built_2025"]},
        "built_share": {"label": "Built-up share", "unit": "0-1", "year": 2025,
                        "desc": "built_km2 / hex area.", "sources": ["ghsl_built_2025"]},
    }
    save_part(out, "pop", meta)

    # national check (by raster country, pixels inside the grid) vs sums of pop_admin_2025 by hex admin
    nat = px.groupby("iso3")["pop"].sum()
    adm = out.merge(g[["hex_id", "admin"]], on="hex_id").groupby("admin")[["pop_2025", "pop_admin_2025"]].sum()
    print(pd.concat([nat.rename("raster_total"), adm], axis=1).div(1e6).round(3))


if __name__ == "__main__":
    main()
