// Shot list for the REWIND / PLAY cut of the Subcontinent Civ trailer (TRAILER_CUT=rewind), 98 s.
//
// One time axis as the spine: today → the premise → the rewind to the Mauryas → older (the first cities, the first farmers,
// the first shelters) → the continental drift played BACKWARDS by the app itself until India is joined to Africa → "now play
// it forward" → India races north and its crash into Asia IS the music's drop → the Himalayas rise and the game board forms
// → facts on the beat → back to today: "your city is on this map" → YOUR TURN on the score's own final hit.
//
//   ACT I    0 – 11.9 s   TODAY       1.94 billion (the hook in frame 0) · the seven countries build up, ONE MAP · the game
//                                     board · "You think… / you know… / this land?" over Jalandhar's pre-drop bar · a breath
//   ACT II   11.9 – 35.6  PREMISE     (protected, as in the hook cut) "What if the subcontinent were a game of Civilization?"
//                                     on the groove's first downbeat · cities, empires, monsoon, wonders · "Time to go back ·
//                                     Before the British, one empire ruled 86% of this land." · the rewind · THE MAURYAS
//   ACT III  35.6 – 60.0  OLDER       Jalandhar stops dead on its own final chord · letterbox · three stops held in BLACK: a
//                                     big counter runs time backwards in near silence (OLDER · 250 BCE → 2600 BCE), then the
//                                     land fades up: Mohenjo-daro & Harappa · black, 2600 → 7000 BCE, Mehrgarh · black, → 100,000+
//                                     years ago, Bhimbetka · black: OLDER STILL. · the drift fades up running backwards
//                                     (civ.driftFrame, negative rate) under a rising "million years ago" counter · "This land
//                                     was joined to Africa." · "Now play it forward."                 (Dhaka: drone, then sarod)
//   ACT IV   60.0 – 80.7  PLAY        the drift forward on Naraina's break; IMPACT on its drop · the Himalayas rise · Everest
//                                     (once seabed) · Bhutan's never-climbed peak · the Maldives, lowest country on Earth ·
//                                     the "boson" (Bose, Dhaka, 1924) — one card per bar
//   ACT V    80.7 – 98.0  YOUR TURN   1.94 billion (bookend) · Naraina's own drop-out: "Your city is on this map." · a city of
//                                     every country pinned on the drum fills · "And the one you've heard the most about." ·
//                                     the final hit: YOUR TURN. · share what surprised you · maps.mmahad.com · fade with the decay
//
// Music (Kevin MacLeod, CC BY 4.0, real instruments): "Jalandhar" (F) → its own last chord → "Dhaka" (D drone, sarod) →
// "Naraina" (G, the same tempo as Jalandhar, a whole tone up) to its natural final hit and decay. Every edit is on a bar line.
// Every on-screen number is read from app/public/data (or the verified intro films, app/src/ui/intro/variants-a.ts) and checked
// when this file loads; a failed check stops the capture.
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, 'build', 'app', 'data');
const rd = (f, dflt) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch (e) { return dflt; } };
const meta = rd('meta.json', {});
const cities = (() => { const c = rd('cities.json', []); return Array.isArray(c) ? c : (c.cities || []); })();
const cityinfo = rd('cityinfo.json', {});
const hexes = rd('hexes.json', { n: 0, cols: {} });
const eras = rd('eras.json', {});
const factsArr = rd('facts.json', []);
const wondersRaw = rd('wonders.json', []);
const wonders = Array.isArray(wondersRaw) ? wondersRaw : (wondersRaw.wonders || []);
const music = JSON.parse(fs.readFileSync(path.join(__dirname, 'build', 'music.json'), 'utf8'));
const INTRO_A = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'ui', 'intro', 'variants-a.ts'), 'utf8');

// ------------------------------------------------------------------------ facts (checked)
const check = (ok, msg) => { if (!ok) throw new Error('rewind cut: the data no longer supports: ' + msg); };
const fact = (re) => { for (const f of factsArr) { const m = (f.text || '').match(re); if (m) return m; } return null; };
const city = (name) => { const c = cities.find((x) => x.name === name); check(c, `city ${name}`); return c; };

// 1.94 billion people, nearly 1 in 4 on Earth (meta.json totals; world population ~8.2 billion is general knowledge)
const popAll = (meta.totals && meta.totals.ALL && meta.totals.ALL.pop) || 0;
check(popAll > 1.85e9 && popAll / 8.2e9 > 0.22 && popAll / 8.2e9 < 0.25, 'about 1.94 billion people = nearly 1 in 4 of ~8.2 billion');
const popB = (popAll / 1e9).toFixed(2);
// the seven countries (meta.json scope)
const SEVEN = ['BANGLADESH', 'BHUTAN', 'INDIA', 'MALDIVES', 'NEPAL', 'PAKISTAN', 'SRI LANKA'];   // alphabetical
check(['IND', 'PAK', 'BGD', 'NPL', 'BTN', 'LKA', 'MDV'].every((c) => Object.keys(meta.countries || {}).includes(c)), 'the seven countries');
// the Mauryas: 86% in 250 BCE, the largest pre-British extent (facts.json)
const maurM = fact(/\((\d+) BCE\), the Maurya Empire covered (\d+)%/);
const rajM = fact(/British Raj covers the largest share of the map: (\d+)%/);
check(maurM && rajM, 'Maurya / British Raj extents');
const MAUR = { year: +maurM[1], pct: +maurM[2] };
check(+rajM[1] > MAUR.pct, 'only the British Raj was bigger than the Mauryas');
for (const m of factsArr.map((f) => (f.text || '').match(/the (.+?) covered (\d+)% of the land hexes/)).filter(Boolean))
  check(m[1] === 'Maurya Empire' || +m[2] < MAUR.pct, `no other pre-British empire above ${MAUR.pct}% (${m[1]})`);
const eraYears = eras.years || [];
check([2024, 1950, 1700, -250, -2200].every((y) => eraYears.includes(y)), 'history snapshots 2024 … 2200 BCE');
// the oldest: Mohenjo-daro & Harappa (2600 BCE, script undeciphered), Mehrgarh (7000 BCE, drilled teeth), Bhimbetka
const TL = eras.timeline || [];
const TL_HAR = TL.find((x) => x.title === 'Mature Harappan cities'), TL_MEH = TL.find((x) => /^Mehrgarh/.test(x.title || ''));
check(TL_HAR && TL_HAR.year === -2600 && /Mohenjo-daro, Harappa/.test(TL_HAR.text) && /script remains undeciphered/.test(TL_HAR.text), 'Mature Harappan cities 2600 BCE, script undeciphered');
check(TL_MEH && TL_MEH.year === -7000 && /drilled teeth \(early dentistry\)/.test(TL_MEH.text) && TL_MEH.countries.includes('PAK'), 'Mehrgarh 7000 BCE, drilled teeth');
const hexXY = (id) => { const c = hexes.cols || {}; const i = (c.id || []).indexOf(id); check(i >= 0, 'hex ' + id); return [c.x[i], c.y[i]]; };
const HARAPPAN = hexXY(TL_HAR.hex_id), MEHRGARH = hexXY(TL_MEH.hex_id);
const BHIM = wonders.find((w) => /^Bhimbetka/.test(w.name || '')); check(BHIM && BHIM.country === 'IND', 'Bhimbetka position');
// "100,000+ years ago, people sheltered here": the verified Bhimbetka scene of the rewind intro film (variants-a.ts, citing
// Wikipedia "At least some of the shelters were inhabited more than 100,000 years ago")
check(/count: \{ to: 100000, suffix: '\+ years ago' \}, text: 'people sheltered here'/.test(INTRO_A) && /inhabited more than 100,000/.test(INTRO_A), 'Bhimbetka 100,000+ years (verified intro)');
// Everest (facts.json; "its top was once seabed": verified intro, variants-a.ts, Wikipedia Mount Everest#Geology)
const evM = fact(/Mount Everest is ([\d,]+) m high.*?Nepal–China border/); check(evM, 'Mount Everest');
const EV = wonders.find((w) => /^Mount Everest/.test(w.name || '')) || { x: 672.3, y: 915.48 };
check(/Everest's top was once seabed/.test(INTRO_A), "Everest's top was once seabed (verified intro)");
// Gangkhar Puensum, never climbed (facts.json)
const gkM = fact(/no recorded ascent is (Gangkhar Puensum) \(([\d,]+) m\) on the Bhutan/); check(gkM, 'Gangkhar Puensum: no recorded ascent');
const GK = wonders.find((x) => /^Gangkhar Puensum/.test(x.name || '')) || { x: 1014.24, y: 939.47 };
// the Maldives, the lowest country on Earth (cityinfo.json Malé 2.4 m; verified intro, variants-a.ts, Wikipedia Maldives)
const MLE = city('Malé');
const mleInfo = Object.values(cityinfo).find((c) => c && c.name === 'Malé') || (Array.isArray(cityinfo) ? cityinfo.find((c) => c && c.name === 'Malé') : null);
check(mleInfo && mleInfo.elevation_m < 3, 'Malé about 2.4 m above the sea');
check(/'The lowest country on Earth\.'/.test(INTRO_A) && /world's lowest-lying country/.test(INTRO_A), 'the Maldives, lowest country (verified intro)');
// the boson (facts.json: Bose at Dhaka University, 1924; "Higgs boson" is general knowledge)
check(fact(/Bose-Einstein statistics \(Dhaka, 1924\).*Bose, then at Dhaka University.*bosons are named after him/), 'bosons named after Bose (Dhaka, 1924)');
// one city for every country (cities.json)
const DHA = city('Dhaka'), PAT = city('Patna'), KTM = city('Kathmandu'), LHR = city('Lahore'), AGR = city('Agra');
const PINS = [['Lahore', 'LAHORE', 'l', 'PAK'], ['Delhi', 'DELHI', 'l', 'IND'], ['Kathmandu', 'KATHMANDU', 'd', 'NPL'], ['Thimphu', 'THIMPHU', 'r', 'BTN'],
  ['Dhaka', 'DHAKA', 'r', 'BGD'], ['Colombo', 'COLOMBO', 'r', 'LKA'], ['Malé', 'MALÉ', 'l', 'MDV']];
for (const [n, , , cc] of PINS) check(city(n).country === cc, `${n} in ${cc}`);

// ------------------------------------------------------------------------ music: beat grids -> video time
const FPS = 30;
const JB = music.jalandhar_beats_full;
check(JB && JB.length > 160, 'Jalandhar beat grid (run analyze_music.py --extra)');
const NB = music.naraina_beats_full;
check(NB && NB.length > 260, 'Naraina beat grid (run analyze_music.py --extra)');
const T_D = JB[16];                                     // the title lands on the groove's real first downbeat (k16)
const K_A = 16, E_B = 8, K_B = 96;                      // e0 = k16; e8 = k96 (breakdown); e24 = k112 (re-entry)
const jb = (k) => { const i = Math.floor(k), f = k - i; return JB[i] + (f ? (JB[i + 1] - JB[i]) * f : 0); };
const vA = jb(K_A + E_B) - jb(K_A);
const vb = (e) => T_D + (e <= E_B ? jb(K_A + e) - jb(K_A) : vA + jb(K_B + (e - E_B)) - jb(K_B));
const E_RW = 12, E_RE = 24, E_STOP = 32;
const T_STOP = vb(E_STOP);                              // k120: the groove stops dead here
// Jalandhar's own last chord: the track ends on the downbeat a bar after its grid (k320 ≈ 237.10 s) and rings out
const J_END = JB[JB.length - 1] + 3 * (JB[JB.length - 1] - JB[JB.length - 2]);
check(Math.abs(J_END - 237.10) < 0.08, 'Jalandhar final downbeat ~237.10 s');
// Naraina: the beat nearest a time (its grid is librosa's; the indices are found by time and checked)
const nbi = (sec) => { let b = 0; NB.forEach((x, i) => { if (Math.abs(x - sec) < Math.abs(NB[b] - sec)) b = i; }); check(Math.abs(NB[b] - sec) < 0.06, `Naraina beat at ${sec}`); return b; };
const N0 = nbi(135.53), ND = nbi(141.50), N6E = nbi(156.27), N7 = nbi(162.21), N8 = nbi(191.84);
check(ND - N0 === 8 && N6E - ND === 20 && N7 - N6E === 8 && (N8 - N7) % 8 === 0, 'Naraina bar structure (break 2 bars, drop, phrase-aligned splices)');
const N7E = N7 + 4;                                     // M7: one bar holding the track's own drop-out (NB[N7+2])
const FINAL = 201.665;                                  // Naraina's final hit (the onset sfx.json uses for boom-2)
const T_N = 60.0;                                       // Naraina enters (2 bars of its break before the drop)
const nv = (k) => T_N + NB[k] - NB[N0];                 // M6 (break → drop → groove)
const T_IMP = nv(ND);                                   // IMPACT = the drop
const T_M7 = nv(N6E);
const n7 = (k) => T_M7 + NB[k] - NB[N7];
const T_GAP = n7(N7 + 2), T_M8 = n7(N7E);
const n8 = (k) => T_M8 + NB[k] - NB[N8];               // M8: the drum fills → the final hit
const T_HIT = T_M8 + FINAL - NB[N8];
const T_END = 98.0;
check(T_END - T_HIT > 4.0 && T_END - T_HIT < 4.8, 'the decay after the final hit fits the end');
const T_FADE = T_END - 2.0;                                   // the fade to black (picture and the sound's last second)

// ------------------------------------------------------------------------ helpers
const shots = [];
const addT = (name, t0, t1, setup, cam, items = [], extra = {}) => shots.push({ name, t0, t1, setup, cam, items, ...extra });
const add = (name, e0, e1, setup, cam, items = [], extra = {}) => addT(name, vb(e0), vb(e1), setup, cam, items, extra);
const aim = (x, y, z, dx = 0, dy = 0) => [x - dx / z, y - dy / z, z];
const yr = (y) => (y < 0 ? `${-y} BCE` : `${y}`);
const burstT = (id, t, x, y, extra = {}) => ({ id, type: 'burst', t0: t, t1: t + 1.4, x, y, n: 36, power: 640, seed: id.length * 977 + 13, ...extra });
const burst = (id, e, x, y, extra = {}) => burstT(id, vb(e), x, y, extra);
const flashAt = (t, a = 0.4, d = 0.2) => [[t - 0.001, 0], [t, a], [t + d, 0]];
const BARS = { bars: [[0, 1]] };                         // letterbox on (Act III)
const words = (s) => s.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
const reading = [];                                     // every text card: [id, seconds on screen, words, seconds needed]
const readCheck = (id, t0, t1, ...texts) => { const n = texts.reduce((a, s) => a + (s ? words(s) : 0), 0); reading.push([id, +(t1 - t0).toFixed(2), n, +Math.max(1.1, 0.5 + 0.32 * n).toFixed(2)]); };

// ---- ACT I: TODAY (Jalandhar's intro) -------------------------------------------------------------------------------------
const HB = (JB[8] - JB[4]) / 8;                         // half a beat
addT('today', 0, JB[4], { ui: false, lens: 'lights' }, { from: [-70, 300, 0.34], to: [-70, 280, 0.31], ease: 'linear' }, [
  // the hook in the first frame: the card is already mid-slam at frame 0
  { id: 'pop0', type: 'fact', t0: -0.15, t1: JB[4], text: `${popB} BILLION`, sub: 'NEARLY 1 IN 4 ON EARTH', size: 170 },
  burstT('b0', -0.15, 960, 820, { n: 30, power: 620 }),
], { flash: [[0, 0.45], [0.35, 0]], tilt: [[0, 0], [JB[4], 28]], tiltZ: [[0, 0], [JB[4], -4]] });
readCheck('pop0', -0.15, JB[4], `${popB} BILLION`, 'NEARLY 1 IN 4 ON EARTH');
const T_ROLL1 = 7.45;
addT('seven', JB[4], JB[8], { ui: false, lens: 'political' }, { from: [-70, 300, 0.36], to: [-70, 285, 0.33], ease: 'linear' }, [
  { id: 'seven', type: 'roll', t0: JB[4], t1: T_ROLL1, kick: 'SEVEN COUNTRIES', words: SEVEN, tw: SEVEN.map((_, i) => JB[4] + i * HB), perRow: 4, size: 62,
    final: 'ONE MAP.', tf: JB[8], finalSize: 136 },
], { flash: [[JB[4] - 0.001, 0], [JB[4], 0.3], [JB[4] + 0.2, 0]] });
readCheck('seven', JB[4], T_ROLL1, 'SEVEN COUNTRIES', SEVEN.join(' '), 'ONE MAP');
// ONE MAP lands on the bar: the countries become the game board (yields), a low fly-over along the Himalaya to the Ganges,
// then "You think… you know… this land?" one line per beat over the track's own pre-drop bar, and a 0.5 s breath
const wStep = JB[13] - JB[12], W0 = 8.2, T_BREATH = T_D - 0.5;
addT('board', JB[8], T_D, { ui: false, lens: null, yields: true }, { from: aim(KTM.x - 420, KTM.y + 40, 0.95), to: aim(PAT.x - 60, PAT.y + 60, 1.25), ease: 'linear' }, [
  { id: 'you', type: 'line', t0: W0, t1: T_BREATH, lines: ['YOU THINK…', 'YOU KNOW…', 'THIS LAND?'], goldLine: 2, fin: 0.5, stagger: wStep * 1.2, cutOut: true, size: 104 },
], { flash: flashAt(JB[8], 0.35), tilt: [[JB[8], 40], [T_D, 47]], tiltZ: [[JB[8], -6], [T_D, 2]],
  dim: [[8.0, 0], [8.4, 0.62]], fog: [[8.0, 0], [8.4, 0.3], [T_D, 0.45]], black: [[T_BREATH - 0.01, 0], [T_BREATH, 1], [T_D, 1]] });
readCheck('you', W0, T_BREATH, 'YOU THINK YOU KNOW THIS LAND');

// ---- ACT II: THE PREMISE AND THE REWIND (protected; as in the hook cut) ------------------------------------------------------
add('title', 0, 4, { ui: false, lens: null, yields: true }, { from: [-70, 250, 0.29], to: [-60, 700, 0.9], ease: 'inOut' }, [
  { id: 'ti', type: 'quiz', t0: vb(0), t1: vb(8), ts: vb(4), lines: ['WHAT IF THE SUBCONTINENT', 'WERE A GAME OF', 'CIVILIZATION?'], goldLine: 2, cutOut: true, size: 88, sizes: [84, 84, 160] },
], { flash: [[vb(0), 0.6], [vb(0) + 0.4, 0]], dim: [[vb(0), 0.4]], tilt: [[vb(0), 0], [vb(1.5), 40], [vb(4), 50]], tiltZ: [[vb(0), 0], [vb(4), 8]] });
readCheck('ti', vb(0), vb(8), 'WHAT IF THE SUBCONTINENT WERE A GAME OF CIVILIZATION');
// what the game is, one picture per beat; the words build up into one line and stay to the end of the bar (the question
// stays above them as a header, so it is on screen for two bars)
add('m_city', 4, 5, { ui: false, lens: null, yields: true }, { from: aim(LHR.x - 10, LHR.y - 6, 4.2, 0, 140), to: aim(LHR.x, LHR.y, 5.0, 0, 140), ease: 'linear' },
  [{ id: 'game', type: 'roll', pos: 'bc', t0: vb(4), t1: vb(8), cutOut: true, words: ['CITIES', 'EMPIRES', 'MONSOON', 'WONDERS'], tw: [4, 5, 6, 7].map(vb), size: 64 }],
  { flash: flashAt(vb(4)) });
readCheck('game', vb(4), vb(8), 'CITIES EMPIRES MONSOON WONDERS');
add('m_empires', 5, 6, { ui: false, era: 1700 }, { from: [-60, 300, 0.36], to: [-60, 300, 0.33], ease: 'linear' }, [], { changes: [{ at: vb(5.5), era: -250 }], flash: flashAt(vb(5)) });
add('m_monsoon', 6, 7, { ui: false, monsoon: { m: 6, mode: 'onset' } }, { from: [-70, 200, 0.34], to: [-70, 260, 0.32], ease: 'linear' }, [], { changes: [{ at: vb(6.5), monsoon: { m: 8, mode: 'onset' } }], flash: flashAt(vb(6)) });
add('m_wonders', 7, 8, { ui: false, lens: null }, { from: aim(AGR.x - 4, AGR.y - 3, 8.0, 0, 140), to: aim(AGR.x, AGR.y, 9.5, 0, 140), ease: 'linear' }, [], { flash: flashAt(vb(7)) });

// hard cut to black, the tee-up in the quiet (it shrinks to a header as the rewind starts and fades after its third step)
const toBlack = (t, d = 0.35) => [[t - 0.001, 1], [t + d, 1], [t + d + 0.001, 0]];
add('h_teeup', E_B, E_RW, { ui: false, lens: null }, { from: [-60, 300, 0.4], to: [-60, 280, 0.44], ease: 'linear' }, [
  { id: 'q5', type: 'quiz', t0: vb(E_B) + 0.3, t1: vb(E_RW + 3) + 0.3, ts: vb(E_RW) - 0.35, kick: 'TIME TO GO BACK', lines: ['BEFORE THE BRITISH,', 'ONE EMPIRE RULED', `${MAUR.pct}% OF THIS LAND.`], goldLine: 2, size: 100 },
], { black: toBlack(vb(E_B), 0.3), fog: [[vb(E_B), 0.7]], dim: [[vb(E_B), 0.72]] });
readCheck('q5', vb(E_B) + 0.3, vb(E_RW + 3) + 0.3, 'TIME TO GO BACK', `BEFORE THE BRITISH, ONE EMPIRE RULED ${MAUR.pct}% OF THIS LAND`);
const rewind = { cuts: 0, years: [], steps: [] };
{
  // every snapshot from 2024 back to 100 BCE: 4 one-beat cuts, 8 half-beat, 16 quarter-beat; 250 BCE lands on the re-entry.
  // Names only on the first two steps (both "Seven nations", 1.5 s together): the rest flash too fast to read.
  const years = eraYears.filter((y) => y >= -100).sort((a, b) => b - a);
  check(years.length === 28 && years[0] === 2024 && years[27] === -100, '28 history snapshots 2024 … 100 BCE');
  const steps = [];
  let e = E_RW;
  for (let i = 0; i < years.length; i++) { steps.push(e); e += i < 4 ? 1 : i < 12 ? 0.5 : 0.25; }
  check(Math.abs(e - E_RE) < 1e-9, 'rewind lands on the re-entry');
  check(years[1] >= 1972, 'the second rewind step still has seven nations');
  const centers = [[-60, 300, 0.42], [-270, 960, 0.85], [420, 640, 0.9], [-640, 1180, 0.95], [-120, 120, 0.8], [880, 380, 0.95], [-980, 820, 0.9], [60, -560, 0.85], [-420, 1180, 1.0], [-60, 300, 0.38]];
  steps.forEach((s, i) => {
    const s1 = i + 1 < steps.length ? steps[i + 1] : E_RE;
    const [cx, cy, cz] = i < 4 ? centers[0] : centers[1 + (i % (centers.length - 1))];
    const z = i < 4 ? cz + i * 0.03 : cz;
    add('rw_' + i, s, s1, { ui: false, era: years[i] }, { from: [cx, cy, z * 1.06], to: [cx + 15, cy - 8, z], ease: 'linear' }, [],
      { tilt: [[vb(E_RW), 0], [vb(E_RW) + 0.45, 34], [vb(E_RE - 0.4), 42], [vb(E_RE), 0]], tiltZ: [[vb(E_RW), 0], [vb(E_RW + 6), -6], [vb(E_RE - 0.4), 4], [vb(E_RE), 0]] });
  });
  shots[shots.length - years.length].items = [{ id: 'rw', type: 'rewind', t0: vb(E_RW), t1: vb(E_RE), cutOut: true, kick: 'REWIND',
    steps: steps.map((s, i) => [vb(s), yr(years[i]), i < 2 ? 'SEVEN NATIONS' : '']) }];
  rewind.cuts = steps.length; rewind.years = years; rewind.steps = steps;
}
// THE MAURYAS on the re-entry downbeat; two bars of groove, then a dead stop
add('maurya', E_RE, E_STOP, { ui: false, era: -MAUR.year }, { from: [-60, 300, 0.36], to: [-60, 280, 0.31], ease: 'out' }, [
  { id: 'a4', type: 'ans', pos: 'c', kick: `${MAUR.year} BCE`, kickSize: 56, t0: vb(E_RE), t1: vb(E_STOP), cutOut: true, title: 'THE MAURYAS', size: 150, t1a: vb(E_RE) + 0.5,
    count: { from: 0, to: MAUR.pct, dec: 0, big: '%', suffix: 'OF THIS LAND', tc: 1.3, odo: true } },
  burst('b4', E_RE, 960, 470, { n: 48, power: 860 }),
], { flash: [[vb(E_RE), 1], [vb(E_RE) + 0.5, 0]] });
readCheck('a4', vb(E_RE), vb(E_STOP), `${MAUR.year} BCE THE MAURYAS ${MAUR.pct}% OF THIS LAND`);

// ---- ACT III: OLDER (Dhaka; letterbox) ---------------------------------------------------------------------------------------------
// Owner's note: the backwards play on a whole black screen is what carries the emotion. So every stop is held in black: a
// big counter runs time backwards in near silence (only Dhaka's drone, then its sarod), then the land fades up at the stop,
// holds its card, and goes back to black before the next roll. Three stops, then "Older still." and the drift.
// Each stop: [roll start, year steps (time offsets from the roll start), reveal, end]
const yrsAgo = (n) => [n.toLocaleString('en-US') + (n >= 100000 ? '+' : ''), 'YEARS AGO'];
const DEEP = [
  { t0: T_STOP, roll: 35.9, reveal: 37.95, t1: 42.6, era: -2200, hx: HARAPPAN, z: 1.5,
    steps: [[0, '250 BCE'], [0.62, '320 BCE'], [0.86, '500 BCE'], [1.08, '1000 BCE'], [1.28, '1500 BCE'], [1.46, '2000 BCE'], [1.66, `${-TL_HAR.year} BCE`]],
    kick: 'MOHENJO-DARO & HARAPPA · PAKISTAN', title: `${-TL_HAR.year} BCE`, l1: 'A SCRIPT NO ONE CAN READ' },
  { t0: 42.6, roll: 42.75, reveal: 44.55, t1: 47.8, era: null, hx: MEHRGARH, z: 2.2,
    steps: [[0, `${-TL_HAR.year} BCE`], [0.55, '3000 BCE'], [0.78, '4000 BCE'], [0.98, '5000 BCE'], [1.16, '6000 BCE'], [1.36, `${-TL_MEH.year} BCE`]],
    kick: 'MEHRGARH · PAKISTAN', title: `${-TL_MEH.year} BCE`, l1: 'THEY DRILLED TEETH' },
  { t0: 47.8, roll: 47.95, reveal: 49.75, t1: 53.3, era: null, hx: [BHIM.x, BHIM.y], z: 3.2,
    steps: [[0, `${-TL_MEH.year} BCE`, ''], [0.55, ...yrsAgo(10000)], [0.78, ...yrsAgo(20000)], [0.98, ...yrsAgo(50000)], [1.25, ...yrsAgo(100000)]],
    kick: 'BHIMBETKA · INDIA', title: '100,000+ YEARS AGO', l1: 'PEOPLE SHELTERED HERE', size: 124 },
];
DEEP.forEach((d, i) => {
  const fadeIn = 0.6, fadeOut = 0.4;
  const roll = { id: 'roll' + i, type: 'rewind', overBlack: true, cutOut: true, t0: d.roll, t1: d.reveal + 0.05, kick: 'OLDER', steps: d.steps.map(([dt, y, n]) => [d.roll + dt, y, n || '']) };
  addT('deep_' + i, d.t0, d.t1, d.era != null ? { ui: false, era: d.era } : { ui: false, lens: null },
    { from: aim(d.hx[0] - 60, d.hx[1] + 40, d.z * 0.7, 0, 60), to: aim(d.hx[0], d.hx[1], d.z, 0, 60), ease: 'out', t0: d.reveal, t1: d.t1 }, [
      roll,
      { id: 'dp' + i, type: 'ans', pos: 'c', t0: d.reveal, t1: d.t1, cutOut: true, kick: d.kick, kickSize: 44, title: d.title, size: d.size || 168, t1a: d.reveal + 0.45, l1: d.l1 },
      ...(i === 2 ? [burstT('b6', d.reveal, 960, 470, { n: 40, power: 760 })] : []),
    ], { bars: i === 0 ? [[T_STOP, 0], [T_STOP + 0.6, 1]] : [[0, 1]],
      black: [[d.t0 - 0.001, 1], [d.reveal, 1], [d.reveal + fadeIn, 0], [d.t1 - fadeOut, 0], [d.t1, 1]],
      tilt: [[d.reveal, 26], [d.reveal + 1.2, 0]] });
  readCheck('roll' + i, d.roll, d.reveal, 'OLDER', d.steps[d.steps.length - 1][1]);
  readCheck('dp' + i, d.reveal + 0.3, d.t1 - 0.2, d.kick, d.title, d.l1);   // readable from half-way through the fade up to half-way through the fade out
});

// ---- the continental drift, drawn by the app (civ.driftFrame; app/src/ui/intro/drift.ts): backwards, held, forwards ------------
const DRIFT = (() => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'ui', 'intro', 'drift.ts'), 'utf8');
  const num = (re) => { const m = src.match(re); check(m, 'drift.ts: ' + re); return m[1]; };
  const events = Function('return (' + num(/const EV: DriftEvents = (\{[^}]*\});/) + ')')();
  const keys = Function('return (' + num(/const MA_KEYS: \[number, number\]\[\] = (\[[^;]*\]);/) + ')')();
  const monotone = (ks) => { // the same monotone cubic as drift.ts
    const n = ks.length, xs = ks.map((k) => k[0]), ys = ks.map((k) => k[1]), d = [], m = new Array(n);
    for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++) { if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; } const a = m[i] / d[i], b = m[i + 1] / d[i], q = a * a + b * b; if (q > 9) { const t = 3 / Math.sqrt(q); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; } }
    return (x) => { if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1]; let i = 0; while (x > xs[i + 1]) i++; const h = xs[i + 1] - xs[i], u = (x - xs[i]) / h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * m[i + 1]; };
  };
  check(['rift', 'breakAway', 'deccan', 'impact', 'himalayaRise', 'handoff'].every((k) => typeof events[k] === 'number') && events.impact === 7 && events.handoff === 11, 'drift.ts timeline');
  return { events, maAt: monotone(keys) };
})();
const D_HOLD = 0.9;                                     // the held frame: India still joined to Africa, the AFRICA name faded in
check(D_HOLD < DRIFT.events.rift, 'the held drift frame is before the rift');
const VIEW_IN = [1.3, 200, 280];                        // the crop on the Gondwana frames: Africa, Madagascar and India; Antarctica under the bar
// REVERSE: the game board's hexes un-flip into coarse tiles, the Himalayas sink, India sails south and docks against Africa
const T_STILL = DEEP[2].t1, T_RV0 = T_STILL + 0.95, T_RV1 = 57.3;   // "Older still." on black, then the drift fades up
const RV_RATE = -(DRIFT.events.handoff - D_HOLD) / (T_RV1 - T_RV0);
const tRev = (d) => T_RV0 + (DRIFT.events.handoff - d) / -RV_RATE;   // video time where the reversed film shows drift time d
// FORWARD: from the held frame, India races north; the impact (drift 7.0) lands on Naraina's drop
const FW_RATE = (DRIFT.events.impact - D_HOLD) / (T_IMP - T_N);
const tFwd = (d) => T_N + (d - D_HOLD) / FW_RATE;
const T_HIM = nv(ND + 4);                               // the Himalayas have risen and the film is the map's home view
const HI_RATE = (DRIFT.events.handoff - DRIFT.events.impact) / (T_HIM - T_IMP);
// the "million years ago" counter: rising 10 → 140 on the reversed clock, held at 140, then falling to 50 at the impact and 10
const myaSteps = [];
{
  const solve = (f, a, b, ma, rising) => { let lo = a, hi = b; for (let k = 0; k < 50; k++) { const mid = (lo + hi) / 2; if ((DRIFT.maAt(f(mid)) < ma) === rising) lo = mid; else hi = mid; } return hi; };
  const rv = (t) => DRIFT.events.handoff + (t - T_RV0) * RV_RATE, fw = (t) => D_HOLD + (t - T_N) * FW_RATE, hi = (t) => DRIFT.events.impact + (t - T_IMP) * HI_RATE;
  for (let ma = 10; ma <= 130; ma += 10) myaSteps.push([+solve(rv, T_RV0, T_RV1, ma, true).toFixed(3), String(ma), 'MILLION YEARS AGO']);
  myaSteps.push([T_RV1, '140', 'MILLION YEARS AGO']);
  for (let ma = 130; ma >= 50; ma -= 10) if (DRIFT.maAt(D_HOLD) > ma) myaSteps.push([+solve(fw, T_N, T_IMP, ma, false).toFixed(3), String(ma), 'MILLION YEARS AGO']);
  for (let ma = 40; ma >= 10; ma -= 10) myaSteps.push([+solve(hi, T_IMP, T_HIM, ma, false).toFixed(3), String(ma), 'MILLION YEARS AGO']);
  for (let i = 1; i < myaSteps.length; i++) check(myaSteps[i][0] >= myaSteps[i - 1][0], 'counter steps in order');
}
const driftShot = { ui: false, lens: null };
addT('still', T_STILL, T_RV0, { ui: false, lens: null }, { from: [-70, 250, 0.29], to: [-70, 250, 0.29], ease: 'linear' }, [
  { id: 'still', type: 'line', overBlack: true, t0: T_STILL + 0.1, t1: T_RV0 + 0.55, lines: ['OLDER STILL.'], goldLine: 0, fin: 0.45, fout: 0.4 },
], { ...BARS, black: [[0, 1]] });
readCheck('still', T_STILL + 0.1, T_RV0 + 0.35, 'OLDER STILL');
addT('rev', T_RV0, T_RV1, driftShot, { from: [-70, 250, 0.29], to: [-70, 250, 0.29], ease: 'linear' }, [
  { id: 'mya', type: 'rewind', pos: 't', t0: myaSteps[0][0], t1: T_HIM, cutOut: true, kick: 'ABOUT', steps: myaSteps },
], { ...BARS, appDrift: { from: DRIFT.events.handoff, rate: RV_RATE },
  driftView: [[T_RV0, 1, 0, 0], [tRev(4.6), 1, 0, 0], [tRev(2.6), ...VIEW_IN], [T_RV1, ...VIEW_IN]], black: [[T_RV0, 1], [T_RV0 + 0.7, 0]] });
const T_FWD_LINE = T_N - 0.25;
addT('bottom', T_RV1, T_N, driftShot, { from: [-70, 250, 0.29], to: [-70, 250, 0.29], ease: 'linear' }, [
  { id: 'africa', type: 'line', t0: T_RV1 + 0.05, t1: T_FWD_LINE, lines: ['THIS LAND WAS', 'JOINED TO AFRICA.'], goldLine: 1, fin: 0.6, fout: 0.3, size: 96 },
  { id: 'fwd', type: 'line', t0: T_FWD_LINE, t1: T_FWD_LINE + 1.8, lines: ['NOW PLAY IT FORWARD.'], goldLine: 0, fin: 0.4, fout: 0.25 },
], { ...BARS, appDrift: { from: D_HOLD, rate: 0 }, driftView: [[T_RV1, ...VIEW_IN], [T_N, VIEW_IN[0] + 0.08, VIEW_IN[1] + 10, VIEW_IN[2] + 20]] });
readCheck('africa', T_RV1 + 0.05, T_FWD_LINE, 'THIS LAND WAS JOINED TO AFRICA');
readCheck('fwd', T_FWD_LINE, T_FWD_LINE + 1.8, 'NOW PLAY IT FORWARD');
// ---- ACT IV: PLAY (Naraina) -------------------------------------------------------------------------------------------------------------
const T_NORTH = T_FWD_LINE + 1.8, T_VOLC = T_NORTH + 1.5;
addT('fwd', T_N, T_IMP, driftShot, { from: [-70, 250, 0.29], to: [-70, 250, 0.29], ease: 'linear' }, [
  { id: 'north', type: 'fact', t0: T_NORTH, t1: T_VOLC, text: 'IT RACED NORTH', size: 140 },
  { id: 'volc', type: 'fact', t0: T_VOLC, t1: T_IMP, text: 'VOLCANOES ERUPTED', sub: 'AS THE DINOSAURS DIED', size: 124 },
], { ...BARS, appDrift: { from: D_HOLD, rate: FW_RATE },
  driftView: [[T_N, VIEW_IN[0] + 0.08, VIEW_IN[1] + 10, VIEW_IN[2] + 20], [tFwd(2.6), 1.15, 90, 140], [tFwd(4.6), 1, 0, 0]] });
readCheck('north', T_NORTH, T_VOLC, 'IT RACED NORTH');
readCheck('volc', T_VOLC, T_IMP, 'VOLCANOES ERUPTED AS THE DINOSAURS DIED');
// IMPACT = Naraina's drop; the Himalayas rise and the coarse tiles resolve into the game's hexes (the film ends on the home view)
addT('impact', T_IMP, T_HIM, driftShot, { from: [-70, 250, 0.29], to: [-70, 250, 0.29], ease: 'linear' }, [
  { id: 'hit', type: 'fact', t0: T_IMP, t1: nv(ND + 2), text: 'IT HIT ASIA', size: 170 },
  { id: 'rose', type: 'fact', t0: nv(ND + 2), t1: T_HIM, text: 'THE HIMALAYAS ROSE', size: 130 },
  burstT('b7', T_IMP, 960, 430, { n: 48, power: 900 }),
], { bars: [[T_IMP, 1], [T_IMP + 0.3, 0]], appDrift: { from: DRIFT.events.impact, rate: HI_RATE },
  flash: [[T_IMP - 0.02, 0], [T_IMP, 0.85], [T_IMP + 0.45, 0], [nv(ND + 2) - 0.001, 0], [nv(ND + 2), 0.3], [nv(ND + 2) + 0.2, 0]] });
readCheck('hit', T_IMP, nv(ND + 2), 'IT HIT ASIA');
readCheck('rose', nv(ND + 2), T_HIM, 'THE HIMALAYAS ROSE');
// one card per bar on the groove (Naraina NB[ND+4] … NB[ND+20]); the country is the kicker
const CARD = (name, k, setup, cam, kick, text, sub, size, extra = {}) => {
  const t0 = nv(k), t1 = nv(k + 4);
  addT(name, t0, t1, setup, cam, [{ id: name, type: 'fact', t0, t1, kick, text, sub, size }], { flash: flashAt(t0, 0.4, 0.22), ...extra });
  readCheck(name, t0, t1, kick, text, sub);
};
CARD('c_everest', ND + 4, { ui: false, lens: null }, { from: aim(EV.x - 40, EV.y - 40, 3.4, 0, 150), to: aim(EV.x, EV.y - 20, 4.4, 0, 150), ease: 'linear' },
  'NEPAL', 'EVEREST', 'ITS TOP WAS ONCE SEABED', 160, { tilt: [[nv(ND + 4), 44], [nv(ND + 8), 32]], tiltZ: [[nv(ND + 4), -6], [nv(ND + 8), 4]] });
CARD('c_peak', ND + 8, { ui: false, lens: null }, { from: aim(GK.x - 10, GK.y - 30, 4.6, 0, 150), to: aim(GK.x, GK.y - 18, 6.0, 0, 150), ease: 'linear' },
  'BHUTAN', 'NEVER CLIMBED', `GANGKHAR PUENSUM · ${gkM[2]} M`, 150, { tilt: [[nv(ND + 8), 36], [nv(ND + 12), 40]] });
CARD('c_low', ND + 12, { ui: false, lens: null }, { from: aim(MLE.x - 6, MLE.y + 10, 3.0, 0, 150), to: aim(MLE.x, MLE.y, 4.0, 0, 150), ease: 'linear' },
  'MALDIVES', 'THE LOWEST COUNTRY', 'ON EARTH', 118, { tilt: [[nv(ND + 12), 30], [nv(ND + 16), 24]] });
CARD('c_boson', ND + 16, { ui: false, lens: null }, { from: aim(DHA.x - 15, DHA.y - 10, 3.4, 0, 150), to: aim(DHA.x + 5, DHA.y, 4.4, 0, 150), ease: 'linear' },
  'BANGLADESH', 'THE "BOSON"', 'NAMED AFTER BOSE, DHAKA 1924', 150, { tiltZ: [[nv(ND + 16), 6], [nv(ND + 20), -4]], tilt: [[nv(ND + 16), 30], [nv(ND + 20), 36]] });
check(Math.abs(nv(ND + 20) - T_M7) < 1e-9, 'the cards fill the groove up to the splice');

// ---- ACT V: YOUR TURN (Naraina's drop-out, drum fills, final hit) ------------------------------------------------------------------------
addT('people', T_M7, T_GAP, { ui: false, lens: 'lights' }, { from: [-70, 300, 0.34], to: [-70, 292, 0.33], ease: 'linear' },
  [{ id: 'pop1', type: 'fact', t0: T_M7, t1: T_GAP, text: `${popB} BILLION`, sub: 'PEOPLE', size: 170 }], { flash: flashAt(T_M7, 0.5, 0.3) });
readCheck('pop1', T_M7, T_GAP, `${popB} BILLION PEOPLE`);
const PIN_CAM = { from: [150, -240, 0.3], to: [150, -240, 0.312], ease: 'linear' };
addT('yourcity', T_GAP, T_M8, { ui: false, lens: 'lights' }, { from: [-70, 292, 0.33], to: [-70, 288, 0.326], ease: 'linear' },
  [{ id: 'yc', type: 'line', t0: T_GAP, t1: T_M8, lines: ['YOUR CITY', 'IS ON THIS MAP.'], goldLine: 1, fin: 0.35, cutOut: true, size: 100 }],
  { dim: [[T_GAP, 0], [T_GAP + 0.25, 0.55]] });
const T_PINS1 = n8(N8 + 8);
const pins = PINS.map(([n, label, side], i) => { const c = city(n); return { x: c.x, y: c.y, label, side, t: n8(N8 + i) }; });
addT('pins', T_M8, T_PINS1, { ui: false, lens: 'lights' }, PIN_CAM,
  [{ id: 'pins', type: 'pins', t0: T_M8, t1: T_PINS1, cutOut: true, kick: 'YOUR CITY IS ON THIS MAP', pins }], { dim: [[T_M8, 0.3]] });
readCheck('yc+pins', T_GAP, T_PINS1, 'YOUR CITY IS ON THIS MAP');
readCheck('pin_last', pins[6].t, T_PINS1, 'MALÉ');
// the invitation over a strobe of the map's views on the fills, then the lights pull out into the final hit
const LINE2 = ["AND THE ONE YOU'VE", 'HEARD THE MOST ABOUT.'];
const strobe = ['political', 'monsoon', 'religion', 'language', 'script', 'forest', 'elevation', 'lights'];
const T_PULL = n8(N8 + 12);
strobe.forEach((lens, i) => {
  const t0 = T_PINS1 + i * (T_PULL - T_PINS1) / strobe.length, t1 = T_PINS1 + (i + 1) * (T_PULL - T_PINS1) / strobe.length;
  const setup = lens === 'monsoon' ? { ui: false, monsoon: { m: 7, mode: 'onset' } } : { ui: false, lens };
  addT('strobe_' + i, t0, t1, setup, { from: [-70, 300, 0.36 - i * 0.008], to: [-70, 292, 0.355 - i * 0.008], ease: 'linear' },
    i === 0 ? [{ id: 'heard', type: 'line', t0: T_PINS1, t1: T_HIT, lines: LINE2, goldLine: 1, fin: 0.4, cutOut: true, size: 84, goldSize: 96 }] : [],
    { dim: [[t0, 0.35]], flash: flashAt(t0, 0.18, 0.12) });
});
readCheck('heard', T_PINS1, T_HIT, LINE2.join(' '));
addT('pull', T_PULL, T_HIT, { ui: false, lens: 'lights' }, { from: [-70, 300, 0.5], to: [-70, 250, 0.31], ease: 'out' }, [], { dim: [[T_PULL, 0.35]], tilt: [[T_PULL, 30], [T_HIT, 0]] });

// the real hit samples this cut places (trailer/sfx/, cut from Kevin MacLeod tracks; see sfx.json) and their source tracks
const SFX_USED = ['braam-4', 'boom-2', 'riser-2', 'thump-1'];
const SFX_LIB = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'sfx', 'sfx.json'), 'utf8')).samples || []; } catch (e) { return []; } })();
const sfxInfo = (name) => { const v = SFX_LIB.find((x) => x.name === name); check(v, 'sfx sample ' + name); return v; };
check(Math.abs(sfxInfo('boom-2').start - FINAL) < 0.01 && /Naraina/.test(sfxInfo('boom-2').source), "Naraina's final hit at 201.665 s");
const FX_SOURCES = [...new Set(SFX_USED.map((n) => sfxInfo(n).source.replace(/ - Big Hit \d$/, '')))].sort();

// ---- THE FINAL HIT: YOUR TURN. ------------------------------------------------------------------------------------------------------
shots.push({
  name: 'end', t0: T_HIT, t1: T_END, setup: { ui: false, lens: null, yields: true }, cam: { from: [-70, 300, 0.34], to: [-70, 232, 0.25], ease: 'linear' },
  flash: [[T_HIT - 0.001, 0], [T_HIT, 1], [T_HIT + 0.6, 0]],
  fog: [[T_HIT, 0.6], [T_HIT + 1.2, 0]],
  black: [[T_FADE, 0], [T_FADE + 0.6, 0.12], [T_FADE + 1.2, 0.4], [T_FADE + 1.7, 0.78], [T_END - 0.08, 1]],
  items: [
    burstT('b8', T_HIT, 960, 470, { n: 48, power: 900 }),
    { id: 'end', type: 'end', t0: T_HIT, t1: T_END + 1, title: 'YOUR TURN.', titlePx: 150, tag: ['Share what surprised you.'], tagPx: 50, tw: [T_HIT + 0.55], creditsPx: 26,
      cta: 'SUBCONTINENT CIV <span class="url">maps.mmahad.com</span>', tcta: T_HIT + 0.3, tc: T_HIT + 1.0,
      credits: ['<span class="lbl">Music</span>“Jalandhar”, “Dhaka”, “Naraina” — Kevin MacLeod (incompetech.com), licensed CC BY 4.0',
        `<span class="lbl">Sound</span>hits cut from Kevin MacLeod: ${FX_SOURCES.map((n) => `“${n}”`).join(', ')} (incompetech.com), CC BY 4.0`,
        '<span class="lbl">Imagery</span>Blue Marble imagery: NASA Earth Observatory'] },
  ],
});
readCheck('end', T_HIT, T_FADE + 1.0, 'YOUR TURN', 'Share what surprised you', 'SUBCONTINENT CIV maps.mmahad.com');

// ------------------------------------------------------------------------ audio plan (mix_audio.py "clips")
const lufsRef = [JB[16], JB[64]];                       // Jalandhar's groove
const nRef = [NB[ND], NB[ND] + 18.5];                   // Naraina's groove after the drop
const XF = JB[57] - JB[56];                             // one beat
// the rewind's year changes: a short stab of a real tabla/bass hit from Jalandhar itself (as in the hook cut)
const STAB = 22.235;
const stabs = rewind.steps.map((e, i) => ({ src: 'Jalandhar.mp3', trackStart: STAB, trackEnd: STAB + (i < 12 ? 0.24 : 0.17), videoStart: vb(e) - 0.004,
  lufs: -21 + Math.min(6, i * 0.25), lufsRef, fadeIn: 0.004, fadeOut: i < 12 ? 0.12 : 0.08 }));
const SFXP = (n) => path.join(__dirname, 'sfx', n + '.wav');
const sample = (n, t, lufs, extra = {}) => ({ src: SFXP(n), trackStart: 0, trackEnd: sfxInfo(n).length, videoStart: t, lufs, fadeIn: 0.004, fadeOut: 0.4, ...extra });
const swell = (n, tEnd, dur, lufs) => { const L = sfxInfo(n).length, d = Math.min(dur, L);   // the swell's end lands on tEnd
  return { src: SFXP(n), trackStart: L - d, trackEnd: L, videoStart: tEnd - d, lufs, fadeIn: Math.min(0.4, d * 0.3), fadeOut: 0.03 }; };
// thump-1 (a taiko stroke, 0.38 s) is shorter than a loudness block: it is placed by gain (its RMS is about -20 dBFS)
const thump = (t, db) => ({ src: SFXP('thump-1'), trackStart: 0, trackEnd: sfxInfo('thump-1').length, videoStart: t, gainDb: db, fadeIn: 0.002, fadeOut: 0.12, af: 'lowpass=f=700' });   // low-passed: a heartbeat, not a slap
const BOOM_LP = { af: 'lowpass=f=2500' };
const storyHits = [
  sample('boom-2', vb(0), -22, BOOM_LP),                                   // "What if…": under the groove's first downbeat
  sample('braam-4', vb(E_B) + 0.3, -22),                                   // the cut into "Time to go back"
  swell('riser-2', vb(E_RE), 2.4, -25), sample('braam-4', vb(E_RE), -19), sample('boom-2', vb(E_RE), -21, BOOM_LP),   // THE MAURYAS
  thump(T_STOP, 6),                                                        // THE STOP (with Jalandhar's own last chord)
  ...DEEP.map((d) => thump(d.reveal, -3)),                                 // a soft heartbeat as each of the oldest places fades up
  thump(T_RV1, 2),                                                        // India docks against Africa
  sample('braam-4', T_IMP, -18),                                           // IMPACT on Naraina's drop (in key with it; Naraina's break
                                                                           // already sweeps up into the drop, so no riser is stacked on it)
  // the final hit is Naraina's own: nothing is layered on it
];
const D_V0 = T_STOP + 0.45, D_IN = 0;                  // Dhaka from its first note, rising out of Jalandhar's last chord
check(D_IN + (T_N + XF - D_V0) < 40, 'Dhaka excerpt within its drone-and-sarod opening');
const clips = [
  // M1 Jalandhar from its first note to the pre-drop bar under the words; a 0.5 s breath
  { src: 'Jalandhar.mp3', trackStart: 0, trackEnd: T_D - 0.5, videoStart: 0, lufs: -14, lufsRef, fadeIn: 0.03, fadeOut: 0.15, curve: 'qsin',
    rampDb: [[0, -3], [T_D - 0.7, -4]] },
  // M2 the groove's first downbeat (k16) under the title, two bars, a one-beat equal-power crossfade into its own breakdown
  { src: 'Jalandhar.mp3', trackStart: JB[K_A], trackEnd: JB[K_A + E_B] + XF / 2, videoStart: T_D, lufs: -14, lufsRef, fadeIn: 0.006, fadeOut: XF, curve: 'qsin' },
  // M3 the breakdown under the tee-up and the rewind, the re-entry on 250 BCE, two bars of groove, cut on the downbeat k120
  { src: 'Jalandhar.mp3', trackStart: JB[K_B] - XF / 2, trackEnd: JB[K_B + (E_STOP - E_B)] + 0.02, videoStart: vb(E_B) - XF / 2, lufs: -14, lufsRef,
    fadeIn: XF, curve: 'qsin', fadeOut: 0.04, rampDb: [[vb(E_B), 1], [vb(E_RW), 2], [vb(E_RE) - 0.03, 3], [vb(E_RE), 0]] },
  ...stabs,
  // M4 THE STOP: on the same downbeat, the track's own final chord (k320) rings out; high-cut and faded before the drone rises
  { src: 'Jalandhar.mp3', trackStart: J_END - 0.02, trackEnd: J_END + 2.2, videoStart: T_STOP - 0.02, lufs: -15, lufsRef, fadeIn: 0.02, fadeOut: 1.5, curve: 'qsin',
    af: 'lowpass=f=1800' },
  // M5 Dhaka: the D drone under the black and the first stops; its sarod enters at the second stop and carries the drift
  { src: 'Dhaka.mp3', trackStart: D_IN, trackEnd: D_IN + (T_N + XF - D_V0), videoStart: D_V0, lufs: -16, lufsRef: [9, 30], fadeIn: 1.6, fadeOut: XF + 0.1, curve: 'qsin' },
  // M6 Naraina: the last two bars of its break carry the forward drift; its drop is the impact; then the groove under the cards
  { src: 'Naraina.mp3', trackStart: NB[N0], trackEnd: NB[N6E] + 0.025, videoStart: T_N, lufs: -14, lufsRef: nRef, fadeIn: XF, curve: 'qsin', fadeOut: 0.05,
    rampDb: [[T_N, -4], [T_IMP - 0.1, -1.5], [T_IMP, 0]] },
  // M7 one bar later in the same groove (bar-line splice), holding the track's own drop-out: "Your city is on this map"
  { src: 'Naraina.mp3', trackStart: NB[N7] - 0.025, trackEnd: NB[N7E] + 0.025, videoStart: T_M7 - 0.025, lufs: -14, lufsRef: nRef, fadeIn: 0.05, fadeOut: 0.05, curve: 'qsin' },
  // M8 the drum fills, the final hit (at T_HIT) and its natural decay; picture and sound fade together
  { src: 'Naraina.mp3', trackStart: NB[N8] - 0.025, trackEnd: NB[N8] + (T_END - T_M8), videoStart: T_M8 - 0.025, lufs: -14, lufsRef: nRef, fadeIn: 0.05, curve: 'qsin',
    fadeOut: T_END - T_FADE },
  ...storyHits,
];

module.exports = {
  FPS, shots, T_CUT: T_D, T_HIT, T_END, DH0: 0, vadStart: 0, appDrift: true,
  audio: { clips, limit: 0.7 },   // limiter at -3.1 dBFS: the AAC encodes stay under -1 dBTP
  poster: T_HIT + 1.9,
  reading,
  facts: {
    popB, maurya: MAUR, everest: evM[1], peak: gkM[1] + ' ' + gkM[2], fxSources: FX_SOURCES, rewindCuts: rewind.cuts,
    times: { T_STOP: +T_STOP.toFixed(3), T_N, T_IMP: +T_IMP.toFixed(3), T_HIM: +T_HIM.toFixed(3), T_M7: +T_M7.toFixed(3), T_GAP: +T_GAP.toFixed(3), T_M8: +T_M8.toFixed(3), T_HIT: +T_HIT.toFixed(3), T_END },
    naraina: { N0, ND, N6E, N7, N8 }, drift: { RV_RATE: +RV_RATE.toFixed(3), FW_RATE: +FW_RATE.toFixed(3), HI_RATE: +HI_RATE.toFixed(3) },
  },
};
