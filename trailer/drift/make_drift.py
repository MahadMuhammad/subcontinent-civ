#!/usr/bin/env python3
"""Build the data for the trailer's continental-drift opener (trailer/overlay/drift.js).

Outputs (all in trailer/overlay/):
  drift.json         plate keyframes, block outlines, texture layout, the app's hex grid (for the hand-off) and the
                     app's home camera
  drift-earth.jpg    NASA Blue Marble (4096x2048 equirectangular) with the three moving blocks (Indian plate,
                     Antarctica, Australia) removed and filled with ocean: the "fixed" world
  drift-blocks.jpg   atlas of the moving blocks cut from the original Blue Marble (present-day position)
  drift-mask.png     4096x2048 8-bit: block id (0 fixed, 1 India, 2 Antarctica, 3 Australia) + 16 if water
  drift-relief.png   2048x1024 grayscale relief (Blue Marble topology) for hillshade and the Himalaya rise

Sources: Natural Earth 10m admin-0 countries (data/raw/naturalearth), NASA Blue Marble textures
(data/raw/bluemarble, public domain, credit "Blue Marble imagery: NASA Earth Observatory"), the app's hexes.json.

PLATE MOTION IS SIMPLIFIED: Africa (with Madagascar, Arabia) and Eurasia stay fixed in their present-day positions;
only three rigid blocks move: the Indian plate (India, Pakistan, Bangladesh, Nepal, Bhutan, Sri Lanka, Maldives as
present-day outlines, no "Greater India"), Antarctica and Australia. Their poses are hand-fitted to published
reconstructions (see KEYS below) so the story reads correctly to a general audience; they are not a
scientific plate model.

Usage: python3 trailer/drift/make_drift.py [--keys-only]
"""
import base64
import json
import math
import os
import sys

import geopandas as gpd
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from shapely.geometry import MultiPolygon, Polygon
from shapely.ops import unary_union

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'trailer', 'overlay')
NE = os.path.join(ROOT, 'data', 'raw', 'naturalearth', 'ne_10m_admin_0_countries')
BM = os.path.join(ROOT, 'data', 'raw', 'bluemarble')
HEXES = os.path.join(ROOT, 'app', 'public', 'data', 'hexes.json')
META = os.path.join(ROOT, 'app', 'public', 'data', 'meta.json')

W, H = 4096, 2048
BLOCKS = {  # id: (name, ADM0_A3 codes, max shelf distance in texture px)
    1: ('india', ['IND', 'PAK', 'BGD', 'NPL', 'BTN', 'LKA', 'MDV', 'KAS'], 34),
    2: ('antarctica', ['ATA'], 30),
    3: ('australia', ['AUS'], 30),
}

# ----------------------------------------------------------------------------------------------- plate keyframes
# Poses are rotations of the PRESENT-DAY block onto its position at that time, in a frame where Africa and
# Eurasia are fixed at their present positions (simplified). A pose is given either as
#   {'to': [lat, lon], 'az': deg}  move the block's reference point (REF) along a great circle to (lat, lon),
#                                  then turn it about that point by az degrees (positive = counter-clockwise
#                                  seen from space), or
#   {'pole': [lat, lon], 'ang': deg}  a finite (Euler) rotation, positive = counter-clockwise seen from above
#                                  the pole.
# Basis (simplified, hand-fitted):
#  * 140-120 Ma  Gondwana: India's west (Kerala-Karnataka) margin against Madagascar's east coast, its east
#    coast against East Antarctica (Enderby Land), the Seychelles/Gujarat corner to the north; India sits
#    rotated ~40 deg clockwise of today (e.g. Reeves 2014; Seton et al. 2012 / GPlates).
#  * 88 Ma  India leaves Madagascar (Marion hotspot rifting, ~88-84 Ma).
#  * 66 Ma  Deccan Traps erupt as India's west margin passes the Reunion hotspot next to the Seychelles.
#  * 55 Ma, 38 Ma, 10 Ma  positions after the USGS "This Dynamic Earth" India-drift figure (71/55/38/10 Ma):
#    India crosses the equator around 55 Ma, fastest plate motion (~15-20 cm/yr) between ~67 and 52 Ma.
#  * 50 Ma  initial contact with Asia, first in the north-west (diachronous closure: India is still turned a
#    little clockwise); the last ~5 deg of convergence after contact is shown as India pushing into Asia while
#    the Himalaya rise (the real ~2,000+ km of shortening and the subducted Greater India are not modelled).
#  * Antarctica and Australia: Gondwana fit for 140-120 Ma (Australia's south coast against Wilkes Land,
#    Antarctica's Dronning Maud Land coast against Mozambique), Antarctica back near its present position by
#    ~66 Ma, Australia leaving Antarctica ~45-40 Ma and moving north to today.
REF = {1: (22.0, 78.0), 2: (-80.0, 30.0), 3: (-25.0, 134.0)}
# Gondwana fit (140-120 Ma) from conjugate margin points, solved as a best-fit rotation (Kabsch):
#  India's west margin against Madagascar's east coast: Dharwar craton (Goa/Karwar) next to the Antongil block,
#  the southern tip (Madurai block) next to south-east Madagascar; Saurashtra towards the Seychelles bank
#  (then still between India and Madagascar's north). Targets sit ~1 deg offshore so the shelves just touch.
FIT_INDIA = [  # (India present lat, lon) -> (target lat, lon)
    ((15.2, 73.9), (-15.0, 51.4)),   # Goa -> off Antongil Bay
    ((12.9, 74.8), (-18.2, 50.6)),   # Mangalore -> off Toamasina
    ((9.9, 76.2), (-21.6, 49.4)),    # Kochi -> off Manakara
    ((8.1, 77.5), (-24.6, 48.3)),    # Kanyakumari -> off Taolagnaro
    ((20.9, 70.4), (-9.5, 53.0)),    # Saurashtra -> towards the Seychelles bank (weak)
]
#  East Antarctica against India's east coast (Napier complex/Enderby Land - Eastern Ghats, Lambert graben -
#  Mahanadi, Lutzow-Holm Bay - Sri Lanka) and Dronning Maud Land towards the Mozambique margin.
FIT_ANT = [  # (Antarctica present lat, lon) -> ('india', lat, lon) [a point of the fitted India] or (lat, lon)
    ((-67.0, 50.0), ('india', 14.5, 81.5)),   # Enderby Land -> off Nellore
    ((-69.0, 74.0), ('india', 19.5, 86.5)),   # Prydz Bay (Lambert graben) -> off the Mahanadi
    ((-69.3, 39.0), ('india', 7.5, 82.8)),    # Lutzow-Holm Bay -> off eastern Sri Lanka
    ((-70.3, 12.0), (-33.0, 39.0)),           # Dronning Maud Land -> Mozambique margin (weak)
]
#  Australia against Antarctica (Australian-Antarctic conjugate margins, together until ~45 Ma)
FIT_AUS_ANT = [  # (Australia present) -> (Antarctica present)
    ((-34.8, 115.5), (-65.5, 101.0)),  # Cape Leeuwin -> off the Shackleton Ice Shelf
    ((-32.5, 127.0), (-66.0, 120.5)),  # Great Australian Bight (west) -> Sabrina Coast
    ((-33.0, 134.5), (-66.3, 131.0)),  # Bight (east) -> Banzare Coast
    ((-37.5, 140.5), (-66.8, 140.0)),  # Otway / SE South Australia -> Adelie Land
    ((-43.5, 146.5), (-69.0, 153.0)),  # SW Tasmania -> George V / Oates Coast
]
WEIGHTS = {'india': [1, 1, 1, 1, 0.4], 'ant': [1, 1, 1, 0.35]}
# Keyframes per block. 'fit' = the Gondwana fit; {'fitshift': [dN, dE, az]} = the fit nudged; {'to', 'az'} as
# above; {'frac': f} = slerp between the Gondwana fit (0) and today (1); 'ant' = Australia riding on Antarctica.
KEYS = {
    1: [
        (140, 'fit'),
        (120, 'fit'),
        (88, {'fitshift': [0.6, 0.8, 1.0]}),        # just leaving Madagascar
        (66, {'to': [-7.0, 64.5], 'az': -27}),       # Saurashtra beside the Seychelles: Deccan over Reunion
        (55, {'to': [4.5, 70.5], 'az': -18}),        # crossing the equator, fastest motion
        (50, {'to': [12.8, 74.6], 'az': -11}),       # first contact (north-west first)
        (38, {'to': [16.6, 76.4], 'az': -6}),
        (10, {'to': [21.2, 77.7], 'az': -1}),
        (0, {'to': [22.0, 78.0], 'az': 0}),
    ],
    2: [(140, {'frac': 0}), (120, {'frac': 0.04}), (88, {'frac': 0.42}), (66, {'frac': 0.72}),
        (50, {'frac': 0.88}), (38, {'frac': 0.94}), (10, {'frac': 0.99}), (0, {'frac': 1})],
    3: [(140, 'ant'), (120, 'ant'), (88, 'ant'), (66, 'ant'), (50, 'ant'), (45, 'ant'),
        (38, {'frac': 0.25}), (20, {'frac': 0.62}), (10, {'frac': 0.84}), (0, {'frac': 1})],
}
# hotspot / event locations in the fixed frame
POINTS = {
    'reunion_66': [-8.0, 57.5],   # Deccan eruption site in the Africa-fixed frame (next to the Seychelles)
    'deccan_local': [18.5, 75.0],  # Deccan Traps (Western Ghats / Maharashtra), plate-local present-day
    'impact': [31.5, 79.5],        # where the collision flash goes (fixed frame, the NW-central Himalaya front)
}


def vec(lat, lon):
    la, lo = math.radians(lat), math.radians(lon)
    return np.array([math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la)])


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
    if 'pole' in pose:
        return quat_axis(vec(*pose['pole']), math.radians(pose['ang']))
    a, b = vec(*REF[bid]), vec(*pose['to'])
    c = np.cross(a, b)
    s, d = np.linalg.norm(c), float(np.dot(a, b))
    q1 = np.array([1.0, 0, 0, 0]) if s < 1e-12 else quat_axis(c, math.atan2(s, d))
    q2 = quat_axis(b, math.radians(pose.get('az', 0)))
    return qmul(q2, q1)


def kabsch(src, dst, w):
    """rotation matrix R minimising sum w |R s - d|^2 over unit vectors"""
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


def ll(v):
    return [round(math.degrees(math.asin(max(-1, min(1, v[2])))), 2), round(math.degrees(math.atan2(v[1], v[0])), 2)]


def solve_keys(verbose=True):
    """quaternion keyframes per block: {block id: [(Ma, q), ...]}"""
    R_ind = kabsch([vec(*s) for s, _ in FIT_INDIA], [vec(*d) for _, d in FIT_INDIA], WEIGHTS['india'])
    q_ind = mat_quat(R_ind)
    dst = [R_ind @ vec(d[1], d[2]) if d[0] == 'india' else vec(*d) for _, d in FIT_ANT]
    R_ant = kabsch([vec(*s) for s, _ in FIT_ANT], dst, WEIGHTS['ant'])
    q_ant = mat_quat(R_ant)
    aa_dst = [vec(*d) for _, d in FIT_AUS_ANT]
    R_aa = kabsch([vec(*s) for s, _ in FIT_AUS_ANT], aa_dst, [1] * len(FIT_AUS_ANT))

    def resid(R, pairs, dstv):
        return [round(math.degrees(math.acos(min(1, float(np.dot(R @ vec(*s), d))))) * 111.2) for (s, _), d in zip(pairs, dstv)]
    if verbose:
        print('fit residuals (km): india', resid(R_ind, FIT_INDIA, [vec(*d) for _, d in FIT_INDIA]),
              'antarctica', resid(R_ant, FIT_ANT, dst), 'australia-antarctica', resid(R_aa, FIT_AUS_ANT, aa_dst))
        print('India ref point at the Gondwana fit:', ll(R_ind @ vec(*REF[1])))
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
                    la, lo = ll(c)
                    tgt = vec(la + dn, lo + de)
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
            if verbose and b == 1:
                print(f'  India {ma:>3} Ma: ref point at {ll(quat_mat(q) @ vec(*REF[1]))}')
        out[b] = res
    return out


def keys_json():
    keys = solve_keys()
    return {BLOCKS[b][0]: [[ma] + [round(float(v), 6) for v in q] for ma, q in ks] for b, ks in keys.items()}


# ----------------------------------------------------------------------------------------------- rasterising
def to_px(lon, lat):
    return (lon + 180.0) / 360.0 * W, (90.0 - lat) / 180.0 * H


def polys_of(geom):
    if isinstance(geom, Polygon):
        return [geom]
    if isinstance(geom, MultiPolygon):
        return list(geom.geoms)
    return [g for g in getattr(geom, 'geoms', []) if isinstance(g, Polygon)]


def raster(geoms, value, img):
    dr = ImageDraw.Draw(img)
    for g in geoms:
        for p in polys_of(g):
            dr.polygon([to_px(x, y) for x, y in p.exterior.coords], fill=value)
            for hole in p.interiors:
                dr.polygon([to_px(x, y) for x, y in hole.coords], fill=0 if value != 0 else 1)


def hash01(a, b, c=0):  # port of app/src/map/geom.ts hash01 (int32 maths)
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


def build_grid():
    """The app's hex grid with each hex's colour as painter.ts baseColor() paints it (no lens, low zoom)."""
    cols = json.load(open(HEXES))['cols']
    meta = json.load(open(META))
    n = len(cols['q'])
    q, r = cols['q'], cols['r']
    idx = {(q[i], r[i]): i for i in range(n)}
    DQ, DR = [1, 1, 0, -1, -1, 0], [0, -1, -1, 0, 1, 1]
    nb = [[idx.get((q[i] + DQ[k], r[i] + DR[k]), -1) for k in range(6)] for i in range(n)]
    water = cols['water']
    # water depth BFS from land (data.ts)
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
    # edge distance of water hexes (derive.ts)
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
    elev = cols['elev']
    relief = cols['relief']
    z = [(-50 if water[i] else (elev[i] if elev[i] is not None else [150, 900, 3500][relief[i]])) for i in range(n)]
    shade = [1.0] * n
    for i in range(n):
        if water[i]:
            continue
        def zz(k):
            j = nb[i][k]
            return z[j] if j >= 0 else z[i]
        dz = (zz(4) + zz(3) * 0.7 + zz(5) * 0.3) / 2 - (zz(1) + zz(0) * 0.7 + zz(2) * 0.3) / 2
        shade[i] = max(0.72, min(1.22, 1 + math.tanh(-dz / 1400) * 0.28))
    terr = {k: parse_color(v['color']) for k, v in meta['terrain'].items()}
    FT = {'forest': ('#3f6b2c', 0.42), 'jungle': ('#245a2c', 0.55), 'marsh': ('#6b8f6a', 0.35),
          'mangrove': ('#2f6a55', 0.5), 'floodplains': ('#a9c26a', 0.28), 'oasis': ('#7fb36a', 0.18),
          'glacier': ('#e8f1f7', 0.75), 'reef': ('#6fd3c3', 0.25)}
    ROCK, DEEP, SEA_FOG = [139, 125, 107], [22, 62, 102], [24, 40, 56]
    coast, ocean = terr.get('coast', [90, 166, 200]), terr.get('ocean', [43, 106, 150])
    out = bytearray(n * 4)
    flags = bytearray(n)
    for i in range(n):
        w = water[i]
        jit = 1 + (hash01(q[i], r[i]) - 0.5) * 0.07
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
        else:
            tn = cols['terrain'][i]
            c = terr.get(tn, [180, 170, 100])
            ft = FT.get(cols['feature'][i])
            if ft:
                c = mix(c, parse_color(ft[0]), ft[1])
            if relief[i] == 2 and tn != 'snow':
                c = mix(c, ROCK, 0.62)
            e = elev[i]
            if relief[i] == 2 and (tn == 'snow' or (e is not None and e > 4500)):
                c = mix(c, [236, 240, 245], 0.55)
            elif relief[i] == 1:
                c = scl(c, 0.94)
            c = scl(c, shade[i] * jit)
        if not w or w == 3:
            al = 1.0
        else:
            ed = edge[i]
            if ed >= 4:
                al = 1.0
            else:
                t = (ed + 0.35) / 4.35
                al = t * t * (3 - 2 * t)
        out[i * 4:i * 4 + 4] = bytes([min(255, int(c[0])), min(255, int(c[1])), min(255, int(c[2])), round(al * 255)])
        # flags: bit0 land, bit1 in-scope land excluding the Maldives (home view box), bits2-7 elevation/100 m
        e = elev[i] if elev[i] is not None else 0
        flags[i] = (0 if w else 1) | (2 if (not w and cols['scope'][i] and cols['admin'][i] != 'MDV') else 0) | \
            (min(63, max(0, int(e // 150))) << 2)
    # rows of consecutive q (sorted by r then q)
    order = sorted(range(n), key=lambda i: (r[i], q[i]))
    runs, colb, flb = [], bytearray(), bytearray()
    for i in order:
        if runs and runs[-1][0] == r[i] and runs[-1][1] + runs[-1][2] == q[i]:
            runs[-1][2] += 1
        else:
            runs.append([r[i], q[i], 1])
        colb += out[i * 4:i * 4 + 4]
        flb.append(flags[i])
    # home view (app/src/ui/app.ts home(): fit mainland + Sri Lanka, 1920x1080, top pad 70, bottom 64, sides 40)
    xs = [cols['x'][i] for i in range(n) if flags[i] & 2]
    ys = [cols['y'][i] for i in range(n) if flags[i] & 2]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    Wv, Hv, top, bot, side = 1920, 1080, 70, 64, 40
    s = min((Wv - 2 * side) / (x1 - x0 + 20), (Hv - top - bot) / (y1 - y0 + 20))
    home = {'x': (x0 + x1) / 2, 'y': (y0 + y1) / 2 + ((top - bot) / 2) / s, 's': s, 'W': Wv, 'H': Hv}
    grid = {'D': 20, 'runs': runs, 'col': base64.b64encode(bytes(colb)).decode(),
            'flags': base64.b64encode(bytes(flb)).decode(), 'n': n}
    return grid, home


def main():
    if '--keys-only' in sys.argv:  # fast path while tuning: rewrite the keyframes of an existing drift.json
        fn = os.path.join(OUT, 'drift.json')
        data = json.load(open(fn))
        data['keys'] = keys_json()
        data['points'] = POINTS
        with open(fn, 'w') as f:
            json.dump(data, f, separators=(',', ':'))
        return
    gdf = gpd.read_file(NE)
    land_img = Image.new('L', (W, H), 0)
    raster(list(gdf.geometry), 1, land_img)
    land = np.asarray(land_img) > 0
    bid_img = Image.new('L', (W, H), 0)
    outlines = {}
    for bid, (name, codes, _) in BLOCKS.items():
        geoms = list(gdf[gdf.ADM0_A3.isin(codes)].geometry)
        raster(geoms, bid, bid_img)
        u = unary_union(geoms).simplify(0.12)
        polys = sorted(polys_of(u), key=lambda p: -p.area)
        keep = [p for p in polys if p.area > (0.6 if bid != 1 else 0.25)]
        outlines[name] = [[[round(x, 2), round(y, 2)] for x, y in p.exterior.coords] for p in keep]
    bid = np.asarray(bid_img).copy()
    bid[~land] = 0
    # shelf: shallow water (bright blue in Blue Marble) nearest to a block's land and within its distance
    earth = np.asarray(Image.open(os.path.join(BM, 'earth-blue-marble.jpg')).convert('RGB'))
    assert earth.shape[:2] == (H, W)
    dist, (iy, ix) = ndimage.distance_transform_edt(~land, return_indices=True)
    owner = bid[iy, ix]
    g = earth[..., 1].astype(np.int32)
    shallow = ndimage.binary_opening(g >= 46, iterations=1)
    for b, (_, _, maxd) in BLOCKS.items():
        sh = (~land) & (owner == b) & (dist <= maxd) & (shallow | (dist <= 3))
        # keep only shelf connected to the block's land
        lab, _ = ndimage.label(sh | (bid == b))
        keep = np.unique(lab[bid == b])
        sh &= np.isin(lab, keep[keep > 0])
        bid[sh] = b
    # soften the shelf edge into deep water by 2 px so the cut is not visible
    for b in BLOCKS:
        grow = ndimage.binary_dilation(bid == b, iterations=2) & (bid == 0) & ~land
        bid[grow] = b
    water = ~land
    mask = (bid + np.where(water, 16, 0)).astype(np.uint8)
    Image.fromarray(mask, 'L').save(os.path.join(OUT, 'drift-mask.png'), optimize=True)

    # fixed world: the blocks' footprints filled with surrounding deep ocean (normalised convolution)
    valid = (water & (bid == 0)).astype(np.float32)
    ef = earth.astype(np.float32)
    fill = np.zeros_like(ef)
    done = bid == 0  # only the blocks' footprints are filled
    filled = np.zeros(valid.shape, bool)
    for sig in [3, 6, 12, 24, 48, 96]:
        den = ndimage.gaussian_filter(valid, sig, mode=('nearest', 'wrap'))
        ok = (den > 0.15) & ~filled & ~done
        if ok.any():
            for k in range(3):
                num = ndimage.gaussian_filter(ef[..., k] * valid, sig, mode=('nearest', 'wrap'))
                fill[..., k][ok] = num[ok] / den[ok]
        filled |= ok
    rest = ~done & ~filled
    if rest.any():
        fill[rest] = ef[valid > 0].mean(0)
    # borrow fine sea-floor texture from open ocean 40 deg further east (wrapping) so the fill is not smooth
    donor = np.roll(ef, -int(W * 40 / 360), axis=1)
    detail = donor - ndimage.gaussian_filter(donor, (3, 3, 0))
    donor_ok = np.roll(valid, -int(W * 40 / 360), axis=1) > 0
    base = ef.copy()
    vac = bid > 0
    base[vac] = fill[vac] + np.where(donor_ok[vac][:, None], detail[vac] * 0.6, 0)
    # feather 3 px at the seam
    soft = ndimage.gaussian_filter(vac.astype(np.float32), 1.5)
    soft = np.clip(soft * 1.6, 0, 1)[..., None]
    base = ef * (1 - soft) + base * soft
    Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).save(os.path.join(OUT, 'drift-earth.jpg'), quality=86,
                                                                  optimize=True, progressive=True)
    # block atlas
    layout = {}
    rows = []
    for b, (name, _, _) in BLOCKS.items():
        ys, xs = np.nonzero(bid == b)
        x0, x1, y0, y1 = int(xs.min()) - 2, int(xs.max()) + 3, int(ys.min()) - 2, int(ys.max()) + 3
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
        rows.append((b, name, x0, y0, x1, y1))
    # antarctica spans the full width: first row; india + australia side by side below
    ant = [r for r in rows if r[1] == 'antarctica'][0]
    others = [r for r in rows if r[1] != 'antarctica']
    aw, ah = ant[4] - ant[2], ant[5] - ant[3]
    oh = max(r[5] - r[3] for r in others)
    AW = max(aw, sum(r[4] - r[2] for r in others))
    atlas = np.zeros((ah + oh, AW, 3), np.uint8)
    atlas[:ah, :aw] = earth[ant[3]:ant[5], ant[2]:ant[4]]
    layout['antarctica'] = {'id': ant[0], 'src': [ant[2], ant[3], aw, ah], 'dst': [0, 0]}
    ox = 0
    for b, name, x0, y0, x1, y1 in others:
        atlas[ah:ah + (y1 - y0), ox:ox + (x1 - x0)] = earth[y0:y1, x0:x1]
        layout[name] = {'id': b, 'src': [x0, y0, x1 - x0, y1 - y0], 'dst': [ox, ah]}
        ox += x1 - x0
    Image.fromarray(atlas).save(os.path.join(OUT, 'drift-blocks.jpg'), quality=88, optimize=True)
    topo = Image.open(os.path.join(BM, 'earth-topology.png')).convert('L')
    topo.save(os.path.join(OUT, 'drift-relief.png'), optimize=True)

    grid, home = build_grid()
    keys = keys_json()
    data = {
        'version': 1,
        'credit': 'Blue Marble imagery: NASA Earth Observatory. Outlines: Natural Earth.',
        'note': 'Simplified plate motion: Africa/Eurasia fixed; India, Antarctica and Australia as rigid blocks.',
        'tex': {'earth': 'drift-earth.jpg', 'blocks': 'drift-blocks.jpg', 'mask': 'drift-mask.png',
                'relief': 'drift-relief.png', 'W': W, 'H': H},
        'blocks': {name: {'id': b, 'ref': REF[b], 'atlas': layout[name], 'outline': outlines[name]}
                   for b, (name, _, _) in BLOCKS.items()},
        'keys': keys,
        'points': POINTS,
        'albers': {'lat1': 8, 'lat2': 32, 'lat0': 20, 'lon0': 80},
        'home': home,
        'grid': grid,
    }
    with open(os.path.join(OUT, 'drift.json'), 'w') as f:
        json.dump(data, f, separators=(',', ':'))
    for fn in ['drift.json', 'drift-earth.jpg', 'drift-blocks.jpg', 'drift-mask.png', 'drift-relief.png']:
        print(f'{fn}: {os.path.getsize(os.path.join(OUT, fn)) / 1024:.0f} KB')
    print('home', home)


if __name__ == '__main__':
    sys.exit(main())
