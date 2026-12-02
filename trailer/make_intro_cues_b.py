"""Build two intro cues that hold their breath where a film cuts to black (Kevin MacLeod, CC BY 4.0):

  intro-megacities  "Jalandhar": the first 12 bars are exactly intro-jalandhar, then the groove stops dead on a bar
                    line and the composer's own quiet bars (the ones that open intro-jalandhar) play for 2 bars,
                    then the groove comes back on the downbeat and runs on. The megacities film puts its black
                    "Karachi, 1729" card in that hush and lands Karachi's 21 million on the groove's return.
  intro-faiths      "Vadodora": the first 5 bars are exactly intro-vadodara (the build and the full band's entry,
                    under the prologue), then 2 bars of the composer's own breakdown (a single stroke, then
                    silence, twice), then the full band comes back on the downbeat. The faiths film puts its black
                    "First, one lamp." card in that hush and lights the land on the return.

Every cut is on a bar line of the beat grid in trailer/build/music.json (bars of 4 beats; the excerpts' bar 0 is the
same beat make_intro_audio.py starts on). Each cue is loudness-matched to the other intro tracks
(-19.6 LUFS integrated before encoding, as make_intro_audio.py does), so the shared bars sound the same. Each cue is long
enough that a film never reaches the loop point; if it does, the wrap fades back to the cue's quiet opening.

Needs the source MP3s in data/raw/incompetech/ and trailer/build/music.json (trailer/analyze_music.py).
Run: python3 trailer/make_intro_cues_b.py [intro-megacities] [intro-faiths]
"""
import json, os, re, subprocess, sys, tempfile
import numpy as np, librosa, soundfile as sf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAIN = os.environ.get('SCC_ROOT', ROOT)            # where data/raw and trailer/build live (a worktree may lack them)
SRC = os.path.join(MAIN, 'data', 'raw', 'incompetech') + os.sep
OUT = os.path.join(ROOT, 'app', 'public', 'audio') + os.sep
TMP = tempfile.mkdtemp(prefix='intro-cues-')
SR = 44100
TARGET = -19.6
PRE = 0.03                                          # cut just before the attack (as make_intro_audio.py)
mj = json.load(open(os.path.join(MAIN, 'trailer', 'build', 'music.json')))
JB, BF = mj['jalandhar_beats_full'], mj['vadodora_beats_full']

_cache = {}
def load(name):
    if name not in _cache:
        y, _ = librosa.load(SRC + name, sr=SR, mono=False)
        _cache[name] = y.T.astype(np.float64)
    return _cache[name]

def seg(name, a, b):
    y = load(name); return y[int(round(a * SR)):int(round(b * SR))].copy()

def ramp(n, kind):
    x = np.linspace(0, 1, n)[:, None]
    return np.sin(x * np.pi / 2) if kind == 'in' else np.cos(x * np.pi / 2)

def fade(y, ms_in, ms_out):
    a, b = int(ms_in * SR / 1000), int(ms_out * SR / 1000)
    if a: y[:a] *= ramp(a, 'in')
    if b: y[-b:] *= ramp(b, 'out')
    return y

def lufs(fn):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', fn, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True)
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr)[-1]), float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', r.stderr)[-1])

def build(name, B, parts):
    """parts: [(beat_from, beat_to, fade_in_ms, fade_out_ms)] — beat indices into the grid B, concatenated in order.
    A part that continues the one before it in the source (same beat) is joined without a fade."""
    out, desc, t = [], [], 0.0
    for k, (i, j, fi, fo) in enumerate(parts):
        a, b = B[i] - PRE, B[j] - PRE
        y = fade(seg(name, a, b), fi, fo)
        out.append(y); desc.append(f'beats {i}-{j} ({a:.2f}-{b:.2f} s) at {t:.2f} s'); t += len(y) / SR
    y = np.concatenate(out)
    # wrap: the last part ends on a bar line; a short fade keeps the jump back to the quiet opening click-free
    y = fade(y, 0, 60)
    raw = f'{TMP}/cue.wav'; sf.write(raw, y.astype(np.float32), SR, subtype='FLOAT')
    i0 = lufs(raw)[0]
    return y * 10 ** ((TARGET - i0) / 20), f'{name}: ' + '; '.join(desc) + f'; src {i0:.1f} LUFS gain {TARGET - i0:+.1f} dB'

JOBS = {
    # intro-jalandhar is JB[104]..JB[168]: bars 0-1 quiet (the end of the composer's breakdown), the groove from bar 2
    'intro-megacities': ('Jalandhar', 'Jalandhar.mp3', JB, [
        (104, 152, 0, 120),     # bars 0-11 = intro-jalandhar's first 12 bars; the groove stops dead on bar 12
        (104, 112, 15, 0),      # bars 12-13: the quiet bars again (hush)
        (112, 136, 0, 0),       # bars 14-19: the groove returns on its own downbeat (continues the bar before, in the source)
    ]),
    # intro-vadodara is BF[240]..BF[304]: the build, then the full band from bar 4 (BF[256])
    'intro-faiths': ('Vadodora', 'Vadodora.mp3', BF, [
        (240, 260, 0, 120),     # bars 0-4 = intro-vadodara's first 5 bars
        (196, 204, 15, 0),      # bars 5-6: two bars of the composer's breakdown: a stroke, then silence (hush)
        (256, 324, 0, 0),       # bars 7-23: the full band's entry again (as after the build), and on
    ]),
}

for key, (title, src, B, parts) in JOBS.items():
    if len(sys.argv) > 1 and key not in sys.argv[1:]: continue
    y, desc = build(src, B, parts)
    pk = 20 * np.log10(np.abs(y).max())
    if pk > -0.5: y *= 10 ** ((-0.5 - pk) / 20)
    wav = f'{TMP}/{key}.wav'; sf.write(wav, y.astype(np.float32), SR, subtype='FLOAT')
    mp3 = OUT + key + '.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-c:a', 'libmp3lame', '-b:a', '96k', '-ar', '44100', '-ac', '2',
                    '-map_metadata', '-1', '-id3v2_version', '3', '-write_xing', '1',
                    '-metadata', f'title={title} (intro excerpt)', '-metadata', 'artist=Kevin MacLeod',
                    '-metadata', 'album=Subcontinent Civ intro music',
                    '-metadata', 'copyright=Kevin MacLeod (incompetech.com), CC BY 4.0',
                    '-metadata', 'comment=Excerpt of music by Kevin MacLeod (incompetech.com). Licensed under Creative Commons: By Attribution 4.0 https://creativecommons.org/licenses/by/4.0/',
                    mp3], check=True)
    i2, p2 = lufs(mp3)
    print(f'{key}: {desc}; dur {len(y)/SR:.2f} s; pre-peak {pk:.1f} dBFS -> mp3 {i2:.1f} LUFS peak {p2:.1f} dBFS, {os.path.getsize(mp3)//1024} KB')
