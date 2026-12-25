"""Frame shared by the light bakes: the map's own Albers plane (pipeline/lib/hexgrid.py), north up.

The frame covers every hex the site publishes plus half a hex, on whole multiples of the output pixel, so
x_km = X0 + (col + 0.5) * px and y_km = Y1 - (row + 0.5) * px. The bake runs on a finer grid with a margin,
because shadows and glow arrive from outside the picture.
"""
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa: E402

OUT_PX = 2.0     # km per output pixel
SUB = 3          # bake cells per output pixel along each axis (0.67 km)
MARGIN = 36      # output pixels of margin on every side while baking (72 km)
WORK = H.INTERIM / "light" / "cache"
WORK.mkdir(parents=True, exist_ok=True)
APP = H.ROOT / "app" / "public"


def published_hexes():
    c = json.load(open(APP / "data" / "hexes.json"))["cols"]
    q, r = np.array(c["q"]), np.array(c["r"])
    x, y = H.hex_center_xy(q, r)
    return q, r, x / 1000.0, y / 1000.0


def frame():
    """(x0, y1, cols, rows) of the whole map: west and north edges in km, size in output pixels."""
    _, _, x, y = published_hexes()
    x0 = np.floor((x.min() - 12) / OUT_PX) * OUT_PX
    x1 = np.ceil((x.max() + 12) / OUT_PX) * OUT_PX
    y0 = np.floor((y.min() - 12) / OUT_PX) * OUT_PX
    y1 = np.ceil((y.max() + 12) / OUT_PX) * OUT_PX
    return float(x0), float(y1), int(round((x1 - x0) / OUT_PX)), int(round((y1 - y0) / OUT_PX))


def bake_axes():
    """cell size (km) and centre coordinates (km) of the bake grid, margin included."""
    x0, y1, w, h = frame()
    c = OUT_PX / SUB
    xs = x0 - MARGIN * OUT_PX + (np.arange((w + 2 * MARGIN) * SUB) + 0.5) * c
    ys = y1 + MARGIN * OUT_PX - (np.arange((h + 2 * MARGIN) * SUB) + 0.5) * c
    return c, xs, ys


def crop(a):
    m = MARGIN * SUB
    return a[m:-m, m:-m]


def shrink(a):
    """box average from bake cells to output pixels (margin already cropped)"""
    h, w = a.shape[0] // SUB, a.shape[1] // SUB
    return a[: h * SUB, : w * SUB].reshape(h, SUB, w, SUB, *a.shape[2:]).mean(axis=(1, 3))


def region(mask, step=8):
    """smallest (row0, row1, col0, col1) holding every true pixel, on multiples of `step`"""
    r, c = np.flatnonzero(mask.any(1)), np.flatnonzero(mask.any(0))
    up = lambda v, m: min(m, -(-v // step) * step)  # noqa: E731
    return r[0] // step * step, up(r[-1] + 1, mask.shape[0]), c[0] // step * step, up(c[-1] + 1, mask.shape[1])
