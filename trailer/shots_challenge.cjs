// Shot list for the CHALLENGE cut of the Subcontinent Civ trailer (TRAILER_CUT=challenge): a quiz the viewer
// plays along with. No technical words on screen: every card is a question, a surprising fact or a tease.
//
// Music: Kevin MacLeod's "Jalandhar" (81 BPM) cut on its beat grid, then "Discovery Hit" on the end card.
// Edit beats e (one beat = 0.74 s) map to Jalandhar beats k:  e0–e55 -> k8–k63 (intro + groove),
// e55 -> k102 (the breakdown: the rewind builds over it) so that e65 lands on the re-entry at k112.
//
//   e0  – e8    HOOK       "You think you know this land?"  "4 questions. Keep score."
//   e8  – e22   Q1         biggest city   -> candidates Mumbai / Delhi / Karachi  -> DHAKA
//   e22 – e36   Q2         oldest city    -> Varanasi / Delhi / Madurai          -> MULTAN
//   e36 – e50   Q3         most rain      -> the monsoon sweeps in               -> MEGHALAYA
//   e50 – e71   Q4         biggest empire before the British -> REWIND: a giant year counter ticks back
//                          from 2024 (cuts accelerating, a tick on each year) and lands on 250 BCE on the
//                          re-entry: THE MAURYAS
//   e71 – e85   FACTS      rapid-fire montage, one fact per cut, the map flying to each place
//   e85 – e88   SCORE      "How many did you get?"
//   e88 – e91   TEASE      "What will you find?" in the dark
//   e91 + 5.5 s END        Discovery Hit: title, "Find your city. Explore 4,000 years.", maps.mmahad.com, music credit
//
// Every number is read from the built app data (trailer/build/app/data) and checked below; if the data stops
// supporting an answer the capture fails instead of rendering a wrong claim.
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, 'build', 'app', 'data');
const rd = (f, dflt) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch (e) { return dflt; } };
const meta = rd('meta.json', {});
const cities = (() => { const c = rd('cities.json', []); return Array.isArray(c) ? c : (c.cities || []); })();
const hexes = rd('hexes.json', { n: 0, cols: {} });
const eras = rd('eras.json', {});
const factsArr = rd('facts.json', []);
const wondersRaw = rd('wonders.json', []);
const wonders = Array.isArray(wondersRaw) ? wondersRaw : (wondersRaw.wonders || []);
const music = JSON.parse(fs.readFileSync(path.join(__dirname, 'build', 'music.json'), 'utf8'));

// ------------------------------------------------------------------------ facts (checked)
const check = (ok, msg) => { if (!ok) throw new Error('challenge cut: the data no longer supports: ' + msg); };
const fact = (re) => { for (const f of factsArr) { const m = (f.text || '').match(re); if (m) return m; } return null; };
const city = (name) => { const c = cities.find((x) => x.name === name); check(c, `city ${name}`); return c; };
const fmt1 = (n) => (n / 1e6).toFixed(1);

// Q1 biggest city (GHSL urban area, cities.json pop; facts.json "The largest urban area is Dhaka ...")
const byPop = cities.slice().sort((a, b) => (b.pop || 0) - (a.pop || 0));
const DHA = city('Dhaka'), DEL = city('Delhi'), MUM = city('Mumbai'), KHI = city('Karachi');
check(byPop[0].name === 'Dhaka' && byPop[1].name === 'Delhi' && byPop[2].name === 'Mumbai', 'Dhaka > Delhi > Mumbai by population');
check(KHI.pop < DHA.pop, 'Karachi smaller than Dhaka');

// Q2 oldest city (cities.json founded_year; facts.json "Multan reaches back furthest: c. 3000 BCE")
const aged = cities.filter((c) => typeof c.founded_year === 'number').sort((a, b) => a.founded_year - b.founded_year);
const MUL = city('Multan'), VNS = city('Varanasi'), MDU = city('Madurai');
check(aged[0].name === 'Multan' && MUL.founded_year <= -3000, 'Multan is the oldest dated city (c. 3000 BCE)');
check(VNS.founded_year > MUL.founded_year && DEL.founded_year > MUL.founded_year && MDU.founded_year > MUL.founded_year, 'candidates younger than Multan');
const mulAge = Math.floor((2025 - MUL.founded_year) / 1000) * 1000; // 5,000 years

// Q3 most rain (facts.json: the wettest hex averages 7,283 mm a year near Mawsynram and Cherrapunji)
const wetM = fact(/wettest hex on the map averages ([\d,]+) mm.*?\(([^,]+),.*?near (Mawsynram and Cherrapunji)/);
check(wetM && /Meghalaya/.test(wetM[2]), 'wettest place in Meghalaya near Mawsynram and Cherrapunji');
const WET_MM = +wetM[1].replace(/,/g, '');
check(WET_MM > 7000, 'wettest place gets over 7 metres of rain');
const wetHex = (() => { const c = hexes.cols || {}; const i = (c.id || []).indexOf((factsArr[0] && factsArr[0].ref && factsArr[0].ref.id) || '36_38'); return i >= 0 ? [c.x[i], c.y[i]] : [1100, 658]; })();

// Q4 biggest empire before the British (facts.json: Maurya 86% in 250 BCE, Mughal 77% in 1700)
const maurM = fact(/\((\d+) BCE\), the Maurya Empire covered (\d+)%/);
const mughM = fact(/\((\d+)\), the Mughal Empire covered (\d+)%/);
const rajM = fact(/British Raj covers the largest share of the map: (\d+)%/);
check(maurM && mughM && rajM, 'Maurya / Mughal / British Raj extents');
const MAUR = { year: +maurM[1], pct: +maurM[2] }, MUGH = { year: +mughM[1], pct: +mughM[2] };
check(MAUR.pct > MUGH.pct && +rajM[1] > MAUR.pct, 'Maurya > Mughal, and only the British Raj was bigger');
for (const m of factsArr.map((f) => (f.text || '').match(/the (.+?) covered (\d+)% of the land hexes/)).filter(Boolean))
  check(m[1] === 'Maurya Empire' || +m[2] < MAUR.pct, `no other pre-British empire above ${MAUR.pct}% (${m[1]})`);

// facts montage
const popAll = (meta.totals && meta.totals.ALL && meta.totals.ALL.pop) || 0;
check(popAll > 1.85e9 && popAll / 8.2e9 > 0.22 && popAll / 8.2e9 < 0.25, 'about 1.94 billion people = nearly 1 in 4 of ~8.2 billion');
const popB = (popAll / 1e9).toFixed(2);
check(fact(/zero as a number developed in India/), 'zero as a number developed in India');
check(fact(/raw material for Damascus blades/), 'wootz steel -> Damascus blades');
const coldM = fact(/coldest winters are in Leh \(Ladakh, India\), where the coldest month's average nightly minimum is (-?[\d.]+) °C/);
const hotM = fact(/hottest summers are in Kachhi \(Balochistan, Pakistan\): the warmest month's average daily maximum reaches ([\d.]+) °C/);
check(coldM && hotM, 'Leh coldest / Kachhi hottest');
const COLD = Math.round(+coldM[1]), HOT = Math.round(+hotM[1]);
check(fact(/Bose, then at Dhaka University.*bosons are named after him/), 'bosons named after Bose (Dhaka, 1924)');
const gkM = fact(/no recorded ascent is (Gangkhar Puensum) \(([\d,]+) m\) on the Bhutan/);
check(gkM, 'Gangkhar Puensum: highest peak with no recorded ascent');
const GK = (() => { const w = wonders.find((x) => /^Gangkhar Puensum/.test(x.name || '')); return w || { x: 1014.24, y: 939.47 }; })();
const LEH = city('Leh'), MDU2 = MDU;
const eraYears = eras.years || [];
check([2024, 1950, 1946, 1700, 1300, -250].every((y) => eraYears.includes(y)), 'history snapshots 2024 ... 250 BCE');

// ------------------------------------------------------------------------ music: edit beats -> video time
const FPS = 30;
const JB = music.jalandhar_beats_full;
check(JB && JB.length > 140, 'Jalandhar beat grid (run analyze_music.py --extra)');
const K_A = 8, E_B = 55, K_B = 102;                     // e0 = k8; e55 = k102 (k112 = the re-entry = e65)
const jb = (k) => { const i = Math.floor(k), f = k - i; return JB[i] + (f ? (JB[i + 1] - JB[i]) * f : 0); };
const vA = jb(K_A + E_B) - jb(K_A);                    // video time of e55
const vb = (e) => (e <= E_B ? jb(K_A + e) - jb(K_A) : vA + jb(K_B + (e - E_B)) - jb(K_B));
const E_END = 91;
const T_HIT = vb(E_END);
const T_END = T_HIT + 5.5;
const DH0 = music.discovery_hit_first;
const dhOn = (music.discovery_hit_onsets || []).map((o) => o[0]);

// ------------------------------------------------------------------------ helpers
const shots = [];
const add = (name, e0, e1, setup, cam, items = [], extra = {}) => shots.push({ name, t0: vb(e0), t1: vb(e1), setup, cam, items, ...extra });
const HOME = [-70, 250, 0.29];
// camera so that map point (x, y) appears dx px right and dy px above the screen centre at zoom z (map y points north)
const aim = (x, y, z, dx = 0, dy = 0) => [x - dx / z, y - dy / z, z];
const yr = (y) => (y < 0 ? `${-y} BCE` : `${y}`);
const sfx = [];                                        // synthesised sound effects (mix_audio.py clips)
const tick = (e, g = -12) => sfx.push({ synth: 'tick', videoStart: vb(e), dur: 0.16, gainDb: g });
const thump = (e, g = -10) => sfx.push({ synth: 'thump', videoStart: vb(e), dur: 0.5, gainDb: g });
const boom = (e, g = -8, d = 2.5) => sfx.push({ synth: 'boom', videoStart: vb(e), dur: d, gainDb: g });
const riser = (e0, e1, g = -17) => sfx.push({ synth: 'riser', videoStart: vb(e0), dur: vb(e1) - vb(e0), gainDb: g });
const whoosh = (e, g = -20, d = 0.45) => sfx.push({ synth: 'whoosh', videoStart: Math.max(0, vb(e) - d * 0.8), dur: d, gainDb: g });
const duck = [];                                       // music ducking under the countdowns [[t, dB], ...]
// 3D: gold hex shards exploding from screen point (x, y) on a hit
const burst = (id, e, x, y, extra = {}) => ({ id, type: 'burst', t0: vb(e), t1: vb(e) + 1.4, x, y, n: 36, power: 640, seed: id.length * 977 + 13, ...extra });
const HEX = { xfade: 0.6, xfadeMode: 'hex' };           // hex tiles of the previous shot flip away (rotateY, centre outward)
const TARGET = [960 + 300, 540 - 120];                  // where aim(..., 300, 120) puts the answer's place on screen

// one question: card (5 beats) -> 3 candidates on a 3-2-1 countdown -> reveal on the next beat
function question(n, e0, lines, opts) {
  const eC = e0 + 5, eA = e0 + 8;
  const kick = n === 4 ? 'LAST QUESTION' : `QUESTION ${n} OF 4`;
  const quiz = { id: 'q' + n, type: 'quiz', t0: vb(e0), t1: vb(opts.eHeaderEnd || eA), ts: vb(eC), kick, lines, goldLine: lines.length - 1, cutOut: true, size: opts.size };
  add(`q${n}_card`, e0, eC, { ui: false, lens: null }, opts.cardCam, [quiz], { fog: [[vb(e0), 0.55]], dim: [[vb(e0), 0.3]], ...HEX });
  thump(e0, -9);
  if (opts.countdown !== false) {
    const timer = { id: 'tm' + n, type: 'timer', t0: vb(eC), t1: vb(eA), cutOut: true, steps: [[vb(eC), '3'], [vb(eC + 1), '2'], [vb(eC + 2), '1']] };
    opts.cands.forEach((c, i) => {
      const items = [{ id: `c${n}_${i}`, type: 'cand', t0: vb(eC + i), t1: vb(eC + i + 1), text: c.text, sub: c.sub, size: c.size }];
      if (i === 0) items.push(timer);
      if (!opts.cdShared) add(`q${n}_cand${i}`, eC + i, eC + i + 1, c.setup || { ui: false, lens: null }, c.cam, items, c.extra || {});
      else (opts.cdShared.items = opts.cdShared.items || []).push(...items);
      tick(eC + i, -11);
    });
    if (opts.cdShared) add(`q${n}_countdown`, eC, eA, opts.cdShared.setup, opts.cdShared.cam, opts.cdShared.items, opts.cdShared.extra || {});
    riser(eC + 2, eA, -18);
    duck.push([vb(eC) - 0.04, 0], [vb(eC) + 0.12, -7], [vb(eA) - 0.03, -7], [vb(eA), 0]);
  }
}

// ---- HOOK -----------------------------------------------------------------------------------------------
{
  const hw = (e, n, step) => Array.from({ length: n }, (_, i) => +(vb(e) + i * step).toFixed(3));
  add('hook', 0, 8, { ui: false, lens: null }, { from: [-70, 300, 0.25], to: [-70, 250, 0.31], ease: 'linear' }, [
    { id: 'h1', type: 'hook', t0: 0, t1: vb(4), cutOut: true, lines: [
      { words: ['YOU', 'THINK', 'YOU', 'KNOW'], t: hw(0.15, 4, 0.2) },
      { words: ['THIS', 'LAND?'], t: hw(1.6, 2, 0.25), cls: 'big' },
    ] },
    { id: 'h2', type: 'hook', t0: vb(4), t1: vb(8), cutOut: true, lines: [
      { words: ['4', 'QUESTIONS.'], t: hw(4, 2, 0.3), cls: 'big' },
      { words: ['KEEP', 'SCORE.'], t: hw(6, 2, 0.3) },
    ] },
  ], { black: [[0, 1], [0.3, 0]], fog: [[0, 1], [0.8, 0.6], [vb(4), 0.5], [vb(8), 0.45]], flash: [[vb(4), 0.5], [vb(4) + 0.3, 0]],
    tilt: [[0, 58], [vb(4) - 0.3, 40], [vb(4), 0]], tiltZ: [[0, -9], [vb(4) - 0.3, -4], [vb(4), 0]] });  // a tabletop that slams flat on the beat
  thump(4, -8);
}

// ---- Q1: the biggest city --------------------------------------------------------------------------------
{
  const cc = (c, txt) => ({ text: txt, cam: { from: aim(c.x - 20, c.y - 8, 3.0), to: aim(c.x + 8, c.y - 3, 3.8), ease: 'linear' } });
  question(1, 8, ['WHICH CITY', 'IS THE BIGGEST?'], {
    cardCam: { from: [-300, 500, 0.55], to: [-260, 520, 0.6], ease: 'linear' },
    cands: [cc(MUM, 'MUMBAI?'), cc(DEL, 'DELHI?'), cc(KHI, 'KARACHI?')],
  });
  add('q1_answer', 16, 22, { ui: false, lens: null }, { from: aim(DHA.x - 260, DHA.y + 200, 0.75, 300, 120), to: aim(DHA.x, DHA.y, 3.1, 300, 120), ease: 'out' }, [
    { id: 'a1', type: 'ans', t0: vb(16), t1: vb(22), cutOut: true, title: 'DHAKA', t1a: vb(16) + 0.5,
      count: { from: 0, to: Math.round(DHA.pop), dec: 0, suffix: 'PEOPLE', tc: 1.3, odo: true },
      l2: 'Bigger than Delhi. Bigger than Mumbai.', t2: vb(19) },
    burst('b1', 16, ...TARGET),
  ], { flash: [[vb(16), 0.75], [vb(16) + 0.35, 0]] });
  boom(16, -9);
}

// ---- Q2: the oldest city ---------------------------------------------------------------------------------
{
  const cc = (c, txt) => ({ text: txt, cam: { from: aim(c.x - 20, c.y - 8, 3.0), to: aim(c.x + 8, c.y - 3, 3.8), ease: 'linear' } });
  question(2, 22, ['WHICH CITY', 'IS THE OLDEST?'], {
    cardCam: { from: [400, 700, 0.6], to: [440, 690, 0.66], ease: 'linear' },
    cands: [cc(VNS, 'VARANASI?'), cc(DEL, 'DELHI?'), cc(MDU, 'MADURAI?')],
  });
  add('q2_answer', 30, 36, { ui: false, lens: null }, { from: aim(MUL.x + 300, MUL.y - 160, 0.8, 300, 120), to: aim(MUL.x, MUL.y, 3.3, 300, 120), ease: 'out' }, [
    { id: 'a2', type: 'ans', t0: vb(30), t1: vb(36), cutOut: true, title: 'MULTAN', t1a: vb(30) + 0.5,
      count: { from: 0, to: mulAge, dec: 0, suffix: 'YEARS OLD', tc: 1.2, odo: true },
      l2: `Settled c. ${-MUL.founded_year} BCE. Older than Varanasi.`, t2: vb(33) },
    burst('b2', 30, ...TARGET),
  ], { flash: [[vb(30), 0.75], [vb(30) + 0.35, 0]] });
  boom(30, -9);
}

// ---- Q3: where it rains the most (the monsoon sweeps in during the countdown) ------------------------------
{
  const months = [[41, 5, 'MAY'], [42, 6, 'JUNE'], [43, 7, 'JULY']];
  question(3, 36, ['WHERE DOES IT', 'RAIN THE MOST?'], {
    cardCam: { from: [-560, -500, 0.75], to: [-540, -440, 0.8], ease: 'linear' },
    cands: [{ text: 'MUMBAI?', sub: 'THE MONSOON · MAY' }, { text: 'KERALA?', sub: 'THE MONSOON · JUNE' }, { text: 'ASSAM?', sub: 'THE MONSOON · JULY' }],
    cdShared: { setup: { ui: false, monsoon: { m: 5, mode: 'onset' } }, cam: { from: [-70, 120, 0.31], to: [-70, 260, 0.33], ease: 'linear' },
      extra: { changes: months.slice(1).map(([e, m]) => ({ at: vb(e), monsoon: { m, mode: 'onset' } })),
        tilt: [[vb(41), 30], [vb(41) + 0.35, 42], [vb(43.55), 46], [vb(44), 0]], tiltZ: [[vb(41), -7], [vb(43.55), 5], [vb(44), 0]] } },
  });
  add('q3_answer', 44, 50, { ui: false, lens: 'rainfall' }, { from: aim(wetHex[0] - 150, wetHex[1] - 90, 0.8, 300, 120), to: aim(wetHex[0], wetHex[1], 3.0, 300, 120), ease: 'out' }, [
    { id: 'a3', type: 'ans', t0: vb(44), t1: vb(50), cutOut: true, title: 'MEGHALAYA', t1a: vb(44) + 0.5,
      count: { from: 0, to: WET_MM, dec: 0, big: ' MM', suffix: 'OF RAIN A YEAR', tc: 1.3, odo: true },
      l2: 'Over 7 metres, near Cherrapunji & Mawsynram.', t2: vb(47) },
    burst('b3', 44, ...TARGET),
  ], { flash: [[vb(44), 0.75], [vb(44) + 0.35, 0]] });
  boom(44, -9);
}

// ---- Q4: the biggest empire before the British -> REWIND ---------------------------------------------------
const rewind = { cuts: [], years: [] };
{
  question(4, 50, ['BEFORE THE BRITISH,', 'WHICH EMPIRE', 'RULED THE MOST?'], {
    cardCam: { from: [-60, 300, 0.42], to: [-60, 280, 0.46], ease: 'linear' }, countdown: false, eHeaderEnd: 65, size: 100,
  });
  // 3 one-beat cuts, 8 half-beat cuts, 12 quarter-beat cuts: 2024 -> 100 BCE, landing on 250 BCE at e65 (re-entry)
  const years = [2024, 1950, 1946, 1900, 1850, 1800, 1760, 1700, 1650, 1600, 1550, 1500, 1400, 1300, 1200, 1100, 1000, 900, 800, 640, 400, 150, -100];
  check(years.every((y) => eraYears.includes(y)), 'rewind years in the history snapshots');
  const steps = [];
  let e = E_B;
  for (let i = 0; i < years.length; i++) { steps.push(e); e += i < 3 ? 1 : i < 11 ? 0.5 : 0.25; }
  check(Math.abs(e - 65) < 1e-9, 'rewind lands on e65');
  const P = eras.polities || [];
  const ruler = (y) => {
    if (y >= 1972) return 'Seven nations';
    if (y === 1950) return 'Independence & Partition';
    const lab = ((eras.labels || {})[String(y)] || []).slice().sort((a, b) => b.n - a.n)[0];
    return lab && P[lab.id] ? P[lab.id].name.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim() : '';
  };
  const centers = [[-60, 300, 0.42], [-270, 960, 0.85], [420, 640, 0.9], [-640, 1180, 0.95], [-120, 120, 0.8], [880, 380, 0.95], [-980, 820, 0.9], [60, -560, 0.85], [-420, 1180, 1.0], [-60, 300, 0.38]];
  steps.forEach((s, i) => {
    const s1 = i + 1 < steps.length ? steps[i + 1] : 65;
    const [cx, cy, cz] = i < 3 ? centers[0] : centers[1 + (i % (centers.length - 1))];
    const z = i < 3 ? cz + i * 0.03 : cz;
    add('rw_' + i, s, s1, { ui: false, era: years[i] }, { from: [cx, cy, z * 1.06], to: [cx + 15, cy - 8, z], ease: 'linear' }, [],
      { tilt: [[vb(E_B), 0], [vb(E_B) + 0.45, 34], [vb(64.6), 40], [vb(65), 0]], tiltZ: [[vb(E_B), 0], [vb(60), -6], [vb(64.6), 4], [vb(65), 0]] });
    tick(s, -12 + Math.min(7, i * 0.35));
    if (i >= 11) whoosh(s, -26 + Math.min(6, (i - 11) * 0.6), 0.18);
  });
  shots[shots.length - years.length].items = [{ id: 'rw', type: 'rewind', t0: vb(E_B), t1: vb(65), cutOut: true, kick: 'REWIND',
    steps: steps.map((s, i) => [vb(s), yr(years[i]), ruler(years[i])]) }];
  riser(E_B, 65, -10);
  rewind.cuts = steps.length; rewind.years = years;
  add('q4_answer', 65, 71, { ui: false, era: -MAUR.year }, { from: [-60, 300, 0.36], to: [-60, 280, 0.31], ease: 'out' }, [
    { id: 'a4', type: 'ans', pos: 'c', t0: vb(65), t1: vb(71), cutOut: true, title: 'THE MAURYAS', size: 150, t1a: vb(65) + 0.5,
      count: { from: 0, to: MAUR.pct, dec: 0, big: '%', suffix: 'OF THIS LAND', tc: 1.3, odo: true },
      l2: `${MAUR.year} BCE. Even the Mughals peaked at ${MUGH.pct}%.`, t2: vb(68) },
    burst('b4', 65, 960, 470, { n: 44, power: 820 }),
  ], { flash: [[vb(65), 1], [vb(65) + 0.5, 0]] });
  boom(65, -5, 3.5);
}

// ---- FACTS: rapid-fire montage on the full groove -----------------------------------------------------------
{
  const F = (name, e0, e1, setup, cam, text, sub, extra = {}, size, more = {}) => {
    const { items: more_items = [], ...rest } = extra;
    add(name, e0, e1, setup, cam, [{ id: name, type: 'fact', t0: vb(e0), t1: vb(e1), text, sub, size, ...more }, ...more_items], rest);
    whoosh(e0, -21, 0.35);
  };
  F('f_people', 71, 75, { ui: false, lens: 'density' }, { from: aim(DEL.x, DEL.y, 1.6), to: [-70, 300, 0.33], ease: 'inOut' },
    `${popB} BILLION`, 'NEARLY 1 IN 4 PEOPLE ON EARTH', { flash: [[vb(71), 0.5], [vb(71) + 0.3, 0]], items: [burst('b5', 71, 960, 860, { n: 30, power: 700 })],
      tilt: [[vb(71), 52], [vb(72.6), 30], [vb(73), 0]], tiltZ: [[vb(71), -12], [vb(73), 0]] }, 116, { count: { from: 0, to: Math.round(popAll), dec: 0, tc: 1.6 } });
  F('f_zero', 75, 77, { ui: false, lens: 'lights' }, { from: [-70, 300, 0.4], to: [-70, 280, 0.34], ease: 'linear' },
    'ZERO', 'AS A NUMBER, IT BEGAN HERE');
  F('f_steel', 77, 79, { ui: false, lens: null }, { from: aim(MDU2.x - 60, MDU2.y + 260, 1.3, 0, 150), to: aim(MDU2.x - 30, MDU2.y + 220, 1.6, 0, 150), ease: 'linear' },
    'DAMASCUS BLADES', 'WERE FORGED FROM STEEL MADE HERE', {}, 118);
  F('f_extremes', 79, 81, { ui: false, lens: null }, { from: aim(LEH.x - 40, LEH.y + 20, 2.2, 0, 150), to: aim(LEH.x, LEH.y, 2.8, 0, 150), ease: 'linear' },
    `${COLD} °C TO ${HOT} °C`.replace('-', '−'), 'LADAKH WINTERS · BALOCHISTAN SUMMERS', {}, 130);
  F('f_boson', 81, 83, { ui: false, lens: null }, { from: aim(DHA.x - 15, DHA.y - 10, 3.0, 0, 150), to: aim(DHA.x + 5, DHA.y, 3.8, 0, 150), ease: 'linear' },
    'BOSONS', 'NAMED AFTER A SCIENTIST IN DHAKA, 1924');
  F('f_peak', 83, 85, { ui: false, lens: null }, { from: aim(GK.x - 10, GK.y - 30, 4.6, 0, 150), to: aim(GK.x, GK.y - 18, 6.0, 0, 150), ease: 'linear' },
    'NEVER CLIMBED', `BHUTAN'S ${gkM[2]} M ${gkM[1].toUpperCase()}`, {}, 140);
}

// ---- SCORE + TEASE --------------------------------------------------------------------------------------------
add('score', 85, 88, { ui: false, lens: null }, { from: [-70, 280, 0.3], to: [-70, 260, 0.33], ease: 'linear' }, [
  { id: 'sc', type: 'line', t0: vb(85), t1: vb(88), lines: ['HOW MANY', 'DID YOU GET?'], goldLine: 1, fin: 0.35, stagger: 0.25, cutOut: true },
], { fog: [[vb(85), 0.6]], dim: [[vb(85), 0.35]], ...HEX });
thump(85, -9);
add('tease', 88, E_END, { ui: false, lens: null }, { from: [-260, 960, 1.4], to: [-250, 950, 1.9], ease: 'linear' }, [
  { id: 'tq', type: 'line', t0: vb(88) + 0.15, t1: T_HIT - 0.03, lines: ['WHAT WILL', 'YOU FIND?'], goldLine: 1, fin: 0.6, stagger: 0.4, cutOut: true },
], { fog: [[vb(88), 0.85], [T_HIT, 0.95]], dim: [[vb(88), 0.45]] });

// ---- END CARD -----------------------------------------------------------------------------------------------------
const early = dhOn.find((x) => x > 1.0 && x < 3.0) || 1.2;
shots.push({
  name: 'end', t0: T_HIT, t1: T_END, setup: { ui: false, lens: null }, cam: { from: [-70, 300, 0.33], to: [-70, 240, 0.27], ease: 'out' },
  flash: [[T_HIT, 0.8], [T_HIT + 0.6, 0]], fog: [[T_HIT, 0.6], [T_HIT + 1.2, 0]], black: [[T_END - 0.7, 0], [T_END, 1]],
  items: [{
    id: 'end', type: 'end', t0: T_HIT, t1: T_END + 1, title: 'SUBCONTINENT CIV', tag: ['Find your city.', 'Explore 4,000 years.'], tw: [T_HIT + 0.5, T_HIT + 0.9],
    cta: 'EXPLORE IT <span class="url">maps.mmahad.com</span>', tcta: T_HIT + Math.max(1.3, early - DH0), tc: T_HIT + 1.9,
    credits: ['<span class="lbl">Music</span>“Jalandhar”, “Discovery Hit” — Kevin MacLeod (incompetech.com), licensed CC BY 4.0'],
  }],
});

// ------------------------------------------------------------------------ audio plan (mix_audio.py "clips")
const lufsRef = [JB[16], JB[64]];
const clips = [
  { src: 'Jalandhar.mp3', trackStart: JB[K_A], trackEnd: JB[K_A + E_B] + 0.05, videoStart: 0, lufs: -14, lufsRef, fadeIn: 0.35, fadeOut: 0.1,
    rampDb: [[0, 0], ...duck] },
  // the breakdown under the rewind (lifted a little as it builds), the re-entry on 250 BCE, the facts, the score;
  // ducked under the tease and rung out into the end card
  { src: 'Jalandhar.mp3', trackStart: JB[K_B] - 0.05, trackEnd: JB[K_B + (E_END - E_B)] + 0.6, videoStart: vb(E_B) - 0.05, lufs: -14, lufsRef, fadeIn: 0.1, fadeOut: 0.6,
    rampDb: [[vb(E_B), 4], [vb(65) - 0.03, 9], [vb(65), 0], [vb(88), 0], [vb(88) + 0.5, -10], [T_HIT, -12]] },
  ...sfx,
  { synth: 'drone', videoStart: vb(88), dur: T_HIT - vb(88) + 0.4, gainDb: -19, fadeIn: 0.3, fadeOut: 0.4 },
  { synth: 'riser', videoStart: vb(89), dur: T_HIT - vb(89), gainDb: -16 },
  { src: 'Discovery Hit.mp3', trackStart: 0, trackEnd: T_END - (T_HIT - DH0), videoStart: T_HIT - DH0, lufs: -12, fadeIn: 0, fadeOut: 1.4 },
];

module.exports = {
  FPS, shots, T_CUT: vb(8), T_HIT, T_END, DH0, vadStart: 0,
  audio: { clips },
  poster: T_HIT + 3.2,
  facts: {
    dhaka: fmt1(DHA.pop), delhi: fmt1(DEL.pop), mumbai: fmt1(MUM.pop), multan: MUL.founded_year, wet: WET_MM, maurya: MAUR, mughal: MUGH,
    popB, cold: COLD, hot: HOT, peak: gkM[1] + ' ' + gkM[2], rewindCuts: rewind.cuts, T_HIT: +T_HIT.toFixed(2), T_END: +T_END.toFixed(2),
  },
};
