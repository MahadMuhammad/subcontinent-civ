"""Shared hex-grid contract for the Subcontinent Civ pipeline.

EVERY domain script must use this module to map data onto hexes so that all
outputs line up.  Do not re-implement projection or hex math elsewhere.

Grid definition
---------------
* Projection: Albers Equal-Area Conic, standard parallels 8N/32N, centred 80E/20N
  (equal-area so every hex covers the same ground: ~346 km^2).
* Pointy-top hexagons, centre-to-centre spacing HEX_D = 20 km.
* Axial coordinates (q, r):  x = HEX_D * (q + r/2),  y = HEX_D * sqrt(3)/2 * r
  (x east, y NORTH, metres in the Albers plane).  hex_id = f"{q}_{r}".
* The canonical list of hexes lives in data/interim/grid/grid.parquet
  (built by pipeline/00_grid.py).  Columns are documented in CONTRACT.md.
"""
from __future__ import annotations

import math
import os
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
RAW = DATA / "raw"
INTERIM = DATA / "interim"
GRID_PATH = INTERIM / "grid" / "grid.parquet"

CRS_PROJ4 = "+proj=aea +lat_1=8 +lat_2=32 +lat_0=20 +lon_0=80 +datum=WGS84 +units=m +no_defs"
HEX_D = 20_000.0                      # centre-to-centre distance (m)
HEX_R = HEX_D / math.sqrt(3)          # centre-to-vertex radius (m)
HEX_AREA_KM2 = (math.sqrt(3) / 2) * (HEX_D / 1000) ** 2   # ~346.4 km^2
SQ3 = math.sqrt(3)

# Region of interest in lon/lat (generous, includes neighbour context hexes)
BBOX = (52.0, -7.0, 104.0, 42.0)      # (minlon, minlat, maxlon, maxlat)
SCOPE_ISO3 = ["IND", "PAK", "BGD", "NPL", "BTN", "LKA", "MDV"]


# ---------------------------------------------------------------- projection
@lru_cache(maxsize=1)
def _transformers():
    from pyproj import Transformer
    fwd = Transformer.from_crs("EPSG:4326", CRS_PROJ4, always_xy=True)
    inv = Transformer.from_crs(CRS_PROJ4, "EPSG:4326", always_xy=True)
    return fwd, inv


def lonlat_to_xy(lon, lat):
    """lon/lat degrees -> Albers metres (vectorised)."""
    fwd, _ = _transformers()
    return fwd.transform(np.asarray(lon, dtype="float64"), np.asarray(lat, dtype="float64"))


def xy_to_lonlat(x, y):
    _, inv = _transformers()
    return inv.transform(np.asarray(x, dtype="float64"), np.asarray(y, dtype="float64"))


# ---------------------------------------------------------------- hex math
def hex_center_xy(q, r):
    q = np.asarray(q, dtype="float64"); r = np.asarray(r, dtype="float64")
    return HEX_D * (q + r / 2.0), HEX_D * (SQ3 / 2.0) * r


def xy_to_qr(x, y):
    """Albers metres -> integer axial (q, r) of the containing hex (vectorised)."""
    x = np.asarray(x, dtype="float64"); y = np.asarray(y, dtype="float64")
    rf = y / (HEX_D * SQ3 / 2.0)
    qf = x / HEX_D - rf / 2.0
    # cube rounding
    xf, zf = qf, rf
    yf = -xf - zf
    rx, ry, rz = np.round(xf), np.round(yf), np.round(zf)
    dx, dy, dz = np.abs(rx - xf), np.abs(ry - yf), np.abs(rz - zf)
    m1 = (dx > dy) & (dx > dz)
    m2 = (~m1) & (dy > dz)
    rx = np.where(m1, -ry - rz, rx)
    rz = np.where(~m1 & ~m2, -rx - ry, rz)
    return rx.astype("int64"), rz.astype("int64")


def qr_to_id(q, r):
    q = np.atleast_1d(q); r = np.atleast_1d(r)
    return np.char.add(np.char.add(q.astype(str), "_"), r.astype(str))


def id_to_qr(hex_id: str):
    q, r = hex_id.split("_")
    return int(q), int(r)


def hex_polygon_xy(q, r):
    """Shapely polygon (Albers metres) for one hex."""
    from shapely.geometry import Polygon
    cx, cy = hex_center_xy(q, r)
    pts = [(cx + HEX_R * math.cos(math.radians(60 * i - 30)),
            cy + HEX_R * math.sin(math.radians(60 * i - 30))) for i in range(6)]
    return Polygon(pts)


NEIGHBOR_DIRS = [(1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1)]


def neighbors(q, r):
    return [(q + dq, r + dr) for dq, dr in NEIGHBOR_DIRS]


# ---------------------------------------------------------------- grid access
@lru_cache(maxsize=1)
def load_grid() -> pd.DataFrame:
    """Canonical grid table (pandas).  See CONTRACT.md for columns."""
    return pd.read_parquet(GRID_PATH)


@lru_cache(maxsize=1)
def _grid_index():
    g = load_grid()
    return pd.Index(g["hex_id"].values)


def lonlat_to_hex(lon, lat, only_grid=True):
    """Map points to hex_id strings.  Points outside the grid -> None when only_grid."""
    x, y = lonlat_to_xy(lon, lat)
    q, r = xy_to_qr(x, y)
    ids = qr_to_id(q, r).astype(object)
    if only_grid:
        ok = _grid_index().get_indexer(ids) >= 0
        ids = np.where(ok, ids, None)
    return ids


def points_to_hex_df(df: pd.DataFrame, lon="lon", lat="lat", only_grid=True) -> pd.DataFrame:
    """Return copy of df with a hex_id column (rows outside the grid dropped)."""
    out = df.copy()
    out["hex_id"] = lonlat_to_hex(out[lon].values, out[lat].values, only_grid=only_grid)
    return out[out["hex_id"].notna()]


# ---------------------------------------------------------------- rasters
def raster_to_hex(path, how="sum", band=1, window_rows=1024, nodata=None,
                  oversample=1, overview_level=None, categories=None):
    """Aggregate a raster (any CRS readable by rasterio, local or /vsicurl/) to hexes.

    Each pixel centre is mapped to the hex containing it.
    how: 'sum'  -> sum of pixel values (use for COUNT rasters, e.g. people per pixel)
         'mean' -> mean of valid pixel values
         'max' / 'min' / 'std'
         'count' -> number of valid pixels
         'cat'  -> fraction of valid pixels in each category (categories=list of ints);
                   returns columns cat_<v>
    oversample: k>1 samples k*k sub-pixel points (use for coarse rasters bigger than a hex).
    Returns DataFrame indexed by hex_id (only hexes in the grid).
    """
    import rasterio
    from rasterio.windows import Window

    grid_idx = _grid_index()
    n = len(grid_idx)
    acc_sum = np.zeros(n); acc_sq = np.zeros(n); acc_cnt = np.zeros(n)
    acc_max = np.full(n, -np.inf); acc_min = np.full(n, np.inf)
    cats = list(categories or [])
    acc_cat = np.zeros((n, len(cats))) if how == "cat" else None

    opts = {}
    if overview_level is not None:
        opts["overview_level"] = overview_level
    with rasterio.open(path, **opts) as src:
        nd = src.nodata if nodata is None else nodata
        from pyproj import Transformer
        tr = Transformer.from_crs(src.crs, CRS_PROJ4, always_xy=True)
        # restrict to BBOX window
        from rasterio.windows import from_bounds
        from rasterio.warp import transform_bounds
        b = transform_bounds("EPSG:4326", src.crs, *BBOX, densify_pts=21)
        win = from_bounds(*b, transform=src.transform).round_offsets().round_lengths()
        col0 = max(0, int(win.col_off)); row0 = max(0, int(win.row_off))
        col1 = min(src.width, int(win.col_off + win.width)); row1 = min(src.height, int(win.row_off + win.height))
        if col1 <= col0 or row1 <= row0:
            return pd.DataFrame(index=grid_idx[:0])
        T = src.transform
        for rs in range(row0, row1, window_rows):
            re = min(row1, rs + window_rows)
            w = Window(col0, rs, col1 - col0, re - rs)
            a = src.read(band, window=w).astype("float64")
            valid = np.isfinite(a)
            if nd is not None:
                valid &= a != nd
            if not valid.any():
                continue
            rr, cc = np.nonzero(valid)
            vals = a[rr, cc]
            k = max(1, int(oversample))
            offs = (np.arange(k) + 0.5) / k
            for oy in offs:
                for ox in offs:
                    px = T.c + T.a * (cc + col0 + ox) + T.b * (rr + rs + oy)
                    py = T.f + T.d * (cc + col0 + ox) + T.e * (rr + rs + oy)
                    X, Y = tr.transform(px, py)
                    q, r = xy_to_qr(X, Y)
                    ids = qr_to_id(q, r)
                    gi = grid_idx.get_indexer(ids)
                    m = gi >= 0
                    if not m.any():
                        continue
                    g = gi[m]; v = vals[m] / (k * k if how == "sum" else 1)
                    if how == "cat":
                        for j, cv in enumerate(cats):
                            np.add.at(acc_cat[:, j], g, (v == cv).astype(float))
                        np.add.at(acc_cnt, g, 1.0)
                        continue
                    np.add.at(acc_sum, g, v)
                    np.add.at(acc_cnt, g, 1.0)
                    if how == "std":
                        np.add.at(acc_sq, g, v * v)
                    if how == "max":
                        np.maximum.at(acc_max, g, v)
                    if how == "min":
                        np.minimum.at(acc_min, g, v)
    out = pd.DataFrame(index=grid_idx)
    has = acc_cnt > 0
    if how == "sum":
        out["value"] = np.where(has, acc_sum, np.nan)
    elif how == "mean":
        out["value"] = np.where(has, acc_sum / np.maximum(acc_cnt, 1), np.nan)
    elif how == "std":
        m = acc_sum / np.maximum(acc_cnt, 1)
        out["value"] = np.where(has, np.sqrt(np.maximum(acc_sq / np.maximum(acc_cnt, 1) - m * m, 0)), np.nan)
    elif how == "max":
        out["value"] = np.where(has, acc_max, np.nan)
    elif how == "min":
        out["value"] = np.where(has, acc_min, np.nan)
    elif how == "count":
        out["value"] = acc_cnt
    elif how == "cat":
        for j, cv in enumerate(cats):
            out[f"cat_{cv}"] = np.where(has, acc_cat[:, j] / np.maximum(acc_cnt, 1), np.nan)
    out["n_px"] = acc_cnt
    out.index.name = "hex_id"
    return out


# ---------------------------------------------------------------- polygons
def polygons_to_hex_weights(gdf, id_col: str) -> pd.DataFrame:
    """Areal overlap between polygons (any CRS) and grid hexes.

    Returns long DataFrame [hex_id, <id_col>, area_km2, frac_of_hex, frac_of_poly].
    Use frac_of_poly to allocate polygon totals (or better: population-weighted, see
    allocate_by_weight) and frac_of_hex to assign hexes to polygons.
    """
    from shapely.strtree import STRtree

    g = gdf[[id_col, "geometry"]].to_crs(CRS_PROJ4)
    g = g[g.geometry.notna() & ~g.geometry.is_empty]
    grid = load_grid()
    polys = [hex_polygon_xy(q, r) for q, r in zip(grid.q.values, grid.r.values)]
    tree = STRtree(polys)
    rows = []
    for pid, geom in zip(g[id_col].values, g.geometry.values):
        if not geom.is_valid:
            geom = geom.buffer(0)
        parea = geom.area
        if parea <= 0:
            continue
        for i in tree.query(geom, predicate="intersects"):
            a = polys[i].intersection(geom).area
            if a > 0:
                rows.append((grid.hex_id.values[i], pid, a / 1e6, a / polys[i].area, a / parea))
    return pd.DataFrame(rows, columns=["hex_id", id_col, "area_km2", "frac_of_hex", "frac_of_poly"])


def allocate_by_weight(unit_values: pd.DataFrame, weights: pd.DataFrame, id_col: str,
                       weight_col: str, value_cols) -> pd.DataFrame:
    """Dasymetric allocation of unit totals to hexes.

    unit_values: [id_col, *value_cols] totals per admin unit
    weights:     [hex_id, id_col, weight_col] e.g. population of the hex part inside the unit
    Returns per-hex sums of allocated values.
    """
    w = weights.copy()
    tot = w.groupby(id_col)[weight_col].transform("sum")
    w["share"] = np.where(tot > 0, w[weight_col] / tot, 0)
    m = w.merge(unit_values, on=id_col, how="inner")
    for c in value_cols:
        m[c] = m[c] * m["share"]
    return m.groupby("hex_id")[list(value_cols)].sum()


# ---------------------------------------------------------------- downloads
def ca_bundle() -> str | None:
    """CA bundle for HTTPS clients that do not read the system store by themselves (requests, GDAL, Arrow S3).

    Order: $SCC_CA_BUNDLE, $REQUESTS_CA_BUNDLE, $SSL_CERT_FILE, $CURL_CA_BUNDLE, then the sandbox proxy bundle
    /root/.ccr/ca-bundle.crt if it exists.  Returns None when none is set/present (= library default store).
    """
    for k in ("SCC_CA_BUNDLE", "REQUESTS_CA_BUNDLE", "SSL_CERT_FILE", "CURL_CA_BUNDLE"):
        v = os.environ.get(k)
        if v and os.path.exists(v):
            return v
    v = "/root/.ccr/ca-bundle.crt"   # CA of an HTTPS-intercepting proxy in some sandboxes (absent on normal machines)
    return v if os.path.exists(v) else None


def requests_verify():
    """Value for requests' `verify=`: the CA bundle path if one is configured, else True (certifi default)."""
    return ca_bundle() or True


def fetch(url: str, dest: Path | str, min_bytes: int = 1, retries: int = 4, timeout: int = 600) -> Path:
    """Download url -> dest (cached).  Uses curl so the session proxy/CA are honoured.

    Atomic (writes dest.part, then renames), retries with linear back-off, raises RuntimeError on failure.
    """
    import subprocess, time
    dest = Path(dest)
    if dest.exists() and dest.stat().st_size >= min_bytes:
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    rc, size = None, 0
    for i in range(retries):
        rc = subprocess.call(["curl", "-sSL", "-f", "--retry", "2", "-m", str(timeout),
                              "-A", "Mozilla/5.0 (research data pipeline)", "-o", str(tmp), url])
        size = tmp.stat().st_size if tmp.exists() else 0
        if rc == 0 and size >= min_bytes:
            tmp.rename(dest)
            return dest
        time.sleep(3 * (i + 1))
    tmp.unlink(missing_ok=True)
    raise RuntimeError(f"download failed after {retries} tries (curl exit {rc}, {size} bytes < {min_bytes}): {url}")
