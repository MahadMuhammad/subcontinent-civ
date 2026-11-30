"""Generate DEV FIXTURES for the front end (loaded only with ?fixtures=1).

These are NOT real data.  They follow the app/public/data schema so City View, Advisors,
Explorer, wonders, feature layers, lenses and rivers can be built before the real
pipeline output exists.  Values are synthetic (smooth fields + noise); names of
well-known places are used only to make the fixtures easy to eyeball.

Run:  python3 app/dev-fixtures/make_fixtures.py
Reads app/public/data/{hexes,cities,meta}.json, writes app/dev-fixtures/*.json
"""
import json
import math
from pathlib import Path

import numpy as np
from pyproj import Transformer

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "public" / "data"
rng = np.random.default_rng(42)

meta = json.loads((DATA / "meta.json").read_text())
hx = json.loads((DATA / "hexes.json").read_text())
cities = json.loads((DATA / "cities.json").read_text())
C = hx["cols"]
N = hx["n"]
X = np.array(C["x"], float)
Y = np.array(C["y"], float)
Q = np.array(C["q"], int)
R = np.array(C["r"], int)
water = np.array(C["water"], int)
scope = np.array(C["scope"], int)
admin = np.array(C["admin"], object)
inv = Transformer.from_crs(meta["hex"]["proj"], "EPSG:4326", always_xy=True)
fwd = Transformer.from_crs("EPSG:4326", meta["hex"]["proj"], always_xy=True)
LON, LAT = inv.transform(X * 1000, Y * 1000)
land = water == 0
key = {(q, r): i for i, (q, r) in enumerate(zip(Q, R))}
DIRS = [(1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1)]


def xy(lon, lat):
    x, y = fwd.transform(lon, lat)
    return round(x / 1000, 2), round(y / 1000, 2)


def hexat(x, y):
    S = 20 / math.sqrt(3)
    qf = (math.sqrt(3) / 3 * x - y / 3) / S
    rf = (2 / 3 * y) / S
    sf = -qf - rf
    q, r, s = round(qf), round(rf), round(sf)
    dq, dr, ds = abs(q - qf), abs(r - rf), abs(s - sf)
    if dq > dr and dq > ds:
        q = -r - s
    elif dr > ds:
        r = -q - s
    return f"{q}_{r}"


def noise(scale, seed):
    """cheap smooth value noise on lon/lat"""
    r2 = np.random.default_rng(seed)
    out = np.zeros(N)
    for k in range(6):
        a, b = r2.uniform(0.3, 1.2, 2) / scale
        ph = r2.uniform(0, 6.28, 2)
        out += np.sin(LON * a + ph[0]) * np.cos(LAT * b + ph[1])
    return out / 3


def dist_to_poly(pts):
    pts = np.array(pts)
    best = np.full(N, 1e9)
    for (x1, y1), (x2, y2) in zip(pts[:-1], pts[1:]):
        dx, dy = x2 - x1, y2 - y1
        t = np.clip(((LON - x1) * dx + (LAT - y1) * dy) / (dx * dx + dy * dy), 0, 1)
        d = np.hypot(LON - (x1 + t * dx), LAT - (y1 + t * dy))
        best = np.minimum(best, d)
    return best


# ---------------------------------------------------------------- terrain overlay
himalaya = [(71, 36.5), (74, 35.5), (77, 33.5), (79, 31), (81, 30), (84, 28.6), (88, 28), (92, 28), (95, 28.5), (97, 28)]
karakoram = [(74, 36.5), (76.5, 35.7), (78, 35)]
ghats_w = [(73.2, 21), (73.6, 18), (74.2, 15), (75.5, 12), (76.8, 10), (77.3, 8.5)]
ghats_e = [(85, 20.5), (83, 18.5), (80.5, 16.5), (79, 14), (78.5, 12)]
sulaiman = [(70.5, 32.5), (69.5, 30.5), (67.5, 28.5), (66.5, 26.5)]
aravalli = [(72.7, 24.5), (74, 26), (75.5, 27.5), (76.8, 28.3)]
vindhya = [(75, 22.8), (78, 23.2), (81, 23.5), (83.5, 23.3)]
ne_hills = [(93, 27), (94.5, 25.5), (93, 24), (92.7, 22.5)]
lk_hills = [(80.6, 7.4), (80.8, 6.9)]

dH = dist_to_poly(himalaya)
dK = dist_to_poly(karakoram)
n1 = noise(2.0, 1)
n2 = noise(1.0, 2)
relief = np.zeros(N, int)
relief[(dH < 1.4 + 0.4 * n1) | (dK < 1.0)] = 2
relief[(relief == 0) & ((dH < 2.4 + 0.5 * n1) | (LAT > 34.5) | (LON < 70) & (LAT > 31))] = 1
for poly, w in [(ghats_w, 0.55), (ghats_e, 0.45), (sulaiman, 0.9), (aravalli, 0.45), (vindhya, 0.6), (ne_hills, 0.8), (lk_hills, 0.35)]:
    d = dist_to_poly(poly)
    relief[(relief == 0) & (d < w + 0.25 * n2)] = 1
    relief[(d < w * 0.35) & (n2 > 0.4)] = 2
# Tibetan plateau: hills
relief[(LAT > 31) & (LON > 79) & (relief == 0)] = 1
# Deccan scattered hills
relief[(relief == 0) & (LAT < 22) & (LAT > 12) & (n2 > 0.75)] = 1
relief[~land] = 0

elev = np.where(relief == 2, 4200 + 1500 * n1, np.where(relief == 1, 1200 + 500 * n2, 150 + 250 * (n2 + 1)))
elev[(LAT > 31) & (LON > 79)] += 3000
elev[(LAT > 29) & (LON > 84) & (LAT > 28.5)] += 800
elev = np.where(land, np.maximum(elev, 2), np.nan)

terrain = np.array(C["terrain"], object)
t = np.full(N, "plains", object)
t[(LAT > 22) & (LON > 77) & (LON < 92)] = "grassland"   # Gangetic plain + Bengal
t[(LON > 88)] = "grassland"
t[(LAT < 14)] = "grassland"
t[(LON > 69) & (LON < 74.5) & (LAT > 24) & (LAT < 29.5) & (n2 < 0.6)] = "desert"   # Thar
t[(LON < 69.5) & (LAT > 25) & (LAT < 30.5)] = "desert"   # Balochistan
t[(LON < 66.5)] = "desert"
t[(LON > 72) & (LON < 76) & (LAT > 29) & (LAT < 32.5)] = "grassland"  # Punjab
t[(relief == 2) & (elev > 4500)] = "snow"
t[(LAT > 31) & (LON > 78)] = "tundra"
t[(LAT > 33.5) & (LON > 75) & (LON < 80)] = "tundra"
t[(elev > 5300)] = "snow"
t[water == 1] = "coast"
t[water == 2] = "ocean"
t[water == 3] = "lake"

feature = np.full(N, "none", object)
nf = noise(0.7, 3)
forest_zone = ((LON > 80) & (LON < 87) & (LAT > 18) & (LAT < 24.5)) | ((dist_to_poly(ghats_w) < 0.7)) | ((LON > 89) & (LAT > 26.2) & (LAT < 28.3)) | ((LAT < 27.5) & (LAT > 21) & (LON > 91.5))
feature[land & forest_zone & (nf > -0.2) & (t != "snow")] = "forest"
jungle_zone = ((LON > 91.5) & (LAT < 27.5) & (LAT > 21)) | ((LAT < 11) & (LON < 77.5) & (LON > 75.5)) | ((LAT < 7.5) & (LON < 80.6) & (LON > 79.8))
feature[land & jungle_zone & (nf > -0.1)] = "jungle"
feature[land & (relief == 1) & (LAT > 27) & (LAT < 31) & (LON > 77) & (nf > 0.1)] = "forest"
# Sundarbans mangroves
sund = (LON > 88.0) & (LON < 89.9) & (LAT > 21.4) & (LAT < 22.4)
feature[land & sund] = "mangrove"
# Rann of Kutch marsh
feature[land & (LON > 68.5) & (LON < 71.3) & (LAT > 23.4) & (LAT < 24.4)] = "marsh"
feature[land & (LON > 90.6) & (LON < 91.6) & (LAT > 24) & (LAT < 25)] = "marsh"   # Haor
# floodplains along a few rivers
rivers_ll = {
    "Ganga": [(78.9, 30.0), (78.2, 29.0), (79.5, 27.2), (80.4, 26.6), (81.9, 25.4), (83.0, 25.3), (85.2, 25.6), (87.1, 25.3), (88.0, 24.4), (88.7, 23.2), (89.6, 22.6), (90.3, 22.0)],
    "Yamuna": [(78.4, 31.0), (77.6, 30.2), (77.2, 28.6), (78.0, 27.2), (79.5, 26.2), (81.9, 25.4)],
    "Indus": [(79.5, 32.5), (77.6, 34.1), (75.5, 35.4), (74.0, 35.8), (72.8, 34.0), (72.2, 33.0), (71.5, 31.5), (70.8, 30.0), (69.3, 28.4), (68.4, 26.5), (68.3, 25.2), (67.6, 24.1)],
    "Sutlej": [(81.0, 31.0), (78.5, 31.6), (76.5, 31.2), (75.0, 31.0), (73.5, 30.0), (71.5, 29.3), (70.8, 29.0)],
    "Chenab": [(76.8, 32.8), (74.8, 33.1), (73.8, 32.3), (72.7, 31.4), (71.5, 30.0), (71.2, 29.3)],
    "Jhelum": [(75.3, 33.7), (74.4, 34.2), (73.5, 33.4), (73.2, 32.6), (72.2, 31.3)],
    "Brahmaputra": [(82.0, 30.4), (85.0, 29.3), (89.0, 29.3), (92.0, 29.2), (94.7, 29.5), (95.4, 28.2), (94.6, 27.4), (93.0, 26.6), (91.7, 26.2), (89.9, 26.0), (89.7, 24.5), (90.6, 23.4), (90.6, 22.6)],
    "Godavari": [(73.6, 19.9), (75.5, 19.5), (77.5, 18.9), (79.5, 18.7), (80.6, 17.8), (81.8, 16.6), (82.3, 16.5)],
    "Krishna": [(73.7, 17.9), (74.6, 16.6), (76.2, 16.3), (78.2, 16.0), (80.0, 16.6), (80.9, 15.8)],
    "Narmada": [(81.7, 22.7), (80.0, 23.1), (77.8, 22.6), (75.6, 22.1), (73.5, 21.8), (72.7, 21.6)],
    "Mahanadi": [(81.9, 20.6), (82.5, 21.6), (83.9, 21.4), (85.4, 20.4), (86.6, 20.3)],
    "Kaveri": [(75.7, 12.4), (76.6, 12.3), (77.6, 12.0), (78.7, 10.9), (79.8, 10.9)],
    "Tapti": [(78.2, 21.8), (76.2, 21.2), (74.6, 21.3), (72.7, 21.1)],
    "Ghaghara": [(81.3, 29.5), (81.6, 28.0), (82.5, 26.8), (84.6, 25.7)],
    "Kosi": [(87.2, 27.8), (87.0, 26.5), (87.2, 25.4)],
    "Padma–Meghna": [(91.7, 24.9), (91.1, 24.0), (90.7, 23.2), (90.6, 22.6)],
    "Mahaweli": [(80.7, 7.0), (81.0, 7.6), (81.2, 8.5)],
}
river = np.zeros(N, int)
rivers_lines = []
for name, pts in rivers_ll.items():
    coords = [list(xy(lo, la)) for lo, la in pts]
    # densify + jitter for a natural look
    dense = []
    for (x1, y1), (x2, y2) in zip(coords[:-1], coords[1:]):
        n = max(2, int(math.hypot(x2 - x1, y2 - y1) / 8))
        for k in range(n):
            f = k / n
            j = 3.5 * math.sin(f * 7 + x1 * 0.05) * (0 < k)
            dense.append([round(x1 + (x2 - x1) * f + j, 2), round(y1 + (y2 - y1) * f - j, 2)])
    dense.append(coords[-1])
    major = name in ("Ganga", "Indus", "Brahmaputra", "Godavari", "Krishna", "Padma–Meghna")
    rivers_lines.append({"name": name, "props": {"order": 7 if major else 5, "discharge_m3s": int(rng.uniform(500, 20000))}, "coords": dense})
    for x, y in dense:
        i = key.get(tuple(map(int, hexat(x, y).split("_"))))
        if i is not None and land[i]:
            river[i] = 1
            if major and relief[i] == 0 and feature[i] == "none" and t[i] not in ("desert", "snow"):
                feature[i] = "floodplains"
        elif i is not None and t[i] == "desert" and relief[i] == 0:
            pass
# desert floodplains along the Indus too
for x, y in rivers_lines[2]["coords"]:
    i = key.get(tuple(map(int, hexat(x, y).split("_"))))
    if i is not None and land[i] and relief[i] == 0:
        feature[i] = "floodplains"
feature[land & (t == "snow") & (relief == 2) & (nf > 0.2)] = "glacier"
feature[land & (t == "desert") & (nf > 1.15)] = "oasis"
# reefs: water hexes near Maldives / Lakshadweep / Gulf of Mannar
reef_zone = ((LON > 72.5) & (LON < 74) & (LAT > -1) & (LAT < 7.5)) | ((LON > 71.5) & (LON < 74) & (LAT > 8) & (LAT < 12.5)) | ((LON > 78.8) & (LON < 79.6) & (LAT > 8.7) & (LAT < 9.4))
feature[(water == 1) & reef_zone] = "reef"

# ---------------------------------------------------------------- districts (synthetic)
inscope = np.where(land & (scope == 1))[0]
seeds = []
for c in ["IND", "PAK", "BGD", "NPL", "BTN", "LKA", "MDV"]:
    m = inscope[admin[inscope] == c]
    if len(m) == 0:
        continue
    k = {"IND": 640, "PAK": 140, "BGD": 64, "NPL": 77, "BTN": 20, "LKA": 25, "MDV": 6}[c]
    k = min(k, max(1, len(m) // 2))
    pick = rng.choice(m, size=k, replace=False)
    for p in pick:
        seeds.append((p, c))
seed_idx = np.array([s[0] for s in seeds])
seed_c = np.array([s[1] for s in seeds])
district = np.full(N, -1, int)
for c in np.unique(seed_c):
    m = inscope[admin[inscope] == c]
    sids = np.where(seed_c == c)[0]
    sx, sy = X[seed_idx[sids]], Y[seed_idx[sids]]
    d = (X[m, None] - sx[None]) ** 2 + (Y[m, None] - sy[None]) ** 2
    district[m] = sids[np.argmin(d, axis=1)]
# drop empty districts / re-index
used = np.unique(district[district >= 0])
remap = {o: i for i, o in enumerate(used)}
district = np.array([remap.get(d, -1) for d in district])
ND = len(used)
seed_idx = seed_idx[used]
seed_c = seed_c[used]

admin1_of = {}
for c in cities:
    admin1_of.setdefault(c["country"], []).append((c["x"], c["y"], c["admin1"]))


def nearest_admin1(c, x, y):
    lst = admin1_of.get(c, [])
    if not lst:
        return {"BTN": "Bhutan", "MDV": "Maldives"}.get(c, "—")
    return min(lst, key=lambda a: (a[0] - x) ** 2 + (a[1] - y) ** 2)[2]


dn1 = noise(3.0, 7)
dn2 = noise(1.5, 8)
cnt = np.bincount(district[district >= 0], minlength=ND)
dX = X[seed_idx]
dY = Y[seed_idx]
dlat = LAT[seed_idx]
dlon = LON[seed_idx]
names, admin1s = [], []
city_pts = np.array([[c["x"], c["y"], c["pop"]] for c in cities])
for i in range(ND):
    nm = None
    dd = (city_pts[:, 0] - dX[i]) ** 2 + (city_pts[:, 1] - dY[i]) ** 2
    j = int(np.argmin(dd))
    if dd[j] < 40 ** 2:
        nm = cities[j]["name"]
    names.append((nm or f"Fixture {i:03d}") + " (fx)")
    admin1s.append(nearest_admin1(seed_c[i], dX[i], dY[i]))

dens = np.exp(5.5 + 1.2 * dn1[seed_idx] + 0.6 * rng.normal(size=ND))
dens[(dlat > 31) & (dlon > 76)] *= 0.02
dens[seed_c == "BGD"] *= 3.5
area = cnt * 346.4
pop = np.round(dens * area * rng.uniform(0.7, 1.4, ND))
for c in cities:
    j = district[key.get(tuple(map(int, c["hex"].split("_"))), 0)]
    if j >= 0:
        pop[j] += c["pop"] * 0.9
lit = np.clip(65 + 12 * dn2[seed_idx] + 6 * rng.normal(size=ND) + np.where(np.isin(seed_c, ["LKA", "MDV"]), 20, 0) - np.where(seed_c == "PAK", 8, 0), 25, 99)
urban = np.clip(0.2 + 0.25 * np.log10(np.maximum(pop, 1) / 1e6 + 1) + 0.1 * rng.normal(size=ND), 0.02, 0.99)
gdp_pc = np.round(np.exp(7.3 + 0.9 * urban + 0.3 * rng.normal(size=ND) + np.where(seed_c == "MDV", 1.5, 0) + np.where(seed_c == "LKA", 0.6, 0)))
rel = rng.dirichlet([6, 2, 0.3, 0.2, 0.2, 0.1, 0.2], ND)
rel[seed_c == "PAK"] = rng.dirichlet([0.1, 30, 0.3, 0.1, 0.05, 0.01, 0.1], (seed_c == "PAK").sum())
rel[seed_c == "BGD"] = rng.dirichlet([2, 18, 0.2, 0.01, 0.2, 0.01, 0.1], (seed_c == "BGD").sum())
rel[seed_c == "LKA"] = rng.dirichlet([3, 2, 2, 0.01, 14, 0.01, 0.1], (seed_c == "LKA").sum())
rel[seed_c == "BTN"] = rng.dirichlet([3, 0.1, 0.2, 0.01, 15, 0.01, 0.1], (seed_c == "BTN").sum())
rel[seed_c == "NPL"] = rng.dirichlet([16, 1, 0.3, 0.01, 2, 0.01, 0.3], (seed_c == "NPL").sum())
rel[seed_c == "MDV"] = rng.dirichlet([0.05, 30, 0.05, 0.01, 0.05, 0.01, 0.05], (seed_c == "MDV").sum())
work = rng.dirichlet([3, 3, 0.4, 3.5], ND)
dcols = {
    "district_id": [f"{c}-FX-{i:04d}" for i, c in enumerate(seed_c)],
    "name": names, "admin1": admin1s, "country": list(seed_c),
    "census_year": [2011 if c == "IND" else 2017 if c == "PAK" else 2022 for c in seed_c],
    "pop_total": pop.astype(int).tolist(),
    "pop_urban": (pop * urban).astype(int).tolist(),
    "area_km2": np.round(area, 0).tolist(),
    "x_pop_density": np.round(pop / area, 1).tolist(),
    "literacy_rate": np.round(lit, 1).tolist(),
    "literacy_female": np.round(lit - rng.uniform(5, 18, ND), 1).tolist(),
    "sex_ratio": np.round(940 + 30 * rng.normal(size=ND)).tolist(),
    "rel_hindu": np.round(rel[:, 0], 4).tolist(), "rel_muslim": np.round(rel[:, 1], 4).tolist(),
    "rel_christian": np.round(rel[:, 2], 4).tolist(), "rel_sikh": np.round(rel[:, 3], 4).tolist(),
    "rel_buddhist": np.round(rel[:, 4], 4).tolist(), "rel_jain": np.round(rel[:, 5], 4).tolist(),
    "rel_other": np.round(rel[:, 6], 4).tolist(),
    "work_participation": np.round(np.clip(38 + 6 * rng.normal(size=ND), 20, 60), 1).tolist(),
    "w_cultivators": np.round(work[:, 0], 4).tolist(), "w_ag_labourers": np.round(work[:, 1], 4).tolist(),
    "w_household_industry": np.round(work[:, 2], 4).tolist(), "w_other": np.round(work[:, 3], 4).tolist(),
    "hh_electricity": np.round(np.clip(0.55 + 0.4 * urban + 0.1 * rng.normal(size=ND), 0.05, 1), 4).tolist(),
    "hh_tap_water": np.round(np.clip(0.3 + 0.5 * urban + 0.15 * rng.normal(size=ND), 0.01, 1), 4).tolist(),
    "hh_toilet": np.round(np.clip(0.3 + 0.55 * urban + 0.15 * rng.normal(size=ND), 0.01, 1), 4).tolist(),
    "x_gdp_pc_usd": gdp_pc.tolist(),
    "x_stunting": np.round(np.clip(38 - 0.2 * (lit - 65) + 6 * rng.normal(size=ND), 10, 60), 1).tolist(),
    "x_nightlights": np.round(np.exp(0.5 + 2.5 * urban + 0.5 * rng.normal(size=ND)), 2).tolist(),
}
# sprinkle nulls
for c in ("x_stunting", "x_gdp_pc_usd"):
    for i in rng.choice(ND, 25, replace=False):
        dcols[c][i] = None
districts_json = {"n": ND, "cols": dcols}

# ---------------------------------------------------------------- yields per hex (synthetic)
hpop = np.zeros(N)
m = district >= 0
hpop[m] = np.array(dcols["pop_total"])[district[m]] / np.maximum(cnt[district[m]], 1)
food = np.where(land & (scope == 1), np.clip(np.round(1 + (t == "grassland") * 1.5 + (feature == "floodplains") * 2 + rng.uniform(0, 1, N) - (relief == 2) * 2 - (t == "desert") * 1.5), 0, 6), 0)
food[water > 0] = np.where(water[water > 0] <= 1, 1, 0)
prod = np.where(land & (scope == 1), np.clip(np.round((relief == 1) * 1.5 + (feature == "forest") + rng.uniform(0, 1.6, N)), 0, 5), 0)
gold = np.where(land & (scope == 1), np.clip(np.round(np.log10(hpop + 1) - 3.5 + rng.uniform(0, 1, N)), 0, 8), 0)
sci = np.where(land & (scope == 1), np.clip(np.round(np.log10(hpop + 1) - 5 + rng.uniform(0, 1.2, N)), 0, 6), 0)
cul = np.where(land & (scope == 1), np.clip(np.round(rng.uniform(-1.5, 1.6, N)), 0, 4), 0)
faith = np.where(land & (scope == 1), np.clip(np.round(rng.uniform(-1.2, 1.5, N)), 0, 4), 0)
for c in cities:
    i = key.get(tuple(map(int, c["hex"].split("_"))))
    if i is not None:
        gold[i] += c["size"]
        sci[i] += c["size"] // 3
        prod[i] += c["size"] // 2
appeal = np.clip(np.round((feature != "none") * 1 + (relief > 0) * 1 + rng.uniform(-1.5, 1.5, N)), -3, 4)
ntl = np.where(land, np.round(np.exp(np.log10(hpop + 1) * 1.1 - 2 + rng.normal(0, 0.4, N)), 2), np.nan)
rain = np.where(land, np.round(np.clip(400 + 1800 * ((LON - 66) / 30) + 900 * (LAT < 14) - 400 * (t == "desert") + 250 * noise(2, 11), 80, 4500)), np.nan)
pm25 = np.where(land, np.round(np.clip(25 + 70 * ((LAT > 23) & (LAT < 31) & (LON > 74) & (LON < 89)) + 20 * noise(1.5, 12) + rng.normal(0, 4, N), 5, 140), 1), np.nan)
forest_pct = np.where(land, np.round(np.clip((feature == "forest") * 55 + (feature == "jungle") * 75 + (feature == "mangrove") * 60 + rng.uniform(0, 12, N), 0, 100), 1), np.nan)
cropland = np.where(land, np.round(np.clip(70 * ((t == "grassland") | (t == "plains")) * (relief == 0) - 20 * (feature != "none") + rng.uniform(0, 20, N), 0, 100), 1), np.nan)
quake = np.where(land, np.round(np.clip(0.08 + 0.4 * np.exp(-dH * 1.2) + 0.25 * np.exp(-dist_to_poly(sulaiman)) + 0.05 * n1, 0.02, 0.6), 3), np.nan)
pop_hex = np.where(land & (scope == 1), np.round(hpop), np.nan)
pop_hex[land & (scope == 1) & (rng.uniform(0, 1, N) < 0.01)] = np.nan   # a few unknowns

overlay = {"cols": {
    "terrain": t.tolist(), "feature": feature.tolist(), "relief": relief.tolist(), "river": river.tolist(),
    "food": food.astype(int).tolist(), "prod": prod.astype(int).tolist(), "gold": gold.astype(int).tolist(),
    "sci": sci.astype(int).tolist(), "cul": cul.astype(int).tolist(), "faith": faith.astype(int).tolist(),
    "appeal": appeal.astype(int).tolist(), "district": district.tolist(),
    "elev_mean_m": [None if not np.isfinite(v) else int(v) for v in elev],
    "pop_2020": [None if not np.isfinite(v) else int(v) for v in pop_hex],
    "ntl_radiance": [None if not np.isfinite(v) else float(v) for v in ntl],
    "rain_mm": [None if not np.isfinite(v) else int(v) for v in rain],
    "pm25_ugm3": [None if not np.isfinite(v) else float(v) for v in pm25],
    "forest_pct": [None if not np.isfinite(v) else float(v) for v in forest_pct],
    "cropland_pct": [None if not np.isfinite(v) else float(v) for v in cropland],
    "pga_g": [None if not np.isfinite(v) else float(v) for v in quake],
}}

# ---------------------------------------------------------------- cities (enriched)
DTYPES = ["Campus", "Industrial Zone", "Commercial Hub", "Harbor", "Holy Site", "Theater Square", "Encampment", "Aerodrome", "Entertainment Complex", "Dam", "Spaceport"]
REASONS = {
    "Campus": "{n} universities incl. {u}; {p} research papers/yr (fixture)",
    "Industrial Zone": "Manufacturing employs {s}% of workers vs {ns}% nationally (fixture)",
    "Commercial Hub": "Finance & trade jobs {s}% (location quotient {lq}) (fixture)",
    "Harbor": "Port handles {t} Mt cargo/yr (fixture)",
    "Holy Site": "{n} major pilgrimage sites within 20 km (fixture)",
    "Theater Square": "{n} heritage monuments + film/arts employment LQ {lq} (fixture)",
    "Encampment": "Cantonment / military station present (fixture)",
    "Aerodrome": "Airport with {pax} M passengers/yr (fixture)",
    "Entertainment Complex": "{n} stadiums & tourist arrivals {pax} M (fixture)",
    "Dam": "Major dam/hydro within 30 km ({mw} MW) (fixture)",
    "Spaceport": "Space launch / research centre (fixture)",
}
CIT = ["Agriculture", "Manufacturing", "Construction", "Trade", "Transport", "Finance & IT", "Public admin", "Education & health", "Other services"]
GP_CAT = ["Great Scientist", "Great Writer", "Great Artist", "Great Musician", "Great Prophet", "Great General", "Great Merchant", "Great Engineer"]
famous_gp = {
    "Kolkata": [("Rabindranath Tagore", "Great Writer", 1861), ("Satyajit Ray", "Great Artist", 1921), ("Jagadish Chandra Bose", "Great Scientist", 1858)],
    "Mumbai": [("Homi J. Bhabha", "Great Scientist", 1909), ("Lata Mangeshkar", "Great Musician", 1929), ("Sachin Tendulkar", "Great General", 1973)],
    "Delhi": [("Amir Khusrau", "Great Musician", 1253), ("Mirza Ghalib", "Great Writer", 1797)],
    "Chennai": [("Srinivasa Ramanujan", "Great Scientist", 1887), ("C. V. Raman", "Great Scientist", 1888)],
    "Karachi": [("Muhammad Ali Jinnah", "Great General", 1876), ("Abdul Sattar Edhi", "Great Prophet", 1928)],
    "Lahore": [("Allama Iqbal", "Great Writer", 1877), ("Noor Jehan", "Great Musician", 1926)],
    "Dhaka": [("Begum Rokeya", "Great Writer", 1880), ("Zainul Abedin", "Great Artist", 1914)],
}
COMPANIES = {
    "Mumbai": [("Reliance Industries", "Conglomerate", 108), ("Tata Consultancy Services", "IT services", 29), ("HDFC Bank", "Banking", 25)],
    "Bengaluru": [("Infosys", "IT services", 18), ("Wipro", "IT services", 11)],
    "Karachi": [("Pakistan State Oil", "Energy", 12), ("Habib Bank", "Banking", 3)],
    "Dhaka": [("Beximco", "Conglomerate", 1.2), ("Square Group", "Pharma", 1.0)],
    "Colombo": [("John Keells Holdings", "Conglomerate", 1.1)],
}
enriched = []
for c in cities:
    c = dict(c)
    s = c["size"]
    k = min(len(DTYPES), max(0, s // 2 + int(rng.integers(0, 2))))
    types = list(rng.choice(DTYPES[:10], size=k, replace=False)) if k else []
    if c["name"] in ("Bengaluru", "Bangalore", "Thiruvananthapuram", "Sriharikota"):
        types.append("Spaceport")
    c["districts"] = [{"type": ty, "name": f"{c['name']} {ty}", "reason": REASONS[ty].format(
        n=int(rng.integers(2, 40)), u=f"{c['name']} University", p=int(rng.integers(100, 20000)), s=int(rng.integers(10, 40)),
        ns=int(rng.integers(8, 15)), lq=round(float(rng.uniform(1.2, 3.5)), 1), t=int(rng.integers(5, 80)),
        pax=round(float(rng.uniform(0.5, 50)), 1), mw=int(rng.integers(100, 2000)))} for ty in types]
    share = rng.dirichlet(np.ones(len(CIT)) * 2)
    nat = rng.dirichlet(np.ones(len(CIT)) * 5)
    nat[0] += 0.3
    nat /= nat.sum()
    share[0] *= 0.3
    share /= share.sum()
    c["citizens"] = [{"label": l, "share": round(float(a), 4), "nat_share": round(float(b), 4), "workers": int(a * c["pop"] * 0.38)} for l, a, b in zip(CIT, share, nat)]
    c["yields"] = {"food": int(rng.integers(2, 10 + s)), "prod": int(rng.integers(3, 6 + 3 * s)), "gold": int(4 + 4 * s + rng.integers(0, 10)), "sci": int(rng.integers(0, 3 * s + 1)), "cul": int(rng.integers(0, 2 * s + 1)), "faith": int(rng.integers(0, 2 * s + 1))}
    c["great_people"] = [{"name": n, "category": cat, "born": y, "wikidata": None} for n, cat, y in famous_gp.get(c["name"], [])]
    c["companies"] = [{"name": n, "sector": sec, "revenue_usd_bn": rev} for n, sec, rev in COMPANIES.get(c["name"], [])]
    c["epithet"] = {"Mumbai": "The Maximum City", "Kolkata": "City of Joy", "Delhi": "Capital of Empires", "Dhaka": "City of Mosques", "Karachi": "City of Lights", "Lahore": "Heart of Punjab", "Jaipur": "The Pink City", "Colombo": "Garden City of the East"}.get(c["name"]) if s >= 5 else None
    c["facts"] = [f"Fixture fact: {c['name']} has a literacy rate of {rng.uniform(60, 95):.1f}%.", f"Fixture fact: {int(rng.integers(1, 30))} hospitals per million residents."] if s >= 4 else []
    c["hazards"] = [{"type": h, "level": lv, "desc": f"{h} risk (fixture)"} for h, lv in zip(["Flood", "Cyclone", "Earthquake", "Heat"], rng.choice(["low", "medium", "high"], 4)) if lv != "low"]
    c["wonders"] = []
    c["gdp_usd_bn"] = round(float(c["pop"] * gdp_pc.mean() / 1e9 * rng.uniform(1.2, 3)), 1)
    c["pop_source"] = "UN World Urbanization Prospects (fixture)"
    enriched.append(c)

# ---------------------------------------------------------------- wonders
W = [
    ("Taj Mahal", "built", 78.042, 27.175, "🕌", "UNESCO World Heritage cultural site with the most visitors (fixture rule)", "6.9 M visitors/yr"),
    ("Mount Everest (Sagarmatha)", "natural", 86.925, 27.988, "🏔", "Highest summit on Earth", "8,849 m"),
    ("K2", "natural", 76.513, 35.881, "⛰", "Second-highest summit; highest in Pakistan-administered territory", "8,611 m"),
    ("Sundarbans", "natural", 89.18, 21.95, "🌿", "Largest contiguous mangrove forest", "10,000 km²"),
    ("Sigiriya", "built", 80.76, 7.957, "🏯", "UNESCO site: 5th-century rock fortress", "200 m rock"),
    ("Mohenjo-daro", "built", 68.138, 27.329, "🏺", "Oldest UNESCO-listed urban site in scope", "c. 2500 BCE"),
    ("Harmandir Sahib", "religious", 74.876, 31.62, "🛕", "Holy Site with the largest daily pilgrim count", "100,000 visitors/day"),
    ("Konark Sun Temple", "built", 86.095, 19.888, "☀", "UNESCO site; temple architecture", "13th c."),
    ("Paro Taktsang", "religious", 89.363, 27.492, "🏔", "Most-visited monastery in Bhutan", "3,120 m"),
    ("Dal Lake", "natural", 74.87, 34.11, "🏞", "Largest urban lake in Kashmir (disputed area)", "18 km²"),
    ("Chhatrapati Shivaji Terminus", "built", 72.835, 18.94, "🚉", "Busiest railway terminus listed by UNESCO", "3 M pax/day"),
    ("Thar Desert", "natural", 71.0, 26.9, "🏜", "Largest desert in scope", "200,000 km²"),
    ("Badshahi Mosque", "religious", 74.31, 31.588, "🕌", "Largest Mughal-era mosque", "100,000 worshippers"),
    ("Sriharikota Spaceport", "science", 80.23, 13.72, "🚀", "Only orbital launch site in scope", "since 1971"),
]
wonders = []
for i, (n, cat, lo, la, ic, rule, metric) in enumerate(W):
    x, y = xy(lo, la)
    h = hexat(x, y)
    i_h = key.get(tuple(map(int, h.split("_"))))
    wonders.append({"id": f"w{i}", "name": n, "category": cat, "icon": ic, "x": x, "y": y, "hex": h,
                    "country": admin[i_h] if i_h is not None else None, "rule": rule + " (fixture)", "metric": metric,
                    "desc": f"{n} — fixture description.", "sources": ["fixture"], "wikidata": None})
for w in wonders:
    best = min(enriched, key=lambda c: (c["x"] - w["x"]) ** 2 + (c["y"] - w["y"]) ** 2)
    if (best["x"] - w["x"]) ** 2 + (best["y"] - w["y"]) ** 2 < 60 ** 2:
        best["wonders"].append({"id": w["id"], "name": w["name"], "category": w["category"]})
        w["city"] = best["id"]

# ---------------------------------------------------------------- features
def pts_near_cities(n, jitter, kinds, propfn):
    out = []
    pick = rng.choice(len(enriched), size=min(n, len(enriched)), replace=False, p=np.array([c["pop"] for c in enriched]) / sum(c["pop"] for c in enriched))
    for j, ci in enumerate(pick):
        c = enriched[ci]
        x, y = c["x"] + rng.normal(0, jitter), c["y"] + rng.normal(0, jitter)
        out.append({"name": f"{c['name']} {kinds[j % len(kinds)]}", "x": round(x, 2), "y": round(y, 2), "hex": hexat(x, y), "props": propfn(c, j)})
    return out


def pts_random(n, mask, namefn, propfn):
    idx = rng.choice(np.where(mask)[0], size=n, replace=False)
    out = []
    for j, i in enumerate(idx):
        x, y = X[i] + rng.uniform(-8, 8), Y[i] + rng.uniform(-8, 8)
        out.append({"name": namefn(j), "x": round(x, 2), "y": round(y, 2), "hex": C["id"][i], "props": propfn(i, j)})
    return out


inland = land & (scope == 1)
features = {"layers": {
    "airports": {"name": "Airports", "icon": "✈", "group": "Infrastructure", "items": pts_near_cities(120, 8, ["International Airport", "Airport"], lambda c, j: {"iata": "".join(rng.choice(list("ABCDEFGHIKLMNPRSTVXY"), 3)), "passengers_m": round(float(rng.uniform(0.1, 70)), 1), "type": "international" if j < 30 else "domestic"})},
    "ports": {"name": "Seaports", "icon": "⚓", "group": "Infrastructure", "items": pts_random(40, water == 1, lambda j: f"Port {j} (fx)", lambda i, j: {"cargo_mt": round(float(rng.uniform(1, 140)), 1)})},
    "power": {"name": "Power plants", "icon": "⚡", "group": "Energy", "items": pts_random(400, inland, lambda j: f"Power station {j} (fx)", lambda i, j: {"fuel": str(rng.choice(["Coal", "Hydro", "Solar", "Wind", "Gas", "Nuclear"], p=[.35, .2, .2, .12, .1, .03])), "capacity_mw": int(rng.integers(20, 4600))})},
    "mines": {"name": "Mines", "icon": "⛏", "group": "Energy", "items": pts_random(200, inland & (relief > 0), lambda j: f"Mine {j} (fx)", lambda i, j: {"commodity": str(rng.choice(["Coal", "Iron ore", "Bauxite", "Limestone", "Copper", "Gold"]))})},
    "universities": {"name": "Universities", "icon": "🎓", "group": "Science", "items": pts_near_cities(260, 5, ["University", "Institute of Technology", "Medical College"], lambda c, j: {"founded": int(rng.integers(1817, 2015)), "students": int(rng.integers(1000, 60000))})},
    "worship": {"name": "Worship sites", "icon": "🛕", "group": "Culture", "items": pts_random(3000, inland, lambda j: f"Shrine {j} (fx)", lambda i, j: {"religion": str(rng.choice(["Hindu", "Muslim", "Sikh", "Buddhist", "Christian", "Jain"]))})},
    "quakes": {"name": "Earthquakes M6+", "icon": "💥", "group": "Hazards", "items": pts_random(150, land & (quake > 0.2), lambda j: f"M{rng.uniform(6, 8.6):.1f} earthquake (fx)", lambda i, j: {"mag": round(float(rng.uniform(6, 8.6)), 1), "year": int(rng.integers(1900, 2025)), "deaths": int(rng.integers(0, 80000))})},
    "bases": {"name": "Military bases", "icon": "🛡", "group": "Military", "items": pts_random(80, inland, lambda j: f"Cantonment {j} (fx)", lambda i, j: {"branch": str(rng.choice(["Army", "Air Force", "Navy"]))})},
}}

# ---------------------------------------------------------------- lines
def city_xy(name):
    for c in enriched:
        if c["name"] == name:
            return [c["x"], c["y"]]
    return None


rail_routes = [["Delhi", "Agra", "Kanpur", "Allahabad", "Varanasi", "Patna", "Kolkata"], ["Mumbai", "Pune", "Hyderabad", "Vijayawada", "Chennai"], ["Delhi", "Jaipur", "Ahmedabad", "Surat", "Mumbai"], ["Karachi", "Hyderabad", "Multan", "Lahore", "Rawalpindi", "Peshawar"], ["Chennai", "Bangalore", "Mysore"], ["Kolkata", "Bhubaneswar", "Visakhapatnam", "Vijayawada"], ["Dhaka", "Chittagong"], ["Colombo", "Kandy"], ["Delhi", "Amritsar", "Lahore"], ["Mumbai", "Nagpur", "Raipur", "Kolkata"]]
rail = []
for rt in rail_routes:
    pts = [p for p in (city_xy(n) for n in rt) if p]
    if len(pts) >= 2:
        rail.append({"name": " – ".join(rt), "props": {"gauge": "broad"}, "coords": pts})
cyclones = []
for k, (lo0, la0, lo1, la1, nm, yr) in enumerate([(90, 12, 86.5, 20.5, "Fani", 2019), (88, 14, 89.3, 21.8, "Amphan", 2020), (66, 15, 68.5, 23.5, "Biparjoy", 2023), (92, 15, 91.8, 22.2, "Sidr", 2007), (85, 10, 80.2, 13.1, "Vardah", 2016)]):
    pts = []
    for f in np.linspace(0, 1, 14):
        lo = lo0 + (lo1 - lo0) * f + 1.2 * math.sin(f * 3 + k)
        la = la0 + (la1 - la0) * f
        pts.append(list(xy(lo, la)))
    cyclones.append({"name": f"Cyclone {nm} ({yr})", "props": {"year": yr, "max_wind_kt": int(rng.integers(80, 150)), "category": int(rng.integers(1, 5))}, "coords": pts})
lines = {"rivers": rivers_lines, "rail": rail, "cyclones": cyclones}

# ---------------------------------------------------------------- columns, lenses
src = ["fixture"]
columns = {
    "hex": {
        "terrain": {"label": "Terrain", "format": "text", "group": "Terrain", "desc": "Civ terrain type", "sources": src},
        "feature": {"label": "Feature", "format": "text", "group": "Terrain", "sources": src},
        "relief": {"label": "Relief", "format": "enum", "enum": ["Flat", "Hills", "Mountains"], "group": "Terrain", "sources": src},
        "elev_mean_m": {"label": "Mean elevation", "unit": "m", "format": "int", "group": "Terrain", "desc": "Mean elevation of the hex", "sources": src, "year": 2021},
        "rain_mm": {"label": "Annual rainfall", "unit": "mm", "format": "int", "group": "Climate", "sources": src, "year": 2020},
        "pop_2020": {"label": "Population", "unit": "persons", "format": "int", "group": "People", "desc": "Residents in the hex", "sources": src, "year": 2020},
        "ntl_radiance": {"label": "Night lights", "unit": "nW/cm²/sr", "format": "float1", "group": "Economy", "sources": src, "year": 2022},
        "pm25_ugm3": {"label": "PM2.5", "unit": "µg/m³", "format": "float1", "group": "Environment", "sources": src, "year": 2019},
        "forest_pct": {"label": "Tree cover", "unit": "%", "format": "pct", "group": "Environment", "sources": src},
        "cropland_pct": {"label": "Cropland", "unit": "%", "format": "pct", "group": "Environment", "sources": src},
        "pga_g": {"label": "Seismic hazard (PGA)", "unit": "g", "format": "float2", "group": "Hazards", "sources": src},
        "food": {"label": "Food", "format": "int", "group": "Yields", "desc": "Civ Food yield", "sources": src},
        "prod": {"label": "Production", "format": "int", "group": "Yields", "sources": src},
        "gold": {"label": "Gold", "format": "int", "group": "Yields", "sources": src},
        "sci": {"label": "Science", "format": "int", "group": "Yields", "sources": src},
        "cul": {"label": "Culture", "format": "int", "group": "Yields", "sources": src},
        "faith": {"label": "Faith", "format": "int", "group": "Yields", "sources": src},
        "appeal": {"label": "Appeal", "format": "int", "group": "Yields", "sources": src},
    },
    "district": {
        "name": {"label": "District", "format": "text"},
        "admin1": {"label": "State / province", "format": "text"},
        "country": {"label": "Country", "format": "text"},
        "census_year": {"label": "Census year", "format": "year"},
        "pop_total": {"label": "Population", "unit": "persons", "format": "int", "group": "People", "sources": src},
        "pop_urban": {"label": "Urban population", "unit": "persons", "format": "int", "group": "People", "sources": src},
        "area_km2": {"label": "Area", "unit": "km²", "format": "int", "group": "Land", "sources": src},
        "x_pop_density": {"label": "Population density", "unit": "per km²", "format": "int", "group": "People", "sources": src},
        "literacy_rate": {"label": "Literacy rate", "unit": "%", "format": "pct", "group": "Education", "sources": src},
        "literacy_female": {"label": "Female literacy", "unit": "%", "format": "pct", "group": "Education", "sources": src},
        "sex_ratio": {"label": "Sex ratio", "unit": "F per 1000 M", "format": "int", "group": "People", "sources": src},
        "rel_hindu": {"label": "Hindu share", "format": "share", "group": "Religion", "sources": src},
        "rel_muslim": {"label": "Muslim share", "format": "share", "group": "Religion", "sources": src},
        "rel_christian": {"label": "Christian share", "format": "share", "group": "Religion", "sources": src},
        "rel_sikh": {"label": "Sikh share", "format": "share", "group": "Religion", "sources": src},
        "rel_buddhist": {"label": "Buddhist share", "format": "share", "group": "Religion", "sources": src},
        "rel_jain": {"label": "Jain share", "format": "share", "group": "Religion", "sources": src},
        "rel_other": {"label": "Other religions", "format": "share", "group": "Religion", "sources": src},
        "work_participation": {"label": "Work participation", "unit": "%", "format": "pct", "group": "Work", "sources": src},
        "w_cultivators": {"label": "Cultivators", "format": "share", "group": "Work", "sources": src},
        "w_ag_labourers": {"label": "Agricultural labourers", "format": "share", "group": "Work", "sources": src},
        "w_household_industry": {"label": "Household industry", "format": "share", "group": "Work", "sources": src},
        "w_other": {"label": "Other workers", "format": "share", "group": "Work", "sources": src},
        "hh_electricity": {"label": "Households with electricity", "format": "share", "group": "Amenities", "sources": src},
        "hh_tap_water": {"label": "Households with tap water", "format": "share", "group": "Amenities", "sources": src},
        "hh_toilet": {"label": "Households with toilet", "format": "share", "group": "Amenities", "sources": src},
        "x_gdp_pc_usd": {"label": "GDP per capita", "unit": "US$", "format": "usd", "group": "Economy", "sources": src},
        "x_stunting": {"label": "Child stunting", "unit": "%", "format": "pct", "group": "Health", "sources": src},
        "x_nightlights": {"label": "Night-light radiance", "unit": "nW/cm²/sr", "format": "float2", "group": "Economy", "sources": src},
    },
}
cats_rel = {"Flat": "#c8b98a", "Hills": "#9a7d4e", "Mountains": "#5c4a3a"}
lenses = [
    {"key": "political", "name": "Political", "group": "Map", "icon": "🏳", "column": "admin", "scale": "cat",
     "categories": {k: {"label": v["name"], "color": v["color"]} for k, v in meta["countries"].items()},
     "desc": "De facto administration. Disputed areas hatched.", "rule": "Country of the administering state (Natural Earth).", "sources": ["naturalearth"]},
    {"key": "terrain", "name": "Terrain", "group": "Map", "icon": "⛰", "column": "terrain", "scale": "cat",
     "categories": {k: {"label": v["name"], "color": v["color"]} for k, v in meta["terrain"].items()}, "desc": "Civ terrain types.", "rule": "Land cover + climate + elevation → Civ terrain (fixture).", "sources": src},
    {"key": "relief", "name": "Relief", "group": "Map", "icon": "🏔", "column": "relief", "scale": "cat",
     "categories": {"0": {"label": "Flat", "color": "#c8b98a"}, "1": {"label": "Hills", "color": "#9a7d4e"}, "2": {"label": "Mountains", "color": "#5c4a3a"}}, "desc": "Flat / hills / mountains.", "rule": "Hills: local relief > 300 m; mountains > 1000 m (fixture).", "sources": src},
    {"key": "elev", "name": "Elevation", "group": "Map", "icon": "📏", "column": "elev_mean_m", "scale": "log", "palette": "YlOrBr", "domain": [10, 6000], "desc": "Mean elevation.", "rule": "", "sources": src},
    {"key": "pop", "name": "Population density", "group": "People", "icon": "👥", "column": "pop_2020", "scale": "log", "palette": "Magma", "domain": [100, 3000000], "desc": "Residents per hex (346 km²).", "rule": "", "sources": src},
    {"key": "lit", "name": "Literacy", "group": "People", "icon": "📚", "column": "literacy_rate", "table": "district", "scale": "seq", "palette": "Viridis", "domain": [30, 100], "desc": "District literacy rate.", "rule": "", "sources": src},
    {"key": "muslim", "name": "Muslim share", "group": "Religion", "icon": "☪", "column": "rel_muslim", "table": "district", "scale": "seq", "palette": "Greens", "domain": [0, 1], "desc": "Share of population.", "rule": "", "sources": src},
    {"key": "hindu", "name": "Hindu share", "group": "Religion", "icon": "🕉", "column": "rel_hindu", "table": "district", "scale": "seq", "palette": "Oranges", "domain": [0, 1], "desc": "Share of population.", "rule": "", "sources": src},
    {"key": "sexratio", "name": "Sex ratio", "group": "People", "icon": "⚖", "column": "sex_ratio", "table": "district", "scale": "div", "palette": "RdBu", "domain": [850, 1000, 1100], "desc": "Females per 1000 males.", "rule": "Diverging at parity (1000).", "sources": src},
    {"key": "gdp", "name": "GDP per capita", "group": "Economy", "icon": "🪙", "column": "x_gdp_pc_usd", "table": "district", "scale": "log", "palette": "YlOrRd", "desc": "District GDP per person.", "rule": "Gold yield ∝ GDP.", "sources": src},
    {"key": "ntl", "name": "Night lights", "group": "Economy", "icon": "💡", "column": "ntl_radiance", "scale": "log", "palette": "Inferno", "domain": [0.05, 60], "desc": "VIIRS radiance.", "rule": "", "sources": src},
    {"key": "food", "name": "Food yield", "group": "Yields", "icon": "🌾", "column": "food", "scale": "seq", "palette": "Greens", "domain": [0, 6], "desc": "Civ Food per hex.", "rule": "Food = crop production rank.", "sources": src},
    {"key": "gold", "name": "Gold yield", "group": "Yields", "icon": "🪙", "column": "gold", "scale": "seq", "palette": "YlOrBr", "domain": [0, 12], "desc": "Civ Gold per hex.", "rule": "Gold = GDP.", "sources": src},
    {"key": "sci", "name": "Science yield", "group": "Yields", "icon": "⚗", "column": "sci", "scale": "seq", "palette": "Blues", "domain": [0, 6], "desc": "Civ Science per hex.", "rule": "", "sources": src},
    {"key": "rain", "name": "Rainfall", "group": "Environment", "icon": "🌧", "column": "rain_mm", "scale": "log", "palette": "GnBu", "domain": [100, 4500], "desc": "Annual precipitation.", "rule": "", "sources": src},
    {"key": "pm25", "name": "Air pollution", "group": "Environment", "icon": "🌫", "column": "pm25_ugm3", "scale": "seq", "palette": "Reds", "domain": [0, 120], "desc": "PM2.5 annual mean.", "rule": "WHO guideline 5 µg/m³.", "sources": src},
    {"key": "forest", "name": "Tree cover", "group": "Environment", "icon": "🌳", "column": "forest_pct", "scale": "seq", "palette": "Greens", "domain": [0, 100], "desc": "", "rule": "", "sources": src},
    {"key": "quake", "name": "Earthquake hazard", "group": "Hazards", "icon": "💥", "column": "pga_g", "scale": "seq", "palette": "OrRd", "domain": [0, 0.6], "desc": "Peak ground acceleration, 10% in 50 yrs.", "rule": "", "sources": src},
    {"key": "stunting", "name": "Child stunting", "group": "Health", "icon": "🩺", "column": "x_stunting", "table": "district", "scale": "seq", "palette": "PuRd", "domain": [10, 55], "desc": "", "rule": "", "sources": src},
    {"key": "toilet", "name": "Toilet access", "group": "Amenities", "icon": "🚽", "column": "hh_toilet", "table": "district", "scale": "seq", "palette": "BuGn", "domain": [0, 1], "desc": "", "rule": "", "sources": src},
]

# ---------------------------------------------------------------- advisors
def top_cities(key_fn, n=10, fmt="int"):
    rows = sorted(enriched, key=key_fn, reverse=True)[:n]
    return [{"name": c["name"], "value": key_fn(c), "ref": {"type": "city", "id": c["id"]}} for c in rows]


def top_districts(col, n=10, rev=True):
    vals = [(v, i) for i, v in enumerate(dcols[col]) if v is not None]
    vals.sort(reverse=rev)
    return [{"name": dcols["name"][i], "value": v, "ref": {"type": "district", "id": i}} for v, i in vals[:n]]


ADV = [
    ("economic", "Economic Advisor", "Minister of the Treasury", "🪙", "Gold flows where the cities are.", [("Richest cities (city GDP, US$ bn)", "city", "gdp_usd_bn", "float1", top_cities(lambda c: c["gdp_usd_bn"])), ("Highest GDP per capita", "district", "x_gdp_pc_usd", "usd", top_districts("x_gdp_pc_usd"))]),
    ("science", "Science Advisor", "Royal Astronomer", "⚗", "Campuses cluster in the south and west.", [("Top science cities", "city", "sci", "int", top_cities(lambda c: c["yields"]["sci"]))]),
    ("culture", "Culture Advisor", "Keeper of Heritage", "🎭", "Heritage is everywhere.", [("Top culture cities", "city", "cul", "int", top_cities(lambda c: c["yields"]["cul"]))]),
    ("religion", "Religious Advisor", "High Priest", "🕉", "Four great faiths were born here.", [("Most Muslim districts", "district", "rel_muslim", "share", top_districts("rel_muslim")), ("Most Buddhist districts", "district", "rel_buddhist", "share", top_districts("rel_buddhist"))]),
    ("military", "Military Advisor", "Grand General", "🛡", "Mountains are the great walls.", [("Most populous districts", "district", "pop_total", "int", top_districts("pop_total"))]),
    ("domestic", "Domestic Advisor", "Chancellor", "👥", "Two billion citizens.", [("Largest cities", "city", "pop", "int", top_cities(lambda c: c["pop"])), ("Densest districts", "district", "x_pop_density", "int", top_districts("x_pop_density"))]),
    ("agriculture", "Agriculture Advisor", "Master of the Granary", "🌾", "The Indo-Gangetic plain feeds a continent.", [("Highest cultivator share", "district", "w_cultivators", "share", top_districts("w_cultivators"))]),
    ("environment", "Environment Advisor", "Warden of the Wilds", "🌳", "The air is heavy in the plains.", [("Highest literacy", "district", "literacy_rate", "pct", top_districts("literacy_rate"))]),
    ("hazards", "Disaster Advisor", "Oracle of Storms", "🌪", "Cyclones, floods and quakes shape the land.", [("Highest stunting", "district", "x_stunting", "pct", top_districts("x_stunting"))]),
]
advisors = {"advisors": []}
for k, name, title, icon, intro, ranks in ADV:
    ins = [
        {"text": f"{enriched[0]['name']} is the largest city on the map (fixture insight).", "ref": {"type": "city", "id": enriched[0]["id"]}},
        {"text": f"{dcols['name'][int(np.argmax(dcols['pop_total']))]} is the most populous district (fixture insight).", "ref": {"type": "district", "id": int(np.argmax(dcols['pop_total']))}},
        {"text": "The hex at the mouth of the Ganga is the most fertile (fixture insight).", "ref": {"type": "hex", "id": hexat(*xy(89.6, 22.6))}},
        {"text": "An insight without a map reference (fixture).", "ref": None},
    ]
    advisors["advisors"].append({"key": k, "name": name, "title": title, "icon": icon, "intro": intro + " (fixture)", "insights": ins,
                                 "rankings": [{"title": t_, "table": tb, "column": col, "format": f, "rows": rows} for t_, tb, col, f, rows in ranks]})

sources = [
    {"id": "naturalearth", "name": "Natural Earth 1:10m Cultural & Physical Vectors", "publisher": "Natural Earth", "url": "https://www.naturalearthdata.com/", "license": "Public domain", "year": 2023, "used_for": "Borders, disputed areas, worldviews", "domain": "base"},
    {"id": "fixture", "name": "DEV FIXTURE — synthetic data", "publisher": "make_fixtures.py", "url": "", "license": "n/a", "year": 2026, "used_for": "Everything marked (fx) — NOT REAL", "domain": "dev"},
]
about = """# About (DEV FIXTURE)

This is **fixture** text. The real `about.md` will describe the methodology.

## Civ translation rules
- **Gold** = GDP, **Food** = crop output, **Production** = industry + energy + mining.
- Districts are a city's real industry specialisations.

## Disputed borders
The map is neutral by default: it shows de facto lines of control and hatches disputed areas.

| Yield | Real-world proxy |
|---|---|
| Food | Agriculture |
| Gold | GDP |
"""

for name, obj in [("hexes_overlay.json", overlay), ("districts.json", districts_json), ("cities.json", enriched), ("wonders.json", wonders),
                  ("features.json", features), ("lines.json", lines), ("columns.json", columns), ("lenses.json", lenses),
                  ("advisors.json", advisors), ("sources.json", sources)]:
    s = json.dumps(obj, separators=(",", ":"), allow_nan=False, default=lambda o: o.item() if hasattr(o, "item") else str(o))
    (HERE / name).write_text(s)
    print(name, f"{len(s)/1e6:.2f} MB")
(HERE / "about.md").write_text(about)
print("districts", ND, "rivers", len(rivers_lines))
