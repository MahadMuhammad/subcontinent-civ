"""Terrain heights for the light bake: Copernicus DEM GLO-90 averaged onto the bake grid (0.83 km cells).

Reads each 1 x 1 degree tile near the map at 1/240 degree (about 460 m, averaged by GDAL from the 90 m COG on
AWS open data), then averages those samples into the cells of the map's Albers plane. Cells with no tile are
open sea (0 m). Output: data/interim/light/cache/height.npy (float32 metres).
Run: python3 pipeline/85_light/01_dem.py   (about 1,000 small range reads, a few minutes)
"""
import importlib.util
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "10_terrain"))
import _common  # noqa: E402,F401  (sets the GDAL environment for /vsicurl/)
import rasterio  # noqa: E402
from rasterio.enums import Resampling  # noqa: E402

import _grid as G  # noqa: E402
from _grid import H  # noqa: E402

_s = importlib.util.spec_from_file_location("dem90", Path(__file__).resolve().parents[1] / "10_terrain" / "02_dem.py")
_dem = importlib.util.module_from_spec(_s)
_s.loader.exec_module(_dem)
N = 240  # samples per degree


def read(cell):
    name = _dem.tile_name(*cell)
    url = f"/vsicurl/{_dem.BASE}/{name}/{name}.tif"
    for attempt in range(4):
        try:
            with rasterio.open(url) as s:
                return cell, s.read(1, out_shape=(N, N), resampling=Resampling.average).astype("float32")
        except Exception as e:  # noqa: BLE001
            err = e
            time.sleep(2 * (attempt + 1))
    raise SystemExit(f"could not read {name}: {err}")


def main():
    tl = H.fetch(f"{_dem.BASE}/tileList.txt", H.RAW / "copdem" / "tileList.txt", min_bytes=100_000)
    avail = {ln.strip() for ln in open(tl)}
    q, r, x, y = G.published_hexes()
    cells = set()
    for dx in (-90, 0, 90):       # tiles within about 90 km of a published hex
        for dy in (-90, 0, 90):
            lon, lat = H.xy_to_lonlat((x + dx) * 1000, (y + dy) * 1000)
            cells.update(zip(np.floor(lat).astype(int).tolist(), np.floor(lon).astype(int).tolist()))
    cells = sorted(c for c in cells if _dem.tile_name(*c) in avail)
    c, xs, ys = G.bake_axes()
    W, HH = len(xs), len(ys)
    tot = np.zeros(HH * W, "float64")
    cnt = np.zeros(HH * W, "float64")
    print(f"{len(cells)} tiles, bake grid {W} x {HH} at {c:.3f} km", flush=True)
    t0 = time.time()
    f = (np.arange(N) + 0.5) / N
    with ThreadPoolExecutor(max_workers=6) as ex:
        for k, ((la, lo), a) in enumerate(ex.map(read, cells), 1):
            lon, lat = np.meshgrid(lo + f, la + 1 - f)
            X, Y = H.lonlat_to_xy(lon, lat)
            i = np.floor((X / 1000 - (xs[0] - c / 2)) / c).astype("int64")
            j = np.floor(((ys[0] + c / 2) - Y / 1000) / c).astype("int64")
            ok = (i >= 0) & (i < W) & (j >= 0) & (j < HH) & np.isfinite(a)
            g = j[ok] * W + i[ok]
            tot += np.bincount(g, a[ok], HH * W)
            cnt += np.bincount(g, minlength=HH * W)
            if k % 100 == 0:
                print(f"{k}/{len(cells)}  {time.time() - t0:.0f}s", flush=True)
    z = np.where(cnt > 0, tot / np.maximum(cnt, 1), 0).astype("float32").reshape(HH, W)
    np.save(G.WORK / "height.npy", z)
    print("max", z.max(), "min", z.min(), "mean samples per land cell", cnt[cnt > 0].mean())


if __name__ == "__main__":
    main()
