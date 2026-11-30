"""Land-cover class fractions per hex from ESA WorldCover 2021 v200 (10 m, COGs on AWS).

Reads internal overview index 4 (decimation 32 -> ~320 m pixels, 1125x1125 per 3x3 degree
tile) and maps every overview pixel centre to its hex.  Fractions are of all valid
(non-nodata) pixels in the hex, so lc_water includes sea inside coastal hexes.
Output: data/interim/terrain/parts/landcover.parquet
"""
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pandas as pd
import rasterio

from _common import H, PARTS, HexAcc, needed_cells

BASE = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map"
CLASSES = {10: "tree", 20: "shrub", 30: "grass", 40: "crop", 50: "built", 60: "bare",
           70: "snow", 80: "water", 90: "wetland", 95: "mangrove", 100: "moss"}
OVR = 4


def tile_name(lat0, lon0):
    ns = "N" if lat0 >= 0 else "S"; ew = "E" if lon0 >= 0 else "W"
    return f"ESA_WorldCover_10m_2021_v200_{ns}{abs(lat0):02d}{ew}{abs(lon0):03d}_Map"


def read_tile(name):
    url = f"/vsicurl/{BASE}/{name}.tif"
    err = None
    for attempt in range(3):
        try:
            with rasterio.open(url, overview_level=OVR) as s:
                return name, s.read(1), s.transform
        except rasterio.errors.RasterioIOError as e:
            err = e
            if "404" in str(e) or "No such file" in str(e) or "not recognized" in str(e):
                return name, None, None
            time.sleep(3 * (attempt + 1))
    print("FAILED", name, err, flush=True)
    return name, None, None


def main():
    cells = needed_cells(3.0, pad=0.25)
    names = [tile_name(la, lo) for la, lo in cells]
    print("candidate tiles:", len(names), flush=True)
    acc = HexAcc()
    codes = list(CLASSES)
    lut = np.full(256, -1, dtype=np.int16)
    for j, c in enumerate(codes):
        lut[c] = j
    counts = np.zeros((acc.n, len(codes)))
    t0 = time.time(); nread = 0
    with ThreadPoolExecutor(max_workers=3) as ex:
        for name, a, T in ex.map(read_tile, names):
            if a is None:
                continue
            nread += 1
            h, w = a.shape
            rr, cc = np.nonzero(a > 0)
            k = lut[a[rr, cc]]
            m0 = k >= 0
            rr, cc, k = rr[m0], cc[m0], k[m0]
            lon = T.c + T.a * (cc + 0.5); lat = T.f + T.e * (rr + 0.5)
            gi = acc.hex_index(lon, lat)
            m = gi >= 0
            np.add.at(counts, (gi[m], k[m]), 1.0)
            if nread % 20 == 0:
                print(f"{nread} tiles read, {time.time()-t0:.0f}s", flush=True)
    tot = counts.sum(axis=1)
    df = pd.DataFrame({"hex_id": acc.idx.values})
    for j, c in enumerate(codes):
        df[f"lc_{CLASSES[c]}"] = np.where(tot > 0, counts[:, j] / np.maximum(tot, 1), np.nan)
    df["lc_n_px"] = tot.astype(int)
    df.to_parquet(PARTS / "landcover.parquet", index=False)
    print("tiles read", nread)
    print(df.describe().T)
    print(f"done in {time.time()-t0:.0f}s")


if __name__ == "__main__":
    main()
