"""Shared helpers for the 20_people domain (population, economy, agriculture).

Pixel-level helpers are used where we need per-pixel logic that H.raster_to_hex
cannot express (de-duplicating overlapping country rasters, multiplying two
rasters pixel by pixel).  All hex assignment goes through lib.hexgrid.
"""
from __future__ import annotations

import os
import tempfile

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))   # -> pipeline/
from lib import hexgrid as H  # noqa: E402

RAW = H.RAW
OUT = H.INTERIM / "people"
PARTS = OUT / "parts"
OUT.mkdir(parents=True, exist_ok=True)
PARTS.mkdir(parents=True, exist_ok=True)
# diagnostic plots go here (override with SCC_SCRATCH); never inside the repo
SCRATCH = Path(os.environ.get("SCC_SCRATCH", Path(tempfile.gettempdir()) / "subcontinent-civ"))
SCRATCH.mkdir(parents=True, exist_ok=True)

# countries whose WorldPop rasters we read (scope + neighbour context)
WP_COUNTRIES = ["IND", "PAK", "BGD", "NPL", "BTN", "LKA", "MDV", "CHN", "AFG", "MMR", "IRN", "TJK"]


def grid():
    return H.load_grid()


def grid_pos():
    """dict-free fast lookup: returns function (q, r) -> row index in grid (or -1)."""
    g = grid()
    q = g.q.values.astype(np.int64); r = g.r.values.astype(np.int64)
    qo, ro = q.min() - 1, r.min() - 1
    W = int(q.max() - qo + 2); Hh = int(r.max() - ro + 2)
    lut = np.full((W, Hh), -1, dtype=np.int64)
    lut[q - qo, r - ro] = np.arange(len(g))

    def look(qq, rr):
        qq = np.asarray(qq) - qo; rr = np.asarray(rr) - ro
        ok = (qq >= 0) & (qq < W) & (rr >= 0) & (rr < Hh)
        out = np.full(qq.shape, -1, dtype=np.int64)
        out[ok] = lut[qq[ok], rr[ok]]
        return out
    return look


def lonlat_to_gridrow(lon, lat):
    """lon/lat arrays -> row index into grid table (-1 outside grid)."""
    x, y = H.lonlat_to_xy(lon, lat)
    q, r = H.xy_to_qr(x, y)
    return grid_pos()(q, r)


def raster_pixels(path, band=1, bbox=H.BBOX, valid_fn=None):
    """Read a (lon/lat, EPSG:4326) raster inside bbox -> DataFrame of valid pixels
    [row, col, lon, lat, value] with row/col in the raster's own grid."""
    import rasterio
    from rasterio.windows import from_bounds
    with rasterio.open(path) as src:
        win = from_bounds(*bbox, transform=src.transform).round_offsets().round_lengths()
        r0 = max(0, int(win.row_off)); c0 = max(0, int(win.col_off))
        r1 = min(src.height, int(win.row_off + win.height)); c1 = min(src.width, int(win.col_off + win.width))
        from rasterio.windows import Window
        a = src.read(band, window=Window(c0, r0, c1 - c0, r1 - r0))
        nd = src.nodata
        T = src.transform
    v = np.isfinite(a)
    if nd is not None:
        v &= a != nd
    if valid_fn is not None:
        v &= valid_fn(a)
    rr, cc = np.nonzero(v)
    lon = T.c + T.a * (cc + c0 + 0.5)
    lat = T.f + T.e * (rr + r0 + 0.5)
    return pd.DataFrame({"row": rr + r0, "col": cc + c0, "lon": lon, "lat": lat,
                         "value": a[rr, cc].astype("float64")})


def save_part(df: pd.DataFrame, name: str, meta: dict | None = None):
    """Write parts/<name>.parquet (+ parts/<name>.columns.json with column dictionary)."""
    df = df.copy()
    if df.index.name == "hex_id":
        df = df.reset_index()
    p = PARTS / f"{name}.parquet"
    df.to_parquet(p, index=False)
    if meta:
        (PARTS / f"{name}.columns.json").write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    print(f"saved {p} rows={len(df)} cols={list(df.columns)}")
    return p


def load_json(p, default=None):
    p = Path(p)
    if p.exists():
        return json.loads(p.read_text())
    return default


def update_columns(file_key: str, cols: dict, path=OUT / "columns.json"):
    """Merge column-dictionary entries into data/interim/people/columns.json."""
    d = load_json(path, {})
    d.setdefault(file_key, {}).update(cols)
    Path(path).write_text(json.dumps(d, indent=1, ensure_ascii=False))


WB_COUNTRIES = ["IND", "PAK", "BGD", "NPL", "BTN", "LKA", "MDV", "AFG", "CHN", "MMR", "IRN", "TJK"]


def worldbank(indicator: str, years=(2015, 2025)) -> pd.DataFrame:
    """World Bank WDI indicator for our countries (cached JSON in data/raw/worldbank)."""
    url = (f"https://api.worldbank.org/v2/country/{';'.join(WB_COUNTRIES)}/indicator/{indicator}"
           f"?format=json&date={years[0]}:{years[1]}&per_page=1000")
    dest = RAW / "worldbank" / f"{indicator}_{years[0]}_{years[1]}.json"
    for attempt in range(4):
        try:
            p = H.fetch(url, dest, min_bytes=200, timeout=90)
            d = json.loads(Path(p).read_text())
            rows = [(r["countryiso3code"], int(r["date"]), r["value"]) for r in d[1]]
            return pd.DataFrame(rows, columns=["iso3", "year", "value"])
        except Exception as e:  # noqa: BLE001
            print("WB retry", indicator, e)
            Path(dest).unlink(missing_ok=True)
    raise RuntimeError(f"World Bank fetch failed for {indicator}")


def read_window_4326(path, bbox=H.BBOX, band=1):
    """Read a lon/lat raster window covering bbox -> (array float64, window transform).
    Works for rasters without a CRS tag (assumed EPSG:4326, e.g. CROPGRIDS netCDF)."""
    import rasterio
    from rasterio.windows import from_bounds
    with rasterio.open(path) as s:
        w = from_bounds(*bbox, transform=s.transform).round_offsets().round_lengths()
        w = w.intersection(rasterio.windows.Window(0, 0, s.width, s.height))
        a = s.read(band, window=w).astype("float64")
        nd = s.nodata
        T = s.window_transform(w)
    if nd is not None:
        a[a == nd] = np.nan
    return a, T


class SubpixelMapper:
    """Maps k*k sub-pixel sample points of a lon/lat raster window to grid rows once,
    then aggregates any number of same-shaped layers quickly (area-weighted sums)."""

    def __init__(self, shape, T, k=4):
        h, w = shape
        self.shape, self.k = shape, k
        offs = (np.arange(k) + 0.5) / k
        rows_idx, cols_idx, grows = [], [], []
        rr, cc = np.mgrid[0:h, 0:w]
        rr = rr.ravel(); cc = cc.ravel()
        for oy in offs:
            for ox in offs:
                lon = T.c + T.a * (cc + ox)
                lat = T.f + T.e * (rr + oy)
                gr = lonlat_to_gridrow(lon, lat)
                m = gr >= 0
                rows_idx.append(rr[m]); cols_idx.append(cc[m]); grows.append(gr[m])
        self.flat = np.concatenate(rows_idx) * w + np.concatenate(cols_idx)
        self.grow = np.concatenate(grows)
        self.n = len(grid())

    def sum(self, a):
        v = np.nan_to_num(a.ravel()[self.flat], nan=0.0)
        v = np.where(v > 0, v, 0.0)
        return np.bincount(self.grow, weights=v, minlength=self.n) / (self.k * self.k)

    def mean(self, a):
        v = a.ravel()[self.flat]
        ok = np.isfinite(v)
        s = np.bincount(self.grow[ok], weights=v[ok], minlength=self.n)
        c = np.bincount(self.grow[ok], minlength=self.n)
        return np.where(c > 0, s / np.maximum(c, 1), np.nan)
