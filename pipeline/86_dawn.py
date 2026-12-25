#!/usr/bin/env python3
"""The first picture of the site (app/public/intro/dawn.webp): the land just before sunrise.

The map's own land (the hexes it is made of, so the outline is exactly the one the map draws), almost black, with a low
sun behind the eastern horizon: a thin light along the coast, strongest where it faces the sea to the east, and on the
snow and the southern faces of the Himalaya. Transparent around the land. index.html lays it out with the map's own
opening framing (App.homeView), so the live map comes up under it without a jump.

Usage: python3 pipeline/86_dawn.py [height.npy]     (the elevation grid written by pipeline/85_light)
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ni

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HEIGHT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'data/interim/light/cache/height.npy')
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'app/public/intro/dawn.webp')
PX = 2.8                      # km per pixel of the picture
SS = 2                        # supersampling
M = 60                        # km of margin for the glow
D = json.load(open(os.path.join(ROOT, 'app/public/data/hexes.json')))['cols']
x, y, scope, water, admin = (np.array(D[k]) for k in ('x', 'y', 'scope', 'water', 'admin'))
land = (scope > 0) & (water == 0)

# the picture's frame
x0, x1 = x[land].min() - 12 - M, x[land].max() + 12 + M
y0, y1 = y[land].min() - 12 - M, y[land].max() + 12 + M
W, H = int(np.ceil((x1 - x0) / PX)), int(np.ceil((y1 - y0) / PX))
x1, y0 = x0 + W * PX, y1 - H * PX
c = PX / SS
X, Y = np.meshgrid(x0 + (np.arange(W * SS) + .5) * c, y1 - (np.arange(H * SS) + .5) * c)

# land mask from the hexes (pointy, 20 km across the flats): the nearest hex centre owns the pixel
from scipy.spatial import cKDTree
d, i = cKDTree(np.c_[x, y]).query(np.c_[X.ravel(), Y.ravel()], workers=2)
mask = (land[i] & (d < 11.6)).reshape(X.shape)
for m_, n_ in [ni.label(~mask)]:          # (a lake of a hex or two reads as a hole in the land: fill it)
    size = np.bincount(m_.ravel()); mask |= (size < 6000 / c ** 2)[m_] & ~mask
mask = mask.astype(np.float32)

# elevation (km cells 2/3 in the frame of pipeline/85_light/_grid.py)
h = np.load(HEIGHT, mmap_mode='r')
gx0 = np.floor((x.min() - 12) / 2.0) * 2.0 - 72; gy1 = np.ceil((y.max() + 12) / 2.0) * 2.0 + 72
gc = 2.0 / 3
z = ni.map_coordinates(np.asarray(h[::1], np.float32), [((gy1 - Y) / gc - .5).ravel(), ((X - gx0) / gc - .5).ravel()], order=1, mode='nearest').reshape(X.shape)
z = np.maximum(z, 0)
zz = ni.gaussian_filter(z, 1.0)

def shade(z, az, el, ex):
    gy, gx = np.gradient(z * ex / 1000.0, c); gy = -gy
    n = 1 / np.sqrt(1 + gx * gx + gy * gy)
    a, e = np.radians(az), np.radians(el)
    return np.clip((-gx * np.sin(a) * np.cos(e) - gy * np.cos(a) * np.cos(e) + np.sin(e)) * n, 0, 1)
fine, broad = shade(zz, 118, 9, 9), shade(ni.gaussian_filter(z, 9), 112, 7, 26)
flat = flat_ = np.sin(np.radians(9))
# the sun stands a few degrees up: whatever lies behind a higher ridge stays dark
lit = np.ones_like(z); z2 = ni.gaussian_filter(z, .7) / 1000.0
ux, uy = np.sin(np.radians(118)), np.cos(np.radians(118))
top = np.full_like(z2, -9)
for k_ in range(1, 46):
    s_ = k_ * c * 1.2
    top = np.maximum(top, ni.shift(z2, (uy * s_ / c, -ux * s_ / c), order=1, mode='nearest') - s_ * np.tan(np.radians(4.2)))
lit = ni.gaussian_filter(np.clip((z2 - top) / .25 + .55, 0, 1), .6)
fine = flat_ + (fine - flat_) * (.18 + .82 * lit)
rel = np.clip(fine - flat, 0, 1) * .8 + np.clip(broad - np.sin(np.radians(7)), 0, 1) * .5
high = np.clip((z - 300) / 4200, 0, 1) ** .8
east = np.clip((X - x0) / (x1 - x0), 0, 1)       # (the light comes from the east and thins out westwards)
light = (rel * (0.13 + 1.45 * high) + high ** 1.6 * .05) * (.62 + .62 * east)

# the coast (against the sea, not a land border): a thin line, brighter where it faces the dawn
hexsea = (water > 0)
sea = hexsea[i].reshape(X.shape) & (mask == 0)
din = ni.distance_transform_edt(mask > 0) * c
dsea = ni.distance_transform_edt(~sea) * c
B = ni.gaussian_filter(mask, 26 / c)
gy, gx = np.gradient(B); gy = -gy
k = np.hypot(gx, gy) + 1e-6
face = np.clip((-gx * np.sin(np.radians(105)) - gy * np.cos(np.radians(105))) / k, -1, 1)   # 1: the sea is to the east
dawn = .24 + .76 * np.clip(face * .5 + .5, 0, 1) ** 1.6
onsea = mask * (dsea < 60)
line = (np.exp(-(dsea / 5.5) ** 2) * .85 + np.exp(-dsea / 24) * .20) * mask * dawn
# (inland borders of the land: the faintest edge, so the shape is whole)
edge = np.exp(-(din / 4.5) ** 2) * mask * .10
# glow over the water outside
dout = ni.distance_transform_edt(mask == 0) * c
nearsea = ni.gaussian_filter(sea.astype(np.float32), 20 / c)
glow = np.exp(-dout / 17) * (1 - mask) * dawn * .26 * np.clip(nearsea * 1.6 - .5, 0, 1)

warm, gold, cool = np.array([255, 216, 158.]), np.array([238, 160, 78.]), np.array([90, 140, 190.])
base = np.array([9, 15, 21.])
rgb = base * (0.8 + .5 * np.clip(z / 2500, 0, 1))[..., None]
L = np.clip(light, 0, 1)[..., None]
rgb = rgb + (gold * (1 - L) + warm * L) * L * .92 + cool * (np.clip(rel, 0, 1) * .05)[..., None]
rgb = rgb + gold * line[..., None] * .95 + cool * edge[..., None]
a = np.clip(mask + (1 - mask) * glow, 0, 1)
rgb = rgb * mask[..., None] + gold * (1 - mask)[..., None]
rgb = np.clip(rgb, 0, 255)
# down to the picture (alpha-weighted)
def down(v): return v.reshape(H, SS, W, SS, -1).mean((1, 3))
rng = np.random.default_rng(7)
A = down(a[..., None]); C = down(rgb * a[..., None]) / np.maximum(A, 1e-4)
im = Image.fromarray(np.dstack([np.clip(C, 0, 255), np.clip(A * 255 + (rng.random(A.shape) - .5) * ((A > .004) & (A < .9)), 0, 255)]).round().astype(np.uint8), 'RGBA')
im.save(OUT, quality=62, alpha_quality=85, method=6)
box = land & (admin != 'MDV') if admin.dtype.kind in 'US' else land
print('frame km', round(x0, 2), round(x1, 2), round(y0, 2), round(y1, 2), 'px', W, H, 'bytes', os.path.getsize(OUT))
