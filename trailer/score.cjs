// The music of the full film, bar for bar the one of the REWIND / PLAY cut (shots_rewind.cjs): Jalandhar and its own last
// chord, Dhaka, Naraina with its drop on the collision, its last hit and decay. Only times and sound here, no pictures.
// The beat grids come from build/music.json (analyze_music.py, then analyze_music.py --extra).
const fs = require('fs');
const path = require('path');
const music = JSON.parse(fs.readFileSync(path.join(__dirname, 'build', 'music.json'), 'utf8'));
const check = (ok, msg) => { if (!ok) throw new Error('score: ' + msg); };
const JB = music.jalandhar_beats_full, NB = music.naraina_beats_full;
check(JB && JB.length > 160 && NB && NB.length > 260, 'beat grids missing: run analyze_music.py, then analyze_music.py --extra');

const T_D = JB[16];                                    // the question lands on the groove's first downbeat
const K_A = 16, E_B = 8, K_B = 96;
const jb = (k) => { const i = Math.floor(k), f = k - i; return JB[i] + (f ? (JB[i + 1] - JB[i]) * f : 0); };
const vA = jb(K_A + E_B) - jb(K_A);
/** beat e of the groove -> film time; the breakdown starts at 8, comes back at 24, stops dead at 32 */
const vb = (e) => T_D + (e <= E_B ? jb(K_A + e) - jb(K_A) : vA + jb(K_B + (e - E_B)) - jb(K_B));
const E_RW = 12, E_RE = 24, E_STOP = 32, T_STOP = vb(E_STOP);
const J_END = JB[JB.length - 1] + 3 * (JB[JB.length - 1] - JB[JB.length - 2]);
check(Math.abs(J_END - 237.10) < 0.08, "Jalandhar's last downbeat at 237.10 s");
const nbi = (sec) => { let b = 0; NB.forEach((x, i) => { if (Math.abs(x - sec) < Math.abs(NB[b] - sec)) b = i; }); check(Math.abs(NB[b] - sec) < 0.06, `Naraina beat at ${sec}`); return b; };
const N0 = nbi(135.53), ND = nbi(141.50), N6E = nbi(156.27), N7 = nbi(162.21), N8 = nbi(191.84), N7E = N7 + 4;
check(ND - N0 === 8 && N6E - ND === 20 && N7 - N6E === 8 && (N8 - N7) % 8 === 0, 'the bars of Naraina');
const FINAL = 201.665;                                 // its last hit
const T_N = 60.0, T_END = 98.0;
const nv = (k) => T_N + NB[ND + k] - NB[N0];           // beat k counted from the drop
const T_IMP = nv(0), T_M7 = nv(20), T_GAP = T_M7 + NB[N7 + 2] - NB[N7], T_M8 = T_M7 + NB[N7E] - NB[N7];
const n8 = (k) => T_M8 + NB[N8 + k] - NB[N8];          // the drum fills
const T_HIT = T_M8 + FINAL - NB[N8], T_FADE = T_END - 2;
check(T_END - T_HIT > 4.0 && T_END - T_HIT < 4.8, 'the decay after the last hit fits the end');

/** the sound: steps = the beats e where the year changes, reveals = where the oldest places appear, dock = the drift stands still */
function audio({ steps, reveals, dock }) {
  const lufsRef = [JB[16], JB[64]], nRef = [NB[ND], NB[ND] + 18.5], XF = JB[57] - JB[56], STAB = 22.235;
  const LIB = JSON.parse(fs.readFileSync(path.join(__dirname, 'sfx', 'sfx.json'), 'utf8')).samples;
  const info = (n) => { const v = LIB.find((x) => x.name === n); check(v, 'sample ' + n); return v; };
  const src = (n) => path.join(__dirname, 'sfx', n + '.wav'), LP = { af: 'lowpass=f=2500' };
  const sample = (n, t, lufs, o = {}) => ({ src: src(n), trackStart: 0, trackEnd: info(n).length, videoStart: t, lufs, fadeIn: 0.004, fadeOut: 0.4, ...o });
  const swell = (n, tEnd, dur, lufs) => { const L = info(n).length, d = Math.min(dur, L); return { src: src(n), trackStart: L - d, trackEnd: L, videoStart: tEnd - d, lufs, fadeIn: Math.min(0.4, d * 0.3), fadeOut: 0.03 }; };
  const thump = (t, db) => ({ src: src('thump-1'), trackStart: 0, trackEnd: info('thump-1').length, videoStart: t, gainDb: db, fadeIn: 0.002, fadeOut: 0.12, af: 'lowpass=f=700' });
  const quarter = (i) => i + 1 < steps.length ? steps[i + 1] - steps[i] < 0.3 : true;
  const clips = [
    // M1 Jalandhar from its first note to the pre-drop bar under the words; a 0.5 s breath
    { src: 'Jalandhar.mp3', trackStart: 0, trackEnd: T_D - 0.5, videoStart: 0, lufs: -14, lufsRef, fadeIn: 0.03, fadeOut: 0.15, curve: 'qsin',
      rampDb: [[0, -3], [T_D - 0.7, -4]] },
    // M2 the groove's first downbeat (k16) under the title, two bars, a one-beat equal-power crossfade into its own breakdown
    { src: 'Jalandhar.mp3', trackStart: JB[K_A], trackEnd: JB[K_A + E_B] + XF / 2, videoStart: T_D, lufs: -14, lufsRef, fadeIn: 0.006, fadeOut: XF, curve: 'qsin' },
    // M3 the breakdown under the tee-up and the rewind, the re-entry on 250 BCE, two bars of groove, cut on the downbeat k120
    { src: 'Jalandhar.mp3', trackStart: JB[K_B] - XF / 2, trackEnd: JB[K_B + (E_STOP - E_B)] + 0.02, videoStart: vb(E_B) - XF / 2, lufs: -14, lufsRef,
      fadeIn: XF, curve: 'qsin', fadeOut: 0.04, rampDb: [[vb(E_B), 1], [vb(E_RW), 2], [vb(E_RE) - 0.03, 3], [vb(E_RE), 0]] },
    // the years change: a short stab of a real tabla and bass stroke from Jalandhar itself
    ...steps.map((e, i) => ({ src: 'Jalandhar.mp3', trackStart: STAB, trackEnd: STAB + (quarter(i) ? 0.17 : 0.24), videoStart: vb(e) - 0.004,
      lufs: -21 + Math.min(6, i * 0.25), lufsRef, fadeIn: 0.004, fadeOut: quarter(i) ? 0.08 : 0.12 })),
    // M4 THE STOP: on the same downbeat, the track's own final chord (k320) rings out; high-cut and faded before the drone rises
    { src: 'Jalandhar.mp3', trackStart: J_END - 0.02, trackEnd: J_END + 2.2, videoStart: T_STOP - 0.02, lufs: -15, lufsRef, fadeIn: 0.02, fadeOut: 1.5, curve: 'qsin',
      af: 'lowpass=f=1800' },
    // M5 Dhaka: the D drone under the black and the first stops; its sarod enters at the second stop and carries the drift
    { src: 'Dhaka.mp3', trackStart: 0, trackEnd: T_N + XF - (T_STOP + 0.45), videoStart: T_STOP + 0.45, lufs: -16, lufsRef: [9, 30], fadeIn: 1.6, fadeOut: XF + 0.1, curve: 'qsin' },
    // M6 Naraina: the last two bars of its break carry the forward drift; its drop is the impact; then the groove under the cards
    { src: 'Naraina.mp3', trackStart: NB[N0], trackEnd: NB[N6E] + 0.025, videoStart: T_N, lufs: -14, lufsRef: nRef, fadeIn: XF, curve: 'qsin', fadeOut: 0.05,
      rampDb: [[T_N, -4], [T_IMP - 0.1, -1.5], [T_IMP, 0]] },
    // M7 one bar later in the same groove (bar-line splice), holding the track's own drop-out: "Your city is on this map"
    { src: 'Naraina.mp3', trackStart: NB[N7] - 0.025, trackEnd: NB[N7E] + 0.025, videoStart: T_M7 - 0.025, lufs: -14, lufsRef: nRef, fadeIn: 0.05, fadeOut: 0.05, curve: 'qsin' },
    // M8 the drum fills, the final hit (at T_HIT) and its natural decay; picture and sound fade together
    { src: 'Naraina.mp3', trackStart: NB[N8] - 0.025, trackEnd: NB[N8] + (T_END - T_M8), videoStart: T_M8 - 0.025, lufs: -14, lufsRef: nRef, fadeIn: 0.05, curve: 'qsin',
      fadeOut: T_END - T_FADE },
    // the hits
    sample('boom-2', vb(0), -22, LP), sample('braam-4', vb(E_B) + 0.3, -22),
    swell('riser-2', vb(E_RE), 2.4, -25), sample('braam-4', vb(E_RE), -19), sample('boom-2', vb(E_RE), -21, LP),
    thump(T_STOP, 6), ...reveals.map((t) => thump(t, -3)), thump(dock, 2), sample('braam-4', T_IMP, -18),
  ];
  return { clips, limit: 0.7 };
}
module.exports = { JB, jb, vb, E_RW, E_RE, E_STOP, T_D, T_STOP, T_N, T_END, nv, T_IMP, T_M7, T_GAP, T_M8, n8, T_HIT, T_FADE, audio };
