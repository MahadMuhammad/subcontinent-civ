// Shot list for the SUSPENSE cut of the Subcontinent Civ trailer (TRAILER_CUT=suspense).
//
//   0 – 21.5   COLD OPEN   Dhaka (sarod & drone). Near-darkness; four fragments emerge from fog
//                          (snowy peak, river glint, a city banner's edge, the monsoon edge creeping)
//                          under slow single lines: hex · source · people · years.
//  21.5 – 33.5 TENSION     History ticking backwards 2024 -> 2200 BCE, cuts accelerating on synthetic
//                          heart-beat thumps, a riser underneath, darkness -> light (never the full map).
//  33.5 – 38.0 QUESTION    "ONE QUESTION." / "WHAT IF THE SUBCONTINENT WERE A GAME OF CIVILIZATION?"
//  38.0 – 38.5 SILENCE     half a second of black and silence
//  38.5 – 43.4 REVEAL      boom + Vadodora's drop: SUBCONTINENT CIV, the whole map lights up out of the fog
//  43.4 – 58.3 PAYOFF      monsoon · empires · Lahore (Great People) · 7,283 mm · worldview (all claims,
//                          one beat each) · head-to-head · lens strobe
//  58.3 – 60.8 TEASE       darkness: "WHAT WILL YOU FIND?"
//  60.8 – 66.8 END         Discovery Hit: title, maps.mmahad.com, credits
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, 'build', 'app', 'data');
const rd = (f, dflt) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch (e) { return dflt; } };
const meta = rd('meta.json', {});
const cities = (() => { const c = rd('cities.json', []); return Array.isArray(c) ? c : (c.cities || []); })();
const hexes = rd('hexes.json', { n: 0, cols: {} });
const cityinfo = rd('cityinfo.json', {});
const eras = rd('eras.json', {});
const sources = rd('sources.json', []);
const lensesArr = rd('lenses.json', []);
const factsArr = rd('facts.json', []);
const wondersRaw = rd('wonders.json', []);
const wonders = Array.isArray(wondersRaw) ? wondersRaw : (wondersRaw.wonders || []);
const music = JSON.parse(fs.readFileSync(path.join(__dirname, 'build', 'music.json'), 'utf8'));

const T = (meta.totals && meta.totals.ALL) || {};
const popB = T.pop ? (T.pop / 1e9).toFixed(2) : '1.94';
const nSrcRaw = sources.filter((s) => !/incompetech/i.test(JSON.stringify(s)) && !/^tc_ref|mirror/i.test(s.id || '')).length;
const city = (name) => cities.find((c) => c.name === name) || { x: 0, y: 0, name };
const lensKeys = new Set(lensesArr.map((l) => l.key));
const hasLens = (k) => lensKeys.has(k);
const fact = (re) => { for (const f of factsArr) { const m = (f.text || '').match(re); if (m) return m; } return null; };
const wetM = fact(/wettest hex on the map averages ([\d,]+) mm.*?, in ([^()]+) \(([^,]+)/);
const WET = { mm: wetM ? +wetM[1].replace(/,/g, '') : 7283, place: wetM ? `${wetM[2].trim()}, ${wetM[3].trim()}` : 'Meghalaya' };
const wetHex = (() => { const c = hexes.cols || {}; const i = (c.id || []).indexOf((factsArr[0] && factsArr[0].ref && factsArr[0].ref.id) || '36_38'); return i >= 0 ? [c.x[i], c.y[i]] : [1100, 658]; })();
const wonder = (re) => wonders.find((w) => re.test(w.name || '')) || null;

const FPS = 30;
const BF = music.vadodora_beats_full;
const DH0 = music.discovery_hit_first;
const dhOn = (music.discovery_hit_onsets || []).map((o) => o[0]);

// ------------------------------------------------------------------------ timeline (seconds)
const T_TENSION = 21.5, T_Q = 33.5, T_SIL = 38.0, T_REV = 38.5;
const K_DROP = 256;                                   // Vadodora's drop (track 160.89 s)
const vb = (k) => { // video time of beat k after the reveal (fractional beats interpolate)
  const i = Math.floor(k), f = k - i, b = BF[K_DROP + i] + (f ? (BF[K_DROP + i + 1] - BF[K_DROP + i]) * f : 0);
  return T_REV + (b - BF[K_DROP]);
};
const T_TEASE = vb(32);                              // after one 8-bar phrase
const T_HIT = T_TEASE + 2.5;
const T_END = T_HIT + 6.0;

// ------------------------------------------------------------------------ helpers
const cap = (id, t0, t1, k, t, s, extra = {}) => ({ id, type: 'cap', t0, t1, k, t, s, cutOut: true, ...extra });
const word = (id, t0, t1, text, sub, extra = {}) => ({ id, type: 'word', t0, t1, text, sub, cutOut: true, ...extra });
const line = (id, t0, t1, lines, extra = {}) => ({ id, type: 'line', t0, t1, lines, fin: 1.2, fout: 0.8, ...extra });
const shots = [];
const add = (name, t0, t1, setup, cam, items = [], extra = {}) => shots.push({ name, t0, t1, setup, cam, items, ...extra });

// ---- COLD OPEN: fragments in the fog -------------------------------------------------------------
const ev = wonder(/^Mount Everest/) || { x: 672, y: 915 };
const lhr = city('Lahore');
add('frag_peak', 0, 5.6, { ui: false, lens: null }, { from: [-405, 1735, 5.2], to: [-385, 1728, 6.2], ease: 'linear' },
  [line('l1', 1.0, 5.2, ['EVERY HEX IS REAL.'])],
  { fog: [[0, 1], [3.2, 0.4], [5.6, 0.3]], black: [[0, 1], [0.9, 0]], dim: [[0, 0.5], [2.5, 0.18], [5.6, 0.15]] });
add('frag_river', 5.6, 10.8, { ui: false, lens: null }, { from: [-1080, 900, 3.3], to: [-1110, 830, 3.7], ease: 'linear' },
  [line('l2', 6.2, 10.4, ['EVERY NUMBER', 'HAS A SOURCE.'], { stagger: 0.35 })],
  { xfade: 1.2, fog: [[5.6, 0.5], [10.8, 0.3]], dim: [[5.6, 0.18]] });
add('frag_banner', 10.8, 16.0, { ui: false, lens: null }, { from: [lhr.x + 6, lhr.y - 1, 10], to: [lhr.x - 2, lhr.y - 1, 11.5], ease: 'linear' },
  [line('l3', 11.4, 15.6, [`${popB.startsWith('1.9') ? 'TWO BILLION' : popB + ' BILLION'} PEOPLE.`])],
  { xfade: 1.2, fog: [[10.8, 0.5], [16, 0.3]], dim: [[10.8, 0.18]] });
add('frag_monsoon', 16.0, T_TENSION, { ui: false, monsoon: { m: 5, mode: 'onset' } }, { from: [-420, -900, 1.9], to: [-470, -700, 2.1], ease: 'linear' },
  [line('l4', 16.6, 21.2, ['FOUR THOUSAND YEARS.'])],
  { xfade: 1.2, changes: [{ at: 18.6, monsoon: { m: 6, mode: 'onset' } }], fog: [[16, 0.5], [T_TENSION, 0.3]], dim: [[16, 0.18], [T_TENSION, 0.15]] });

// ---- TENSION: history ticks backwards, cuts accelerate ----------------------------------------------
const cutTimes = [];
{
  let t = T_TENSION, d = 1.6;
  while (t < T_Q - 0.2) { cutTimes.push(+t.toFixed(3)); t += d; d = Math.max(0.24, d * 0.875); }
}
const yearsDesc = (eras.years || [2024, 1946, 1700, 1300, 400, -250, -2200]).slice().sort((a, b) => b - a);
const pickYears = cutTimes.map((_, i) => yearsDesc[Math.round(i * (yearsDesc.length - 1) / Math.max(1, cutTimes.length - 1))]);
const centers = [[-270, 960, 0.85], [420, 640, 0.9], [-640, 1180, 0.95], [-120, 120, 0.8], [880, 380, 0.95], [-980, 820, 0.9], [60, -560, 0.85], [-420, 1480, 1.0]];
const yr = (y) => (y < 0 ? `${-y} BCE` : `${y}`);
cutTimes.forEach((t0, i) => {
  const t1 = i + 1 < cutTimes.length ? cutTimes[i + 1] : T_Q;
  const [cx, cy, cz] = centers[i % centers.length];
  const k = i / Math.max(1, cutTimes.length - 1);        // 0 -> 1 : darkness -> light
  add('tick_' + i, t0, t1, { ui: false, era: pickYears[i] }, { from: [cx, cy, cz * 1.08], to: [cx + 20, cy - 10, cz], ease: 'linear' }, [],
    { fog: [[t0, 0.42 * (1 - k)]], dim: [[t0, 0.25 * (1 - k)]] });
});
const ticker = { id: 'years', type: 'ticker', t0: T_TENSION, t1: T_Q, cutOut: true, steps: cutTimes.map((t, i) => [t, yr(pickYears[i])]), label: 'WHO RULED EVERY HEX' };
shots[shots.length - cutTimes.length].items = [ticker];

// ---- THE QUESTION, then silence ----------------------------------------------------------------------
add('question', T_Q, T_SIL, { ui: false, lens: null }, { from: [-70, 260, 0.33], to: [-70, 260, 0.34], ease: 'linear' }, [
  line('q1', T_Q + 0.15, T_Q + 1.75, ['ONE QUESTION.'], { fin: 0.5, fout: 0.3 }),
  line('q2', T_Q + 1.9, T_SIL - 0.05, ['WHAT IF THE SUBCONTINENT', 'WERE A GAME OF', 'CIVILIZATION?'], { fin: 0.45, stagger: 0.35, goldLine: 2, cutOut: true, size: 76 }),
], { fog: [[T_Q, 1]], dim: [[T_Q, 0.55]] });
add('silence', T_SIL, T_REV, { ui: false, lens: null }, { from: [-70, 260, 0.6], to: [-70, 260, 0.6], ease: 'linear' }, [], { black: [[T_SIL, 1]] });

// ---- REVEAL on the drop -------------------------------------------------------------------------------
add('reveal', T_REV, vb(8), { ui: false, lens: null }, { from: [-70, 420, 0.62], to: [-70, 240, 0.29], ease: 'out' }, [{
  id: 'title', type: 'end', t0: T_REV, t1: vb(8), cutOut: true,
  title: 'SUBCONTINENT CIV', tag: ['Seven nations.', 'One map.'], tw: [vb(4), vb(6)], tc: 1e9, credits: [], bdLight: true,
}], { fog: [[T_REV, 1], [T_REV + 1.6, 0]], flash: [[T_REV, 1], [T_REV + 0.8, 0]] });

// ---- PAYOFF: fast, escalating --------------------------------------------------------------------------
add('p_monsoon', vb(8), vb(12), { ui: false, monsoon: { m: 5, mode: 'onset' } }, { from: [-70, 160, 0.34], to: [-70, 300, 0.36], ease: 'linear' },
  [cap('pm', vb(8), vb(12), 'THE MONSOON', 'May', '', { big: true, titles: [[vb(8), 'May'], [vb(9), 'June'], [vb(10), 'July'], [vb(11), 'August']] })],
  { changes: [5, 6, 7, 8].map((m, i) => ({ at: vb(8 + i), monsoon: { m, mode: 'onset' } })) });
{
  const ey = [-250, 400, 1300, 1650, 1700, 1900, 1950, 1972].filter((y) => (eras.years || []).includes(y));
  const big = (y) => { const lab = ((eras.labels || {})[String(y)] || []).slice().sort((a, b) => b.n - a.n)[0]; const p = lab && (eras.polities || [])[lab.id]; return p ? p.name : ''; };
  add('p_empires', vb(12), vb(16), { ui: false, era: ey[0] }, { from: [-60, 300, 0.31], to: [-60, 300, 0.34], ease: 'linear' },
    [cap('pe', vb(12), vb(16), 'EMPIRES', yr(ey[0]), '', { big: true, titles: ey.map((y, i) => [vb(12 + i * 0.5), yr(y)]),
      subs: ey.map((y, i) => [vb(12 + i * 0.5), `<b>${({ 1950: 'Independence & Partition', 1972: 'Seven nations' })[y] || big(y)}</b>`]) })],
    { changes: ey.map((y, i) => ({ at: vb(12 + i * 0.5), era: y })) });
}
{
  const info = cityinfo[String(lhr.id)] || {};
  const nick = (info.nicknames || [])[0];
  shots.push({
    name: 'p_lahore', t0: vb(16), t1: vb(20),
    setup: { ui: true, lens: null, panel: { type: 'city', name: 'Lahore' } },
    cam: { from: [lhr.x, lhr.y - 4, 2.7], to: [lhr.x, lhr.y + 4, 3.2], ease: 'out', panelPx: 225 },
    panelScroll: [[vb(16), 0], [vb(17.5), 'great'], [vb(20), 'great']],
    items: [cap('pl', vb(16), vb(20), nick ? `“${nick.toUpperCase()}”` : 'CITY VIEW', 'Lahore', 'Great People born here', { ui: true })],
  });
}
add('p_wet', vb(20), vb(24), { ui: false, lens: 'rainfall' }, { from: [wetHex[0] - 60, wetHex[1] - 30, 1.6], to: [wetHex[0], wetHex[1], 3.0], ease: 'out' }, [
  { id: 'pw', type: 'count', t0: vb(20), t1: vb(24), cutOut: true, kick: 'THE WETTEST HEX', from: 0, to: WET.mm, suffix: ' mm', tc: 1.6, label: 'of rain a year', src: WET.place },
]);
add('p_worldview', vb(24), vb(28), { ui: false, lens: 'political', worldview: 'defacto' }, { from: [-430, 1520, 1.2], to: [-420, 1545, 1.32], ease: 'linear' },
  [cap('pv', vb(24), vb(28), 'WORLDVIEW', 'Every claim', '', {
    subs: [[vb(24), 'De facto lines of control'], [vb(25), 'As claimed by <b>India</b>'], [vb(26), 'As claimed by <b>Pakistan</b>'], [vb(27), 'As claimed by <b>China</b>']] })],
  { changes: [{ at: vb(25), worldview: 'ind' }, { at: vb(26), worldview: 'pak' }, { at: vb(27), worldview: 'chn' }] });
add('p_compare', vb(28), vb(30), { ui: true, lens: null, panel: { type: 'compare', a: 'Dhaka', b: 'Mumbai' } }, { from: [-70, 240, 0.29], to: [-70, 240, 0.3], ease: 'linear' },
  [cap('pc', vb(28), vb(30), 'HEAD TO HEAD', 'Dhaka vs Mumbai', '', { ui: true, bottom: 36 })]);
{
  const plan = ['religion', 'literacy', 'density', 'lights'].filter(hasLens);
  add('p_strobe', vb(30), vb(32), { ui: false, lens: plan[0] }, { from: [-70, 250, 0.3], to: [-70, 250, 0.33], ease: 'linear' },
    [word('ps', vb(30), vb(32), `${Math.floor(nSrcRaw / 10) * 10}+ SOURCES`, 'EVERY NUMBER REAL', { pos: 'c' })],
    { changes: plan.map((k, i) => ({ at: vb(30 + i * 0.5), lens: k })) });
}

// ---- TEASE: back into the dark ----------------------------------------------------------------------
add('tease', T_TEASE, T_HIT, { ui: false, lens: null }, { from: [-260, 960, 1.4], to: [-250, 950, 1.9], ease: 'linear' },
  [line('tq', T_TEASE + 0.25, T_HIT - 0.05, ['WHAT WILL', 'YOU FIND?'], { fin: 0.7, stagger: 0.45, goldLine: 1, cutOut: true })],
  { fog: [[T_TEASE, 0.85], [T_HIT, 0.95]], dim: [[T_TEASE, 0.45]] });

// ---- END CARD -----------------------------------------------------------------------------------------
const early = dhOn.find((x) => x > 1.0 && x < 3.0) || 1.2;
add('end', T_HIT, T_END, { ui: false, lens: null }, { from: [-70, 300, 0.33], to: [-70, 240, 0.27], ease: 'out' }, [{
  id: 'end', type: 'end', t0: T_HIT, t1: T_END + 1, title: 'SUBCONTINENT CIV', tag: [], tw: [],
  cta: 'EXPLORE IT <span class="url">maps.mmahad.com</span>', tcta: T_HIT + (early - DH0), tc: T_HIT + 1.7,
  credits: [
    '<span class="lbl">Music</span>“Dhaka”, “Vadodora”, “Discovery Hit” — Kevin MacLeod (incompetech.com), licensed CC BY 4.0',
    '<span class="lbl">Data</span>Census of India, PBS, BBS, NSO Nepal, DCS Sri Lanka, NSB Bhutan, NBS Maldives, WorldPop, ESA, Copernicus, OpenStreetMap, Wikidata, OpenAlex, USGS, NOAA and more',
  ],
}], { flash: [[T_HIT, 0.8], [T_HIT + 0.6, 0]], fog: [[T_HIT, 0.6], [T_HIT + 1.2, 0]], black: [[T_END - 0.8, 0], [T_END, 1]] });

// ------------------------------------------------------------------------ audio plan (mix_audio.py "clips")
const clips = [
  { src: 'Dhaka.mp3', trackStart: 0, trackEnd: T_SIL, videoStart: 0, lufs: -21, fadeIn: 1.5, fadeOut: 0.06, rampDb: [[0, 0], [T_TENSION, 0], [T_Q, 3], [T_SIL, 3]] },
  { synth: 'riser', videoStart: T_TENSION, dur: T_SIL - T_TENSION, gainDb: -16 },
  ...cutTimes.map((t) => ({ synth: 'thump', videoStart: t, dur: 0.5, gainDb: -9 })),
  { synth: 'boom', videoStart: T_REV, dur: 4.0, gainDb: -5 },
  { src: 'Vadodora.mp3', trackStart: BF[K_DROP], trackEnd: BF[K_DROP + 32] + 0.15, videoStart: T_REV, lufs: -14, fadeIn: 0, fadeOut: 0.15 },
  { synth: 'drone', videoStart: T_TEASE, dur: T_HIT - T_TEASE + 0.4, gainDb: -20, fadeIn: 0.3, fadeOut: 0.4 },
  { src: 'Discovery Hit.mp3', trackStart: 0, trackEnd: T_END - (T_HIT - DH0), videoStart: T_HIT - DH0, lufs: -12, fadeIn: 0, fadeOut: 1.4 },
];

module.exports = {
  FPS, shots, T_CUT: T_REV, T_HIT, T_END, DH0, vadStart: T_REV - BF[K_DROP],
  audio: { clips, silence: [T_SIL, T_REV] },
  poster: T_HIT + 3.2,
  facts: { popB, wet: WET, cuts: cutTimes.length, T_REV: +T_REV.toFixed(2), T_TEASE: +T_TEASE.toFixed(2), T_END: +T_END.toFixed(2) },
};
