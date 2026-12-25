"""Ground inputs of the light bake: night lights, ground colour and snow, all on the bake grid.

* lights.npy  mean 2024 night-light radiance per cell (NPP-VIIRS-like V2, the same file the site's night-light
              numbers come from), nW/cm2/sr
* albedo.npy  ground colour, linear RGB x 255 as uint8 (NASA Blue Marble, 0.09 degree)
* snow.npy    share of the cell under lasting snow. WorldCover gives that share per 20 km hex; inside a hex it is
              put on the highest cells first, so snow sits on the ridges and the hex total stays as measured.
* inside.npy  cells that lie in a published hex
Output: data/interim/light/cache/. Run after 01_dem.py: python3 pipeline/85_light/02_ground.py  (about 1 minute)
"""
import numpy as np
import pandas as pd
import rasterio
from PIL import Image
from rasterio.windows import Window
from scipy.ndimage import map_coordinates

import _grid as G
from _grid import H

TIF = f"/vsizip/{H.RAW}/ntl_viirslike_v2/2024_Version2.zip/nppviirs_like_V2_2024.tif"


def lights(c, xs, ys):
    W, HH = len(xs), len(ys)
    lon, lat = H.xy_to_lonlat(np.r_[xs, xs, np.full(HH, xs[0]), np.full(HH, xs[-1])] * 1000,
                              np.r_[np.full(W, ys[0]), np.full(W, ys[-1]), ys, ys] * 1000)
    tot = np.zeros(W * HH)
    cnt = np.zeros(W * HH)
    with rasterio.open(TIF) as s:
        t = s.transform
        c0, c1 = int((lon.min() - t.c) / t.a) - 2, int((lon.max() - t.c) / t.a) + 3
        r0, r1 = max(0, int((lat.max() + 1 - t.f) / t.e) - 2), int((lat.min() - t.f) / t.e) + 3
        for r in range(r0, r1, 512):
            n = min(512, r1 - r)
            a = s.read(1, window=Window(c0, r, c1 - c0, n)).astype("float32")
            a[~(a > 0)] = 0
            lo, la = np.meshgrid(t.c + (c0 + np.arange(c1 - c0) + 0.5) * t.a, t.f + (r + np.arange(n) + 0.5) * t.e)
            X, Y = H.lonlat_to_xy(lo, la)
            i = np.floor((X / 1000 - (xs[0] - c / 2)) / c).astype("int64")
            j = np.floor(((ys[0] + c / 2) - Y / 1000) / c).astype("int64")
            ok = (i >= 0) & (i < W) & (j >= 0) & (j < HH)
            g = j[ok] * W + i[ok]
            tot += np.bincount(g, a[ok], W * HH)
            cnt += np.bincount(g, minlength=W * HH)
    return (tot / np.maximum(cnt, 1)).reshape(HH, W).astype("float32")


def main():
    c, xs, ys = G.bake_axes()
    W, HH = len(xs), len(ys)
    z = np.load(G.WORK / "height.npy", mmap_mode="r")
    ntl = lights(c, xs, ys)
    np.save(G.WORK / "lights.npy", ntl)
    print("lights: max", ntl.max(), flush=True)

    marble = (np.asarray(Image.open(H.RAW / "bluemarble" / "earth-blue-marble.jpg").convert("RGB")) / 255.0) ** 2.2
    ter = pd.read_parquet(H.ROOT / "data" / "interim" / "terrain" / "hex_terrain.parquet", columns=["hex_id", "lc_snow"])
    frac = ter.set_index("hex_id").lc_snow
    q, r, _, _ = G.published_hexes()
    fr = frac.reindex([f"{a}_{b}" for a, b in zip(q, r)]).fillna(0).to_numpy()
    q0, r0 = q.min(), r.min()
    look = np.full((np.ptp(q) + 1, np.ptp(r) + 1), -1, "int32")
    look[q - q0, r - r0] = np.arange(len(q))
    alb = np.zeros((HH, W, 3), "uint8")
    hexof = np.full((HH, W), -1, "int32")
    for a in range(0, HH, 256):
        X, Y = np.meshgrid(xs, ys[a:a + 256])
        lon, lat = H.xy_to_lonlat(X * 1000, Y * 1000)
        p = [(90 - lat) / 180 * marble.shape[0] - 0.5, (lon + 180) / 360 * marble.shape[1] - 0.5]
        for k in range(3):
            alb[a:a + 256, :, k] = np.clip(map_coordinates(marble[..., k], p, order=1) * 255, 0, 255)
        hq, hr = H.xy_to_qr(X * 1000, Y * 1000)
        hq, hr = hq - q0, hr - r0
        ok = (hq >= 0) & (hr >= 0) & (hq < look.shape[0]) & (hr < look.shape[1])
        hexof[a:a + 256][ok] = look[hq[ok], hr[ok]]
    np.save(G.WORK / "albedo.npy", alb)
    np.save(G.WORK / "inside.npy", hexof >= 0)
    snow = np.zeros(HH * W, "float32")
    flat = hexof.ravel()
    idx = np.flatnonzero((flat >= 0) & (fr[np.maximum(flat, 0)] > 0.004))
    h = flat[idx]
    order = np.lexsort((-np.asarray(z).ravel()[idx], h))
    idx, h = idx[order], h[order]
    start = np.r_[0, np.flatnonzero(np.diff(h)) + 1]
    n = np.diff(np.r_[start, len(h)])
    rank = (np.arange(len(h)) - np.repeat(start, n) + 0.5) / np.repeat(n, n)
    f = fr[h]
    snow[idx] = np.clip((f - rank) / 0.12 + 0.5, 0, 1)
    np.save(G.WORK / "snow.npy", snow.reshape(HH, W))
    print("snow cells", int((snow > 0.5).sum()))


if __name__ == "__main__":
    main()
