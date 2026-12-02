"""Build app/public/audio/intro-wonders.mp3: the 'ancient-cities' intro film's music, a beat-aligned,
loudness-matched, seamlessly looping excerpt of Kevin MacLeod's "Hidden Wonders" (santur, strings, tanpura,
percussion; CC BY 4.0). Modelled on trailer/make_intro_audio.py (same loop crossfade, loudness target and MP3
settings).

The excerpt is 16 bars long (76 bpm, 4/4, bar = 3.199 s), from HW(15) = 90.04 s to HW(143) = 141.22 s: it starts
half a beat before a bar line, so the break below begins where the film itself starts (the prologue runs ~13.2 s).
Its shape is what the film is cut to:
  cue  0.0-13.2 s  groove (under the continental-drift prologue)
  cue 13.2-26.0 s  the bass and drums drop out (bar line HW(48) = 103.24 s): four bars of santur and strings
                   alone (the film's black title cards and its quiet, reverent opening)
  cue 26.0 s       bass and drums come back on the bar line (HW(80) = 116.03 s): the oldest city surfaces
  cue 26.0-51.2 s  groove to the end (the rest of the film; the hand-over fades it)
HW(n) is the 152-per-minute pulse that librosa tracks in the source (two per beat), fitted on 84-145 s
(residual < 0.07 s); bar lines are every 8 pulses, at HW(8k).

Needs the source MP3 in data/raw/incompetech/ (trailer/make_trailer.sh downloads it into the main checkout;
pass another folder as the first argument). Run: python3 trailer/make_intro_audio_wonders.py [srcdir]
"""
import re, subprocess, sys, os, tempfile
import numpy as np, librosa, soundfile as sf
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = (sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'data', 'raw', 'incompetech')).rstrip(os.sep) + os.sep
OUT = os.path.join(ROOT, 'app', 'public', 'audio') + os.sep
TMP = tempfile.mkdtemp(prefix='intro-audio-')
SR = 44100
TARGET = -19.6                              # the other intro excerpts' integrated loudness (LUFS)
HW = lambda n: 84.045 + 0.39984 * n         # Hidden Wonders pulse grid (fitted 84-145 s)
PRE = 0.03                                  # cut just before the attack
XF = 0.06                                   # loop crossfade (s)

def ramp(n, kind):
    x = np.linspace(0, 1, n)[:, None]
    return np.sin(x * np.pi / 2) if kind == 'in' else np.cos(x * np.pi / 2)

def lufs(fn):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', fn, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True)
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr)[-1]), float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', r.stderr)[-1])

y, _ = librosa.load(SRC + 'Hidden Wonders.mp3', sr=SR, mono=False)
y = y.T.astype(np.float64)
a, b = HW(15) - PRE, HW(143) - PRE
seg = lambda s, e: y[int(round(s * SR)):int(round(e * SR))].copy()
# src[a:b] whose head is crossfaded with src[b:b+XF]: the wrap end -> start continues as the track would
body, tail = seg(a, b), seg(b, b + XF)
n = len(tail)
body[:n] = body[:n] * ramp(n, 'in') + tail * ramp(n, 'out')

key = 'intro-wonders'
raw = f'{TMP}/{key}.raw.wav'; sf.write(raw, body.astype(np.float32), SR, subtype='FLOAT')
i0, _ = lufs(raw)
y2 = body * 10 ** ((TARGET - i0) / 20)
pk = 20 * np.log10(np.abs(y2).max())
wav = f'{TMP}/{key}.wav'; sf.write(wav, y2.astype(np.float32), SR, subtype='FLOAT')
mp3 = OUT + key + '.mp3'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-c:a', 'libmp3lame', '-b:a', '96k', '-ar', '44100', '-ac', '2',
                '-map_metadata', '-1', '-id3v2_version', '3', '-write_xing', '1',
                '-metadata', 'title=Hidden Wonders (intro excerpt)', '-metadata', 'artist=Kevin MacLeod',
                '-metadata', 'album=Subcontinent Civ intro music',
                '-metadata', 'copyright=Kevin MacLeod (incompetech.com), CC BY 4.0',
                '-metadata', 'comment=Excerpt of music by Kevin MacLeod (incompetech.com). Licensed under Creative Commons: By Attribution 4.0 https://creativecommons.org/licenses/by/4.0/',
                mp3], check=True)
i2, p2 = lufs(mp3)
print(f'{key}: Hidden Wonders.mp3 {a:.3f}-{b:.3f} s (loop xfade {XF} s); dur {len(body)/SR:.2f} s; src {i0:.1f} LUFS '
      f'gain {TARGET-i0:+.1f} dB pre-peak {pk:.1f} dBFS -> mp3 {i2:.1f} LUFS peak {p2:.1f} dBFS, {os.path.getsize(mp3)//1024} KB')
