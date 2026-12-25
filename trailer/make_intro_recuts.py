"""Build the two flagship intro films' music: re-cuts of Kevin MacLeod's "Jalandhar" (CC BY 4.0) that move the piece's
breakdown (its near-silent stretch) under the film's black screens, so the hush, the black and the reveal on the
re-entry line up (the trailer's "hook" cut does the same: the rewind over the breakdown, the Mauryas on the re-entry).
Beat-aligned (every join is a one-beat equal-power crossfade centred on a bar line), seamlessly looping (the head is
crossfaded with what follows the last bar in the piece) and loudness-matched.

  app/public/audio/intro-rewind-2.mp3 (film 'rewind'; seconds from the tap that starts the intro, the drift prologue
                                      takes about the first 13 s)
     0.00 –  7.42  the end of the breakdown (k102–k112): India leaves Africa in near silence
     7.42          the groove drops (k112) as India hits Asia
    13.35          into the start of the breakdown (k96): the black title cards and the year counter running
                   backwards play over it
    25.21          the re-entry (k112): THE MAURYAS, 86%
    25.21 – 40.0   the groove (k112–k132); the loop goes back to the quiet breakdown, which lands under the film's
                   one small fire ("100,000 years ago")
  (the file's name carries a number: /audio/ is cached for a month, so a re-cut track gets a new name)

  app/public/audio/intro-seven.mp3   (film 'seven-nations')
     0.00 –  7.42  the end of the breakdown (k102–k112), the drop (k112) as India hits Asia
     7.42 – 37.04  the groove (k112–k152) under the seven nations
    37.04          into the second half of the breakdown (k104): the held black card before the holiest moment
    42.97          the re-entry (k112): the tree planted in 288 BCE, still alive
    42.97 – 51.87  the groove (k112–k124), then the loop

Needs the source MP3 in data/raw/incompetech/ (or TRAILER_MUSIC_DIR) and the beat grid in trailer/build/music.json
(or MUSIC_JSON; written by trailer/analyze_music.py). Run from anywhere: python3 trailer/make_intro_recuts.py [name…]
Level: the same gain as intro-jalandhar.mp3 (make_intro_audio.py brings Jalandhar k104–k168 to −19.6 LUFS), so the
groove plays at exactly the loudness of the other intro tracks; the integrated value reads lower (about −21 LUFS)
only because of the long near-silent breakdown.
"""
import json, re, subprocess, os, tempfile, sys
import numpy as np, librosa, soundfile as sf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(os.environ.get('TRAILER_MUSIC_DIR') or os.path.join(ROOT, 'data', 'raw', 'incompetech'), 'Jalandhar.mp3')
OUT = os.path.join(ROOT, 'app', 'public', 'audio') + os.sep
TMP = tempfile.mkdtemp(prefix='intro-recuts-')
SR = 44100
TARGET = -19.6
PRE = 0.03                                   # cut just before the attack (as make_intro_audio.py)
mj = json.load(open(os.environ.get('MUSIC_JSON') or os.path.join(ROOT, 'trailer', 'build', 'music.json')))
JB = mj['jalandhar_beats_full']              # one entry per half bar (two beats at ~161 bpm)

# name: (title, [(k_from, k_to), …]); each part plays as written, parts are joined on their bar lines
JOBS = {
    'intro-rewind-2': ('Jalandhar (intro excerpt, rewind)', [(102, 120), (96, 132)]),
    'intro-seven': ('Jalandhar (intro excerpt, seven nations)', [(102, 152), (104, 124)]),
}

y, _ = librosa.load(SRC, sr=SR, mono=False)
y = y.T.astype(np.float64)
seg = lambda a, b: y[int(round(a * SR)):int(round(b * SR))].copy()

def ramp(n, kind):
    x = np.linspace(0, 1, n)[:, None]
    return np.sin(x * np.pi / 2) if kind == 'in' else np.cos(x * np.pi / 2)

def lufs(fn):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', fn, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True)
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr)[-1]), float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', r.stderr)[-1])

XF = (JB[121] - JB[120]) / 2                 # one beat
NX = int(round(XF * SR))

# gain: the same as intro-jalandhar.mp3 (Jalandhar k104–k168 brought to TARGET)
rw = f'{TMP}/ref.wav'; sf.write(rw, seg(JB[104] - PRE, JB[168] - PRE).astype(np.float32), SR, subtype='FLOAT')
G_DB = TARGET - lufs(rw)[0]

for key, (title, parts) in JOBS.items():
    if len(sys.argv) > 1 and key not in sys.argv[1:]: continue
    out, marks = None, []
    for i, (ka, kb) in enumerate(parts):
        a = JB[ka] - PRE - (XF / 2 if i else 0)
        b = JB[kb] - PRE + (XF / 2 if i < len(parts) - 1 else 0)
        p = seg(a, b)
        if i: p[:NX] *= ramp(NX, 'in')
        if i < len(parts) - 1: p[-NX:] *= ramp(NX, 'out')
        if out is None: out = p
        else:
            marks.append((len(out) - NX / 2) / SR)
            o = np.zeros((len(out) + len(p) - NX, 2)); o[:len(out)] += out; o[len(out) - NX:] += p; out = o
    k_end = parts[-1][1]
    tail = seg(JB[k_end] - PRE, JB[k_end] - PRE + 0.06); m = len(tail)
    out[:m] = out[:m] * ramp(m, 'in') + tail * ramp(m, 'out')
    y2 = out * 10 ** (G_DB / 20)
    wav = f'{TMP}/{key}.wav'; sf.write(wav, y2.astype(np.float32), SR, subtype='FLOAT')
    i0, p0 = lufs(wav)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-c:a', 'libmp3lame', '-b:a', '96k', '-ar', '44100', '-ac', '2',
                    '-map_metadata', '-1', '-id3v2_version', '3', '-write_xing', '1',
                    '-metadata', f'title={title}', '-metadata', 'artist=Kevin MacLeod',
                    '-metadata', 'album=Subcontinent Civ intro music',
                    '-metadata', 'copyright=Kevin MacLeod (incompetech.com), CC BY 4.0',
                    '-metadata', 'comment=Excerpt of music by Kevin MacLeod (incompetech.com). Licensed under Creative Commons: By Attribution 4.0 https://creativecommons.org/licenses/by/4.0/',
                    OUT + key + '.mp3'], check=True)
    i2, p2 = lufs(OUT + key + '.mp3')
    print(f'{key}: parts {parts}, joins at {", ".join(f"{t:.2f}" for t in marks)} s, length {len(out)/SR:.2f} s; '
          f'gain {G_DB:+.1f} dB (as intro-jalandhar) -> mp3 {i2:.1f} LUFS integrated, peak {p2:.1f} dBFS, {os.path.getsize(OUT + key + ".mp3")//1024} KB')
