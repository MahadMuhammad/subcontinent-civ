#!/usr/bin/env python3
"""Build app/public/intro/drift.json: the data for the continental-drift intro film (app/src/ui/intro/drift.ts).

The film is painted in the map's own style: a flat hex map in the app's Albers plane
(+proj=aea +lat_1=8 +lat_2=32 +lat_0=20 +lon_0=80), the app's terrain palette and tile art, the app's fog.
It needs three kinds of hexes, all on one coarse pointy-top grid (spacing DC km, the app's axial convention
x = DC * (q + r/2), y = DC * sqrt(3)/2 * r, y north) so the moving slab snaps onto the world grid at the end:

  world     fixed land (Africa with Madagascar, Arabia, Eurasia, South-East Asia), hexed from Natural Earth
            admin-0 (data/raw/naturalearth) minus the Indian plate; terrain class per hex from NASA Blue Marble
            colours and the Blue Marble topology (data/raw/bluemarble, public domain)
  india     the Indian slab: the app's own land hexes (app/public/data/hexes.json, every in-scope land hex)
            aggregated onto the coarse grid, with the app's terrain, features and relief (majority / max)
  ant, aus  Antarctica and Australia as rigid blocks hexed in their own equal-area plane
plus the app's fine grid (every hex of hexes.json with the colour painter.ts baseColor() gives it at
low and at high zoom, and its alpha) for the last second, when the film resolves into the real map.

PLATE MOTION IS SIMPLIFIED (as in trailer/drift/make_drift.py, whose keyframes are kept): Africa and Eurasia
stay fixed; India, Antarctica and Australia move as rigid blocks. The spherical keyframe rotations are turned
into rigid 2D poses in the Albers plane (least-squares fit of the rotated block), with the Gondwana fit
re-solved in 2D on the conjugate margin points so the slab sits snug against Madagascar and Antarctica.
In this flat world India docks into its own present-day outline: first contact (50 Ma) is shown a little
south of today, turned a few degrees clockwise so the north-west touches first, and the last ~50 Ma of
convergence is the slab pushing home while the Himalaya rise (the real ~2,000 km of crustal shortening and
the subducted Greater India are not modelled).

Usage: python3 pipeline/80_drift/make_drift_hexes.py [--debug out.png]
"""
import base64
import gzip
import json
import math
import os
import sys

import geopandas as gpd
import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer
from shapely.geometry import Polygon

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'app', 'public', 'intro', 'drift.json')
NE = os.path.join(ROOT, 'data', 'raw', 'naturalearth', 'ne_10m_admin_0_countries')
BM = os.path.join(ROOT, 'data', 'raw', 'bluemarble')
HEXES = os.path.join(ROOT, 'app', 'public', 'data', 'hexes.json')
META = os.path.join(ROOT, 'app', 'public', 'data', 'meta.json')

DC = 72.0  # coarse hex spacing (km): ~10 px tiles at the film's scale on a 1080p screen
SQ3 = math.sqrt(3)
PLATE = ['IND', 'PAK', 'BGD', 'NPL', 'BTN', 'LKA', 'MDV', 'KAS']
WORLD_BOX = (-7600.0, 4900.0, -9400.0, 4700.0)  # x0, x1, y0, y1 (km, Albers) of the fixed world kept

ALB = Transformer.from_crs('EPSG:4326', '+proj=aea +lat_1=8 +lat_2=32 +lat_0=20 +lon_0=80 +datum=WGS84 +units=m +no_defs', always_xy=True)
ALB_INV = Transformer.from_crs('+proj=aea +lat_1=8 +lat_2=32 +lat_0=20 +lon_0=80 +datum=WGS84 +units=m +no_defs', 'EPSG:4326', always_xy=True)


def alb(lat, lon):
    x, y = ALB.transform(np.asarray(lon, float), np.asarray(lat, float))
    return np.asarray(x) / 1000.0, np.asarray(y) / 1000.0


def alb_inv(x, y):
    lon, lat = ALB_INV.transform(np.asarray(x, float) * 1000.0, np.asarray(y, float) * 1000.0)
    return np.asarray(lat), np.asarray(lon)


def laea(lat0, lon0):
    p = f'+proj=laea +lat_0={lat0} +lon_0={lon0} +datum=WGS84 +units=m +no_defs'
    return Transformer.from_crs('EPSG:4326', p, always_xy=True), Transformer.from_crs(p, 'EPSG:4326', always_xy=True)


# ----------------------------------------------------------------------------------------------- plate keyframes
# Copied from trailer/drift/make_drift.py (the photoreal version this film replaces); see its comments for the
# basis of every pose (Gondwana fit after Reeves 2014 / Seton et al. 2012, USGS "This Dynamic Earth" positions).
REF = {1: (22.0, 78.0), 2: (-80.0, 30.0), 3: (-25.0, 134.0)}
FIT_INDIA = [((15.2, 73.9), (-15.0, 51.4)), ((12.9, 74.8), (-18.2, 50.6)), ((9.9, 76.2), (-21.6, 49.4)),
             ((8.1, 77.5), (-24.6, 48.3)), ((20.9, 70.4), (-9.5, 53.0))]
FIT_ANT = [((-67.0, 50.0), ('india', 14.5, 81.5)), ((-69.0, 74.0), ('india', 19.5, 86.5)),
           ((-69.3, 39.0), ('india', 7.5, 82.8)), ((-70.3, 12.0), (-33.0, 39.0))]
FIT_AUS_ANT = [((-34.8, 115.5), (-65.5, 101.0)), ((-32.5, 127.0), (-66.0, 120.5)), ((-33.0, 134.5), (-66.3, 131.0)),
               ((-37.5, 140.5), (-66.8, 140.0)), ((-43.5, 146.5), (-69.0, 153.0))]
WEIGHTS = {'india': [1, 1, 1, 1, 0.4], 'ant': [1, 1, 1, 0.35]}
KEYS = {
    1: [(140, 'fit'), (120, 'fit'), (88, {'fitshift': [0.6, 0.8, 1.0]}), (66, {'to': [-7.0, 64.5], 'az': -27}),
        (55, {'to': [4.5, 70.5], 'az': -18}), (50, {'to': [12.8, 74.6], 'az': -11}), (38, {'to': [16.6, 76.4], 'az': -6}),
        (10, {'to': [21.2, 77.7], 'az': -1}), (0, {'to': [22.0, 78.0], 'az': 0})],
    2: [(140, {'frac': 0}), (120, {'frac': 0.04}), (88, {'frac': 0.42}), (66, {'frac': 0.72}),
        (50, {'frac': 0.88}), (38, {'frac': 0.94}), (10, {'frac': 0.99}), (0, {'frac': 1})],
    3: [(140, 'ant'), (120, 'ant'), (88, 'ant'), (66, 'ant'), (50, 'ant'), (45, 'ant'),
        (38, {'frac': 0.25}), (20, {'frac': 0.62}), (10, {'frac': 0.84}), (0, {'frac': 1})],
}


def vec(lat, lon):
    la, lo = math.radians(lat), math.radians(lon)
    return np.array([math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la)])


def unvec(v):
    v = np.asarray(v)
    return np.degrees(np.arcsin(np.clip(v[..., 2], -1, 1))), np.degrees(np.arctan2(v[..., 1], v[..., 0]))


def quat_axis(axis, ang):
    axis = axis / np.linalg.norm(axis)
    s = math.sin(ang / 2)
    return np.array([math.cos(ang / 2), axis[0] * s, axis[1] * s, axis[2] * s])


def qmul(a, b):
    w1, x1, y1, z1 = a
    w2, x2, y2, z2 = b
    return np.array([w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2, w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
                     w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2])


def pose_quat(bid, pose):
    a, b = vec(*REF[bid]), vec(*pose['to'])
    c = np.cross(a, b)
    s, d = np.linalg.norm(c), float(np.dot(a, b))
    q1 = np.array([1.0, 0, 0, 0]) if s < 1e-12 else quat_axis(c, math.atan2(s, d))
    q2 = quat_axis(b, math.radians(pose.get('az', 0)))
    return qmul(q2, q1)


def kabsch(src, dst, w):
    A = sum(wi * np.outer(d, s) for s, d, wi in zip(src, dst, w))
    U, _, Vt = np.linalg.svd(A)
    dd = np.sign(np.linalg.det(U @ Vt))
    return U @ np.diag([1, 1, dd]) @ Vt


def mat_quat(M):
    w = math.sqrt(max(0, 1 + M[0, 0] + M[1, 1] + M[2, 2])) / 2
    x = math.copysign(math.sqrt(max(0, 1 + M[0, 0] - M[1, 1] - M[2, 2])) / 2, M[2, 1] - M[1, 2])
    y = math.copysign(math.sqrt(max(0, 1 - M[0, 0] + M[1, 1] - M[2, 2])) / 2, M[0, 2] - M[2, 0])
    z = math.copysign(math.sqrt(max(0, 1 - M[0, 0] - M[1, 1] + M[2, 2])) / 2, M[1, 0] - M[0, 1])
    q = np.array([w, x, y, z])
    return q / np.linalg.norm(q)


def quat_mat(q):
    w, x, y, z = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
                     [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
                     [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]])


def slerp(q0, q1, u):
    d = float(np.dot(q0, q1))
    if d < 0:
        q1, d = -q1, -d
    if d > 0.9995:
        q = q0 + (q1 - q0) * u
        return q / np.linalg.norm(q)
    th = math.acos(d)
    return (math.sin((1 - u) * th) * q0 + math.sin(u * th) * q1) / math.sin(th)


def solve_keys():
    """quaternion keyframes per block {id: [(Ma, q)]} (= make_drift.solve_keys) and the fit rotations"""
    R_ind = kabsch([vec(*s) for s, _ in FIT_INDIA], [vec(*d) for _, d in FIT_INDIA], WEIGHTS['india'])
    q_ind = mat_quat(R_ind)
    dst = [R_ind @ vec(d[1], d[2]) if d[0] == 'india' else vec(*d) for _, d in FIT_ANT]
    R_ant = kabsch([vec(*s) for s, _ in FIT_ANT], dst, WEIGHTS['ant'])
    q_ant = mat_quat(R_ant)
    R_aa = kabsch([vec(*s) for s, _ in FIT_AUS_ANT], [vec(*d) for _, d in FIT_AUS_ANT], [1] * len(FIT_AUS_ANT))
    ident = np.array([1.0, 0, 0, 0])
    ant_q = {ma: slerp(q_ant, ident, pose['frac']) for ma, pose in KEYS[2]}

    def ant_at(ma):
        ks = KEYS[2]
        for (m0, _), (m1, _) in zip(ks, ks[1:]):
            if m1 <= ma <= m0:
                return slerp(ant_q[m0], ant_q[m1], (m0 - ma) / (m0 - m1))
        return ant_q[ks[-1][0]]
    q_aus45 = mat_quat(quat_mat(ant_at(45)) @ R_aa)
    out = {}
    for b, ks in KEYS.items():
        res = []
        for ma, pose in ks:
            if b == 1:
                if pose == 'fit':
                    q = q_ind
                elif 'fitshift' in pose:
                    dn, de, az = pose['fitshift']
                    c = R_ind @ vec(*REF[1])
                    la, lo = unvec(c)
                    tgt = vec(float(la) + dn, float(lo) + de)
                    ax = np.cross(c, tgt)
                    q = qmul(quat_axis(tgt, math.radians(az)),
                             qmul(quat_axis(ax, math.asin(min(1.0, float(np.linalg.norm(ax))))), q_ind))
                else:
                    q = pose_quat(1, pose)
            elif b == 2:
                q = ant_q[ma]
            else:
                q = mat_quat(quat_mat(ant_at(ma)) @ R_aa) if pose == 'ant' else slerp(q_aus45, ident, pose['frac'])
            if res and float(np.dot(res[-1][1], q)) < 0:
                q = -q
            res.append((ma, q))
        out[b] = res
    return out, R_ind


# ----------------------------------------------------------------------------------------------- 2D poses
def procrustes2(src, dst, w=None):
    """rigid 2D fit (rotation + translation, no scale): dst ~ R(th) (src - cs) + cd. Returns (th, cs, cd)."""
    src, dst = np.asarray(src, float), np.asarray(dst, float)
    w = np.ones(len(src)) if w is None else np.asarray(w, float)
    cs = (src * w[:, None]).sum(0) / w.sum()
    cd = (dst * w[:, None]).sum(0) / w.sum()
    a, b = src - cs, dst - cd
    num = (w * (a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0])).sum()
    den = (w * (a[:, 0] * b[:, 0] + a[:, 1] * b[:, 1])).sum()
    return math.atan2(num, den), cs, cd


def pose_at_pivot(th, cs, cd, pivot):
    """re-express a fit as: world = R(th) (local - pivot) + pos"""
    c, s = math.cos(th), math.sin(th)
    d = np.asarray(pivot) - cs
    return [float(cd[0] + c * d[0] - s * d[1]), float(cd[1] + s * d[0] + c * d[1]), th]


def apply_pose(p, pivot, pts):
    c, s = math.cos(p[2]), math.sin(p[2])
    d = np.asarray(pts, float) - pivot
    return np.stack([p[0] + c * d[:, 0] - s * d[:, 1], p[1] + s * d[:, 0] + c * d[:, 1]], 1)


# ----------------------------------------------------------------------------------------------- colours
def hash01(a, b, c=0):  # = app/src/map/geom.ts hash01 (int32 maths)
    def i32(x):
        x &= 0xFFFFFFFF
        return x - (1 << 32) if x >= (1 << 31) else x
    h = i32(a * 374761393 + b * 668265263 + c * 1442695041)
    u = h & 0xFFFFFFFF
    x = (u ^ (u >> 13)) & 0xFFFFFFFF
    h = i32(x * 1274126177)
    u = h & 0xFFFFFFFF
    u = (u ^ (u >> 16)) & 0xFFFFFFFF
    return u / 4294967296.0


def parse_color(s):
    s = s.lstrip('#')
    return [int(s[i:i + 2], 16) for i in (0, 2, 4)]


def mix(a, b, t):
    return [a[k] + (b[k] - a[k]) * t for k in range(3)]


def scl(a, f):
    return [min(255.0, a[k] * f) for k in range(3)]


FEATURE_TINT = {'forest': ('#3f6b2c', 0.42), 'jungle': ('#245a2c', 0.55), 'marsh': ('#6b8f6a', 0.35),
                'mangrove': ('#2f6a55', 0.5), 'floodplains': ('#a9c26a', 0.28), 'oasis': ('#7fb36a', 0.18),
                'glacier': ('#e8f1f7', 0.75), 'reef': ('#6fd3c3', 0.25)}
ROCK, DEEP, SEA_FOG = [139, 125, 107], [22, 62, 102], [24, 40, 56]
TERRAINS = ['grassland', 'plains', 'desert', 'tundra', 'snow', 'coast', 'ocean', 'lake']
FEATURES = ['none', 'forest', 'jungle', 'marsh', 'mangrove', 'floodplains', 'oasis', 'glacier', 'reef']


# ----------------------------------------------------------------------------------------------- hex helpers
DQ, DR = [1, 1, 0, -1, -1, 0], [0, -1, -1, 0, 1, 1]


def qr_of(x, y, D):
    x, y = np.asarray(x, float), np.asarray(y, float)
    rf = y / (D * SQ3 / 2.0)
    qf = x / D - rf / 2.0
    sf = -qf - rf
    q, r, s = np.round(qf), np.round(rf), np.round(sf)
    dq, dr, ds = np.abs(q - qf), np.abs(r - rf), np.abs(s - sf)
    m1 = (dq > dr) & (dq > ds)
    m2 = (~m1) & (dr > ds)
    q = np.where(m1, -r - s, q)
    r = np.where(m2, -q - s, r)
    return q.astype(np.int64), r.astype(np.int64)


def centre(q, r, D):
    return D * (np.asarray(q) + np.asarray(r) / 2.0), D * SQ3 / 2.0 * np.asarray(r)


def sample_offsets(D, n_ring=(6, 12)):
    """points spread over a hex (relative to its centre), for area fractions / colour sampling"""
    R = D / SQ3
    pts = [(0.0, 0.0)]
    for ring, n in zip((0.42, 0.8), n_ring):
        for k in range(n):
            a = 2 * math.pi * (k + 0.5 * (ring > 0.5)) / n
            pts.append((math.cos(a) * R * ring * 0.95, math.sin(a) * R * ring * 0.95))
    return np.array(pts)


def runs_of(cells):
    """[(q, r)] -> sorted order and run-length rows [[r, q0, n], ...] (rows north to south... any order)"""
    order = sorted(cells, key=lambda c: (c[1], c[0]))
    runs = []
    for q, r in order:
        if runs and runs[-1][0] == r and runs[-1][1] + runs[-1][2] == q:
            runs[-1][2] += 1
        else:
            runs.append([int(r), int(q), 1])
    return order, runs


def b64(b):
    return base64.b64encode(bytes(b)).decode()


# ----------------------------------------------------------------------------------------------- rasters
class Rasters:
    def __init__(self):
        self.bm = np.asarray(Image.open(os.path.join(BM, 'earth-blue-marble.jpg')).convert('RGB')).astype(np.float32)
        topo = np.asarray(Image.open(os.path.join(BM, 'earth-topology.png')).convert('L')).astype(np.float32)
        self.topo = topo
        self.BH, self.BW = self.bm.shape[:2]
        self.TH, self.TW = topo.shape

    def rgb(self, lat, lon):
        x = ((np.asarray(lon) + 180.0) / 360.0 * self.BW).astype(int) % self.BW
        y = np.clip(((90.0 - np.asarray(lat)) / 180.0 * self.BH).astype(int), 0, self.BH - 1)
        return self.bm[y, x]

    def elev(self, lat, lon):
        """Blue Marble topology grey level 0..255 (~ 0 .. 8,800 m, not linear: a relief map)"""
        x = ((np.asarray(lon) + 180.0) / 360.0 * self.TW).astype(int) % self.TW
        y = np.clip(((90.0 - np.asarray(lat)) / 180.0 * self.TH).astype(int), 0, self.TH - 1)
        return self.topo[y, x]


def classify(rgb, el, el_sd, lat, polar=False):
    """terrain class, feature, relief for a context hex from Blue Marble colour + relief (app palette names)"""
    r, g, b = rgb
    v = max(r, g, b)
    sat = (v - min(r, g, b)) / max(1.0, v)
    feature = 'none'
    if polar or (v > 200 and sat < 0.12):
        terr = 'snow'
    elif lat > 52 and g >= r * 0.9 and v < 120:
        terr, feature = 'tundra', 'forest'  # taiga
    elif r > g * 1.04 and v > 120:
        terr = 'desert' if (v > 150 and sat > 0.2) else 'plains'
    elif g > r * 1.02 and v < 75:
        terr, feature = 'grassland', 'jungle' if abs(lat) < 14 else 'forest'
    elif g > r * 0.98 and v < 105:
        terr = 'grassland'
        if v < 88:
            feature = 'forest'
    else:
        terr = 'plains'
    rel = 0
    if polar:  # the ice sheet is high everywhere: only rough ground (the Transantarctic range) is mountains
        return terr, feature, 2 if el_sd > 17 else 0
    if el > 140 or el_sd > 22:
        rel = 2
    elif el > 75 or el_sd > 10:
        rel = 1
    if rel == 2 and el > 165 and not polar and terr != 'snow':
        terr = 'tundra'  # high plateau (Tibet, Pamir): the app paints these tundra / snow
    return terr, feature, rel


def hex_color(terr_rgb, terr, feature, rel, snowy, shade, jit, lo=False):
    """= painter.ts baseColor() for land (lo: the low-zoom variant, R < 5)"""
    c = list(terr_rgb[terr])
    ft = FEATURE_TINT.get(feature)
    if ft:
        c = mix(c, parse_color(ft[0]), ft[1])
    if rel == 2 and terr != 'snow':
        c = mix(c, ROCK, 0.62 if lo else 0.5)
    if rel == 2 and lo:
        if snowy:
            c = mix(c, [236, 240, 245], 0.55)
    elif rel == 1:
        c = scl(c, 0.94)
    return scl(c, shade * jit)


def shade_of(z, nb):
    """painter/data.ts hillshade multiplier from neighbour elevations (z in m)"""
    n = len(z)
    out = np.ones(n)
    for i in range(n):
        def zz(k):
            j = nb[i][k]
            return z[j] if j >= 0 else z[i]
        dz = (zz(4) + zz(3) * 0.7 + zz(5) * 0.3) / 2 - (zz(1) + zz(0) * 0.7 + zz(2) * 0.3) / 2
        out[i] = max(0.72, min(1.22, 1 + math.tanh(-dz / 1400) * 0.28))
    return out


# ----------------------------------------------------------------------------------------------- the app grid
def load_app():
    cols = json.load(open(HEXES))['cols']
    meta = json.load(open(META))
    n = len(cols['q'])
    q, r = np.array(cols['q']), np.array(cols['r'])
    idx = {(int(q[i]), int(r[i])): i for i in range(n)}
    nb = [[idx.get((int(q[i]) + DQ[k], int(r[i]) + DR[k]), -1) for k in range(6)] for i in range(n)]
    return cols, meta, n, q, r, idx, nb


def fine_grid(cols, meta, n, q, r, nb):
    """the app's whole grid with each hex's colour at low (R < 5) and high zoom, as painter.ts paints it"""
    water = cols['water']
    depth = [0 if water[i] == 0 else 255 for i in range(n)]
    fr = [i for i in range(n) if water[i] == 0]
    d = 0
    while fr and d < 12:
        d += 1
        nx = []
        for i in fr:
            for j in nb[i]:
                if j >= 0 and depth[j] == 255:
                    depth[j] = d
                    nx.append(j)
        fr = nx
    edge = [255] * n
    fr = [i for i in range(n) if water[i] and any(j < 0 for j in nb[i])]
    for i in fr:
        edge[i] = 0
    dd = 1
    while fr and dd < 12:
        nx = []
        for i in fr:
            for j in nb[i]:
                if j >= 0 and water[j] and edge[j] == 255:
                    edge[j] = dd
                    nx.append(j)
        fr = nx
        dd += 1
    elev, relief = cols['elev'], cols['relief']
    z = [(-50 if water[i] else (elev[i] if elev[i] is not None else [150, 900, 3500][relief[i]])) for i in range(n)]
    shade = shade_of(z, nb)
    terr = {k: parse_color(v['color']) for k, v in meta['terrain'].items()}
    coast, ocean = terr.get('coast', [90, 166, 200]), terr.get('ocean', [43, 106, 150])
    lo_b, hi_b = bytearray(n * 4), bytearray(n * 3)
    for i in range(n):
        w = water[i]
        jit = 1 + (hash01(int(q[i]), int(r[i])) - 0.5) * 0.07
        if w:
            if w == 3:
                c = scl(terr.get(cols['terrain'][i], [76, 152, 194]), jit * 0.98)
            else:
                dep = depth[i]
                c = coast if dep <= 1 else mix(coast, ocean, 0.55) if dep == 2 else \
                    mix(ocean, DEEP, min(1, max(0, (dep - 3) / 3))) if dep < 6 else DEEP
                if cols['feature'][i] == 'reef':
                    c = mix(c, [111, 211, 195], 0.3)
                if edge[i] < 4:
                    c = mix(c, SEA_FOG, 0.5 * (1 - edge[i] / 4))
                c = scl(c, 1 + (jit - 1) * 0.5 * min(1, max(0, (5 - dep) / 3)))
            clo = chi = c
        else:
            tn = cols['terrain'][i]
            e = elev[i]
            snowy = tn == 'snow' or (e is not None and e > 4500)
            clo = hex_color(terr, tn, cols['feature'][i], relief[i], snowy, shade[i], jit, lo=True)
            chi = hex_color(terr, tn, cols['feature'][i], relief[i], snowy, shade[i], jit, lo=False)
        if not w or w == 3:
            al = 1.0
        else:
            ed = edge[i]
            if ed >= 4:
                al = 1.0
            else:
                t = (ed + 0.35) / 4.35
                al = t * t * (3 - 2 * t)
        lo_b[i * 4:i * 4 + 4] = bytes([min(255, int(clo[0])), min(255, int(clo[1])), min(255, int(clo[2])), round(al * 255)])
        hi_b[i * 3:i * 3 + 3] = bytes([min(255, int(chi[0])), min(255, int(chi[1])), min(255, int(chi[2]))])
    order = sorted(range(n), key=lambda i: (r[i], q[i]))
    runs, lo_o, hi_o = [], bytearray(), bytearray()
    for i in order:
        if runs and runs[-1][0] == r[i] and runs[-1][1] + runs[-1][2] == q[i]:
            runs[-1][2] += 1
        else:
            runs.append([int(r[i]), int(q[i]), 1])
        lo_o += lo_b[i * 4:i * 4 + 4]
        hi_o += hi_b[i * 3:i * 3 + 3]
    return {'D': 20, 'runs': runs, 'lo': b64(lo_o), 'hi': b64(hi_o)}


# ----------------------------------------------------------------------------------------------- main
def main():
    debug = sys.argv[sys.argv.index('--debug') + 1] if '--debug' in sys.argv else None
    keys, R_ind = solve_keys()
    cols, meta, n, q, r, idx, nb = load_app()
    terr_rgb = {k: parse_color(v['color']) for k, v in meta['terrain'].items()}
    X, Y = np.array(cols['x'], float), np.array(cols['y'], float)
    water = np.array(cols['water'])
    land = water == 0
    admin = cols['admin']
    PIV = np.array([float(v) for v in alb(*REF[1])])  # India's pivot: its reference point today (km)

    # ---- home box (app.ts scopeBox(true): in-scope land without the Maldives)
    hb = land & np.array([a != 'MDV' for a in admin]) & (np.array(cols['scope']) == 1)
    home_box = [float(X[hb].min()), float(X[hb].max()), float(Y[hb].min()), float(Y[hb].max())]

    # ---- Indian slab on the coarse grid
    cq, cr = qr_of(X, Y, DC)
    cells = {}
    for i in range(n):
        c = (int(cq[i]), int(cr[i]))
        cells.setdefault(c, []).append(i)
    per = (DC / 20.0) ** 2  # fine hexes per coarse hex
    slab = {}
    for c, members in cells.items():
        lm = [i for i in members if land[i]]
        if len(lm) / per >= 0.4:
            slab[c] = lm
    # islands that would vanish (Maldives atolls, Lakshadweep, small Andamans): keep their best cell
    lab = {}
    comp = 0
    for i in range(n):
        if not land[i] or i in lab:
            continue
        stack = [i]
        lab[i] = comp
        while stack:
            k = stack.pop()
            for j in nb[k]:
                if j >= 0 and land[j] and j not in lab:
                    lab[j] = comp
                    stack.append(j)
        comp += 1
    comp_cells = {}
    for i, cpt in lab.items():
        comp_cells.setdefault(cpt, {}).setdefault((int(cq[i]), int(cr[i])), []).append(i)
    for cpt, cc in comp_cells.items():
        if any(c in slab for c in cc):
            continue
        best = max(cc, key=lambda c: len(cc[c]))
        if len(cc[best]) >= 2:
            slab[best] = cc[best]
    s_cells = sorted(slab, key=lambda c: (c[1], c[0]))
    elev = cols['elev']
    s_z, s_attr = [], []
    for c in s_cells:
        lm = slab[c]
        def maj(col):
            cnt = {}
            for i in lm:
                cnt[cols[col][i]] = cnt.get(cols[col][i], 0) + 1
            return max(cnt, key=cnt.get), cnt
        tn, _ = maj('terrain')
        ft, fcnt = maj('feature')
        if ft == 'none':  # a forest covering a third of the cell still shows
            alt = [(v, k) for k, v in fcnt.items() if k != 'none']
            if alt and max(alt)[0] >= 0.34 * len(lm):
                ft = max(alt)[1]
        rels = [cols['relief'][i] for i in lm]
        rel = 2 if rels.count(2) >= 0.34 * len(lm) else 1 if (rels.count(1) + rels.count(2)) >= 0.4 * len(lm) else 0
        es = [elev[i] for i in lm if elev[i] is not None]
        e = float(np.mean(es)) if es else [150, 900, 3500][rel]
        emax = float(np.percentile(es, 75)) if es else e
        snowy = tn == 'snow' or emax > 4500 or (rel == 2 and e > 3800)
        if tn == 'coast':
            tn = 'plains'
        s_z.append(e)
        s_attr.append((tn, ft, rel, snowy, e))
    s_idx = {c: k for k, c in enumerate(s_cells)}
    s_nb = [[s_idx.get((c[0] + DQ[k], c[1] + DR[k]), -1) for k in range(6)] for c in s_cells]
    s_shade = shade_of(s_z, s_nb)

    # ---- the fixed world: Natural Earth land minus the Indian plate, on the coarse grid
    gdf = gpd.read_file(NE)
    gdf = gdf[~gdf.ADM0_A3.isin(['ATA', 'AUS'])]
    gdf = gdf.cx[-20:150, -60:70]
    # land rasters in the Albers plane (4 km pixels)
    PX = 4.0
    x0, x1, y0, y1 = WORLD_BOX
    RW, RH = int((x1 - x0) / PX) + 1, int((y1 - y0) / PX) + 1

    def ras(geoms):
        img = Image.new('L', (RW, RH), 0)
        dr = ImageDraw.Draw(img)
        for gm in geoms:
            ps = [gm] if isinstance(gm, Polygon) else list(getattr(gm, 'geoms', []))
            for p in ps:
                if not isinstance(p, Polygon):
                    continue
                lo, la = np.array(p.exterior.coords).T
                ok = (la > -75)
                if not ok.all():
                    continue
                ax, ay = alb(la, lo)
                dr.polygon(list(zip((ax - x0) / PX, (y1 - ay) / PX)), fill=1)
                for h in p.interiors:
                    lo, la = np.array(h.coords).T
                    ax, ay = alb(la, lo)
                    dr.polygon(list(zip((ax - x0) / PX, (y1 - ay) / PX)), fill=0)
        return np.asarray(img) > 0
    m_all = ras(list(gdf.geometry))
    m_plate = ras(list(gdf[gdf.ADM0_A3.isin(PLATE)].geometry))
    m_ctx = m_all & ~m_plate
    qa, qb = int(x0 / DC - y1 / (DC * SQ3)) - 2, int(x1 / DC - y0 / (DC * SQ3)) + 2
    ra, rb = int(y0 / (DC * SQ3 / 2)) - 1, int(y1 / (DC * SQ3 / 2)) + 1
    off = sample_offsets(DC)
    RAS = Rasters()
    w_cells, w_attr = [], []
    for rr in range(ra, rb + 1):
        for qq in range(qa, qb + 1):
            cx, cy = centre(qq, rr, DC)
            if not (x0 + DC < cx < x1 - DC and y0 + DC < cy < y1 - DC):
                continue
            px = ((cx + off[:, 0] - x0) / PX).astype(int)
            py = ((y1 - (cy + off[:, 1])) / PX).astype(int)
            f_ctx = m_ctx[py, px].mean()
            if (qq, rr) in slab:
                continue
            f_app = 0.0
            if f_ctx < 0.4:
                # border cells shared with the plate: give them to the world when the app grid does not have them
                f_all = m_all[py, px].mean()
                members = cells.get((qq, rr), [])
                f_app = sum(1 for i in members if land[i]) / per
                if not (f_all >= 0.5 and f_ctx >= f_app and f_ctx > 0.15):
                    continue
            la, lo = alb_inv(cx + off[:, 0], cy + off[:, 1])
            ok = m_ctx[py, px]
            rgb = RAS.rgb(la[ok], lo[ok]).mean(0)
            els = RAS.elev(la, lo)
            el, sd = float(np.mean(els)), float(np.std(els))
            terr, feat, rel = classify(rgb, el, sd, float(np.mean(la)))
            w_cells.append((qq, rr))
            w_attr.append((terr, feat, rel, el))
    # one pass of majority smoothing on the terrain class (the satellite colours speckle at this size)
    w_pos = {c: k for k, c in enumerate(w_cells)}
    sm = []
    for k, c in enumerate(w_cells):
        cnt = {}
        for e in range(6):
            j = w_pos.get((c[0] + DQ[e], c[1] + DR[e]))
            if j is not None:
                cnt[w_attr[j][0]] = cnt.get(w_attr[j][0], 0) + 1
        best = max(cnt, key=cnt.get) if cnt else w_attr[k][0]
        t0 = w_attr[k][0]
        sm.append(best if cnt.get(best, 0) >= 4 and cnt.get(t0, 0) <= 1 and t0 != 'snow' else t0)
    w_attr = [(sm[k],) + tuple(a[1:]) for k, a in enumerate(w_attr)]
    # world hillshade from the topology grey level (scaled to metres-ish)
    w_idx = {c: k for k, c in enumerate(w_cells)}
    w_nb = [[w_idx.get((c[0] + DQ[k], c[1] + DR[k]), -1) for k in range(6)] for c in w_cells]
    w_z = [a[3] * 14.0 for a in w_attr]
    w_shade = shade_of(w_z, w_nb)

    # ---- moving blocks hexed in their own equal-area planes
    def block(codes, lat0, lon0, polar):
        fwd, inv = laea(lat0, lon0)
        g = gpd.read_file(NE)
        g = g[g.ADM0_A3.isin(codes)]
        allx, ally = [], []
        polys = []
        for gm in g.geometry:
            ps = [gm] if isinstance(gm, Polygon) else list(gm.geoms)
            for p in ps:
                lo, la = np.array(p.exterior.coords).T
                bx, by = fwd.transform(lo, la)
                bx, by = bx / 1000.0, by / 1000.0
                polys.append(np.stack([bx, by], 1))
                allx += list(bx)
                ally += list(by)
        bx0, bx1, by0, by1 = min(allx), max(allx), min(ally), max(ally)
        W2, H2 = int((bx1 - bx0) / PX) + 3, int((by1 - by0) / PX) + 3
        img = Image.new('L', (W2, H2), 0)
        dr = ImageDraw.Draw(img)
        for p in polys:
            if len(p) >= 3:
                dr.polygon(list(zip((p[:, 0] - bx0) / PX, (by1 - p[:, 1]) / PX)), fill=1)
        m = np.asarray(img) > 0
        out_c, out_a = [], []
        for rr in range(int(by0 / (DC * SQ3 / 2)) - 1, int(by1 / (DC * SQ3 / 2)) + 2):
            for qq in range(int(bx0 / DC - by1 / (DC * SQ3)) - 2, int(bx1 / DC - by0 / (DC * SQ3)) + 3):
                cx, cy = centre(qq, rr, DC)
                px = ((cx + off[:, 0] - bx0) / PX).astype(int)
                py = ((by1 - (cy + off[:, 1])) / PX).astype(int)
                okk = (px >= 0) & (px < W2) & (py >= 0) & (py < H2)
                if not okk.any():
                    continue
                f = np.where(okk, m[np.clip(py, 0, H2 - 1), np.clip(px, 0, W2 - 1)], False).mean()
                if f < 0.4:
                    continue
                lo, la = inv.transform((cx + off[:, 0]) * 1000.0, (cy + off[:, 1]) * 1000.0)
                rgb = RAS.rgb(la, lo).mean(0)
                els = RAS.elev(la, lo)
                terr, feat, rel = classify(rgb, float(np.mean(els)), float(np.std(els)), float(np.mean(la)), polar=polar)
                out_c.append((qq, rr))
                out_a.append((terr, feat, rel, float(np.mean(els))))
        return out_c, out_a, fwd, inv
    ant_c, ant_a, ant_fwd, ant_inv = block(['ATA'], -90, 0, True)
    aus_c, aus_a, aus_fwd, aus_inv = block(['AUS'], -25, 134, False)

    def local_of(fwd, lat, lon):
        x, y = fwd.transform(np.asarray(lon, float), np.asarray(lat, float))
        return np.stack([np.asarray(x) / 1000.0, np.asarray(y) / 1000.0], -1)

    # ---- 2D poses per keyframe
    rng = np.random.default_rng(7)
    smp = rng.choice(np.nonzero(land)[0], 400, replace=False)
    s_local = np.stack([X[smp], Y[smp]], 1)
    s_lat, s_lon = alb_inv(X[smp], Y[smp])
    s_vec = np.stack([np.cos(np.radians(s_lat)) * np.cos(np.radians(s_lon)),
                      np.cos(np.radians(s_lat)) * np.sin(np.radians(s_lon)), np.sin(np.radians(s_lat))], 1)

    def fit_sphere(q4, vecs, local, pivot):
        rot = (quat_mat(q4) @ vecs.T).T
        la, lo = unvec(rot)
        dst = np.stack(alb(la, lo), 1)
        th, cs, cd = procrustes2(local, dst)
        return pose_at_pivot(th, cs, cd, pivot)

    # India at the Gondwana fit, solved in 2D on the conjugate margin points (snug against Madagascar)
    srcm = np.array([alb(*s) for s, _ in FIT_INDIA])
    dstm = np.array([alb(*d) for _, d in FIT_INDIA])
    th, cs, cd = procrustes2(srcm, dstm, WEIGHTS['india'])
    india_fit = pose_at_pivot(th, cs, cd, PIV)
    india = []
    for ma, q4 in keys[1]:
        p = fit_sphere(q4, s_vec, s_local, PIV)
        india.append([ma] + p)
    # blend the 2D fit in: exact at 140/120 Ma, fading out by 66 Ma
    sph_fit = india[0][1:]
    corr = np.array(india_fit) - np.array(sph_fit)
    for k in india:
        w = 1.0 if k[0] >= 120 else max(0.0, (k[0] - 66) / (120 - 66))
        for j in range(3):
            k[1 + j] += corr[j] * w
    # flat docking: first contact at 50 Ma a little south of today, turned clockwise (north-west first);
    # from there the slab pushes home. Keys after 50 Ma are replaced by this.
    CONTACT = [PIV[0] + 25.0, PIV[1] - 70.0, math.radians(-2.6)]
    india = [k for k in india if k[0] > 50] + [[50] + CONTACT, [0, float(PIV[0]), float(PIV[1]), 0.0]]

    # Antarctica: Gondwana fit re-solved in 2D against the fitted India + Mozambique margin
    ant_src = np.array([local_of(ant_fwd, *s) for s, _ in FIT_ANT])
    tgt = []
    for _, d in FIT_ANT:
        if d[0] == 'india':
            pt = np.array([alb(d[1], d[2])])
            tgt.append(apply_pose(india_fit, PIV, pt)[0])
        else:
            tgt.append(np.array(alb(*d)))
    th, cs, cd = procrustes2(ant_src, np.array(tgt), WEIGHTS['ant'])
    ANT_PIV = local_of(ant_fwd, -80.0, 30.0)
    ant_fit = pose_at_pivot(th, cs, cd, ANT_PIV)
    # resolve overlaps at the fit in the hex plane: India slides off Madagascar, Antarctica off India, until
    # they touch without covering each other (the 2D fit of a curved margin is only approximate)
    world_land = set(w_cells)
    # the western islands (Lakshadweep, Maldives) are young volcanic piles on the Reunion hotspot track: the
    # film shows them only after the Deccan eruption, and they do not count for the fit
    comp_of = {}
    for c0 in s_cells:
        if c0 in comp_of:
            continue
        comp_of[c0] = c0
        st = [c0]
        while st:
            c = st.pop()
            for k in range(6):
                nbc = (c[0] + DQ[k], c[1] + DR[k])
                if nbc in s_idx and nbc not in comp_of:
                    comp_of[nbc] = c0
                    st.append(nbc)
    sizes = {}
    for c, root in comp_of.items():
        sizes[root] = sizes.get(root, 0) + 1
    main_root = max(sizes, key=sizes.get)
    young = {c for c in s_cells if comp_of[c] != main_root and centre(c[0], c[1], DC)[0] < -150
             and centre(c[0], c[1], DC)[1] < -700}
    # the Andaman and Nicobar Islands sit on the Burma plate: they join the map only after the collision
    late = {c for c in s_cells if comp_of[c] != main_root and centre(c[0], c[1], DC)[0] > 1000}
    s_xy = np.array([centre(c[0], c[1], DC) for c in s_cells if c not in young and c not in late])
    a_xy = np.array([centre(c[0], c[1], DC) for c in ant_c])

    def cover(pose, piv, xy, target):
        tq, tr = qr_of(*apply_pose(pose, piv, xy).T, DC)
        return sum(1 for c in zip(tq.tolist(), tr.tolist()) if c in target)

    def slide(pose, piv, xy, target, away, tol=1):
        """approach along -away from 1,200 km out; stop one step before the blocks would overlap"""
        away = np.asarray(away, float) / np.linalg.norm(away)
        p = [pose[0] + away[0] * 1200.0, pose[1] + away[1] * 1200.0, pose[2]]
        for _ in range(300):
            nx = [p[0] - away[0] * 10.0, p[1] - away[1] * 10.0, p[2]]
            if cover(nx, piv, xy, target) > tol:
                break
            p = nx
        return p
    mad = np.array(alb(-19.0, 46.7))
    fit_ctr = apply_pose(india_fit, PIV, s_xy).mean(0)
    india_fit = slide(india_fit, PIV, s_xy, world_land, fit_ctr - mad, tol=5)
    for k in india:
        if k[0] >= 120:
            k[1:] = list(india_fit)
    i_cells = set(zip(*[v.tolist() for v in qr_of(*apply_pose(india_fit, PIV, s_xy).T, DC)]))
    young_idx = [k for k, c in enumerate(runs_order(s_cells)) if c in young]
    late_idx = [k for k, c in enumerate(runs_order(s_cells)) if c in late]
    ant_fit = slide(ant_fit, ANT_PIV, a_xy, i_cells, apply_pose(ant_fit, ANT_PIV, a_xy).mean(0) - fit_ctr)
    # Antarctica then drifts away (south, out of the picture); the sphere poses are not used for it: in the
    # Albers plane the polar region is too distorted for a rigid fit to mean anything
    away = apply_pose(ant_fit, ANT_PIV, a_xy).mean(0) - fit_ctr
    away = (away / np.linalg.norm(away) + np.array([0.0, -1.0])) / 2
    AWAY = {140: 0, 120: 40, 100: 160, 88: 700, 66: 2400, 50: 3500, 0: 5200}
    ant = [[ma, ant_fit[0] + away[0] * dd, ant_fit[1] + away[1] * dd, ant_fit[2] + math.radians(4) * dd / 5200]
           for ma, dd in AWAY.items()]
    # Australia rides on Antarctica (it left only ~45 Ma, long after it is out of the picture): its 2D pose is
    # Antarctica's composed with the Australia-on-Antarctica fit (local equal-area planes)
    u_smp = np.array([centre(c[0], c[1], DC) for c in aus_c])
    u_lon, u_lat = aus_inv.transform(u_smp[:, 0] * 1000.0, u_smp[:, 1] * 1000.0)
    u_vec = np.stack([np.cos(np.radians(u_lat)) * np.cos(np.radians(u_lon)),
                      np.cos(np.radians(u_lat)) * np.sin(np.radians(u_lon)), np.sin(np.radians(u_lat))], 1)
    AUS_PIV = local_of(aus_fwd, -25.0, 134.0)
    R_aa = kabsch([vec(*s) for s, _ in FIT_AUS_ANT], [vec(*d) for _, d in FIT_AUS_ANT], [1] * len(FIT_AUS_ANT))
    la, lo = unvec((R_aa @ u_vec.T).T)
    th, cs, cd = procrustes2(u_smp, local_of(ant_fwd, la, lo))
    aus_in_ant = pose_at_pivot(th, cs, cd, AUS_PIV)  # Australia local -> Antarctica local

    def compose(pa, pb):
        c, s = math.cos(pa[2]), math.sin(pa[2])
        d = np.array(pb[:2]) - ANT_PIV
        return [pa[0] + c * d[0] - s * d[1], pa[1] + s * d[0] + c * d[1], pa[2] + pb[2]]
    aus = [[k[0]] + compose(k[1:], aus_in_ant) for k in ant]
    aus_fit = aus[0][1:]
    aus_fit2 = slide(aus_fit, AUS_PIV, u_smp, i_cells | world_land,
                     apply_pose(aus_fit, AUS_PIV, u_smp).mean(0) - fit_ctr)
    for k in aus:
        k[1] += aus_fit2[0] - aus_fit[0]
        k[2] += aus_fit2[1] - aus_fit[1]
    print('young islands', len(young), 'slide', india_fit[:2])
    print('fit cover: india/world', cover(india_fit, PIV, s_xy, world_land), 'ant', cover(ant_fit, ANT_PIV, a_xy, i_cells))

    # ---- encode the coarse sets
    def enc_set(cells_, attrs, shade, jitkey, extra=None):
        order, runs = runs_of(cells_)
        pos = {c: k for k, c in enumerate(cells_)}
        col, att = bytearray(), bytearray()
        for c in order:
            k = pos[c]
            terr, feat, rel, snowy = attrs[k][:4]
            jit = 1 + (hash01(c[0], c[1], jitkey) - 0.5) * 0.07
            cc = hex_color(terr_rgb, terr, feat, rel, snowy, shade[k], jit)
            col += bytes([min(255, int(v)) for v in cc])
            # attr: bits 0-3 feature, 4-5 relief, 6 snowy, 7 = extra flag (india: rises with the Himalaya)
            fx = extra(c, k) if extra else 0
            att.append(FEATURES.index(feat) | (rel << 4) | (64 if snowy else 0) | (128 if fx else 0))
        tl = bytearray(TERRAINS.index(attrs[pos[c]][0]) for c in order)
        return {'runs': runs, 'col': b64(col), 'attr': b64(att), 'terr': b64(tl)}

    # India: the northern mountains (Himalaya, Karakoram, Hindu Kush edge) rise after the collision
    def rises(c, k):
        tn, ft, rel, snowy, e = s_attr[k]
        cx, cy = centre(c[0], c[1], DC)
        # the whole northern mountain belt (Himalaya, Karakoram, Hindu Kush, Sulaiman) and its snow
        return cy > 480 and (rel == 2 or (rel == 1 and cy > 1000) or tn in ('snow', 'tundra') or ft == 'glacier')
    india_set = enc_set(s_cells, [a[:4] for a in s_attr], s_shade, 0, rises)

    def low_of(c, tn, ft, jitkey):  # the lowland look of a cell before the Himalaya / Tibet rise
        jit = 1 + (hash01(c[0], c[1], jitkey) - 0.5) * 0.07
        lt = 'plains' if tn in ('snow', 'tundra', 'desert') else tn
        lf = 'none' if ft == 'glacier' else ft
        return bytes([min(255, int(v)) for v in hex_color(terr_rgb, lt, lf, 0, False, 1.0, jit)])
    india_set['low'] = b64(b''.join(low_of(c, s_attr[s_idx[c]][0], s_attr[s_idx[c]][1], 0)
                                    for c in runs_order(s_cells) if rises(c, s_idx[c])))
    w_snowy = [a[0] == 'snow' or (a[2] == 2 and a[3] > 175) for a in w_attr]

    def w_rises(c, k):
        cx, cy = centre(c[0], c[1], DC)
        return 900 < cy < 2700 and -1400 < cx < 2600 and w_attr[k][2] == 2
    world_set = enc_set(w_cells, [(a[0], a[1], a[2], s) for a, s in zip(w_attr, w_snowy)], w_shade, 3, w_rises)
    world_set['low'] = b64(b''.join(low_of(c, w_attr[w_idx[c]][0], w_attr[w_idx[c]][1], 3)
                                    for c in runs_order(w_cells) if w_rises(c, w_idx[c])))
    ant_set = enc_set(ant_c, [(a[0], a[1], a[2], True) for a in ant_a], np.ones(len(ant_c)), 5)
    aus_set = enc_set(aus_c, [(a[0], a[1], a[2], False) for a in aus_a], np.ones(len(aus_c)), 6)

    fine = fine_grid(cols, meta, n, q, r, nb)
    rnd = lambda v, k=2: round(float(v), k)
    data = {
        'version': 2,
        'note': 'Simplified plate motion: Africa/Eurasia fixed; India, Antarctica and Australia as rigid blocks. '
                'Outlines: Natural Earth. Terrain classes outside the map: NASA Blue Marble (public domain).',
        'albers': {'lat1': 8, 'lat2': 32, 'lat0': 20, 'lon0': 80},
        'D': DC,
        'terrain': TERRAINS, 'features': FEATURES,
        'homeBox': [rnd(v) for v in home_box],
        'bounds': meta['bounds'],
        'palette': {k: v['color'] for k, v in meta['terrain'].items()},
        'worldBox': list(WORLD_BOX),
        'pivots': {'india': [rnd(v) for v in PIV], 'ant': [rnd(v) for v in ANT_PIV], 'aus': [rnd(v) for v in AUS_PIV]},
        'poses': {name: [[k[0], rnd(k[1], 1), rnd(k[2], 1), rnd(k[3], 5)] for k in ks]
                  for name, ks in (('india', india), ('ant', ant), ('aus', aus))},
        'points': {name: [rnd(v, 1) for v in alb(*ll)] for name, ll in {
            'reunion': (-21.1, 55.5), 'deccan': (18.5, 75.0), 'madagascar': (-19.0, 46.7), 'africa': (2.0, 24.0),
            'arabia': (23.5, 45.0), 'asia': (44.0, 88.0), 'india': (21.5, 78.5), 'tethys': (8.0, 66.0),
            'indianOcean': (-12.0, 72.0), 'impact': (34.5, 74.5)}.items()},
        'young': young_idx, 'late': late_idx,
        'sets': {'india': india_set, 'world': world_set, 'ant': ant_set, 'aus': aus_set},
        'fine': fine,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    txt = json.dumps(data, separators=(',', ':'))
    with open(OUT, 'w') as f:
        f.write(txt)
    print(f'drift.json: {len(txt) / 1024:.0f} KB, gzip {len(gzip.compress(txt.encode())) / 1024:.0f} KB; '
          f'india {len(s_cells)} cells, world {len(w_cells)}, ant {len(ant_c)}, aus {len(aus_c)}, fine {n}')
    print('india poses', [[k[0], round(k[1]), round(k[2]), round(math.degrees(k[3]), 1)] for k in india])
    print('ant poses', [[k[0], round(k[1]), round(k[2]), round(math.degrees(k[3]), 1)] for k in ant])
    print('aus poses', [[k[0], round(k[1]), round(k[2]), round(math.degrees(k[3]), 1)] for k in aus])
    if debug:
        debug_png(debug, data)


def runs_order(cells_):
    return sorted(cells_, key=lambda c: (c[1], c[0]))


def debug_png(fn, data):
    """quick look: the fixed world + the blocks at a few keyframes (not used by the app)"""
    S = 0.08
    x0, x1, y0, y1 = WORLD_BOX
    W, H = int((x1 - x0) * S), int((y1 - y0) * S)
    img = Image.new('RGB', (W, H), (27, 31, 38))
    dr = ImageDraw.Draw(img)
    D = data['D']
    Rk = D / SQ3

    def cells(st):
        col = base64.b64decode(st['col'])
        k = 0
        for r_, q0, nn in st['runs']:
            for j in range(nn):
                yield q0 + j, r_, tuple(col[k * 3:k * 3 + 3])
                k += 1

    def draw(st, pose=None, piv=None):
        for qq, rr, c in cells(st):
            cx, cy = centre(qq, rr, D)
            if pose is not None:
                cx, cy = apply_pose(pose, piv, np.array([[cx, cy]]))[0]
            pts = [((cx + Rk * math.cos(math.radians(60 * k - 30)) - x0) * S,
                    (y1 - cy - Rk * math.sin(math.radians(60 * k - 30))) * S) for k in range(6)]
            dr.polygon(pts, fill=c)
    draw(data['sets']['world'])
    for name, ma in (('india', 140), ('india', 66), ('india', 50), ('ant', 140), ('aus', 140)):
        p = [k for k in data['poses'][name] if k[0] == ma][0]
        draw(data['sets'][name], p[1:], np.array(data['pivots'][name]))
    img.save(fn)


if __name__ == '__main__':
    sys.exit(main())
