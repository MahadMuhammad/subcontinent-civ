#!/usr/bin/env python3
"""Music for the two films -> build/music_mix_<cut>.wav (48 kHz stereo float, -14 LUFS, true peak under -2.5 dB, so that the encoded sound stays under -1 dB).

Reads "audio" from build/timeline_<cut>.json (written by capture.cjs, or `node capture.cjs --timeline`):
  clips  [{src | sfx, from, to, at, db, in, out, lp}]  pieces of the recordings; seconds of the track, film time, gain,
         fade lengths. A piece that starts on a beat is cut 12 ms before the attack, where the track is quiet.
  still  [[a, b], ...]  the silences: checked, never above -50 dB
Only recorded music is used (Kevin MacLeod, CC BY 4.0, and the strokes in sfx/ cut from his recordings).
"""
import json, os, re, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt

HERE = os.path.dirname(os.path.abspath(__file__))
MUS = os.environ.get('TRAILER_MUSIC_DIR') or os.path.join(HERE, '..', 'data', 'raw', 'incompetech')
CUT = os.environ.get('TRAILER_CUT') or sys.exit('set TRAILER_CUT=feed or TRAILER_CUT=full')
SR, PRE = 48000, 0.012
TARGET, CEIL = -14.0, -2.6     # LUFS; dB of the limiter (AAC adds up to 1 dB)
with open(os.path.join(HERE, 'build', f'timeline_{CUT}.json')) as f: TL = json.load(f)
A, N = TL['audio'], int(round(TL['frames'] / TL['fps'] * SR))
_c = {}


def load(c):
    fn = os.path.join(MUS, c['src']) if 'src' in c else os.path.join(HERE, 'sfx', c['sfx'] + '.wav')
    if fn not in _c:
        if not os.path.exists(fn): sys.exit(f'missing recording: {fn}')
        r = subprocess.run(['ffmpeg', '-v', 'error', '-i', fn, '-ar', str(SR), '-ac', '2', '-f', 'f32le', '-'], capture_output=True, check=True)
        _c[fn] = np.frombuffer(r.stdout, np.float32).reshape(-1, 2)
    return _c[fn]


def ebu(fn):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', fn, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r)[-1]), float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', r)[-1])


def limit(x, ceil):
    """a look-ahead limiter: the gain is the smoothed minimum of what each 4x peak needs"""
    from scipy.signal import resample_poly
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    pk = np.abs(resample_poly(x, 4, 1, axis=0)).max(1)[:len(x) * 4].reshape(-1, 4).max(1)
    g = np.minimum(1, ceil / np.maximum(pk, 1e-9))
    w = int(.008 * SR) | 1
    g = uniform_filter1d(minimum_filter1d(g, w), w)              # attack and release under 10 ms
    slow = uniform_filter1d(minimum_filter1d(g, int(.12 * SR)), int(.12 * SR))
    return x * np.minimum(g, slow)[:, None], 20 * np.log10(g.min())


mix = np.zeros((N, 2))
for c in A['clips']:
    x = load(c)
    a, b = c.get('from', 0) - PRE, c.get('to', len(x) / SR)
    i0 = max(0, int(round(a * SR))); s = x[i0:int(round(b * SR))].astype(np.float64).copy()
    at = int(round((c['at'] - PRE) * SR)) + (i0 - int(round(a * SR)))
    if 'sfx' in c: at = int(round(c['at'] * SR))
    if at < 0: s, at = s[-at:], 0
    s = s[:N - at]
    if c.get('lp'): s = sosfilt(butter(2, c['lp'], fs=SR, output='sos'), s, axis=0)
    fi, fo = int(c.get('in', .008) * SR), int(c.get('out', .012) * SR)
    s[:fi] *= np.sin(np.linspace(0, np.pi / 2, fi))[:, None]
    s[-fo:] *= np.cos(np.linspace(0, np.pi / 2, fo))[:, None]
    mix[at:at + len(s)] += s * 10 ** (c.get('db', 0) / 20)
end = int(A.get('endFade', .4) * SR)
mix[-end:] *= np.cos(np.linspace(0, np.pi / 2, end))[:, None]
out = os.path.join(HERE, 'build', f'music_mix_{CUT}.wav')
g = 0.0
for _ in range(5):
    y, red = limit(mix * 10 ** (g / 20), 10 ** (CEIL / 20))
    sf.write(out, y.astype(np.float32), SR, subtype='FLOAT')
    I, tp = ebu(out)
    if abs(I - TARGET) < .1: break
    g += TARGET - I
print(f'{out}: {N / SR:.2f} s, {I:.1f} LUFS, true peak {tp:.1f} dB, gain {g:+.1f} dB, limiter at most {red:.1f} dB')
for a, b in A.get('still', []):
    r = 20 * np.log10(np.sqrt((y[int(a * SR):int(b * SR)] ** 2).mean()) + 1e-9)
    print(f'silence {a:.2f}-{b:.2f} s: {r:.0f} dB')
    if r > -50: sys.exit('the silence is not silent')
