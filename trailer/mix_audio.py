#!/usr/bin/env python3
"""Music edit for the trailer -> trailer/build/music_mix.wav (48 kHz stereo, -14 LUFS).

The edit plan comes from shots.cjs via build/timeline.json ("audio"):
  vad: Vadodora.mp3 pieces [{trackStart, trackEnd, videoStart}] cut on bar lines
       (pickup + groove -> phrase fill + breakdown = the breath -> build, fill, drop)
  dh:  Discovery Hit.mp3 placed so its first hit lands on the end card, faded by the end.
Each join is a short equal-power crossfade centred on the bar line. Sources are matched to a
target loudness first, then the sum gets a two-pass linear loudnorm (-14 LUFS, -1.5 dBTP).
"""
import json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
MUS = os.environ.get('TRAILER_MUSIC_DIR') or os.path.join(HERE, '..', 'data', 'raw', 'incompetech')
CUT = os.environ.get('TRAILER_CUT', '') if os.environ.get('TRAILER_CUT', '') not in ('', 'main') else ''
SUF = f'_{CUT}' if CUT else ''
_TL = os.path.join(HERE, 'build', f'timeline{SUF}.json')
if not os.path.exists(_TL):
    sys.exit(f'{_TL} missing: it is written by capture.cjs (run make_trailer.sh, or capture with TRAILER_CUT={CUT or "main"})')
with open(_TL) as _f:
    TL = json.load(_f)
OUT = os.path.join(HERE, 'build', f'music_mix{SUF}.wav')
VAD, DH = os.path.join(MUS, 'Vadodora.mp3'), os.path.join(MUS, 'Discovery Hit.mp3')
T_END = TL['frames'] / TL['fps']
for _fn in (VAD, DH):
    if not os.path.exists(_fn):
        sys.exit(f'music file missing: {_fn} (make_trailer.sh downloads it; or set TRAILER_MUSIC_DIR)')
A = TL['audio']
XF = [0.04, 0.16]   # crossfade length at join 1 (fill -> fill) and join 2 (breakdown -> build)


def lufs(fn, ss, dur):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-ss', str(ss), '-t', str(dur), '-i', fn,
                        '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True)
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr)[-1])


SYNTH = {  # mono expressions for ffmpeg aevalsrc (t in seconds, D = clip duration)
    'riser': "0.55*sin(2*PI*80*(exp(log(15)/D*t)-1)/(log(15)/D))*pow(t/D,2.5)+0.45*(random(0)*2-1)*pow(t/D,3)",
    'thump': "sin(2*PI*(45*t+90*(1-exp(-25*t))/25))*exp(-7*t)",
    'boom': "0.8*sin(2*PI*(34*t+120*(1-exp(-14*t))/14))*exp(-1.3*t)+0.5*(random(0)*2-1)*exp(-7*t)",
    'drone': "(0.5*sin(2*PI*55*t)+0.35*sin(2*PI*110.3*t)+0.2*sin(2*PI*164.8*t))*(0.75+0.25*sin(2*PI*0.7*t))",
    # challenge cut: clock tick (countdowns, the rewind) and an airy whoosh into a reveal
    'tick': "(0.8*sin(2*PI*1850*t)+0.5*sin(2*PI*3100*t)+0.6*(random(0)*2-1))*exp(-70*t)+0.6*sin(2*PI*620*t)*exp(-40*t)",
    'whoosh': "(random(0)*2-1)*pow(sin(PI*t/D),2)*(0.3+0.7*t/D)",
    # hook cut: a low brass-like BRAAM (detuned saws + sub) for the big reveals
    'braam': "(0.45*(2*mod(55*t,1)-1)+0.4*(2*mod(55.35*t,1)-1)+0.35*(2*mod(82.6*t,1)-1)+0.3*(2*mod(110.3*t,1)-1)+0.7*sin(2*PI*41.2*t))*min(1,t/0.04)*exp(-0.75*t)",
}
SYNTH_POST = {'riser': 'highpass=f=120', 'thump': 'lowpass=f=400', 'boom': 'lowpass=f=1400', 'drone': 'lowpass=f=900',
              'tick': 'highpass=f=300', 'whoosh': 'bandpass=f=1800:width_type=o:w=2', 'braam': 'lowpass=f=650'}


def ramp_expr(points, t0):
    # piecewise-linear dB ramp -> volume expression in clip-local time
    pts = [(a - t0, b) for a, b in points]
    e = f'{pts[-1][1]}'
    for (ta, va), (tb, vb_) in reversed(list(zip(pts, pts[1:]))):
        e = f'if(lt(t,{tb:.3f}),{va}+({vb_}-{va})*(t-{ta:.3f})/{max(1e-3, tb - ta):.3f},{e})'
    return f"pow(10,({e})/20)"


def mix_clips(clips):
    inputs, parts, labels = [], [], []
    for i, c in enumerate(clips):
        vs = c['videoStart']
        if 'src' in c:
            fn = os.path.join(MUS, c['src'])
            dur = c['trackEnd'] - c['trackStart']
            ref = c.get('lufsRef') or [c['trackStart'], c['trackEnd']]   # optional window to measure (keeps pieces of one track level)
            g = c['lufs'] - lufs(fn, ref[0], ref[1] - ref[0]) if 'lufs' in c else c.get('gainDb', 0)
            inputs += ['-i', fn]
            f = f"[{len(inputs) // 2 - 1}:a]atrim={c['trackStart']:.4f}:{c['trackEnd']:.4f},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,volume={g:.2f}dB"
            if c.get('af'): f += ',' + c['af']   # optional extra filter on a music clip (hook cut: a low-passed, thinned bed)
        else:
            dur = c['dur']
            expr = SYNTH[c['synth']].replace('D', f'{dur:.4f}')
            f = (f"aevalsrc='{expr}':s=48000:d={dur:.4f},{SYNTH_POST[c['synth']]},aformat=channel_layouts=stereo,"
                 f"volume={c.get('gainDb', 0):.2f}dB")
        if c.get('rampDb'):
            f += f",volume='{ramp_expr(c['rampDb'], vs)}':eval=frame"
        cv = f":curve={c['curve']}" if c.get('curve') else ''   # optional fade shape (e.g. qsin = equal-power crossfade)
        if c.get('fadeIn'): f += f",afade=t=in:st=0:d={c['fadeIn']:.3f}{cv}"
        if c.get('fadeOut'): f += f",afade=t=out:st={max(0, dur - c['fadeOut']):.3f}:d={c['fadeOut']:.3f}{cv}"
        f += f",adelay={int(round(vs * 1000))}:all=1[c{i}]"
        parts.append(f); labels.append(f'[c{i}]')
    fc = ';'.join(parts) + ';' + ''.join(labels) + \
        f"amix=inputs={len(labels)}:normalize=0:duration=longest,atrim=0:{T_END:.3f},apad=whole_dur={T_END:.3f}[mix]"
    pre_wav = os.path.join(HERE, 'build', f'music_pre{SUF}.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *inputs, '-filter_complex', fc,
                    '-map', '[mix]', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s24le', pre_wav], check=True)
    return pre_wav


def normalise(pre_wav):
    # static gain to -14 LUFS integrated + a brick-wall limiter at -2 dBFS (≈ -1.5 dBTP) (keeps all dynamics)
    def measure(fn):
        r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', fn, '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                           capture_output=True, text=True)
        return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr)[-1]), float(re.findall(r'LRA:\s+([\d.]+) LU', r.stderr)[-1])
    i0, lra = measure(pre_wav)
    gain = -14.0 - i0
    for _ in range(3):   # the limiter shaves a little loudness: iterate the gain
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', pre_wav, '-af',
                        f'volume={gain:.2f}dB,alimiter=limit=0.79:attack=2:release=60:level=false,aresample=48000',
                        '-ar', '48000', '-c:a', 'pcm_s16le', OUT], check=True)
        i1, _ = measure(OUT)
        if abs(i1 + 14.0) < 0.15: break
        gain += -14.0 - i1
    return {'input_i': f'{i0:.2f}', 'input_lra': f'{lra:.1f}', 'out_i': f'{i1:.2f}'}


def main():
    if A.get('clips'):
        pre = mix_clips(A['clips'])
        st = normalise(pre)
        print(f"mix ({CUT}): {len(A['clips'])} clips; {st['input_i']} LUFS / LRA {st['input_lra']} -> -14 LUFS; {T_END:.2f} s -> {OUT}")
        return
    segs = A['vad']
    l_v = lufs(VAD, 2.5, 37)
    l_h = lufs(DH, 0, 6)
    g_v, g_h = -14.0 - l_v, -12.0 - l_h
    print(f'source LUFS: vadodora {l_v:.1f}  hit {l_h:.1f} -> gains {g_v:+.1f} {g_h:+.1f} dB')

    parts, labels = [], []
    hit = A['dh']['videoStart'] + TL['DH0']
    for i, s in enumerate(segs):
        pre = XF[i - 1] / 2 if i > 0 else 0.0
        last = i == len(segs) - 1
        post = XF[i] / 2 if not last else 0.6          # last piece rings 0.6 s into the hit
        ts, te, vs = s['trackStart'] - pre, s['trackEnd'] + post, s['videoStart'] - pre
        f = (f"[0:a]atrim={ts:.4f}:{te:.4f},asetpts=PTS-STARTPTS,aresample=48000,volume={g_v:.2f}dB")
        if pre: f += f",afade=t=in:st=0:d={2 * pre:.3f}:curve=qsin"
        if last: f += f",afade=t=out:st={te - ts - 0.62:.3f}:d=0.6"
        else: f += f",afade=t=out:st={te - ts - 2 * post:.3f}:d={2 * post:.3f}:curve=qsin"
        f += f",adelay={int(round(vs * 1000))}:all=1[v{i}]"
        parts.append(f); labels.append(f'[v{i}]')
    dh_vs = A['dh']['videoStart']; dh_len = T_END - dh_vs
    parts.append(f"[1:a]atrim=0:{dh_len:.3f},asetpts=PTS-STARTPTS,aresample=48000,volume={g_h:.2f}dB,"
                 f"afade=t=out:st={dh_len - 1.4:.3f}:d=1.4,adelay={int(round(dh_vs * 1000))}:all=1[dh]")
    labels.append('[dh]')
    fc = ';'.join(parts) + ';' + ''.join(labels) + \
        f"amix=inputs={len(labels)}:normalize=0:duration=longest,atrim=0:{T_END:.3f},apad=whole_dur={T_END:.3f}[mix]"
    pre_wav = os.path.join(HERE, 'build', 'music_pre.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', VAD, '-i', DH, '-filter_complex', fc,
                    '-map', '[mix]', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s24le', pre_wav], check=True)

    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', pre_wav, '-af',
                        'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
                       capture_output=True, text=True)
    st = json.loads(r.stderr[r.stderr.rindex('{'):r.stderr.rindex('}') + 1])
    ln = (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={st['input_i']}:measured_TP={st['input_tp']}:"
          f"measured_LRA={st['input_lra']}:measured_thresh={st['input_thresh']}:offset={st['target_offset']}:linear=true")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', pre_wav, '-af', ln + ',aresample=48000', '-ar', '48000',
                    '-c:a', 'pcm_s16le', OUT], check=True)
    joins = ', '.join(f"{s['videoStart']:.2f}s<-track {s['trackStart']:.2f}-{s['trackEnd']:.2f}" for s in segs)
    print(f'mix: Vadodora [{joins}], Discovery Hit first hit at {hit:.2f}s; {st["input_i"]} LUFS -> -14; {T_END:.2f} s -> {OUT}')


if __name__ == '__main__':
    sys.exit(main())
