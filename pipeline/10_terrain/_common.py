"""Shared helpers for the terrain domain (pipeline/10_terrain)."""
import os
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))   # -> pipeline/
from lib import hexgrid as H  # noqa: E402

OUT = H.INTERIM / "terrain"
PARTS = OUT / "parts"
OUT.mkdir(parents=True, exist_ok=True)
PARTS.mkdir(parents=True, exist_ok=True)
RAW = H.RAW

GDAL_ENV = dict(
    GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
    GDAL_HTTP_MULTIRANGE="YES",
    GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES",
    CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif,.TIF",
    GDAL_HTTP_MAX_RETRY="4",
    GDAL_HTTP_RETRY_DELAY="2",
    VSI_CACHE="TRUE",
    GDAL_CACHEMAX="256",
)
if os.path.exists("/root/.ccr/ca-bundle.crt"):
    GDAL_ENV["GDAL_CURL_CA_BUNDLE"] = "/root/.ccr/ca-bundle.crt"
    GDAL_ENV["CURL_CA_BUNDLE"] = "/root/.ccr/ca-bundle.crt"
for k, v in GDAL_ENV.items():
    os.environ.setdefault(k, v)


def grid():
    return H.load_grid()


def needed_cells(step=1.0, pad=0.25):
    """Set of (lat0, lon0) SW corners of `step`-degree cells touching any grid hex."""
    g = grid()
    cells = set()
    for dlon in (-pad, 0, pad):
        for dlat in (-pad, 0, pad):
            la = np.floor((g.lat.values + dlat) / step) * step
            lo = np.floor((g.lon.values + dlon) / step) * step
            cells.update(zip(la.astype(int), lo.astype(int)))
    return sorted(cells)


class HexAcc:
    """Accumulate per-hex statistics from (lon, lat, value) samples."""

    def __init__(self):
        self.idx = H._grid_index()
        n = len(self.idx)
        self.n = n
        self.sum = np.zeros(n); self.sq = np.zeros(n); self.cnt = np.zeros(n)
        self.max = np.full(n, -np.inf); self.min = np.full(n, np.inf)

    def hex_index(self, lon, lat):
        x, y = H.lonlat_to_xy(lon, lat)
        q, r = H.xy_to_qr(x, y)
        return self.idx.get_indexer(H.qr_to_id(q, r))
