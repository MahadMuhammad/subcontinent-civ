#!/usr/bin/env python3
"""Counts the flashes of a film: python3 flash_check.py film.mp4
A flash is a pair of opposing changes of relative luminance of 0.1 or more whose darker state is under 0.8 (WCAG 2.3.1), or
such a pair to and from a saturated red. Counted in every spot of the picture (80 by 45 or so); reported is, for every
second, the largest share of the picture that flashes more than 3 times within one second. The limit is 2.8 % of the
picture (a quarter of 10 degrees of view). Exit 1 if it is passed."""
import subprocess, sys
import numpy as np
fn = sys.argv[1]
w, h = map(int, subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', fn], text=True).strip().split(','))
W = 80 if w > h else 45; H = round(W * h / w)
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', fn, '-vf', f'scale={W}:{H}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
v = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3) / 255
lin = np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
Y = lin @ np.array([.2126, .7152, .0722])
R = np.maximum(0, (lin[..., 0] - lin[..., 1] - lin[..., 2]) * 320) * (lin[..., 0] / (lin.sum(-1) + 1e-9) >= .8)
def count(S, step, dark):
    """marks the frames at which a spot completes a change opposite to its last one"""
    last, d, ev = S[0].copy(), np.zeros(S[0].shape, int), np.zeros(S.shape, bool)
    for t in range(1, len(S)):
        s = S[t]; way = np.sign(s - last).astype(int)
        on = (way == d) & (way != 0)                                             # further the same way
        turn = ~on & (np.abs(s - last) >= step) & (np.minimum(s, last) < dark)   # a real change the other way
        ev[t] = turn; d = np.where(turn, way, d); last = np.where(on | turn, s, last)
    return ev
bad = 0
for name, ev in (('light', count(Y, .1, .8)), ('red', count(R, 20, 1e9))):
    c = np.cumsum(np.concatenate([np.zeros((1, H, W), int), ev.astype(int)]), 0)
    share = np.array([((c[min(len(ev), t + 30)] - c[t]) // 2 > 3).mean() for t in range(len(ev))])
    worst = share.argmax(); bad = max(bad, share.max())
    over = [t for t in range(len(share)) if share[t] > .028]
    print(f'{name}: worst second starts at {worst / 30:.2f} s, {100 * share.max():.1f} % of the picture flashes more than 3 times' + (f'; over the limit in seconds from {over[0] / 30:.2f} to {over[-1] / 30:.2f}' if over else ''))
sys.exit(int(bad > .028))
