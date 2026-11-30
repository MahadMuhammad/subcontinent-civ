"""Meta (Data for Good) Relative Wealth Index per hex, population-weighted.

RWI is published per Bing zoom-14 tile (~2.4 km) with tile-centre lat/lon.  Each WorldPop
2025 pixel is matched to the z14 tile containing it; hex RWI = sum(pop*rwi)/sum(pop) over
pixels that have an RWI tile.  NB: RWI is *relative within each country* (standardised per
country, 2021 vintage) — do not compare levels across borders.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from _common import H, RAW, OUT, grid, save_part

BASE = "https://data.humdata.org/dataset/76f2a2ea-ba50-40f5-b79c-db95d668b843/resource/"
FILES = {
    "ind_pak": "977923ab-c65a-4203-b216-e4b7483d56a5/download/ind_pak_relative_wealth_index.csv",
    "bgd": "57d0f567-272b-4dc4-b9bb-9a1d9dc4ea54/download/bgd_relative_wealth_index.csv",
    "btn": "74490d5f-f560-40f1-8b8e-98fdb66ac936/download/btn_relative_wealth_index.csv",
    "lka": "7e3ab0ab-fb56-44b0-99f5-84950ed04f7c/download/lka_relative_wealth_index.csv",
    "mdv": "bd8dcd28-3f9f-4fe1-9db6-9902c40972c6/download/mdv_relative_wealth_index.csv",
    "npl": "988df6da-2a16-462e-a798-e06bdbe6f0d8/download/npl_relative_wealth_index.csv",
    "afg": None, "mmr": None,
}
Z = 14


def tile_xy(lon, lat, z=Z):
    n = 2 ** z
    x = np.floor((np.asarray(lon) + 180.0) / 360.0 * n).astype(np.int64)
    lr = np.radians(np.asarray(lat))
    y = np.floor((1.0 - np.log(np.tan(lr) + 1 / np.cos(lr)) / np.pi) / 2.0 * n).astype(np.int64)
    return x, y


def main():
    frames = []
    for k, rel in FILES.items():
        if not rel:
            continue
        p = H.fetch(BASE + rel, RAW / "meta_rwi" / rel.rsplit("/", 1)[1], min_bytes=1000)
        d = pd.read_csv(p)
        d["file"] = k
        frames.append(d)
    rwi = pd.concat(frames, ignore_index=True)
    print(rwi.groupby("file").size(), rwi.columns.tolist())
    x, y = tile_xy(rwi.longitude.values, rwi.latitude.values)
    rwi["tkey"] = x * (2 ** Z) + y
    rwi = rwi.drop_duplicates("tkey")
    px = pd.read_parquet(OUT / "cache" / "wp_pixels.parquet", columns=["lon", "lat", "pop", "grow", "iso3"])
    x, y = tile_xy(px.lon.values, px.lat.values)
    px["tkey"] = x * (2 ** Z) + y
    m = px.merge(rwi[["tkey", "rwi", "error"]], on="tkey", how="inner")
    print(f"pixels matched to an RWI tile: {len(m):,} of {len(px):,}; pop covered {m['pop'].sum() / px['pop'].sum():.3f}")
    g = grid(); n = len(g)
    wsum = np.bincount(m.grow, weights=m["pop"], minlength=n)
    rsum = np.bincount(m.grow, weights=m["pop"] * m.rwi, minlength=n)
    psum = np.bincount(px.grow, weights=px["pop"], minlength=n)
    # also unweighted mean of RWI tiles whose centre falls in the hex
    rwi["grow"] = pd.Series(H.lonlat_to_hex(rwi.longitude.values, rwi.latitude.values)).map(
        pd.Series(np.arange(n), index=g.hex_id.values)).fillna(-1).astype(int).values
    r2 = rwi[rwi.grow >= 0]
    tc = np.bincount(r2.grow, minlength=n)
    ts = np.bincount(r2.grow, weights=r2.rwi, minlength=n)
    out = pd.DataFrame({"hex_id": g.hex_id.values,
                        "rwi_mean": np.where(wsum > 0, rsum / np.maximum(wsum, 1e-9), np.nan),
                        "rwi_tile_mean": np.where(tc > 0, ts / np.maximum(tc, 1), np.nan),
                        "rwi_n_tiles": tc,
                        "rwi_pop_coverage": np.where(psum > 0, wsum / np.maximum(psum, 1e-9), np.nan)})
    out = out[(tc > 0) | (wsum > 0)]
    meta = {
        "rwi_mean": {"label": "Relative Wealth Index (pop-weighted)", "unit": "index (≈ -2..+3, 0 = country mean)", "year": 2021,
                     "desc": "Meta Data for Good RWI (zoom-14 tiles) averaged over WorldPop 2025 pixels in the hex, weighted by population. Relative within each country; not comparable across countries.",
                     "sources": ["meta_rwi", "worldpop_r2025a"]},
        "rwi_tile_mean": {"label": "Relative Wealth Index (tile mean)", "unit": "index", "year": 2021,
                          "desc": "Unweighted mean of RWI tiles whose centre lies in the hex.", "sources": ["meta_rwi"]},
        "rwi_n_tiles": {"label": "RWI tiles", "unit": "count", "year": 2021, "desc": "Number of RWI tiles centred in the hex.", "sources": ["meta_rwi"]},
        "rwi_pop_coverage": {"label": "RWI population coverage", "unit": "0-1", "year": 2021,
                             "desc": "Share of hex population lying in a tile with an RWI estimate.", "sources": ["meta_rwi", "worldpop_r2025a"]},
    }
    save_part(out, "rwi", meta)


if __name__ == "__main__":
    main()
