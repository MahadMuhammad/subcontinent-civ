// Shot list for the Subcontinent Civ trailer — retention re-cut (~70 s).
//
// Structure (e = "edit beat", see vb() below; one beat = 0.62 s at 96 BPM):
//   HOOK      0 – 2.5 s   question on fog/black over Vadodora's pickup
//   TEASER    e0 – e8     8 one-beat flashes of the payoff (peaks, monsoon, empires, cities, wonders, data)
//   TITLE     e8 – e12    SUBCONTINENT CIV slam
//   SET PIECES e12 – e60  monsoon · 4,000 years of history · Lahore · head-to-head · guided tour ·
//                         lens flips · worldview (all claims, equal time)
//   BREATH    e60 – e72   music jumps to Vadodora's breakdown: "Did you know?" + count-up
//   BUILD     e72 – e84   second count-up, then four quick cuts on the pre-drop fill
//   DROP      e84 – e100  seven capitals roll-call, lens strobe, pull-out
//   END       e100 + 6 s  Discovery Hit sting: title + call to action + credits
// Facts and captions are read from the built app data (trailer/build/app/data).
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, 'build', 'app', 'data');
const rd = (f, dflt) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch (e) { return dflt; } };

const meta = rd('meta.json', {});
const cities = (() => { const c = rd('cities.json', []); return Array.isArray(c) ? c : (c.cities || []); })();
const hexes = rd('hexes.json', { n: 0, cols: {} });
const cityinfo = rd('cityinfo.json', {});
const eras = rd('eras.json', {});
const districts = rd('districts.json', { n: 0 });
const sources = rd('sources.json', []);
const lensesArr = rd('lenses.json', []);
const factsArr = rd('facts.json', []);
const tour = rd('tour.json', { stops: [] });
const wondersRaw = rd('wonders.json', []);
const wonders = Array.isArray(wondersRaw) ? wondersRaw : (wondersRaw.wonders || []);
const music = JSON.parse(fs.readFileSync(path.join(__dirname, 'build', 'music.json'), 'utf8'));

// ------------------------------------------------------------------------ facts
const T = (meta.totals && meta.totals.ALL) || {};
const fmtInt = (n) => Math.round(n).toLocaleString('en-US');
const popB = T.pop ? (T.pop / 1e9).toFixed(2) : '1.94';
const nDist = districts.n || 0;
const nSrcRaw = sources.filter((s) => !/incompetech/i.test(JSON.stringify(s)) && !/^tc_ref|mirror/i.test(s.id || '')).length;
const nSrc = `${Math.floor(nSrcRaw / 10) * 10}+`;
const city = (name) => cities.find((c) => c.name === name) || { x: 0, y: 0, name };
const mPeople = (c) => (c && c.pop ? `${(c.pop / 1e6).toFixed(1)} M people` : '');
const lensKeys = new Set(lensesArr.map((l) => l.key));
const hasLens = (k) => lensKeys.has(k);
const lensName = (k) => ({ hazard: 'Disasters', gdp_pc: 'Wealth', lights: 'Night lights', political: 'Nations', density: 'Population' })[k] || (lensesArr.find((l) => l.key === k) || {}).name || k;
const fact = (re) => { for (const f of factsArr) { const m = (f.text || '').match(re); if (m) return m; } return null; };
const wetM = fact(/wettest hex on the map averages ([\d,]+) mm.*?, in ([^()]+) \(([^,]+)/);
const WET = { mm: wetM ? +wetM[1].replace(/,/g, '') : 7283, place: wetM ? `${wetM[2].trim()}, ${wetM[3].trim()}` : 'Meghalaya' };
const maurM = fact(/\((\d+) BCE\), the Maurya Empire covered (\d+)%/);
const MAUR = { year: maurM ? +maurM[1] : 250, pct: maurM ? +maurM[2] : 86 };
const wetHex = (() => { const c = hexes.cols || {}; const i = (c.id || []).indexOf((factsArr[0] && factsArr[0].ref && factsArr[0].ref.id) || '36_38'); return i >= 0 ? [c.x[i], c.y[i]] : [1100, 658]; })();
const nStops = (tour.stops || []).length || 17;
const wonder = (re) => wonders.find((w) => re.test(w.name || '')) || null;

// ------------------------------------------------------------------------ music edit -> video time
// Vadodora (96 BPM) is cut into three pieces on bar lines:
//   V1 track 0 .. beat 60        (pickup + 7.5 bars of groove)      -> video 0
//   V2 track beat 188 .. 200     (phrase fill + 2 bars of breakdown) -> the breath
//   V3 track beat 244 .. 272     (2-bar build, fill, the drop at beat 256, 4 bars) -> escalation
// then Discovery Hit's first hit lands on edit beat 100 (end card).
const FPS = 30;
const BF = music.vadodora_beats_full;
const SEG = [{ e0: 0, e1: 60, k0: 0 }, { e0: 60, e1: 72, k0: 188 }, { e0: 72, e1: 100, k0: 244 }];
const segStart = [];
{ let v = BF[0]; for (const s of SEG) { segStart.push(v); v += BF[s.k0 + (s.e1 - s.e0)] - BF[s.k0]; } segStart[0] = 0; }
function vb(e) { // video time of edit beat e (fractional allowed)
  for (let i = SEG.length - 1; i >= 0; i--) {
    const s = SEG[i];
    if (e >= s.e0 || i === 0) {
      const k = s.k0 + (e - s.e0), kf = Math.floor(k), fr = k - kf;
      const bt = BF[kf] + (BF[kf + 1] - BF[kf]) * fr;
      return (i === 0 ? 0 : segStart[i] - BF[s.k0]) + bt;
    }
  }
  return 0;
}
const T_HOOK = vb(0);
const T_HIT = vb(100);
const DH0 = music.discovery_hit_first;
const dhOn = (music.discovery_hit_onsets || []).map((o) => o[0]);
const T_END = T_HIT + 6.0;
const audio = {
  vad: SEG.map((s, i) => ({ trackStart: BF[s.k0], trackEnd: BF[s.k0 + (s.e1 - s.e0)], videoStart: i === 0 ? 0 : segStart[i] })),
  dh: { videoStart: T_HIT - DH0, end: T_END },
};
audio.vad[0].trackStart = 0; // V1 includes the 2.5 s pickup before the first beat

// ------------------------------------------------------------------------ helpers
const cap = (id, t0, t1, k, t, s, extra = {}) => ({ id, type: 'cap', t0, t1, k, t, s, cutOut: true, ...extra });
const word = (id, t0, t1, text, sub, extra = {}) => ({ id, type: 'word', t0, t1, text, sub, cutOut: true, ...extra });
const HOME = [-70, 230, 0.29];
const shots = [];
const beatShot = (name, e0, e1, setup, cam, items = [], extra = {}) => shots.push({ name, t0: vb(e0), t1: vb(e1), setup, cam, items, ...extra });

// ---- HOOK --------------------------------------------------------------------------------
{
  const hw = (t0, n, step) => Array.from({ length: n }, (_, i) => +(t0 + i * step).toFixed(3));
  shots.push({
    name: 'hook', t0: 0, t1: T_HOOK,
    setup: { ui: false, lens: null },
    cam: { from: [-70, 260, 0.26], to: [-70, 260, 0.285], ease: 'linear' },
    fog: [[0, 1], [T_HOOK, 0.88]],
    black: [[0, 1], [0.22, 0]],
    items: [{
      id: 'hook', type: 'hook', t0: 0, t1: T_HOOK, cutOut: true,
      lines: [
        { words: ['WHAT', 'IF', 'THE', 'SUBCONTINENT'], t: hw(0.04, 4, 0.16) },
        { words: ['WERE', 'A', 'GAME', 'OF'], t: hw(0.86, 4, 0.12) },
        { words: ['CIVILIZATION?'], t: [1.5], cls: 'big' },
      ],
    }],
  });
}

// ---- TEASER: eight one-beat flashes -----------------------------------------------------------
const lhr = city('Lahore'), mum = city('Mumbai'), del = city('Delhi'), dha = city('Dhaka');
const taj = wonder(/^Taj Mahal/) || { x: -191, y: 812 };
const flash1 = (e) => [[vb(e), 0.45], [vb(e) + 0.18, 0]];
beatShot('t_peaks', 0, 1, { ui: false, lens: null }, { from: [610, 940, 3.0], to: [690, 915, 4.2], ease: 'linear' },
  [word('w0', vb(0), vb(1), 'HIMALAYA')], { flash: flash1(0) });
beatShot('t_monsoon', 1, 2, { ui: false, monsoon: { m: 6, mode: 'onset' } }, { from: [-70, 200, 0.36], to: [-70, 260, 0.31], ease: 'linear' },
  [word('w1', vb(1), vb(2), 'MONSOON')], { changes: [{ at: vb(1.5), monsoon: { m: 7, mode: 'onset' } }] });
beatShot('t_empires', 2, 3, { ui: false, era: 1700 }, { from: [-70, 300, 0.33], to: [-70, 260, 0.36], ease: 'linear' },
  [word('w2', vb(2), vb(3), 'EMPIRES')], { changes: [{ at: vb(2.5), era: 1946 }] });
beatShot('t_lahore', 3, 4, { ui: false, lens: null }, { from: [lhr.x - 20, lhr.y - 8, 3.4], to: [lhr.x + 10, lhr.y - 4, 4.2], ease: 'linear' },
  [word('w3', vb(3), vb(4), 'CITIES')]);
beatShot('t_mumbai', 4, 5, { ui: true, lens: null, panel: { type: 'city', name: 'Mumbai' } }, { from: [mum.x, mum.y - 10, 3.2], to: [mum.x, mum.y, 3.7], ease: 'linear', panelPx: 225 },
  [word('w4', vb(4), vb(5), 'CITY VIEW')]);
beatShot('t_wonder', 5, 6, { ui: false, lens: null }, { from: [taj.x + 6, taj.y + 3, 11], to: [taj.x, taj.y, 14], ease: 'linear' },
  [word('w5', vb(5), vb(6), 'WONDERS')]);
beatShot('t_data', 6, 7, { ui: true, lens: null, panel: { type: 'explorer', x: 'literacy_rate', y: 'hh_electricity' } }, { from: [-70, 250, 0.29], to: [-70, 250, 0.3], ease: 'linear', panelPx: 330 },
  [word('w6', vb(6), vb(7), 'DATA')]);
beatShot('t_people', 7, 8, { ui: false, lens: 'density' }, { from: [-70, 250, 0.36], to: [-70, 250, 0.3], ease: 'linear' },
  [word('w7', vb(7), vb(8), `${popB} BILLION`, 'PEOPLE')]);

// ---- TITLE ------------------------------------------------------------------------------------
beatShot('title', 8, 12, { ui: false, lens: null }, { from: [-70, 300, 0.42], to: [-70, 250, 0.3], ease: 'out' }, [{
  id: 'title', type: 'end', t0: vb(8), t1: vb(12), cutOut: true, noBd: false,
  title: 'SUBCONTINENT CIV', tag: ['Seven nations.', 'Two billion people.', 'Every number real.'],
  tw: [vb(9), vb(10), vb(11)], tc: 1e9, credits: [],
}], { flash: [[vb(8), 0.8], [vb(8) + 0.5, 0]] });

// ---- SET PIECE: the monsoon arrives (onset months on beats) ------------------------------------
{
  const months = [[12, 5, 'May'], [14, 6, 'June'], [16, 7, 'July'], [18, 8, 'August']];
  beatShot('monsoon', 12, 20, { ui: false, monsoon: { m: 5, mode: 'onset' } }, { from: [-70, 120, 0.33], to: [-70, 330, 0.355], ease: 'linear' },
    [cap('mon', vb(12), vb(20), 'THE MONSOON ARRIVES', 'May', 'From Kerala to Punjab · WorldClim rainfall', { big: true, titles: months.map(([e, , n]) => [vb(e), n]) })],
    { changes: months.map(([e, m]) => ({ at: vb(e), monsoon: { m, mode: 'onset' } })) });
}

// ---- SET PIECE: 4,000 years of history, one snapshot per beat -------------------------------------
{
  const eraYears = [-2200, -250, 400, 1300, 1650, 1900, 1950, 1972].filter((y) => (eras.years || []).includes(y));
  const bigPolity = (y) => {
    const lab = ((eras.labels || {})[String(y)] || []).slice().sort((a, b) => b.n - a.n)[0];
    const p = lab && (eras.polities || [])[lab.id];
    return p ? p.name : '';
  };
  const yr = (y) => (y < 0 ? `${-y} BCE` : `${y}`);
  const names = { 1950: 'Independence & Partition', 1972: 'Seven nations' };
  if (eraYears.length >= 4) {
    beatShot('eras', 20, 28, { ui: false, era: eraYears[0] }, { from: [-60, 300, 0.31], to: [-60, 300, 0.34], ease: 'linear' },
      [cap('eras', vb(20), vb(28), 'HISTORY · 4,000 YEARS', yr(eraYears[0]), '', { big: true,
        titles: eraYears.map((y, i) => [vb(20 + i), yr(y)]),
        subs: eraYears.map((y, i) => [vb(20 + i), `<b>${names[y] || bigPolity(y)}</b>`]) })],
      { changes: eraYears.map((y, i) => ({ at: vb(20 + i), era: y })) });
  }
}

// ---- SET PIECE: Lahore — City View, Chronicle, Great People --------------------------------------
{
  const info = cityinfo[String(lhr.id)] || {};
  const age = info.age ? `≈ ${(Math.round(info.age / 100) * 100).toLocaleString('en-US')} years old` : '';
  const nick = (info.nicknames || [])[0];
  shots.push({
    name: 'city_lahore', t0: vb(28), t1: vb(36),
    setup: { ui: true, lens: null, panel: { type: 'city', name: 'Lahore' } },
    cam: { from: [lhr.x, lhr.y - 6, 2.6], to: [lhr.x, lhr.y + 4, 3.2], ease: 'out', panelPx: 225 },
    panelScroll: [[vb(28), 0], [vb(30), 'chronicle'], [vb(31.5), 'chronicle'], [vb(32.5), 'great'], [vb(36), 'great']],
    items: [
      cap('lhr1', vb(28), vb(31.5), 'CITY VIEW', 'Lahore', [nick && `“${nick}”`, age].filter(Boolean).join(' · '), { ui: true }),
      cap('lhr2', vb(31.5), vb(36), 'GREAT PEOPLE', 'Born in Lahore', 'Every city remembers its own', { ui: true }),
    ],
  });
}

// ---- SET PIECE: head to head (Compare) ----------------------------------------------------------
beatShot('compare', 36, 40, { ui: true, lens: null, panel: { type: 'compare', a: 'Dhaka', b: 'Mumbai' } }, { from: [-70, 240, 0.29], to: [-70, 240, 0.3], ease: 'linear' },
  [cap('cmp', vb(36), vb(40), 'HEAD TO HEAD', 'Any two cities', '', { ui: true, bottom: 36 })]);

// ---- SET PIECE: guided tour ------------------------------------------------------------------------
{
  const st = (tour.stops || [])[1] || { x: 672, y: 855, zoom: 1.2 };
  beatShot('tour', 40, 44, { ui: true, lens: null, panel: { type: 'tour', i: 1 } }, { from: [st.x, st.y + 30, st.zoom * 1.05], to: [st.x, st.y + 10, st.zoom * 1.18], ease: 'out' },
    [cap('tour', vb(40), vb(44), 'GUIDED TOUR', `${nStops} stops`, 'Press T and let the map talk', { ui: true })]);
}

// ---- SET PIECE: lens flips, one per beat --------------------------------------------------------------
{
  const plan = ['political', 'religion', 'literacy', 'density', 'gdp_pc', 'lights', 'rainfall', 'hazard'].filter(hasLens);
  beatShot('lenses', 44, 52, { ui: false, lens: plan[0] }, { from: [-80, 230, 0.29], to: [-60, 260, 0.335], ease: 'linear' },
    plan.map((k, i) => cap('lens_' + k, vb(44 + i), vb(45 + i), `LENS ${i + 1} / ${plan.length}`, lensName(k), '', { quick: true })),
    { changes: plan.map((k, i) => ({ at: vb(44 + i), lens: k, layers: { cyclones: k === 'hazard' } })) });
}

// ---- SET PIECE: worldview — every claim, equal time --------------------------------------------------
beatShot('worldview', 52, 60, { ui: false, lens: 'political', worldview: 'defacto' }, { from: [-430, 1520, 1.2], to: [-420, 1545, 1.38], ease: 'linear' },
  [cap('wv', vb(52), vb(60), 'WORLDVIEW', 'Disputed borders', '', {
    subs: [[vb(52), 'De facto lines of control'], [vb(54), 'As claimed by <b>India</b>'], [vb(56), 'As claimed by <b>Pakistan</b>'], [vb(58), 'As claimed by <b>China</b>']] })],
  { changes: [{ at: vb(54), worldview: 'ind' }, { at: vb(56), worldview: 'pak' }, { at: vb(58), worldview: 'chn' }], end: { worldview: 'defacto' } });

// ---- BREATH: did you know? ---------------------------------------------------------------------------
beatShot('dyk', 60, 72, { ui: false, lens: 'rainfall' }, { from: [wetHex[0] - 120, wetHex[1] - 60, 0.9], to: [wetHex[0], wetHex[1], 3.0], ease: 'inOut' }, [
  word('dyk_k', vb(60), vb(64), 'DID YOU KNOW?', '', { pos: 'c' }),
  { id: 'wet', type: 'count', t0: vb(64), t1: vb(72), cutOut: true, kick: 'THE WETTEST HEX', from: 0, to: WET.mm, suffix: ' mm', tc: 2.2,
    label: 'of rain a year', src: `${WET.place} · WorldClim 1970–2000` },
]);

// ---- BUILD: the Maurya count-up, then four quick cuts on the fill ------------------------------------
beatShot('maurya', 72, 80, { ui: false, era: -MAUR.year }, { from: [-60, 280, 0.27], to: [-60, 280, 0.31], ease: 'linear' }, [
  { id: 'maur', type: 'count', t0: vb(72), t1: vb(80), cutOut: true, kick: `${MAUR.year} BCE · MAURYA EMPIRE`, from: 0, to: MAUR.pct, suffix: '%', tc: 2.4,
    label: 'of today’s seven nations', src: 'History snapshots · 33 eras, 174 states' },
]);
{
  const bad = wonder(/^Badshahi/) || { x: -539, y: 1313 };
  beatShot('f_yields', 80, 81, { ui: false, lens: null, yields: true }, { from: [del.x - 30, del.y + 10, 8.0], to: [del.x + 10, del.y, 9.5], ease: 'linear' }, [word('fy', vb(80), vb(81), 'YIELDS')]);
  const ev = wonder(/^Mount Everest/) || { x: 672, y: 915 };
  beatShot('f_everest', 81, 82, { ui: false, lens: null }, { from: [ev.x - 10, ev.y - 30, 4.8], to: [ev.x, ev.y - 20, 6.5], ease: 'linear' }, [word('fw', vb(81), vb(82), '8,849 M', 'EVEREST')]);
  beatShot('f_delta', 82, 83, { ui: false, lens: null }, { from: [900, 250, 2.8], to: [940, 240, 3.6], ease: 'linear' }, [word('fd', vb(82), vb(83), 'MANGROVES')]);
  beatShot('f_atolls', 83, 84, { ui: false, lens: null }, { from: [-731, -1640, 1.3], to: [-731, -1700, 1.7], ease: 'linear' }, [word('fa', vb(83), vb(84), 'ATOLLS')]);
}

// ---- DROP: seven nations roll-call --------------------------------------------------------------------
{
  const roll = [['Islamabad', 'PAKISTAN'], ['Delhi', 'INDIA'], ['Dhaka', 'BANGLADESH'], ['Kathmandu', 'NEPAL'], ['Thimphu', 'BHUTAN'], ['Colombo', 'SRI LANKA'], ['Malé', 'MALDIVES']];
  roll.forEach(([n, ctry], i) => {
    const c = city(n);
    beatShot('drop_' + i, 84 + i, 85 + i, { ui: false, lens: null }, { from: [c.x - 15, c.y - 10, 2.5], to: [c.x + 5, c.y, 3.4], ease: 'linear' },
      [word('dr' + i, vb(84 + i), vb(85 + i), n.toUpperCase(), ctry)], i === 0 ? { flash: [[vb(84), 0.7], [vb(84) + 0.3, 0]] } : {});
  });
  beatShot('drop_all', 91, 92, { ui: false, lens: 'political' }, { from: [-70, 250, 0.36], to: [-70, 250, 0.29], ease: 'linear' },
    [word('dr7', vb(91), vb(92), 'SEVEN NATIONS', '')]);
}
// lens strobe on half beats
{
  const plan = ['religion', 'literacy', 'density', 'gdp_pc', 'lights', 'rainfall', 'elevation', 'hazard'].filter(hasLens);
  beatShot('strobe', 92, 96, { ui: false, lens: plan[0] }, { from: [-70, 250, 0.29], to: [-70, 250, 0.32], ease: 'linear' },
    [word('src', vb(92), vb(96), `${nSrc} SOURCES`, 'EVERY NUMBER REAL', { pos: 'c' })],
    { changes: plan.map((k, i) => ({ at: vb(92 + i * 0.5), lens: k, layers: { cyclones: false } })) });
}
// pull-out to the whole map
beatShot('pullout', 96, 100, { ui: false, lens: null }, { from: [-260, 960, 2.2], to: [-70, 240, 0.27], ease: 'inOut' },
  [word('one', vb(98), vb(100), 'ONE MAP', '', { pos: 'c' })]);

// ---- END CARD (Discovery Hit), <= 6 s -------------------------------------------------------------------
const early = dhOn.find((x) => x > 1.0 && x < 3.0) || 1.2;
shots.push({
  name: 'end', t0: T_HIT, t1: T_END,
  setup: { ui: false, lens: null },
  cam: { from: [-70, 300, 0.33], to: [-70, 240, 0.27], ease: 'out' },
  flash: [[T_HIT, 0.85], [T_HIT + 0.6, 0]],
  black: [[T_END - 0.8, 0], [T_END, 1]],
  items: [{
    id: 'end', type: 'end', t0: T_HIT, t1: T_END + 1,
    title: 'SUBCONTINENT CIV', tag: [], tw: [],
    cta: 'EXPLORE IT <span class="url">maps.mmahad.com</span>', tcta: T_HIT + (early - DH0),
    tc: T_HIT + 1.7,
    credits: [
      '<span class="lbl">Music</span>“Vadodora”, “Discovery Hit” — Kevin MacLeod (incompetech.com), licensed CC BY 4.0',
      '<span class="lbl">Data</span>Census of India, PBS, BBS, NSO Nepal, DCS Sri Lanka, NSB Bhutan, NBS Maldives, WorldPop, ESA, Copernicus, OpenStreetMap, Wikidata, OpenAlex, USGS, NOAA and more',
    ],
  }],
});

module.exports = {
  FPS, shots, T_CUT: T_HOOK, T_HIT, T_END, DH0, vadStart: 0, audio,
  poster: T_HIT + 3.2,
  facts: { popB, nSrc, nDist, cities: cities.length, wonders: wonders.length, wet: WET, maurya: MAUR, stops: nStops, T_HIT: +T_HIT.toFixed(2), T_END: +T_END.toFixed(2) },
};
