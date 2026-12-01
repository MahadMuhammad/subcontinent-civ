"""Build the site's first-screen intro music: beat-aligned, loudness-matched, seamlessly looping excerpts of
Kevin MacLeod tracks (CC BY 4.0) -> app/public/audio/intro-*.mp3.

Needs the source MP3s in data/raw/incompetech/ (trailer/make_trailer.sh downloads them) and the beat grid in
trailer/build/music.json (written by trailer/analyze_music.py). Run from anywhere: python3 trailer/make_intro_audio.py
"""
import json, re, subprocess, sys, os, tempfile
import numpy as np, librosa, soundfile as sf
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'data', 'raw', 'incompetech') + os.sep
OUT = os.path.join(ROOT, 'app', 'public', 'audio') + os.sep
TMP = tempfile.mkdtemp(prefix='intro-audio-')
SR = 44100
TARGET = -19.6
mj = json.load(open(os.path.join(ROOT, 'trailer', 'build', 'music.json')))
JB, BF = mj['jalandhar_beats_full'], mj['vadodora_beats_full']
G = lambda n: 84.524 + 0.74117 * n         # Naraina kick grid (fitted 84-200 s)
PRE = 0.03                                  # cut just before the attack

_cache = {}
def load(name):
    if name not in _cache:
        y, _ = librosa.load(SRC + name, sr=SR, mono=False)
        _cache[name] = y.T.astype(np.float64)   # (n, 2)
    return _cache[name]

def seg(name, a, b):
    y = load(name); return y[int(round(a * SR)):int(round(b * SR))].copy()

def ramp(n, kind):
    x = np.linspace(0, 1, n)[:, None]
    return np.sin(x * np.pi / 2) if kind == 'in' else np.cos(x * np.pi / 2)

def loop_excerpt(name, a, b, xf):
    """src[a:b] whose head is crossfaded with src[b:b+xf]: the wrap end->start continues exactly as the track would."""
    body = seg(name, a, b); tail = seg(name, b, b + xf); n = len(tail)
    body[:n] = body[:n] * ramp(n, 'in') + tail * ramp(n, 'out')
    return body

def lufs(fn):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', fn, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True)
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr)[-1]), float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', r.stderr)[-1])

def discovery():
    dh = seg('Discovery Hit.mp3', 0, 11.2)
    i0, i1 = int(9.9 * SR), int(11.2 * SR)
    dh[i0:i1] *= ramp(i1 - i0, 'out')
    dh *= 10 ** (-4.0 / 20)                 # sting ~1.5 dB hotter than the groove (source is ~5 dB hotter)
    a, b = BF[8] - PRE, BF[56] - PRE
    vad = seg('Vadodora.mp3', a, b)
    nfi = int(0.02 * SR); vad[:nfi] *= ramp(nfi, 'in')
    at = int(10.3 * SR)
    out = np.zeros((at + len(vad), 2)); out[:len(dh)] += dh; out[at:] += vad
    tail = seg('Vadodora.mp3', b, b + 0.06); n = len(tail)   # wrap: groove -> sting
    out[:n] = out[:n] * ramp(n, 'in') + tail * ramp(n, 'out')
    return out, f'Discovery Hit 0-11.2 s (fade 9.9-11.2) + Vadodora {a:.2f}-{b:.2f} s (beats 8-56) at 10.3 s'

JOBS = {
    'intro-jalandhar': ('Jalandhar', 'Jalandhar.mp3', JB[104] - PRE, JB[168] - PRE, 0.06),
    'intro-vadodara': ('Vadodara', 'Vadodora.mp3', BF[240] - PRE, BF[304] - PRE, 0.06),
    'intro-naraina': ('Naraina', 'Naraina.mp3', G(62) - PRE, G(126) - PRE, 0.06),
    'intro-dhaka': ('Dhaka', 'Dhaka.mp3', 109.0, 151.0, 1.2),
    'intro-discovery': ('Discovery Hit / Vadodara', None, None, None, None),
}

for key, (title, src, a, b, xf) in JOBS.items():
    if len(sys.argv) > 1 and key not in sys.argv[1:]: continue
    if src: y, desc = loop_excerpt(src, a, b, xf), f'{src} {a:.3f}-{b:.3f} s (loop xfade {xf} s)'
    else: y, desc = discovery()
    raw = f'{TMP}/{key}.raw.wav'; sf.write(raw, y.astype(np.float32), SR, subtype='FLOAT')
    i0, _ = lufs(raw)
    g = 10 ** ((TARGET - i0) / 20); y2 = y * g
    pk = 20 * np.log10(np.abs(y2).max())
    wav = f'{TMP}/{key}.wav'; sf.write(wav, y2.astype(np.float32), SR, subtype='FLOAT')
    mp3 = OUT + key + '.mp3'
    titles = 'Discovery Hit; Vadodara' if src is None else title
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-c:a', 'libmp3lame', '-b:a', '96k', '-ar', '44100', '-ac', '2',
                    '-map_metadata', '-1', '-id3v2_version', '3', '-write_xing', '1',
                    '-metadata', f'title={titles} (intro excerpt)', '-metadata', 'artist=Kevin MacLeod',
                    '-metadata', 'album=Subcontinent Civ intro music',
                    '-metadata', 'copyright=Kevin MacLeod (incompetech.com), CC BY 4.0',
                    '-metadata', 'comment=Excerpt of music by Kevin MacLeod (incompetech.com). Licensed under Creative Commons: By Attribution 4.0 https://creativecommons.org/licenses/by/4.0/',
                    mp3], check=True)
    i2, p2 = lufs(mp3)
    print(f'{key}: {desc}; dur {len(y)/SR:.2f} s; src {i0:.1f} LUFS gain {TARGET-i0:+.1f} dB pre-peak {pk:.1f} dBFS -> mp3 {i2:.1f} LUFS peak {p2:.1f} dBFS, {os.path.getsize(mp3)//1024} KB')
