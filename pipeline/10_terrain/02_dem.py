"""Elevation statistics per hex from Copernicus DEM GLO-90 (COGs on AWS open data).

Reads each 1x1 degree tile at full 90 m (3 arcsec) resolution via /vsicurl/, computes slope
at 90 m, then aggregates 4x4 pixel blocks (~360 m) whose centres are mapped to hexes:
  elev_mean_m / elev_std_m  from block means (std = ruggedness at ~360 m support)
  elev_max_m / elev_min_m   from the true 90 m pixel max/min inside each block
  slope_mean_deg            mean of 90 m slopes
  slope_p90_deg             not computed (kept simple)
Output: data/interim/terrain/parts/dem.parquet
"""
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pandas as pd
import rasterio

from _common import H, PARTS, RAW, HexAcc, needed_cells

BASE = "https://copernicus-dem-90m.s3.amazonaws.com"
B = 4  # block size in pixels


def tile_name(lat0, lon0):
    ns = "N" if lat0 >= 0 else "S"; ew = "E" if lon0 >= 0 else "W"
    return f"Copernicus_DSM_COG_30_{ns}{abs(lat0):02d}_00_{ew}{abs(lon0):03d}_00_DEM"


def read_tile(name):
    url = f"/vsicurl/{BASE}/{name}/{name}.tif"
    for attempt in range(4):
        try:
            with rasterio.open(url) as s:
                a = s.read(1).astype("float32")
                T = s.transform
            return a, T
        except Exception as e:  # noqa: BLE001
            err = e
            time.sleep(3 * (attempt + 1))
    print("FAILED", name, err, flush=True)
    return None, None


def process(a, T):
    h, w = a.shape
    # slope at native resolution (pixel size in metres)
    lat_c = T.f + T.e * (np.arange(h) + 0.5)
    dy = abs(T.e) * 111_320.0
    dx = (T.a * 111_320.0 * np.cos(np.radians(lat_c)))[:, None]
    gy, gx = np.gradient(a)
    slope = np.degrees(np.arctan(np.hypot(gx / dx, gy / dy))).astype("float32")
    hb, wb = h // B, w // B
    a = a[: hb * B, : wb * B].reshape(hb, B, wb, B)
    s = slope[: hb * B, : wb * B].reshape(hb, B, wb, B)
    bmean = a.mean(axis=(1, 3)); bmax = a.max(axis=(1, 3)); bmin = a.min(axis=(1, 3))
    smean = s.mean(axis=(1, 3))
    rr, cc = np.mgrid[0:hb, 0:wb]
    px = T.c + T.a * (cc * B + B / 2); py = T.f + T.e * (rr * B + B / 2)
    return px.ravel(), py.ravel(), bmean.ravel(), bmax.ravel(), bmin.ravel(), smean.ravel()


def main():
    tl = H.fetch(f"{BASE}/tileList.txt", RAW / "copdem" / "tileList.txt", min_bytes=100_000)
    avail = set(l.strip() for l in open(tl))
    names = [tile_name(la, lo) for la, lo in needed_cells(1.0)]
    names = [n for n in names if n in avail]
    print("tiles to read:", len(names), flush=True)
    acc = HexAcc()
    smax = np.full(acc.n, -np.inf); smin = np.full(acc.n, np.inf); ssl = np.zeros(acc.n)
    t0 = time.time()
    done = 0
    with ThreadPoolExecutor(max_workers=4) as ex:
        for a, T in ex.map(read_tile, names):
            done += 1
            if a is None:
                continue
            lon, lat, bm, bx, bn, sm = process(a, T)
            gi = acc.hex_index(lon, lat)
            m = gi >= 0
            g = gi[m]
            np.add.at(acc.sum, g, bm[m]); np.add.at(acc.sq, g, bm[m].astype("float64") ** 2)
            np.add.at(acc.cnt, g, 1.0); np.add.at(ssl, g, sm[m])
            np.maximum.at(smax, g, bx[m]); np.minimum.at(smin, g, bn[m])
            if done % 50 == 0:
                print(f"{done}/{len(names)} tiles, {time.time()-t0:.0f}s", flush=True)
    has = acc.cnt > 0
    c = np.maximum(acc.cnt, 1)
    mean = acc.sum / c
    df = pd.DataFrame({
        "hex_id": acc.idx.values,
        "elev_mean_m": np.where(has, mean, np.nan),
        "elev_min_m": np.where(has, smin, np.nan),
        "elev_max_m": np.where(has, smax, np.nan),
        "elev_std_m": np.where(has, np.sqrt(np.maximum(acc.sq / c - mean ** 2, 0)), np.nan),
        "slope_mean_deg": np.where(has, ssl / c, np.nan),
        "dem_n_samples": acc.cnt.astype(int),
    })
    df.to_parquet(PARTS / "dem.parquet", index=False)
    print(df.describe().T, flush=True)
    print(f"done in {time.time()-t0:.0f}s")


if __name__ == "__main__":
    main()
