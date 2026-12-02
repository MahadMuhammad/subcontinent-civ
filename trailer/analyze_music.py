#!/usr/bin/env python3
"""Beat / hit analysis for the trailer music -> trailer/build/music.json.

Vadodora (96 BPM): beat grid used for montage cuts (librosa beat tracker, first 100 s).
Discovery Hit: time of its first big hit (strongest onset in the first second) and of the
later accents, used to time the end title.
Jalandhar (81 BPM, challenge and hook cuts) and Naraina (81 BPM, rewind cut): beat grids of the whole tracks, added when
the files are present
(`--extra` adds it to an existing music.json without re-analysing the other tracks).
"""
import json, os, sys
import numpy as np
import librosa

HERE = os.path.dirname(os.path.abspath(__file__))
MUSIC = os.environ.get('TRAILER_MUSIC_DIR') or os.path.join(HERE, '..', 'data', 'raw', 'incompetech')
OUT = os.path.join(HERE, 'build', 'music.json')


def beats_of(fn, dur, bpm, tightness=400):
    y, sr = librosa.load(os.path.join(MUSIC, fn), sr=22050, duration=dur)
    _, beats = librosa.beat.beat_track(y=y, sr=sr, units='time', start_bpm=bpm, tightness=tightness)
    return [round(float(b), 4) for b in beats]


def onsets_of(fn, dur=None, top=12):
    y, sr = librosa.load(os.path.join(MUSIC, fn), sr=22050, duration=dur)
    env = librosa.onset.onset_strength(y=y, sr=sr)
    t = librosa.times_like(env, sr=sr)
    peaks = librosa.util.peak_pick(env, pre_max=8, post_max=8, pre_avg=8, post_avg=8, delta=0.5, wait=10)
    pk = sorted(peaks, key=lambda i: -env[i])[:top]
    return sorted([(round(float(t[i]), 3), round(float(env[i]), 2)) for i in pk])


EXTRA = {  # optional tracks used by later cuts (challenge, hook: Jalandhar; rewind: Naraina); analysed only when present
    'jalandhar_beats_full': ('Jalandhar.mp3', 81),
    'naraina_beats_full': ('Naraina.mp3', 81, 300),   # rewind cut: its drop (NB[189] ~ 141.50 s) and drum fills (NB[257] ~ 191.84 s)
}


def add_extra(out):
    for key, (fn, bpm, *tight) in EXTRA.items():
        if key not in out and os.path.exists(os.path.join(MUSIC, fn)):
            out[key] = beats_of(fn, None, bpm, *tight)
            d = np.diff(out[key])
            print(f'{fn}: {len(out[key])} beats, first {out[key][0]:.2f}s, period {d.mean():.4f}s')
    return out


def main():
    if '--extra' in sys.argv and os.path.exists(OUT):   # add the optional tracks to an existing music.json
        with open(OUT) as f:
            out = add_extra(json.load(f))
        with open(OUT, 'w') as f:
            json.dump(out, f, indent=1)
        return
    for fn in ('Vadodora.mp3', 'Discovery Hit.mp3', 'Dhaka.mp3'):
        if not os.path.exists(os.path.join(MUSIC, fn)):
            sys.exit(f'music file missing: {os.path.join(MUSIC, fn)} (make_trailer.sh downloads it; or set TRAILER_MUSIC_DIR)')
    vb = beats_of('Vadodora.mp3', 100, 96)
    vfull = beats_of('Vadodora.mp3', None, 96)   # whole track: the re-cut jumps to the breakdown / drop
    dh = onsets_of('Discovery Hit.mp3', 12)
    first_hit = max([o for o in dh if o[0] < 1.0], key=lambda o: o[1])[0]
    accents = [o[0] for o in dh if o[0] > 3.0 and o[1] >= 2.0]
    out = {
        'vadodora_beats': vb,
        'vadodora_beats_full': vfull,
        'discovery_hit_onsets': dh,
        'discovery_hit_first': first_hit,
        'discovery_hit_accents': accents,
        'dhaka_onsets': onsets_of('Dhaka.mp3', 30),
    }
    add_extra(out)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as f:
        json.dump(out, f, indent=1)
    d = np.diff(vb)
    print(f'Vadodora: {len(vb)} beats, first {vb[0]:.2f}s, period {d.mean():.4f}±{d.std():.4f}s')
    print(f'Discovery Hit: first hit {first_hit}s, accents {accents}')


if __name__ == '__main__':
    sys.exit(main())
