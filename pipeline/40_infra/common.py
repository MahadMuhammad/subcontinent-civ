"""Shared helpers for the infra domain."""
import sys, json, re
from pathlib import Path
import numpy as np, pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa: E402

ROOT = H.ROOT
RAW = H.RAW
OUT = H.INTERIM / "infra"
OUT.mkdir(parents=True, exist_ok=True)
SCOPE = set(H.SCOPE_ISO3)
ISO2 = {"IN": "IND", "PK": "PAK", "BD": "BGD", "NP": "NPL", "BT": "BTN", "LK": "LKA", "MV": "MDV"}


def grid():
    return H.load_grid()


def attach_hex(df, lon="lon", lat="lat", scope_only=True):
    """Add hex_id, admin, in_scope from grid; optionally keep only in-scope hexes."""
    d = H.points_to_hex_df(df, lon=lon, lat=lat)
    g = grid()[["hex_id", "admin", "in_scope"]]
    d = d.merge(g, on="hex_id", how="left")
    if scope_only:
        d = d[d["in_scope"].fillna(False)]
    return d.reset_index(drop=True)


def base(typ):
    """Overture base extract as GeoDataFrame (EPSG:4326)."""
    import geopandas as gpd, shapely
    d = pd.read_parquet(RAW / "overture" / f"base_{typ}.parquet")
    g = gpd.GeoDataFrame(d.drop(columns="geometry"), geometry=shapely.from_wkb(d["geometry"].values), crs="EPSG:4326")
    return g


def tags(s):
    try:
        return json.loads(s) if isinstance(s, str) else {}
    except Exception:
        return {}


def to_albers(gdf):
    return gdf.to_crs(H.CRS_PROJ4)


def write_points(df, name):
    p = OUT / f"points_{name}.parquet"
    df = df.copy()
    for c in df.columns:
        if df[c].dtype == object:
            df[c] = df[c].where(df[c].notna(), None)
    df.to_parquet(p, index=False)
    print("wrote", p, len(df))
    return p


def nearest_join(a, b, max_km, cols, prefix=""):
    """For each row in a (lon/lat), nearest row in b within max_km (equirectangular approx)."""
    from scipy.spatial import cKDTree
    ax, ay = H.lonlat_to_xy(a["lon"].values, a["lat"].values)
    bx, by = H.lonlat_to_xy(b["lon"].values, b["lat"].values)
    if len(b) == 0:
        out = pd.DataFrame(index=a.index); out[[prefix + c for c in cols]] = np.nan; out[prefix + "dist_km"] = np.nan
        return out
    t = cKDTree(np.c_[bx, by])
    d, i = t.query(np.c_[ax, ay], distance_upper_bound=max_km * 1000)
    ok = np.isfinite(d)
    out = pd.DataFrame(index=a.index)
    for c in cols:
        v = np.full(len(a), None, dtype=object)
        v[ok] = b[c].values[i[ok]]
        out[prefix + c] = v
    out[prefix + "dist_km"] = np.where(ok, d / 1000, np.nan)
    return out


def snap_to_scope(df, max_km=25.0):
    """Points whose hex is not in scope (e.g. a port in a water hex) -> nearest in-scope hex within max_km."""
    from scipy.spatial import cKDTree
    g = grid()
    gs = g[g["in_scope"]]
    t = cKDTree(np.c_[gs["x"].values, gs["y"].values])
    d = df.copy()
    bad = ~d["in_scope"].fillna(False).astype(bool)
    if bad.any():
        x, y = H.lonlat_to_xy(d.loc[bad, "lon"].values, d.loc[bad, "lat"].values)
        dist, i = t.query(np.c_[x, y], distance_upper_bound=max_km * 1000)
        ok = np.isfinite(dist)
        idx = d.index[bad]
        d.loc[idx[ok], "hex_id"] = gs["hex_id"].values[i[ok]]
        d.loc[idx[ok], "admin"] = gs["admin"].values[i[ok]]
        d.loc[idx[ok], "in_scope"] = True
    d = d[d["in_scope"].fillna(False).astype(bool)]
    return d.reset_index(drop=True)


class HexRaster:
    """Rasterise polygons on a fixed Albers grid (res m) and sum covered area per hex.
    Pixel centres are assigned to hexes with H.xy_to_qr; 500 m pixels -> ~1386 per hex."""

    def __init__(self, res=500.0):
        g = grid()
        self.res = res
        self.x0 = float(g["x"].min() - 2 * H.HEX_D); self.x1 = float(g["x"].max() + 2 * H.HEX_D)
        self.y0 = float(g["y"].min() - 2 * H.HEX_D); self.y1 = float(g["y"].max() + 2 * H.HEX_D)
        self.w = int(np.ceil((self.x1 - self.x0) / res)); self.h = int(np.ceil((self.y1 - self.y0) / res))
        from rasterio.transform import from_origin
        self.T = from_origin(self.x0, self.y1, res, res)
        self._ids = None

    def new(self):
        return np.zeros((self.h, self.w), dtype=np.uint8)

    def burn(self, arr, geoms_albers, chunk=20000):
        from rasterio.features import rasterize
        geoms = [gg for gg in geoms_albers if gg is not None and not gg.is_empty]
        for i in range(0, len(geoms), chunk):
            rasterize(((gg, 1) for gg in geoms[i:i + chunk]), out=arr, transform=self.T, merge_alg=__import__("rasterio").enums.MergeAlg.replace)
        return arr

    def per_hex_km2(self, arr, name):
        rr, cc = np.nonzero(arr)
        x = self.x0 + (cc + 0.5) * self.res; y = self.y1 - (rr + 0.5) * self.res
        q, r = H.xy_to_qr(x, y)
        s = pd.DataFrame({"q": q, "r": r}).value_counts().rename(name).reset_index()
        s["hex_id"] = H.qr_to_id(s["q"].values, s["r"].values)
        s[name] = s[name] * (self.res ** 2) / 1e6
        return s.set_index("hex_id")[name]
