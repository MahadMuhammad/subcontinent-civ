"""Climate normals per hex from WorldClim 2.1 (1970-2000), 2.5 arc-minute (~4.6 km).

Bioclim: bio1 (annual mean temp), bio5 (max temp of warmest month), bio6 (min temp of
coldest month), bio12 (annual precip), bio15 (precip seasonality, CV %).
Monthly precipitation -> monsoon_share = Jun-Sep / annual.
Each raster pixel is sampled at 2x2 sub-points (oversample) and averaged per hex.
Hexes with no valid pixels (open sea, tiny atolls) get the value of the nearest hex that
has data (within 300 km) and climate_filled=True.
Output: data/interim/terrain/parts/climate.parquet
"""
import numpy as np
import pandas as pd
import rasterio
from rasterio.windows import from_bounds
from scipy.spatial import cKDTree

from _common import H, PARTS, RAW, HexAcc

WC = RAW / "worldclim"
BIO = {"temp_mean_c": 1, "temp_max_warm_c": 5, "temp_min_cold_c": 6, "precip_mm": 12,
       "precip_seasonality": 15}
URL_BIO = "https://geodata.ucdavis.edu/climate/worldclim/2_1/base/wc2.1_2.5m_bio.zip"
URL_PREC = "https://geodata.ucdavis.edu/climate/worldclim/2_1/base/wc2.1_2.5m_prec.zip"
K = 2


def main():
    H.fetch(URL_BIO, WC / "wc2.1_2.5m_bio.zip", min_bytes=10_000_000)
    H.fetch(URL_PREC, WC / "wc2.1_2.5m_prec.zip", min_bytes=10_000_000)
    layers = {k: f"/vsizip/{WC}/wc2.1_2.5m_bio.zip/wc2.1_2.5m_bio_{v}.tif" for k, v in BIO.items()}
    for m in range(1, 13):
        layers[f"prec_{m:02d}"] = f"/vsizip/{WC}/wc2.1_2.5m_prec.zip/wc2.1_2.5m_prec_{m:02d}.tif"
    acc = HexAcc()
    gi = None
    out = {}
    for name, path in layers.items():
        with rasterio.open(path) as s:
            win = from_bounds(*H.BBOX, transform=s.transform).round_offsets().round_lengths()
            a = s.read(1, window=win).astype("float64")
            T = s.window_transform(win)
            nd = s.nodata
        valid = np.isfinite(a) & (a > -1e30)
        if nd is not None:
            valid &= a != nd
        if gi is None:
            h, w = a.shape
            rr, cc = np.mgrid[0:h, 0:w]
            gis = []
            offs = (np.arange(K) + 0.5) / K
            for oy in offs:
                for ox in offs:
                    lon = T.c + T.a * (cc + ox); lat = T.f + T.e * (rr + oy)
                    gis.append(acc.hex_index(lon.ravel(), lat.ravel()))
            gi = gis
        v = a.ravel(); vm = valid.ravel()
        ssum = np.zeros(acc.n); scnt = np.zeros(acc.n)
        for g in gi:
            m = (g >= 0) & vm
            ssum += np.bincount(g[m], weights=v[m], minlength=acc.n)
            scnt += np.bincount(g[m], minlength=acc.n)
        out[name] = np.where(scnt > 0, ssum / np.maximum(scnt, 1), np.nan)
        print(name, np.nanmin(out[name]), np.nanmax(out[name]), int((scnt > 0).sum()), flush=True)
    df = pd.DataFrame({"hex_id": acc.idx.values, **out})
    months = [f"prec_{m:02d}" for m in range(1, 13)]
    ann = df[months].sum(axis=1, min_count=12)
    df["monsoon_share"] = df[["prec_06", "prec_07", "prec_08", "prec_09"]].sum(axis=1, min_count=4) / ann.replace(0, np.nan)
    df["precip_wettest_month_mm"] = df[months].max(axis=1)
    df["precip_driest_month_mm"] = df[months].min(axis=1)
    df = df.rename(columns={m: f"precip_{m[5:]}_mm" for m in months})
    # nearest-neighbour fill for hexes without pixels
    g = H.load_grid().set_index("hex_id").loc[df.hex_id]
    has = df["temp_mean_c"].notna().values
    tree = cKDTree(np.c_[g.x.values[has], g.y.values[has]])
    d, j = tree.query(np.c_[g.x.values[~has], g.y.values[~has]])
    ok = d < 300_000
    cols = [c for c in df.columns if c != "hex_id"]
    src = df.loc[has, cols].values
    fill_idx = np.where(~has)[0][ok]
    df.loc[df.index[fill_idx], cols] = src[j[ok]]
    df["climate_filled"] = False
    df.loc[df.index[fill_idx], "climate_filled"] = True
    df.to_parquet(PARTS / "climate.parquet", index=False)
    print(df.describe().T)
    print("filled", int(ok.sum()), "still missing", int((~ok).sum()))


if __name__ == "__main__":
    main()
