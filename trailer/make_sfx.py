#!/usr/bin/env python3
"""Real recorded cinematic hits for the site intros and the trailer, cut from Kevin MacLeod's music.

Synthesised BRAAMs / booms / risers / ticks / whooshes sounded artificial, so every accent is a one-shot cut
from a real recording: orchestral tutti hits, taiko and drum hits, stick clicks, cymbal / orchestral swells, chimes
and bells. All sources are by Kevin MacLeod (incompetech.com), licensed CC BY 4.0, and are credited with the site's
music (app/src/ui/sound.ts musicCreditsHTML, DATA_LICENSE.md, README.md).

Each sample: the source file, the onset (refined to the first sample of the attack), the length kept (its natural
tail), light clean-up only (a high- / low-pass where another instrument's rumble or hiss would leak in, short
fades at the edges, a reversal for the reverse-cymbal whooshes), then loudness matching: every variant of a kind
gets the same momentary-max loudness (EBU R128 M, 400 ms), so variants are interchangeable at one level.

Outputs
  trailer/sfx/<kind>-<n>.wav        48 kHz stereo 16-bit, used by trailer/mix_audio.py ("synth" clips)
  trailer/sfx/sfx.json              manifest: per file its source, timestamps, length, loudness, peak, anchor
  app/public/audio/hits/<kind>-<n>.mp3   the site's subset (shorter cuts where noted), 44.1 kHz stereo MP3
                                         (96 kbps; 128 kbps for the short bright ones), used by sound.hit()

Usage
  python3 trailer/make_sfx.py                 build everything (downloads missing source tracks to TRAILER_MUSIC_DIR)
  python3 trailer/make_sfx.py --only a-1,b-2  rebuild only these samples (their manifest entries are updated)
  python3 trailer/make_sfx.py --audit DIR     also write per-sample spectrograms + an audition WAV per kind to DIR
Requires ffmpeg, numpy, scipy, librosa, soundfile (trailer/requirements.txt).
"""
import argparse, json, os, subprocess, sys, urllib.parse

import numpy as np
import scipy.signal as ss

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
MUS = os.environ.get('TRAILER_MUSIC_DIR') or os.path.join(ROOT, 'data', 'raw', 'incompetech')
OUT_WAV = os.path.join(HERE, 'sfx')
OUT_SITE = os.path.join(ROOT, 'app', 'public', 'audio', 'hits')
SR = 48000

# Loudness (momentary max, LUFS) every variant of a kind is matched to. The levels only need to be consistent:
# mix_audio.py and sound.ts set each kind's playback level from these numbers. Short sounds read lower on a 400 ms
# meter, so ticks sit lower to keep their peaks under -1 dBFS.
REF_M = {'braam': -16.0, 'boom': -16.0, 'thump': -18.0, 'tick': -26.0, 'riser': -16.0, 'whoosh': -18.0,
         'shimmer': -20.0, 'drone': -20.0, 'open': -22.0, 'place': -22.0, 'arrive': -20.0}

# ------------------------------------------------------------------------------------------------------------------
# The library. t: the onset in the source (s; refined to the attack unless exact=True). For risers and the
# reverse-cymbal whooshes `end` is the landing point instead (the sample ends there: the swell stops dead, or the
# reversed crash peaks there). len: seconds kept. fade: fade-out (s) at the end. hp / lp: Butterworth high- / low-
# pass (Hz, 2nd order, causal so the attack is not smeared). mid: dB added above 250 Hz (so a low drum is not lost on a
# phone speaker). site: True to ship it on the site too, or a dict
# overriding fields for the site's cut (shorter risers). anchor (whoosh): where its peak is, in s from its start.
# ------------------------------------------------------------------------------------------------------------------
SAMPLES = [
    # BRAAM: big low orchestral / brass hits with their own hall tail
    dict(name='braam-1', src='Danse Macabre - Big Hit 1', t=0.55, len=3.4, fade=1.0, hp=28, site=False,
         note='full orchestra: two-note tutti hit (low brass, strings, bass drum) and its hall decay'),
    dict(name='braam-2', src='Danse Macabre - Big Hit 2', t=0.29, len=3.4, fade=1.0, hp=28, site=False,
         note='full orchestra: two-note tutti hit, a different voicing'),
    dict(name='braam-3', src='Discovery Hit', t=6.86, len=3.0, fade=1.4, hp=28, site=False,
         note='brass, strings and a cymbal crash: the third note of the sting'),
    dict(name='braam-4', src='Ambush', t=27.32, len=2.6, fade=1.2, hp=28, site=False,
         note='low strings, brass and bass drum entering together at the climax'),
    dict(name='braam-5', src='Ambush', t=27.32, len=2.6, fade=1.2, hp=28, lp=3000, mid=10, site=True,
         note='braam-4 with its middle brought up, so that a phone speaker plays it too'),
    # BOOM: taiko / drum impacts
    dict(name='boom-1', src='Mountain Emperor', t=192.03, len=2.6, fade=1.3, hp=25, site=False,
         note='the last taiko stroke of the piece (with the gamelan ringing on)'),
    dict(name='boom-2', src='Naraina', t=201.64, len=2.8, fade=1.4, hp=25, site=False,
         note='the final hit of Naraina: drums, bass and cymbal, and its decay'),
    dict(name='boom-4', src='Naraina', t=201.64, len=2.8, fade=1.4, hp=25, lp=1600, mid=14, site=True,
         note='boom-2 without its cymbal, and with the drum skins brought up for phone speakers'),
    dict(name='boom-3', src='Gustav Sting', t=10.92, len=2.3, fade=1.1, hp=25, site=False,
         note='the closing drum and gong stroke of the sting'),
    # THUMP (trailer only): short dry drum hits
    dict(name='thump-1', src='Mountain Emperor', t=0.035, len=0.38, fade=0.16, hp=30, site=False,
         note='the opening taiko stroke, before the next one comes in'),
    dict(name='thump-2', src='Western Streets', t=34.696, len=0.3, fade=0.12, hp=30, site=False,
         note='tenor / bass drum stroke between rests'),
    dict(name='thump-3', src='Western Streets', t=40.031, len=0.48, fade=0.22, hp=30, site=False,
         note='drum stroke between rests'),
    # TICK: dry stick clicks (a clock / woodblock-like tick)
    dict(name='tick-1', src='Western Streets', t=85.351, len=0.15, fade=0.08, hp=350, site=False,
         note='stick click on its own'),
    dict(name='tick-2', src='Western Streets', t=10.385, len=0.15, fade=0.08, hp=350, site=False,
         note='stick click on its own'),
    dict(name='tick-3', src='Western Streets', t=88.689, len=0.15, fade=0.08, hp=350, site=False,
         note='stick click on its own'),
    dict(name='tick-4', src='Western Streets', t=26.717, len=0.15, fade=0.08, hp=350, site=False,
         note='stick click on its own'),
    # RISER: real swells that stop dead on the landing (end = the landing in the source)
    dict(name='riser-1', src='Redletter', end=177.22, len=2.4, hp=180, site=False,
         note='cymbal roll and high strings swelling, cut off'),
    dict(name='riser-2', src="Sneak 'n Get Caught", end=43.26, len=2.4, hp=120, site=False,
         note='orchestral crescendo (strings, winds, cymbal) up to the sting'),
    dict(name='riser-3', src='Western Streets', end=76.44, len=1.9, hp=60, site=dict(len=1.6),
         note='snare and timpani roll crescendo up to the crash'),
    dict(name='riser-4', src="Sneak 'n Get Caught", end=43.26, len=13.0, hp=60, site=False,
         note='the whole crescendo (for long risers in the trailer)'),
    # WHOOSH: a short cymbal swell, and reversed crash tails (the classic reverse cymbal)
    dict(name='whoosh-1', src='Redletter', end=177.22, len=0.8, hp=1200, tail=0.3, site=True,
         note='cymbal swell, cut off, with a short release'),
    dict(name='whoosh-2', src='Western Streets', t=76.455, len=0.9, hp=1500, reverse=True, tail=0.12, site=False,
         note='the crash and chimes after the roll, reversed'),
    dict(name='whoosh-3', src='Discovery Hit', t=6.86, len=0.85, hp=2500, reverse=True, tail=0.12, site=False,
         note='the cymbal crash of the sting, reversed (high-passed above the brass)'),
    # SHIMMER: metal and bell sparkle
    dict(name='shimmer-1', src='Western Streets', t=76.455, len=3.0, fade=1.6, hp=450, site=False,
         note='cymbal crash and tubular chimes ringing on'),
    dict(name='shimmer-2', src='Hidden Wonders', t=0.441, len=1.5, fade=0.8, hp=1400, site=False,
         note='the santur figure that opens the piece (from silence), high-passed above the strings and tanpura'),
    dict(name='shimmer-3', src='Mountain Emperor', t=192.03, len=3.2, fade=1.6, hp=560, site=False,
         note='the gamelan stroke over the last taiko hit, high-passed above the drum'),
    # DRONE (trailer only): the tanpura-like drone that opens Dhaka
    dict(name='drone-1', src='Dhaka', t=1.2, len=4.5, fade=0.6, exact=True, hp=30, fade_in=0.3, site=False,
         note='the drone alone at the start of Dhaka'),
    # The map's own three sounds (sound.play): single soft drum strokes that stand between rests, nothing metallic
    dict(name='open-1', src='Western Streets', t=39.381, len=0.42, fade=0.26, hp=70, lp=2400, site=True,
         note='tenor drum, one light stroke between rests: a card or panel opens'),
    dict(name='arrive-1', src='Western Streets', t=8.707, len=1.0, fade=0.6, hp=45, lp=2600, mid=9, site=True,
         note='bass drum, one stroke ringing out into a rest: the map lands on a place'),
    dict(name='place-1', src='Western Streets', t=63.367, len=0.4, fade=0.26, hp=90, lp=2600, site=True,
         note='high tom, one light stroke between rests: a choice is set down'),
]

SITE_KBPS = {'tick': 128, 'shimmer': 128, 'whoosh': 112}


def kind(name):
    return name.rsplit('-', 1)[0]


# ------------------------------------------------------------------------------------------------ audio helpers
def fetch(title):
    fn = os.path.join(MUS, title.replace("'", '') + '.mp3')   # incompetech file names drop apostrophes
    if os.path.exists(fn) and os.path.getsize(fn) > 0:
        return fn
    os.makedirs(MUS, exist_ok=True)
    url = 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/' + urllib.parse.quote(title.replace("'", '')) + '.mp3'
    print(f'== fetch {title}.mp3')
    r = subprocess.run(['curl', '-sSLf', '--retry', '5', '--retry-delay', '5', '--retry-all-errors', '-m', '300',
                        '-o', fn + '.part', url])
    if r.returncode or not os.path.exists(fn + '.part'):
        sys.exit(f'could not download {url}: put "{title}.mp3" in {MUS} by hand')
    os.replace(fn + '.part', fn)
    return fn


def load(fn, t0, dur):
    """decode a stereo excerpt at SR with ffmpeg -> float32 [2, n]"""
    r = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{max(0.0, t0):.4f}', '-t', f'{dur:.4f}', '-i', fn,
                        '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    x = np.frombuffer(r.stdout, np.float32).reshape(-1, 2).T.copy()
    if t0 < 0:
        x = np.concatenate([np.zeros((2, int(-t0 * SR)), np.float32), x], axis=1)
    return x


def refine_onset(fn, t):
    """the first sample of the attack near t: where the rise into the local peak starts (envelope crosses 10 % of
    the peak, 3 ms margin)"""
    x = load(fn, t - 0.06, 0.16).mean(0)
    env = np.convolve(np.abs(x), np.ones(48) / 48, 'same')
    pk = int(np.argmax(env[: int(0.13 * SR)]))
    lo = env[:pk + 1]
    base = np.median(env[: int(0.03 * SR)])
    thr = base + 0.1 * (env[pk] - base)
    i = pk
    while i > 0 and lo[i] > thr:
        i -= 1
    return t - 0.06 + i / SR - 0.003


def butter(x, hp=None, lp=None, mid=0):
    if mid:
        x = x + (10 ** (mid / 20) - 1) * ss.sosfilt(ss.butter(1, 250, 'highpass', fs=SR, output='sos'), x, axis=1)
    if hp:
        x = ss.sosfilt(ss.butter(2, hp, 'highpass', fs=SR, output='sos'), x, axis=1)
    if lp:
        x = ss.sosfilt(ss.butter(2, lp, 'lowpass', fs=SR, output='sos'), x, axis=1)
    return x.astype(np.float32)


def fades(x, fin, fout):
    n = x.shape[1]
    if fin:
        k = min(n, max(1, int(fin * SR)))
        x[:, :k] *= np.sin(np.linspace(0, np.pi / 2, k)) ** 2
    if fout:
        k = min(n, max(1, int(fout * SR)))
        x[:, n - k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
    return x


def _biquad(b, a):
    return np.array(b) / a[0], np.array(a) / a[0]


def k_weight(x, fs):
    """ITU-R BS.1770 K-weighting (high shelf +4 dB at 1.5 kHz, high-pass at 38 Hz)"""
    G, Q, fc = 4.0, 1 / np.sqrt(2), 1500.0
    A = 10 ** (G / 40); w0 = 2 * np.pi * fc / fs; al = np.sin(w0) / (2 * Q); c = np.cos(w0); sA = np.sqrt(A)
    b1, a1 = _biquad([A * ((A + 1) + (A - 1) * c + 2 * sA * al), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - 2 * sA * al)],
                     [(A + 1) - (A - 1) * c + 2 * sA * al, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - 2 * sA * al])
    Q, fc = 0.5, 38.0
    w0 = 2 * np.pi * fc / fs; al = np.sin(w0) / (2 * Q); c = np.cos(w0)
    b2, a2 = _biquad([(1 + c) / 2, -(1 + c), (1 + c) / 2], [1 + al, -2 * c, 1 - al])
    return ss.lfilter(b2, a2, ss.lfilter(b1, a1, x, axis=-1), axis=-1)


def momentary_max(x, fs=SR):
    """EBU R128 momentary loudness (400 ms, 100 ms hop) maximum, LUFS; x: [ch, n] (zero-padded to one window)"""
    x = np.atleast_2d(x)
    w = int(0.4 * fs); h = int(0.1 * fs)
    y = k_weight(np.concatenate([np.zeros((x.shape[0], w)), x, np.zeros((x.shape[0], w))], axis=1), fs) ** 2
    cs = np.cumsum(np.concatenate([np.zeros((x.shape[0], 1)), y], axis=1), axis=1)
    ms = (cs[:, w::h] - cs[:, :-w:h][:, : cs[:, w::h].shape[1]]) / w
    return float(-0.691 + 10 * np.log10(ms.sum(0).max() + 1e-12))


def peak_db(x):
    return float(20 * np.log10(np.abs(x).max() + 1e-12))


# ------------------------------------------------------------------------------------------------ build one sample
def cut(s, over=None):
    s = dict(s, **(over or {}))
    fn = fetch(s['src'])
    tail = s.get('tail', 0.0)
    if s.get('end') is not None:                       # a swell that lands on `end`
        t0 = s['end'] - s['len']
        x = load(fn, t0, s['len'])
        x = butter(x, s.get('hp'), s.get('lp'), s.get('mid', 0))
        # the source goes on after the landing (the sting / crash): a short release instead of a hard cut
        x = fades(x, min(0.25, s['len'] * 0.3), 0.006)
        if tail:
            rel = load(fn, s['end'], 0.6)
            rel = butter(rel, s.get('hp'), s.get('lp'))[:, : int(tail * SR)]
            rel = fades(rel, 0, tail)
            env = np.exp(-np.arange(rel.shape[1]) / (0.07 * SR))   # let only the swell's own ring through
            x = np.concatenate([x, (rel * env).astype(np.float32)], axis=1)
        onset, anchor = t0, s['len']
    else:
        onset = s['t'] if s.get('exact') else refine_onset(fn, s['t'])
        if s.get('reverse'):
            x = load(fn, onset, s['len'])
            x = butter(x, s.get('hp'), s.get('lp'), s.get('mid', 0))
            x = fades(x, 0.0, s['len'] * 0.5)[:, ::-1].copy()   # crash tail first: rises to the crash
            x = fades(x, 0.04, 0.0)
            if tail:                                            # then a hint of the crash itself, decaying fast
                fw = butter(load(fn, onset, tail), s.get('hp'), s.get('lp'))
                fw = fades(fw * np.exp(-np.arange(fw.shape[1]) / (0.035 * SR)), 0.002, tail * 0.5)
                x = np.concatenate([x, fw.astype(np.float32)], axis=1)
            anchor = s['len']
        else:
            x = load(fn, onset, s['len'])
            x = butter(x, s.get('hp'), s.get('lp'), s.get('mid', 0))
            x = fades(x, s.get('fade_in', 0.002), s.get('fade', 0.1))
            anchor = 0.0
    k = kind(s['name'])
    m = momentary_max(x)
    g = REF_M[k] - m
    if peak_db(x) + g > -1.0:
        print(f'  ! {s["name"]}: peak would be {peak_db(x) + g:+.1f} dBFS at {REF_M[k]} LUFS; kept at -1 dBFS peak')
        g = -1.0 - peak_db(x)
    x = (x * 10 ** (g / 20)).astype(np.float32)
    return x, dict(name=s['name'], kind=k, source=s['src'], source_file=s['src'].replace("'", '') + '.mp3',
                   start=round(onset if s.get('end') is None else s['end'] - s['len'], 3),
                   end=round((onset + s['len']) if s.get('end') is None else s['end'], 3),
                   reversed=bool(s.get('reverse')), length=round(x.shape[1] / SR, 3), anchor=round(anchor, 3),
                   lufs_m_max=round(momentary_max(x), 2), peak_dbfs=round(peak_db(x), 2), hp=s.get('hp'), lp=s.get('lp'),
                   note=s['note'])


def write_wav(fn, x):
    import soundfile as sf
    sf.write(fn, x.T, SR, subtype='PCM_16')


def write_mp3(fn, x, kbps):
    raw = x.T.astype(np.float32).tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-',
                    '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-map_metadata', '-1', fn],
                   input=raw, check=True)


def audit(dirn, items):
    """spectrogram per sample + one audition WAV per kind (each variant, 0.6 s apart)"""
    import librosa, librosa.display
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    os.makedirs(dirn, exist_ok=True)
    by = {}
    for x, meta, where in items:
        by.setdefault((meta['kind'], where), []).append((x, meta))
    for (k, where), lst in sorted(by.items()):
        n = len(lst)
        fig, ax = plt.subplots(2, n, figsize=(4.5 * n, 5), squeeze=False, gridspec_kw={'height_ratios': [1, 2]})
        for i, (x, meta) in enumerate(lst):
            y = x.mean(0); t = np.arange(len(y)) / SR
            ax[0][i].plot(t, y, lw=.3); ax[0][i].set_xlim(0, t[-1]); ax[0][i].set_ylim(-1, 1)
            ax[0][i].set_title(f"{meta['name']} ({where})\n{meta['source']} @{meta['start']:.2f}s  {meta['lufs_m_max']:.1f} LUFS-M", fontsize=8)
            S = librosa.amplitude_to_db(np.abs(librosa.stft(y, n_fft=2048, hop_length=128)), ref=np.max)
            librosa.display.specshow(S, sr=SR, hop_length=128, x_axis='time', y_axis='log', ax=ax[1][i], cmap='magma', vmin=-80)
        plt.tight_layout(); plt.savefig(os.path.join(dirn, f'{k}_{where}.png'), dpi=60); plt.close(fig)
        gap = np.zeros((2, int(0.6 * SR)), np.float32)
        write_wav(os.path.join(dirn, f'audition_{k}_{where}.wav'), np.concatenate(sum([[x, gap] for x, _ in lst], []), axis=1))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--audit', help='write spectrograms and audition WAVs to this folder')
    ap.add_argument('--only', help='comma-separated sample names')
    a = ap.parse_args()
    os.makedirs(OUT_WAV, exist_ok=True); os.makedirs(OUT_SITE, exist_ok=True)
    only = set(a.only.split(',')) if a.only else None
    manifest, site, items = [], [], []
    for s in SAMPLES:
        if only and s['name'] not in only:
            continue
        x, meta = cut(s)
        write_wav(os.path.join(OUT_WAV, s['name'] + '.wav'), x)
        manifest.append(meta); items.append((x, meta, 'trailer'))
        print(f"{s['name']:10s} {meta['source']:26s} {meta['start']:8.3f}-{meta['end']:8.3f}s {meta['length']:5.2f}s "
              f"{meta['lufs_m_max']:6.1f} LUFS-M peak {meta['peak_dbfs']:5.1f}")
        if s.get('site'):
            xs, ms = cut(s, s['site'] if isinstance(s['site'], dict) else None)
            fn = os.path.join(OUT_SITE, s['name'] + '.mp3')
            write_mp3(fn, xs, SITE_KBPS.get(ms['kind'], 96))
            ms['bytes'] = os.path.getsize(fn); ms['file'] = f"audio/hits/{s['name']}.mp3"
            site.append(ms); items.append((xs, ms, 'site'))
    if only:   # keep the other samples' entries
        old = json.load(open(os.path.join(OUT_WAV, 'sfx.json')))
        order = [s['name'] for s in SAMPLES]
        def merge(was, now):
            by = {m['name']: m for m in was if m['name'] in order} | {m['name']: m for m in now}
            return sorted(by.values(), key=lambda m: order.index(m['name']))
        shipped = {s['name'] for s in SAMPLES if s.get('site')}
        manifest, site = merge(old['samples'], manifest), [m for m in merge(old['site'], site) if m['name'] in shipped]
    if manifest:
        with open(os.path.join(OUT_WAV, 'sfx.json'), 'w') as f:
            json.dump({'about': 'Real one-shot accents cut from Kevin MacLeod tracks (incompetech.com, CC BY 4.0) by '
                                'trailer/make_sfx.py. start/end: seconds in the source file; anchor: the peak (s from '
                                'the sample start; risers and reversed whooshes land there).',
                       'ref_lufs_m': REF_M, 'samples': manifest, 'site': site}, f, indent=1)
        # remove files left over from an earlier version of the library
        stale = [os.path.join(OUT_WAV, f) for f in os.listdir(OUT_WAV) if f.endswith('.wav') and f[:-4] not in {m['name'] for m in manifest}]
        stale += [os.path.join(OUT_SITE, f) for f in os.listdir(OUT_SITE) if f.endswith('.mp3') and f[:-4] not in {m['name'] for m in site}]
        for fn in stale:
            os.remove(fn)
    tot = sum(m['bytes'] for m in site)
    print(f'site: {len(site)} files, {tot / 1024:.0f} KB; trailer: {len(manifest)} WAVs in {OUT_WAV}')
    if a.audit:
        audit(a.audit, items)


if __name__ == '__main__':
    main()
