"""Bakes light onto the real terrain of the map, once, into small pictures.

Day. Every land cell (0.67 km) receives
  sun     a broad low lamp (five directions, soft edges) with cast shadows, marched over the terrain;
  sky     cool light from every part of the sky the terrain leaves open (16 directions), so valleys darken;
  bounce  light that has already hit the slopes a cell can see, times the colour of that ground (snow or Blue
          Marble), gathered twice (two bounces).
The result is divided by what open flat ground receives, so plains are neutral by construction and the picture only
holds the difference. The lamp: relief is read correctly only when light comes from the top of the map, but the
Himalaya faces south, so one fixed north-west lamp would leave all of Nepal and Bhutan in shade. As Swiss
cartographers do, the lamp turns locally: from north-north-west down to west where the land at a scale of 100 km
faces away from it. The turn is smooth and the shadow march of a cell uses the lamp of that cell.
Heights are exaggerated, more in low country than in high (see lift()), as on any relief map.

Night. The measured night lights of 2024 are the only lamps. Each cell gathers the light of cells up to 45 km away:
weaker with distance, blocked by ridges, stronger on slopes that face the city and on water.

Output (app/public/light/), 2 km per pixel in the map's own plane, frames in app/src/map/light-frames.ts:
  day.webp    to be drawn with 'hard-light': 50 % grey changes nothing, darker multiplies, brighter screens
  night.webp  city light with its own opacity, to be laid over darkened ground
  snow.webp   lasting snow with its own opacity, to be laid on the ground under the day light
Run: nice -n 19 python3 pipeline/85_light/03_bake.py   (2 threads, about 4 minutes, 4 GB)
"""
import json
import os
import sys
import time

os.environ.setdefault("NUMBA_NUM_THREADS", "2")
import numpy as np  # noqa: E402
from numba import njit, prange  # noqa: E402
from PIL import Image  # noqa: E402
from scipy.ndimage import gaussian_filter, uniform_filter  # noqa: E402

import _grid as G  # noqa: E402

NAZ = 16
SUN_EL = np.radians(36.0)                    # lamp height above the horizon
SUN_FLAT, SKY_FLAT = 0.70, 0.30              # share of the light on open flat ground
SUN_RGB = np.array([1.06, 1.0, 0.86], "float32")
SKY_RGB = np.array([0.74, 0.94, 1.32], "float32")
CONTRAST = 0.80                              # < 1 softens the result for use under names
ADAPT = 0.55                                 # how far the eye adapts to the light of a whole range (0 none, 1 full)
FORM = 0.26                                  # weight of the shape of whole ranges
CHROMA = 1.2                                 # warm sun, cool shade: a little more than physical
DAY_Q, NIGHT_Q = 76, 40                      # WebP quality
OUT = G.APP / "light"
FRAMES = G.H.ROOT / "app" / "src" / "map" / "light-frames.ts"


def lift(z):
    """exaggerated height in km: about 5x at 200 m, 2.6x at 1500 m, 1.6x at 5000 m"""
    z = np.maximum(z, 0) + 120.0
    return (0.0855 * (z ** 0.62 - 120.0 ** 0.62)).astype("float32")


def smooth(z, land, km, c):
    """blur inside the land only, so coasts do not become cliffs"""
    w = gaussian_filter(land.astype("float32"), km / c)
    return gaussian_filter(z * land, km / c) / np.maximum(w, 1e-3)


@njit(inline="always")
def _bil(a, y, x):
    H, W = a.shape
    if y < 0 or x < 0 or y >= H - 1 or x >= W - 1:
        return 0.0
    j, i = int(y), int(x)
    v, u = y - j, x - i
    return (a[j, i] * (1 - u) + a[j, i + 1] * u) * (1 - v) + (a[j + 1, i] * (1 - u) + a[j + 1, i + 1] * u) * v


@njit(parallel=True, fastmath=True, cache=True)
def sun(z0, z1, z2, sx, sy, az, todo, c, el):
    """lamp light on each cell relative to flat open ground"""
    H, W = z0.shape
    out = np.ones((H, W), np.float32)
    ce, se = np.cos(el), np.sin(el)
    tl = np.tan(el)
    for j in prange(H):
        for i in range(W):
            if not todo[j, i]:
                continue
            gx, gy = sx[j, i], sy[j, i]
            nn = 1.0 / np.sqrt(1 + gx * gx + gy * gy)
            tot = 0.0
            for k in range(5):
                a = az[j, i] + (k - 2) * 0.16
                ux, uy = np.sin(a), np.cos(a)
                cosi = (se - ce * (ux * gx + uy * gy)) * nn
                if cosi <= 0:
                    continue
                d, hor = 1.5, -1.0
                while d < 60:
                    zz = z0 if d < 6 else (z1 if d < 18 else z2)
                    t = (_bil(zz, j - uy * d, i + ux * d) - z0[j, i]) / (d * c)
                    if t > hor:
                        hor = t
                    d *= 1.22
                v = (tl - hor) / 0.34 + 0.5      # a lamp about 15 degrees tall: soft edges
                v = 0.0 if v < 0 else (1.0 if v > 1 else v)
                tot += cosi * v * v * (3 - 2 * v)
            out[j, i] = tot / 5 / se
    return out


@njit(parallel=True, fastmath=True, cache=True)
def gather(z0, z1, z2, sx, sy, todo, c, B):
    """sky light (share of an open sky) and light from the terrain in view, given what that terrain sends out (B)"""
    H, W = z0.shape
    sky = np.ones((H, W), np.float32)
    bou = np.zeros((H, W, 3), np.float32)
    dist = np.array([1.0, 2.0, 3.0, 4.5, 6.5, 9.0, 13.0, 19.0, 27.0, 39.0, 56.0])
    for j in prange(H):
        for i in range(W):
            if not todo[j, i]:
                continue
            gx, gy = sx[j, i], sy[j, i]
            cs = 1.0 / np.sqrt(1 + gx * gx + gy * gy)
            tot, b0, b1, b2 = 0.0, 0.0, 0.0, 0.0
            for k in range(NAZ):
                a = 2 * np.pi * (k + 0.5) / NAZ
                ux, uy = np.sin(a), np.cos(a)
                up = -(ux * gx + uy * gy) * cs       # component of the normal toward this direction
                # light through the wedge above elevation h: cs cos^2 h + up (pi/2 - h - sin h cos h)
                h0 = np.arctan2(-up, cs)             # the cell's own plane
                hc = h0
                f = cs * np.cos(hc) ** 2 + up * (np.pi / 2 - hc - np.sin(hc) * np.cos(hc))
                for q in range(11):
                    d = dist[q]
                    y, x = int(j - uy * d + 0.5), int(i + ux * d + 0.5)
                    if y < 0 or x < 0 or y >= H or x >= W:
                        break
                    zz = z0 if d < 6 else (z1 if d < 18 else z2)
                    h = np.arctan((zz[y, x] - z0[j, i]) / (d * c))
                    if h > hc:
                        g = cs * np.cos(h) ** 2 + up * (np.pi / 2 - h - np.sin(h) * np.cos(h))
                        w = f - g
                        b0 += w * B[y, x, 0]
                        b1 += w * B[y, x, 1]
                        b2 += w * B[y, x, 2]
                        hc, f = h, g
                tot += f
            sky[j, i] = tot / NAZ
            bou[j, i, 0], bou[j, i, 1], bou[j, i, 2] = b0 / NAZ, b1 / NAZ, b2 / NAZ
    return sky, bou


@njit(parallel=True, fastmath=True, cache=True)
def city(z0, z2, sx, sy, water, todo, c, E0, E1, E2):
    """light of the cities on the land and water around them (no units)"""
    H, W = z0.shape
    out = np.zeros((H, W), np.float32)
    N = 24
    dist = np.array([1.5, 2.6, 4.2, 6.6, 10.0, 15.0, 22.0, 32.0, 44.0, 56.0])
    edge = np.array([0.9, 2.0, 3.4, 5.4, 8.3, 12.5, 18.5, 27.0, 38.0, 50.0, 62.0])
    for j in prange(H):
        for i in range(W):
            if not todo[j, i]:
                continue
            tot = 0.0
            for k in range(N):
                a = 2 * np.pi * (k + 0.5 * (j + i & 1)) / N
                ux, uy = np.sin(a), np.cos(a)
                hor = -1.0
                for q in range(10):
                    d = dist[q]
                    y, x = int(j - uy * d + 0.5), int(i + ux * d + 0.5)
                    if y < 0 or x < 0 or y >= H or x >= W:
                        break
                    km = d * c
                    t = (z2[y, x] - z0[j, i]) / km
                    e = E0[y, x] if d < 4 else (E1[y, x] if d < 12 else E2[y, x])
                    if e > 0:
                        v = 1.0 - (hor - (t + 0.10 / km)) / 0.03     # below the ridge in front of it?
                        v = 0.12 if v < 0.12 else (1.0 if v > 1 else v)   # some light always comes over in the air
                        face = 0.5 + 2.2 * (ux * gx_(sx, j, i) + uy * gx_(sy, j, i))
                        face = 0.2 if face < 0.2 else (1.5 if face > 1.5 else face)
                        if water[j, i]:
                            face = 0.9
                        area = (edge[q + 1] ** 2 - edge[q] ** 2) * c * c
                        tot += e * v * face * area / (km * km + 2.0) / (1 + km / 9.0) * np.exp(-km / 20.0)
                    if t > hor:
                        hor = t
            out[j, i] = tot / N
    return out


@njit(inline="always")
def gx_(a, j, i):
    return a[j, i]


def slopes(z, c):
    """rise per km toward the east and the north"""
    north, east = np.gradient(z, c)
    return east, -north


def lamp(z, land, c):
    """compass bearing of the lamp for each cell, from the lie of the land at a scale of 100 km"""
    bx, by = slopes(smooth(z, land, 38, c), c)
    base = np.radians(328.0)
    shade = np.maximum(bx * np.sin(base) + by * np.cos(base), 0)    # how much the country leans away from the lamp
    turn = np.radians(62.0) * (1 - np.exp(-shade / 0.010))
    return (base - gaussian_filter(turn, 30 / c)).astype("float32")


def main():
    t0 = time.time()
    c, xs, ys = G.bake_axes()
    raw = np.load(G.WORK / "height.npy")
    land = raw > 0.5
    z0 = lift(raw)
    z1, z2 = uniform_filter(z0, 3), uniform_filter(z0, 9)
    sx, sy = slopes(z0, c)
    near = uniform_filter(land.astype("float32"), 5) > 0

    az = lamp(z0, land, c)
    print(f"lamp {np.degrees(az.min()):.0f} to {np.degrees(az.max()):.0f} deg  {time.time() - t0:.0f}s", flush=True)

    S = sun(z0, z1, z2, sx, sy, az, near, c, SUN_EL)
    print(f"sun {time.time() - t0:.0f}s", flush=True)
    snow = np.load(G.WORK / "snow.npy")[..., None]
    alb = np.load(G.WORK / "albedo.npy").astype("float32") / 255
    alb = np.clip(alb * 1.5, 0.03, 0.5) * (1 - snow) + np.array([0.80, 0.83, 0.86], "float32") * snow
    sunl, skyl = SUN_FLAT * SUN_RGB, SKY_FLAT * SKY_RGB
    direct = S[..., None] * sunl
    sky, bou = gather(z0, z1, z2, sx, sy, near, c, alb * (direct + skyl))
    print(f"sky and first bounce {time.time() - t0:.0f}s", flush=True)
    _, bou = gather(z0, z1, z2, sx, sy, near, c, alb * (direct + sky[..., None] * skyl + bou))
    print(f"second bounce {time.time() - t0:.0f}s", flush=True)
    ratio = (direct + sky[..., None] * skyl + bou) / (sunl + skyl)
    ratio[~land] = 1
    keep = {"ratio": ratio, "bounce": bou, "snow_out": snow[..., 0], "land": land.astype("float32"),
            "inside_out": np.load(G.WORK / "inside.npy").astype("float32")}

    E0 = np.load(G.WORK / "lights.npy")
    E1, E2 = uniform_filter(E0, 3), uniform_filter(E0, 11)
    zone = uniform_filter(E0, 151) > 0.01
    keep["spill"] = city(z0, z2, sx, sy, ~land, zone, c, E0, E1, E2)
    keep["own"] = E0
    print(f"night {time.time() - t0:.0f}s", flush=True)
    for k, a in keep.items():
        np.save(G.WORK / f"{k}.npy", G.shrink(G.crop(a)).astype("float32"))
    encode()


def encode():
    """light -> pictures. Separate from the bake, so the look can be tuned without baking again (--encode)"""
    L = {k: np.load(G.WORK / f"{k}.npy") for k in ("ratio", "snow_out", "land", "inside_out", "spill", "own")}
    x0, y1, w, h = G.frame()
    px = G.OUT_PX
    inside = gaussian_filter(uniform_filter(L["inside_out"], 13), 2)       # fades out past the edge of the map
    inside = np.clip(inside * 1.6, 0, 1)[..., None]
    OUT.mkdir(parents=True, exist_ok=True)
    frames = {}

    def save(name, a, mask, q, aq=100):
        r0, r1, c0, c1 = (int(v) for v in G.region(mask))
        p = OUT / f"{name}.webp"
        pic = Image.fromarray(np.clip(a[r0:r1, c0:c1] * 255 + 0.5, 0, 255).astype("uint8"))
        pic.save(p, "WEBP", quality=q, alpha_quality=aq, method=6, exact=True)
        frames[name] = {"x0": x0 + c0 * px, "y1": y1 - r0 * px, "km": px, "w": c1 - c0, "h": r1 - r0}
        print(name, frames[name], p.stat().st_size, "bytes", flush=True)

    # day: part of the loss of light over a whole range is given back, as an eye (or a lens) would
    lum = L["ratio"] @ np.array([0.3, 0.6, 0.1], "float32")
    r = L["ratio"] / np.clip(gaussian_filter(lum, 22 / px), 0.3, 3)[..., None] ** ADAPT
    lum = (r @ np.array([0.3, 0.6, 0.1], "float32"))[..., None]
    r = np.clip(lum, 0.05, 4) ** CONTRAST * (r / lum) ** CHROMA
    # and the shape of whole ranges is added from the same lamp on smoothed land, so they read from afar
    raw = G.shrink(np.load(G.WORK / "height.npy"))
    z = lift(raw)
    az = lamp(z, raw > 0.5, px)
    gx, gy = slopes(smooth(z, raw > 0.5, 9, px), px)
    form = np.tanh(-(gx * np.sin(az) + gy * np.cos(az)) * 9)[G.MARGIN:-G.MARGIN, G.MARGIN:-G.MARGIN, None]
    r *= 1 + FORM * form * np.where(form > 0, np.array([1.05, 1.0, 0.85]), np.array([1.1, 1.0, 0.8]))
    b = 0.55                                                     # ground brightness the bright side is exact for
    day = np.where(r <= 1, 0.5 * r, 1 - (1 - np.minimum(b * r, 0.985)) / (2 * (1 - b)))
    day = 0.5 + (day - 0.5) * inside * L["land"][..., None]
    save("day", day, (np.abs(day - 0.5) > 0.02).any(-1), DAY_Q)

    # Night and snow are a colour with an opacity, so they can be laid on a tile whose sea thins out to nothing.
    # A lamp curve: faint light is deep amber, strong light goes through gold to warm white.
    e = L["own"] * 0.9 + L["spill"]
    v = np.clip(np.log1p(e / 0.9) / np.log1p(160 / 0.9), 0, 1)
    stops = np.array([0, 0.12, 0.3, 0.5, 0.72, 1.0])
    rgb = np.array([[150, 66, 22], [160, 74, 25], [186, 98, 36], [220, 134, 52], [246, 188, 100], [255, 240, 208]]) / 255
    cov = np.interp(v, stops, [0, 0.05, 0.26, 0.62, 0.94, 1.0]) * inside[..., 0]
    save("night", np.dstack([np.interp(v, stops, rgb[:, k]) for k in range(3)] + [cov]), cov > 0.03, NIGHT_Q, 40)

    snow = np.clip(L["snow_out"], 0, 1) * inside[..., 0]
    save("snow", np.dstack([np.full_like(snow, k) for k in (0.93, 0.965, 1.0)] + [snow]), snow > 0.05, 60, 40)
    with open(FRAMES, "w") as f:
        f.write("// Written by pipeline/85_light/03_bake.py: where each light picture lies on the map (km, north up).\n")
        f.write("export const LIGHT_FRAMES = " + json.dumps(frames, indent=2) + " as const;\n")


if __name__ == "__main__":
    encode() if "--encode" in sys.argv else main()
