// Shot list for the HOOK cut of the Subcontinent Civ trailer (TRAILER_CUT=hook), directed "like Nolan":
// restraint, a ticking pulse, huge minimal type, hard cuts to black, BRAAMs on the reveals, and time played with.
//
//   0 – 5.9 s     COLD OPEN    black; Jalandhar's own intro swelling under "YOU THINK YOU KNOW / THIS LAND?"; a hard
//                              cut into the map exactly on the groove's first downbeat (the music never stops or switches).
//   e0  – e6      TITLE        "WHAT IF THE SUBCONTINENT WERE A GAME OF CIVILIZATION?" over a wide tabletop map
//   e6  – e26     BIG FACTS    one per bar, each compared with something everyone knows: DHAKA 37 million (more than
//                              Australia) · MULTAN 5,000 years (older than Rome) · EVEREST 8,849 m (almost 9 km up) ·
//                              the monsoon (71% of the rain in four months) · MEGHALAYA 7,283 mm (10× London)
//   e26 – e40     BURST 1      seven quick facts, one per two beats
//   e40 – e56     REWIND       hard cut to black; "Before the British, one empire ruled 86% of this land." then the
//                              centrepiece: a giant year counter runs time backwards 2024 -> 100 BCE, 28 cuts accelerating
//   e56 – e62     THE MAURYAS  250 BCE, on Jalandhar's re-entry (BRAAM)
//   e62 – e80     BURST 2      eight facts on the full groove
//   e80 – e96     ENDING       hard cut to black; the "What if" echo; find your city / the one you've heard the most about;
//                              what will you find? share the most surprising thing you learn
//   e96 + 5.5 s   END CARD     Discovery Hit: title, maps.mmahad.com, music credit
//
// Music: Kevin MacLeod's "Jalandhar" (81 BPM) from its intro to the end card, where "Discovery Hit" lands on top of it.
// Real recordings only: no synthesised hits; the rewind's year changes are stabs of a real tabla/bass hit from Jalandhar.
// Edit beats e (0.74 s) start after the cold open (Jalandhar k8–k16) and map to Jalandhar beats k: e0–e40 -> k16–k56 (the groove from its
// first downbeat), e40 -> k96 (the breakdown: the tee-up and the rewind build over it), so e56 lands on the re-entry k112.
// Every number is read from the built app data (trailer/build/app/data) and checked; a failed check stops the capture.
// Comparisons with outside figures (Australia ~27 million people, Rome founded 753 BCE, London ~0.6–0.7 m of rain a
// year) are general knowledge, not app data.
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
const LEH = city('Leh'), MDU2 = MDU, LHR = city('Lahore');
const eraYears = eras.years || [];
check([2024, 1950, 1946, 1700, 1300, -250].every((y) => eraYears.includes(y)), 'history snapshots 2024 ... 250 BCE');

// Everest (facts.json: "Mount Everest is 8,849 m high ... on the Nepal–China border"; position from wonders.json)
const evM = fact(/Mount Everest is ([\d,]+) m high.*?Nepal–China border/);
check(evM, 'Mount Everest height and border');
const EV_M = +evM[1].replace(/,/g, '');
const EV = wonders.find((w) => /^Mount Everest/.test(w.name || '')) || { x: 672.3, y: 915.48 };

// opening quick facts (facts.json; positions from cities.json / wonders.json / features.json)
const monM = fact(/On an average land hex, (\d+)% of the year's rain falls in just four months, June to September/);
check(monM, 'share of the rain in June–September'); const monPct = +monM[1];
const crM = fact(/Bangladesh is the most crowded .*?about ([\d,]+) people per km² of land, against [\d,]+ in India and ([\d,]+) in Bhutan/);
check(crM, 'Bangladesh people per km²'); const CROWD = { bgd: crM[1], btn: crM[2] };
const stM = fact(/The biggest stadium is Narendra Modi Stadium with ([\d,]+) seats \(cricket\)/);
const stW = wonders.find((w) => /^Narendra Modi Stadium/.test(w.name || ''));
check(stM && stW, 'Narendra Modi Stadium seats and position');
const AMD = city('Ahmedabad'); check(Math.hypot(stW.x - AMD.x, stW.y - AMD.y) < 20, 'the stadium is in Ahmedabad');
const STAD = { x: stW.x, y: stW.y, seats: stM[1] };
check(fact(/Chess evolved from the Indian game chaturanga/), 'chess from chaturanga');
check(fact(/the words sugar and candy derive from Sanskrit/), 'sugar and candy from Sanskrit');
check(fact(/Madhava of Sangamagrama found infinite series for pi.*?centuries before Gregory, Newton and Leibniz/), 'Kerala series for pi before Newton');
const nbM = fact(/^(\d+) Nobel laureates were born in the seven countries/); check(nbM, 'Nobel laureates born here'); const NOBEL = nbM[1];
const lgM = fact(/Dimapur \(Nagaland, India\) is the most multilingual district.*?(\d+) languages are each spoken/); check(lgM, 'Dimapur languages'); const LANG = lgM[1];
const DMP = { x: 1354.88, y: 719.66 };                  // Dimapur Airport (features.json), the district's town
const KOL = city('Kolkata'), TSR = city('Thrissur'), LKO = city('Lucknow');

const whM = fact(/The seven countries hold (\d+) UNESCO World Heritage Sites/); check(whM, 'World Heritage Sites'); const WHS = whM[1];
const AGR = city('Agra');
// the game, in numbers (meta.json totals, cities.json, wonders.json, facts.json)
const CIV = (() => {
  const T = (meta.totals && meta.totals.ALL) || {};
  const bySize = cities.slice().sort((a, b) => (b.size || 0) - (a.size || 0));
  const gpM = fact(/Wikidata records ([\d,]+) notable people born on this map/);
  const c = { cities: cities.length, food: T.food, prod: T.prod, gold: T.gold, size: bySize[0].size, sizeCity: bySize[0].name, wonders: wonders.length,
    people: gpM ? +gpM[1].replace(/,/g, '') : 0 };
  check(c.cities > 500 && c.food > 1000 && c.prod > 1000 && c.gold > 1000 && c.size > 30 && c.wonders > 100 && c.people > 10000, 'game numbers');
  check(wonders.some((w) => /^Taj Mahal/.test(w.name)) && wonders.some((w) => /^Mount Everest/.test(w.name)), 'Taj Mahal and Everest among the wonders');
  return c;
})();
// history in the "What if" burst (facts.json, eras.json timeline; positions from wonders.json / hexes.json / cities.json)
const HIST = (() => {
  const pm = fact(/showing (\d+) different states, empires and kingdoms/); check(pm, '174 states, empires and kingdoms');
  const cm = fact(/Pataliputra served as the capital of (\d+) of the polities in our history data — more than any other city/); check(cm, 'Pataliputra capital');
  check(fact(/Carved shell buttons from the Indus Valley are among the oldest known/) && fact(/Ornamental buttons \(Mohenjo-daro, c\. 2800-2600 BCE\)/), 'Mohenjo-daro buttons c. 2800 BCE');
  const lo = (eras.timeline || []).find((x) => /^Lothal/.test(x.title || '')); check(lo && lo.year === -2400 && /often interpreted as one of the world's earliest dockyards/.test(lo.text), 'Lothal 2400 BCE, often interpreted as a dockyard');
  const rv = (eras.timeline || []).find((x) => /Rigveda/.test(x.title || '')); check(rv && rv.year === -1500 && /oldest Vedic hymns/.test(rv.text), 'Rigveda c. 1500 BCE');
  check(eraYears.includes(500) && eraYears.includes(-250), 'history snapshots for the burst');
  return { polities: +pm[1], capitalN: ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX'][+cm[1]] || cm[1], lothal: lo.hex_id, rigveda: rv.hex_id };
})();
// one moment for every country (facts.json / encyclopedia.json; positions from cities.json / wonders.json)
const kdM = fact(/Karachi Central \(Sindh, Pakistan\) is the densest district: ([\d,]+) people per km²/); check(kdM, 'Karachi Central density'); const KDEN = kdM[1];
// the deeper coda (eras.json timeline; Bhimbetka from wonders.json)
const TL = eras.timeline || [];
const TL_HAR = TL.find((x) => x.title === 'Mature Harappan cities'), TL_MEH = TL.find((x) => /^Mehrgarh/.test(x.title || ''));
check(TL_HAR && TL_HAR.year === -2600 && /planned streets, drains/.test(TL_HAR.text) && /script remains undeciphered/.test(TL_HAR.text), 'Mature Harappan cities 2600 BCE');
check(TL_MEH && TL_MEH.year === -7000 && /one of the earliest known farming and herding settlements in South Asia/.test(TL_MEH.text) && /drilled teeth/.test(TL_MEH.text), 'Mehrgarh 7000 BCE');
const hexXY = (id) => { const c = hexes.cols || {}; const i = (c.id || []).indexOf(id); check(i >= 0, 'hex ' + id); return [c.x[i], c.y[i]]; };
const HARAPPAN = hexXY(TL_HAR.hex_id), MEHRGARH = hexXY(TL_MEH.hex_id);
const MOH = wonders.find((w) => /^Mohenjo-daro/.test(w.name || '')); check(MOH, 'Mohenjo-daro position');
const PAT = city('Patna');
const LOTHAL = hexXY(HIST.lothal), RIGVEDA = hexXY(HIST.rigveda);
const BHIM = wonders.find((w) => /^Bhimbetka/.test(w.name || '')); check(BHIM && /^30,000\+ years old/.test(BHIM.desc || ''), 'Bhimbetka 30,000+ years');
check(eraYears.includes(-2200), 'Harappan snapshot');
const leM = fact(/to ([\d.]+) years \(around Alifu Dhaalu \(Alifu Dhaalu Atoll, Maldives\)\)/); check(leM, 'longest life expectancy in the Maldives'); const LIFE = leM[1];
const MLE = city('Malé');
const litM = fact(/The most literate district is Gampaha \(Western Province, Sri Lanka\) at ([\d.]+)%/); check(litM, 'Gampaha literacy'); const LIT = litM[1];
const CMB = city('Colombo');                            // Gampaha district lies just north of Colombo
const trM = fact(/Bhutan is the most wooded of the seven countries, with (\d+)% average tree cover/); check(trM, 'Bhutan tree cover'); const TREE = trM[1];
const THI = city('Thimphu');
const ency = JSON.stringify(rd('encyclopedia.json', {}));
check(/Siddhartha Gautama is born at Lumbini \(now in Nepal\)/.test(ency), 'the Buddha born at Lumbini');
const LUM = wonders.find((w) => /^Lumbini/.test(w.name || '')); check(LUM, 'Lumbini position');
check(fact(/raw material for Damascus blades/) && /South India and Sri Lanka/.test(fact(/Wootz crucible steel \(([^)]*)\)/)[1]), 'wootz from South India and Sri Lanka');

check(DHA.pop > 27e6 * 1.3, 'Dhaka clearly bigger than Australia (~27 M)');
check(WET_MM > 10 * 700, 'more than ten times London\'s rain (~0.6–0.7 m)');
check(MUL.founded_year < -753, 'Multan older than Rome (753 BCE)');

// ------------------------------------------------------------------------ music: edit beats -> video time
const FPS = 30;
const JB = music.jalandhar_beats_full;
check(JB && JB.length > 160, 'Jalandhar beat grid (run analyze_music.py --extra)');
const T_D = JB[16] + (JB[16] - JB[12]);                 // drift over the intro (k0–k16), its last bar again under the words, the title on k16
const K_A = 16, E_B = 4, K_B = 96;                      // e0 = k16 (the groove's first downbeat); e4 = k96 (breakdown); e20 = k112 (re-entry)
const jb = (k) => { const i = Math.floor(k), f = k - i; return JB[i] + (f ? (JB[i + 1] - JB[i]) * f : 0); };
const vA = jb(K_A + E_B) - jb(K_A);
const vb = (e) => T_D + (e <= E_B ? jb(K_A + e) - jb(K_A) : vA + jb(K_B + (e - E_B)) - jb(K_B));
const E_RW = 8, E_RE = 20, E_END = 89;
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


let drift_t = {};
const braam = (e, g = -6, d = 3.2) => sfx.push({ synth: 'braam', videoStart: typeof e === 'number' && e < 0 ? -e : vb(e), dur: d, gainDb: g });
const big = (id, e0, e1, kick, title, count, l2, extra = {}) => ({ id, type: 'ans', t0: vb(e0), t1: vb(e1), cutOut: true, kick, kickSize: 56, title,
  t1a: vb(e0) + 0.4, count: { from: 0, tc: 1.1, odo: true, ...count }, l2, t2: vb(e0) + 1.45, ...extra });
const land = (e, extra = {}) => ({ flash: [[vb(e), 0.75], [vb(e) + 0.35, 0]], ...extra });
const Q = (name, e0, e1, setup, cam, text, sub, extra = {}, size, more = {}) => {
  const { items: mi = [], ...rest } = extra;
  add(name, e0, e1, setup, cam, [{ id: name, type: 'fact', t0: vb(e0), t1: vb(e1), text, sub, size, ...more }, ...mi],
    { flash: [[vb(e0), 0.4], [vb(e0) + 0.2, 0]], ...rest });
  whoosh(e0, -19, 0.35); thump(e0, -11);
};
const toBlack = (t, d = 0.35) => [[t - 0.001, 1], [t + d, 1], [t + d + 0.001, 0]];

// ---- DRIFT: India breaks away from Africa, races north and hits Asia (overlay/drift.js, by SCCDrift) -------------------------
// Captions are general geology knowledge, kept round and hedged ("about"); the counter falls on the drift's own events.
const DRIFT = (() => {
  // the drift is drawn by the app itself (civ.driftFrame, app/src/ui/intro/drift.ts); read its timeline from that file
  const src = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'ui', 'intro', 'drift.ts'), 'utf8');
  const num = (re) => { const m = src.match(re); check(m, 'drift.ts: ' + re); return m[1]; };
  const duration = +num(/const DURATION = ([\d.]+);/);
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
  check(duration > 8 && ['rift', 'breakAway', 'deccan', 'impact', 'himalayaRise', 'handoff'].every((k) => typeof events[k] === 'number'), 'drift.ts timeline');
  const maAt = monotone(keys);
  let present = events.handoff; for (let t = 0; t <= events.handoff; t += 0.01) if (maAt(t) < 0.5) { present = t; break; }
  events.present = present;
  return { duration, events, maAt, home: [-70, 175.64890063424943, 0.2701753283658391] };   // ends on the app's home view
})();
const D_RATE = 1;                                       // the drift plays at its own speed
const T_DR = DRIFT.events.handoff / D_RATE;             // video time where the drift has handed over to the map
const dv = (k) => DRIFT.events[k] / D_RATE;              // video time of a drift event
const maV = (tv) => DRIFT.maAt(tv * D_RATE);             // millions of years ago shown by the drift at video time tv
{
  const tR = dv('rift'), tB = dv('breakAway'), tDc = dv('deccan'), tI = dv('impact'), tP = dv('present'), tHo = dv('handoff');
  const tH = tI + 1.55, tYou = tHo;
  // the counter follows the drift's own clock: every 10 million years from 140 down to 10, then TODAY at the present
  const steps = [[0.3, '140', 'MILLION YEARS AGO']];
  for (let ma = 130; ma >= 10; ma -= 10) {
    let lo = 0, hi = tP; for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (maV(mid) > ma) lo = mid; else hi = mid; }
    steps.push([+hi.toFixed(3), String(ma), 'MILLION YEARS AGO']);
  }
  steps.push([tP, 'TODAY', '']);
  shots.push({ name: 'drift', t0: 0, t1: T_DR, setup: { ui: false, lens: null }, cam: { from: DRIFT.home, to: DRIFT.home, ease: 'linear' }, appDrift: { from: 0, rate: D_RATE },
    flash: [[tI - 0.02, 0], [tI, 0.85], [tI + 0.45, 0]],
    items: [
      { id: 'mya', type: 'rewind', pos: 't', t0: 0.3, t1: T_DR + 0.3, cutOut: true, kick: 'ABOUT', steps },
      { id: 'dc1', type: 'fact', t0: tR, t1: tB, text: 'INDIA BROKE AWAY', sub: 'FROM AFRICA', size: 140 },
      { id: 'dc2', type: 'fact', t0: tB, t1: tDc, text: 'AND RACED NORTH', size: 140 },
      { id: 'dc3', type: 'fact', t0: tDc, t1: tI, text: 'THE DECCAN ERUPTED', size: 124 },
      { id: 'dc4', type: 'fact', t0: tI, t1: tH, text: 'IT HIT ASIA', size: 170 },
      { id: 'dc5', type: 'fact', t0: tH, t1: tYou, text: 'THE HIMALAYAS ROSE', size: 118 },
    ] });
  steps.forEach(([t], i) => { if (i < steps.length - 1) sfx.push({ synth: 'tick', videoStart: t, dur: 0.16, gainDb: -13 + Math.min(5, i * 0.45) }); });
  sfx.push({ synth: 'riser', videoStart: tI - 2.2, dur: 2.2, gainDb: -15 });
  // the impact: a huge BRAAM and a boom exactly on it; a softer BRAAM as the Himalayas rise; a whoosh into the push-in
  sfx.push({ synth: 'braam', videoStart: tI, dur: 4.0, gainDb: -4 }, { synth: 'boom', videoStart: tI, dur: 3.0, gainDb: -6 });
  sfx.push({ synth: 'braam', videoStart: tH, dur: 3.0, gainDb: -12 });
  sfx.push({ synth: 'whoosh', videoStart: tHo - 1.6, dur: 1.4, gainDb: -18 });
  // the suspense beat: the map near-still and dimmed, the words landing one at a time over a thinned, muffled bed and a slow
  // tick, a breath of near-silence on black, then the full track and a hit on k24 as the title lands
  const w0 = T_DR + 0.3, wStep = 1.0, tBreath = T_D - 0.5;
  shots.push({ name: 'you', t0: T_DR, t1: T_D, setup: { ui: false, lens: null }, cam: { from: DRIFT.home, to: [DRIFT.home[0], DRIFT.home[1], DRIFT.home[2] * 1.03], ease: 'linear' },
    dim: [[T_DR, 0], [T_DR + 0.4, 0.62]], fog: [[T_DR, 0.25], [T_D, 0.45]], black: [[tBreath - 0.01, 0], [tBreath, 1], [T_D, 1]],
    items: [{ id: 'you', type: 'line', t0: w0, t1: tBreath, lines: ['YOU THINK…', 'YOU KNOW…', 'THIS LAND?'], goldLine: 2, fin: 0.6, stagger: wStep, cutOut: true, size: 104 }] });
  [0, 1, 2].forEach((i) => sfx.push({ synth: 'tick', videoStart: w0 + i * wStep, dur: 0.16, gainDb: -10 }));
  drift_t = { rift: tR, breakAway: tB, deccan: tDc, impact: tI, himalayas: tH, present: tP, handoff: tHo, you: T_DR + 0.3, breath: T_D - 0.5, rate: +D_RATE.toFixed(4) };
}

// ---- TITLE on the groove's first downbeat: the premise over the real map --------------------------------------------------------
add('title', 0, 4, { ui: false, lens: null, yields: true }, { from: DRIFT.home, to: [-60, 700, 0.9], ease: 'inOut' }, [
  { id: 'ti', type: 'quiz', t0: vb(0), t1: vb(4), lines: ['WHAT IF THE SUBCONTINENT', 'WERE A GAME OF', 'CIVILIZATION?'], goldLine: 2, cutOut: true, size: 88, sizes: [84, 84, 160] },
], { flash: [[vb(0), 0.6], [vb(0) + 0.4, 0]], dim: [[vb(0), 0.4]], tilt: [[vb(0), 0], [vb(1.5), 40], [vb(4), 50]], tiltZ: [[vb(0), 0], [vb(4), 8]] });
braam(0, -8, 3.2); boom(0, -9, 2.5);

// ---- REWIND: hard cut to black, the tee-up in the quiet, then time runs backwards -----------------------------------------
add('h_teeup', E_B, E_RW, { ui: false, lens: null }, { from: [-60, 300, 0.4], to: [-60, 280, 0.44], ease: 'linear' }, [
  { id: 'q5', type: 'quiz', t0: vb(E_B) + 0.3, t1: vb(E_RE), ts: vb(E_RW), kick: 'TIME TO GO BACK', lines: ['BEFORE THE BRITISH,', 'ONE EMPIRE RULED', `${MAUR.pct}% OF THIS LAND.`], goldLine: 2, cutOut: true, size: 100 },
], { black: toBlack(vb(E_B), 0.3), fog: [[vb(E_B), 0.7]], dim: [[vb(E_B), 0.72]] });
braam(E_B + 0.4, -14, 2.6);
const rewind = { cuts: 0, years: [], steps: [] };
{
  // every snapshot from 2024 back to 100 BCE: 4 one-beat cuts, 8 half-beat, 16 quarter-beat; 250 BCE lands on the re-entry
  const years = eraYears.filter((y) => y >= -100).sort((a, b) => b - a);
  check(years.length === 28 && years[0] === 2024 && years[27] === -100, '28 history snapshots 2024 … 100 BCE');
  const steps = [];
  let e = E_RW;
  for (let i = 0; i < years.length; i++) { steps.push(e); e += i < 4 ? 1 : i < 12 ? 0.5 : 0.25; }
  check(Math.abs(e - E_RE) < 1e-9, 'rewind lands on the re-entry');
  const P = eras.polities || [];
  const ruler = (y) => {
    if (y >= 1972) return 'Seven nations';
    if (y >= 1950) return y === 1950 ? 'Independence & Partition' : 'India & Pakistan';
    const lab = ((eras.labels || {})[String(y)] || []).slice().sort((a, b) => b.n - a.n)[0];
    return lab && P[lab.id] ? P[lab.id].name.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim() : '';
  };
  const centers = [[-60, 300, 0.42], [-270, 960, 0.85], [420, 640, 0.9], [-640, 1180, 0.95], [-120, 120, 0.8], [880, 380, 0.95], [-980, 820, 0.9], [60, -560, 0.85], [-420, 1180, 1.0], [-60, 300, 0.38]];
  steps.forEach((s, i) => {
    const s1 = i + 1 < steps.length ? steps[i + 1] : E_RE;
    const [cx, cy, cz] = i < 4 ? centers[0] : centers[1 + (i % (centers.length - 1))];
    const z = i < 4 ? cz + i * 0.03 : cz;
    add('rw_' + i, s, s1, { ui: false, era: years[i] }, { from: [cx, cy, z * 1.06], to: [cx + 15, cy - 8, z], ease: 'linear' }, [],
      { tilt: [[vb(E_RW), 0], [vb(E_RW) + 0.45, 34], [vb(E_RE - 0.4), 42], [vb(E_RE), 0]], tiltZ: [[vb(E_RW), 0], [vb(E_RW + 6), -6], [vb(E_RE - 0.4), 4], [vb(E_RE), 0]] });
    tick(s, -14 + Math.min(7, i * 0.28));
    if (i >= 12) whoosh(s, -26 + Math.min(7, (i - 12) * 0.45), 0.18);
  });
  shots[shots.length - years.length].items = [{ id: 'rw', type: 'rewind', t0: vb(E_RW), t1: vb(E_RE), cutOut: true, kick: 'REWIND',
    steps: steps.map((s, i) => [vb(s), yr(years[i]), ruler(years[i])]) }];
  riser(E_RW, E_RE, -13);
  rewind.cuts = steps.length; rewind.years = years; rewind.steps = steps;
  add('maurya', E_RE, E_RE + 6, { ui: false, era: -MAUR.year }, { from: [-60, 300, 0.36], to: [-60, 280, 0.31], ease: 'out' }, [
    { id: 'a4', type: 'ans', pos: 'c', kick: `${MAUR.year} BCE`, kickSize: 56, t0: vb(E_RE), t1: vb(E_RE + 6), cutOut: true, title: 'THE MAURYAS', size: 150, t1a: vb(E_RE) + 0.5,
      count: { from: 0, to: MAUR.pct, dec: 0, big: '%', suffix: 'OF THIS LAND', tc: 1.3, odo: true },
      l2: `Bigger than the Mughals at their peak (${MUGH.pct}%).`, t2: vb(E_RE + 3) },
    burst('b4', E_RE, 960, 470, { n: 48, power: 860 }),
  ], { flash: [[vb(E_RE), 1], [vb(E_RE) + 0.5, 0]] });
  boom(E_RE, -8, 3.5); braam(E_RE, -9, 3.5);
}

// ---- DEEPER: the counter keeps falling past the Mauryas (hedged exactly as the data is) ------------------------------------
{
  const deep = [
    { e: 26, era: -2200, hx: HARAPPAN, z: 1.5, kick: 'MOHENJO-DARO & HARAPPA', title: `${-TL_HAR.year} BCE`, l1: 'PLANNED STREETS AND DRAINS', l2: 'Their script is still undeciphered.' },
    { e: 29, era: null, hx: MEHRGARH, z: 2.2, kick: 'MEHRGARH, PAKISTAN', title: `${-TL_MEH.year} BCE`, l1: "AMONG SOUTH ASIA'S FIRST FARMERS", l2: 'Wheat, barley, cattle and even early dentistry.' },
    { e: 32, era: null, hx: [BHIM.x, BHIM.y], z: 3.2, kick: 'BHIMBETKA ROCK SHELTERS', title: '30,000+ YEARS', l1: 'ROCK SHELTERS IN MADHYA PRADESH', l2: 'A World Heritage site in India.', size: 150 },
  ];
  deep.forEach((d, i) => {
    add('deep_' + i, d.e, d.e + 3, d.era != null ? { ui: false, era: d.era } : { ui: false, lens: null },
      { from: aim(d.hx[0] - 60, d.hx[1] + 40, d.z * 0.7, 0, 60), to: aim(d.hx[0], d.hx[1], d.z, 0, 60), ease: 'out' }, [
        { id: 'dp' + i, type: 'ans', pos: 'c', t0: vb(d.e), t1: vb(d.e + 3), cutOut: true, kick: d.kick, kickSize: 50, title: d.title, size: d.size || 168, t1a: vb(d.e) + 0.35, l1: d.l1, l2: d.l2, t2: vb(d.e) + 1.0 },
        ...(i === 2 ? [burst('b6', d.e, 960, 470, { n: 40, power: 760 })] : []),
      ], { flash: [[vb(d.e), 0.55], [vb(d.e) + 0.3, 0]], tilt: [[vb(d.e), 30], [vb(d.e) + 0.6, 0]] });
    tick(d.e, -10); whoosh(d.e, -17, 0.4); thump(d.e, -9);
  });
  braam(32, -10, 3);
}

// ---- WHAT THIS LAND HOLDS: big history first, then wonders and Great People (each hedged as the data is) -------------------------
Q('g_buttons', 35, 37, { ui: false, lens: null }, { from: aim(MOH.x - 10, MOH.y - 6, 3.0, 0, 140), to: aim(MOH.x, MOH.y, 3.8, 0, 140), ease: 'linear' },
  'BUTTONS, 2800 BCE', 'CARVED FROM SHELL AT MOHENJO-DARO', {}, 128);
Q('g_lothal', 37, 39, { ui: false, lens: null }, { from: aim(LOTHAL[0] - 10, LOTHAL[1] - 6, 3.0, 0, 140), to: aim(LOTHAL[0], LOTHAL[1], 3.8, 0, 140), ease: 'linear' },
  'LOTHAL, 2400 BCE', 'OFTEN CALLED ONE OF THE FIRST DOCKYARDS', {}, 128);
Q('g_rigveda', 39, 41, { ui: false, lens: null }, { from: aim(RIGVEDA[0] - 30, RIGVEDA[1] - 10, 1.6, 0, 140), to: aim(RIGVEDA[0], RIGVEDA[1], 2.1, 0, 140), ease: 'linear' },
  'THE RIGVEDA', 'ITS OLDEST HYMNS: C. 1500 BCE', {}, 150);
Q('g_patali', 41, 43, { ui: false, era: -250 }, { from: aim(PAT.x - 20, PAT.y - 10, 2.2, 0, 140), to: aim(PAT.x, PAT.y, 2.8, 0, 140), ease: 'linear' },
  'PATALIPUTRA', `CAPITAL OF ${HIST.capitalN} REALMS, MORE THAN ANY CITY`, {}, 150);
Q('g_chess', 43, 45, { ui: false, lens: 'political' }, { from: [-70, 330, 0.5], to: [-70, 300, 0.58], ease: 'linear' },
  'CHESS', 'BEGAN IN INDIA AS CHATURANGA', { tilt: [[vb(43), 44], [vb(45), 40]], tiltZ: [[vb(43), -8], [vb(45), 8]] }, 170);
Q('g_wonders', 45, 47, { ui: false, lens: null }, { from: aim(AGR.x - 6, AGR.y - 4, 7.0, 0, 140), to: aim(AGR.x, AGR.y, 9.0, 0, 140), ease: 'linear' },
  `${CIV.wonders} WONDERS ON THE MAP`, 'FROM THE TAJ MAHAL TO EVEREST', {}, 100);
Q('g_people', 47, 49, { ui: false, lens: 'great_people' }, { from: [-70, 300, 0.4], to: [-70, 270, 0.34], ease: 'linear' },
  '', 'GREAT PEOPLE BORN ON THIS MAP', {}, 150, { count: { from: 0, to: CIV.people, dec: 0, tc: 1.0 } });

// ---- BURST 1: one moment for each country, one per two beats --------------------------------------------------------------------
Q('q_everest', 49, 51, { ui: false, lens: null }, { from: aim(EV.x - 40, EV.y - 40, 3.4, 0, 140), to: aim(EV.x, EV.y - 20, 4.4, 0, 140), ease: 'linear' },
  `${EV_M.toLocaleString('en-US')} M`, 'EVEREST, THE TOP OF THE WORLD', { tilt: [[vb(49), 40], [vb(51), 30]] }, 150);          // Nepal
Q('q_karachi', 51, 53, { ui: false, lens: 'density' }, { from: aim(KHI.x - 30, KHI.y - 10, 2.4, 0, 140), to: aim(KHI.x, KHI.y, 3.1, 0, 140), ease: 'linear' },
  `${KDEN} PER KM²`, 'KARACHI CENTRAL: THE DENSEST DISTRICT', {}, 134);                                                          // Pakistan
Q('q_life', 53, 55, { ui: false, lens: null }, { from: aim(MLE.x - 20, MLE.y + 80, 1.3, 0, 140), to: aim(MLE.x - 10, MLE.y + 40, 1.7, 0, 140), ease: 'linear' },
  `${LIFE} YEARS`, 'THE LONGEST LIVES: THE MALDIVES', {}, 140);                                                                  // Maldives
Q('q_read', 55, 57, { ui: false, lens: null }, { from: aim(CMB.x - 30, CMB.y + 60, 2.0, 0, 140), to: aim(CMB.x, CMB.y + 40, 2.6, 0, 140), ease: 'linear' },
  `${LIT}% CAN READ`, 'GAMPAHA, SRI LANKA: TOP OF THE MAP', {}, 130);                                                            // Sri Lanka
Q('q_forest', 57, 59, { ui: false, lens: 'forest' }, { from: aim(THI.x - 40, THI.y - 10, 1.8, 0, 140), to: aim(THI.x, THI.y, 2.3, 0, 140), ease: 'linear' },
  `${TREE}% FOREST`, 'BHUTAN, THE MOST WOODED OF THE SEVEN', {}, 140);                                                           // Bhutan

// ---- BURST 2: harder — eight facts on the full groove ---------------------------------------------------------------------------
Q('f_people', 59, 63, { ui: false, lens: 'density' }, { from: aim(DEL.x, DEL.y, 1.6), to: [-70, 300, 0.33], ease: 'inOut' },
  `${popB} BILLION`, 'NEARLY 1 IN 4 PEOPLE ON EARTH', { flash: [[vb(59), 0.7], [vb(59) + 0.35, 0]], items: [burst('b5', 59, 960, 860, { n: 32, power: 720 })],
    tilt: [[vb(59), 52], [vb(60.6), 30], [vb(61), 0]], tiltZ: [[vb(59), -12], [vb(61), 0]] }, 116, { count: { from: 0, to: Math.round(popAll), dec: 0, tc: 1.6 } });
braam(61, -13, 2.5);
Q('f_zero', 63, 65, { ui: false, lens: 'lights' }, { from: [-70, 300, 0.4], to: [-70, 280, 0.34], ease: 'linear' }, 'ZERO', 'AS A NUMBER, IT BEGAN IN INDIA', {}, 160);
Q('f_steel', 65, 67, { ui: false, lens: null }, { from: aim(MDU2.x - 60, MDU2.y + 260, 1.3, 0, 150), to: aim(MDU2.x - 30, MDU2.y + 220, 1.6, 0, 150), ease: 'linear' },
  'DAMASCUS BLADES', 'STEEL FROM SOUTH INDIA & SRI LANKA', {}, 118);
Q('f_lumbini', 67, 69, { ui: false, lens: null }, { from: aim(LUM.x - 20, LUM.y - 10, 3.6, 0, 150), to: aim(LUM.x, LUM.y, 4.6, 0, 150), ease: 'linear' },
  'THE BUDDHA', 'WAS BORN AT LUMBINI, NEPAL', {}, 150);
Q('f_boson', 69, 71, { ui: false, lens: null }, { from: aim(DHA.x - 15, DHA.y - 10, 3.0, 0, 150), to: aim(DHA.x + 5, DHA.y, 3.8, 0, 150), ease: 'linear' },
  'BOSONS', 'NAMED AFTER A SCIENTIST IN DHAKA, 1924', {}, 150);
Q('f_peak', 71, 73, { ui: false, lens: null }, { from: aim(GK.x - 10, GK.y - 30, 4.6, 0, 150), to: aim(GK.x, GK.y - 18, 6.0, 0, 150), ease: 'linear' },
  'NEVER CLIMBED', `BHUTAN'S ${gkM[2]} M ${gkM[1].toUpperCase()}`, {}, 140);

// ---- ENDING: personal and on the beat — your city, what the map can do, discover, share, the map lights up ----------------------------
{
  // a beat of near-darkness, then a fast sweep across a city from each of the seven countries (one per half beat)
  const sweep = [city('Islamabad'), city('Delhi'), city('Kathmandu'), city('Thimphu'), city('Dhaka'), city('Colombo'), city('Malé'), city('Lahore')];
  sweep.forEach((c, i) => {
    const e = 73 + i * 0.5;
    add('sweep_' + i, e, e + 0.5, { ui: false, lens: null }, { from: aim(c.x - 25, c.y - 12, 2.6, 0, 140), to: aim(c.x + 8, c.y, 3.2, 0, 140), ease: 'linear' },
      i === 0 ? [{ id: 'yc', type: 'fact', t0: vb(73) + 0.25, t1: vb(77), text: 'YOUR CITY', sub: 'IS ON THIS MAP', size: 170 }] : [],
      i === 0 ? { black: toBlack(vb(73), 0.25) } : {});
    if (i) thump(e, -14);
  });
  braam(73 + 0.34, -11, 2.6);
  // what the map can do, one beat each
  add('m_city', 77, 78, { ui: true, lens: null, panel: { type: 'city', name: 'Lahore' } }, { from: [LHR.x, LHR.y - 4, 2.8], to: [LHR.x, LHR.y + 2, 3.1], ease: 'linear', panelPx: 225 },
    [{ id: 'mw1', type: 'fact', t0: vb(77), t1: vb(78), text: 'CITIES', size: 180 }], { flash: [[vb(77), 0.4], [vb(77) + 0.2, 0]] });
  add('m_empires', 78, 79, { ui: false, era: 1700 }, { from: [-60, 300, 0.36], to: [-60, 300, 0.33], ease: 'linear' },
    [{ id: 'mw2', type: 'fact', t0: vb(78), t1: vb(79), text: 'EMPIRES', size: 180 }], { changes: [{ at: vb(78.5), era: -250 }], flash: [[vb(78), 0.4], [vb(78) + 0.2, 0]] });
  add('m_monsoon', 79, 80, { ui: false, monsoon: { m: 6, mode: 'onset' } }, { from: [-70, 200, 0.34], to: [-70, 260, 0.32], ease: 'linear' },
    [{ id: 'mw3', type: 'fact', t0: vb(79), t1: vb(80), text: 'MONSOON', size: 180 }], { changes: [{ at: vb(79.5), monsoon: { m: 8, mode: 'onset' } }], flash: [[vb(79), 0.4], [vb(79) + 0.2, 0]] });
  add('m_wonders', 80, 81, { ui: false, lens: null }, { from: aim(AGR.x - 4, AGR.y - 3, 8.0, 0, 140), to: aim(AGR.x, AGR.y, 9.5, 0, 140), ease: 'linear' },
    [{ id: 'mw4', type: 'fact', t0: vb(80), t1: vb(81), text: 'WONDERS', size: 180 }], { flash: [[vb(80), 0.4], [vb(80) + 0.2, 0]] });
  [77, 78, 79, 80].forEach((e) => { thump(e, -10); whoosh(e, -20, 0.3); });
  // the invitation: two bold lines, two beats each, with a cut on every beat (the groove never stops)
  const KOL2 = city('Kolkata'), BLR = city('Bengaluru');
  add('discover_a', 81, 82, { ui: false, lens: null, yields: true }, { from: [-200, 820, 0.95], to: [-140, 800, 1.05], ease: 'linear' }, [
    { id: 'dsc', type: 'quiz', t0: vb(81), t1: vb(83), lines: ['WHAT WILL YOU', 'DISCOVER?'], goldLine: 1, cutOut: true, size: 110, sizes: [110, 180] },
  ], { dim: [[vb(81), 0.4]], flash: [[vb(81), 0.5], [vb(81) + 0.3, 0]], tilt: [[vb(81), 46], [vb(82), 50]], tiltZ: [[vb(81), -10], [vb(82), -4]] });
  add('discover_b', 82, 83, { ui: false, lens: null, yields: true }, { from: aim(KOL2.x - 80, KOL2.y + 40, 1.1), to: aim(KOL2.x - 40, KOL2.y + 20, 1.25), ease: 'linear' }, [],
    { dim: [[vb(82), 0.4]], tilt: [[vb(82), 44], [vb(83), 48]], tiltZ: [[vb(82), 6], [vb(83), 10]] });
  braam(81, -9, 3.0); thump(82, -10);
  add('share_a', 83, 84, { ui: false, lens: null }, { from: aim(DEL.x - 120, DEL.y + 60, 1.0), to: aim(DEL.x - 80, DEL.y + 40, 1.15), ease: 'linear' }, [
    { id: 'shr', type: 'quiz', t0: vb(83), t1: vb(85), lines: ['SHARE THE MOST', 'SURPRISING THING.'], goldLine: 1, cutOut: true, size: 110, sizes: [110, 140] },
  ], { dim: [[vb(83), 0.45]], flash: [[vb(83), 0.4], [vb(83) + 0.25, 0]] });
  add('share_b', 84, 85, { ui: false, lens: null }, { from: aim(BLR.x - 80, BLR.y + 40, 1.0), to: aim(BLR.x - 40, BLR.y + 20, 1.15), ease: 'linear' }, [], { dim: [[vb(84), 0.45]] });
  thump(83, -9); thump(84, -10);
  // the build: the whole map flips through its views on half beats, then lights up on the final hit
  ['political', 'religion', 'density', 'language'].forEach((lens, i) => {
    const e = 85 + i * 0.5;
    add('strobe_' + i, e, e + 0.5, { ui: false, lens }, { from: [-70, 300, 0.36 - i * 0.012], to: [-70, 290, 0.35 - i * 0.012], ease: 'linear' }, [], {});
    whoosh(e, -21, 0.25); thump(e, -13 + i);
  });
  riser(85, 87, -13);
  add('lightup', 87, E_END, { ui: false, lens: 'lights' }, { from: [-70, 300, 0.5], to: [-70, 250, 0.3], ease: 'out' },
    [burst('b7', 87, 960, 540, { n: 48, power: 900 })], { flash: [[vb(87), 1], [vb(87) + 0.5, 0]] });
  thump(88, -11);
  braam(87, -6, 3.2); boom(87, -7, 2.5);
}

// sound-effect credits: the tracks the real hit samples are cut from (trailer/sfx/sfx.json), only for the kinds this mix uses
const FX_SOURCES = (() => {
  let j = {}, keep = null;
  try { j = JSON.parse(fs.readFileSync(path.join(__dirname, 'sfx', 'sfx.json'), 'utf8')); } catch (e) { return []; }
  try { keep = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, 'sfx_hook.json'), 'utf8')).keep); } catch (e) { /* whole library */ }
  const used = new Set(['braam', 'boom', 'riser']);    // the story hits below
  const names = (j.samples || []).filter((x) => used.has(x.kind) && (!keep || keep.has(x.name))).map((x) => x.source.replace(/ - Big Hit \d$/, ''));
  return [...new Set(names)].filter((n) => n !== 'Discovery Hit').sort();
})();

// ---- END CARD -------------------------------------------------------------------------------------------------------------------------
const early = dhOn.find((x) => x > 1.0 && x < 3.0) || 1.2;
shots.push({
  name: 'end', t0: T_HIT, t1: T_END, setup: { ui: false, lens: null }, cam: { from: [-70, 300, 0.33], to: [-70, 240, 0.27], ease: 'out' },
  flash: [[T_HIT, 0.8], [T_HIT + 0.6, 0]], fog: [[T_HIT, 0.6], [T_HIT + 1.2, 0]], black: [[T_END - 0.7, 0], [T_END, 1]],
  items: [{
    id: 'end', type: 'end', t0: T_HIT, t1: T_END + 1, title: 'SUBCONTINENT CIV', tag: ['What if this land were a game?'], tw: [T_HIT + 0.5],
    cta: 'EXPLORE IT <span class="url">maps.mmahad.com</span>', tcta: T_HIT + Math.max(1.3, early - DH0), tc: T_HIT + 1.9,
    credits: ['<span class="lbl">Music</span>“Jalandhar”, “Discovery Hit” — Kevin MacLeod (incompetech.com), licensed CC BY 4.0',
      '<span class="lbl">Imagery</span>Blue Marble imagery: NASA Earth Observatory',
      ...(FX_SOURCES.length ? [`<span class="lbl">Sound</span>hits cut from Kevin MacLeod: ${FX_SOURCES.map((n) => `“${n}”`).join(', ')} (incompetech.com), CC BY 4.0`] : [])],
  }],
});

// ------------------------------------------------------------------------ audio plan (mix_audio.py "clips")
const lufsRef = [JB[16], JB[64]];
// Real recordings only (the owner hears synthesised hits as fake): the sfx list above is kept for reference but not mixed.
const XF = JB[57] - JB[56];                             // one-beat equal-power crossfade, centred on the bar line
// the rewind's year changes: a short stab of a real tabla/bass hit from Jalandhar itself (onset at 22.245 s, beat k30)
const STAB = 22.235;
const stabs = rewind.steps.map((e, i) => ({ src: 'Jalandhar.mp3', trackStart: STAB, trackEnd: STAB + (i < 12 ? 0.24 : 0.17), videoStart: vb(e) - 0.004,
  lufs: -21 + Math.min(6, i * 0.25), lufsRef, fadeIn: 0.004, fadeOut: i < 12 ? 0.12 : 0.08 }));
// hits only on the story beats, from curated real samples (sfx_hook.json): the impact, the drop into "What if", the cut
// into "Time to go back", the Mauryas landing and the final hit. No ticks, whooshes, shimmers or thumps anywhere.
const hit = (kind, t, dur, gainDb) => ({ synth: kind, videoStart: t, dur, gainDb });
const storyHits = [
  hit('riser', drift_t.impact - 2.2, 2.2, -16), hit('braam', drift_t.impact, 4.0, -5), hit('boom', drift_t.impact, 3.0, -7),   // the impact
  hit('braam', vb(0), 3.2, -8), hit('boom', vb(0), 2.5, -9),                                                                  // "What if…"
  hit('braam', vb(E_B) + 0.3, 2.6, -13),                                                                                       // "Time to go back"
  hit('riser', vb(E_RW), vb(E_RE) - vb(E_RW), -15), hit('braam', vb(E_RE), 3.5, -9), hit('boom', vb(E_RE), 3.5, -9),         // the Mauryas
  hit('riser', vb(85), vb(87) - vb(85), -15), hit('braam', vb(87), 3.2, -7), hit('boom', vb(87), 2.5, -8),                   // the final hit
];
const clips = [
  // Jalandhar's intro under the drift (k0–k16), the same track all through
  { src: 'Jalandhar.mp3', trackStart: 0, trackEnd: JB[16] + 0.06, videoStart: 0, lufs: -14, lufsRef, fadeIn: 0.05, fadeOut: 0.12, curve: 'qsin',
    rampDb: [[0, -6], [drift_t.impact - 0.05, -3], [drift_t.impact + 0.6, -1], [T_DR, -2], [JB[16], -5]] },
  // under the words: the intro's last bar once more (k12–k16), unfiltered, dipping lower as the words land, then a breath
  { src: 'Jalandhar.mp3', trackStart: JB[12] - 0.06, trackEnd: JB[16] - 0.5, videoStart: JB[16] - 0.06, lufs: -14, lufsRef, fadeIn: 0.12, fadeOut: 0.3, curve: 'qsin',
    rampDb: [[JB[16], -5], [T_D - 1.4, -10], [T_D - 0.6, -14]] },
  // the breath (0.5 s), then the groove's first downbeat (k16) with the hit, crossfading into its own breakdown one bar later
  { src: 'Jalandhar.mp3', trackStart: JB[K_A], trackEnd: JB[K_A + E_B] + XF / 2, videoStart: T_D, lufs: -14, lufsRef, fadeIn: 0.006, fadeOut: XF, curve: 'qsin' },
  // the breakdown under the tee-up and the rewind (lifted as it builds), the re-entry on 250 BCE, the coda, the bursts and the
  // ending; it keeps playing, lower, under the end card
  { src: 'Jalandhar.mp3', trackStart: JB[K_B] - XF / 2, trackEnd: JB[K_B + (E_END - E_B)] + (T_END - T_HIT), videoStart: vb(E_B) - XF / 2, lufs: -14, lufsRef,
    fadeIn: XF, curve: 'qsin', fadeOut: 1.6,
    rampDb: [[vb(E_B), 1], [vb(E_RW), 3], [vb(E_RE) - 0.03, 7], [vb(E_RE), 0], [vb(87), 0], [T_HIT, -4], [T_END, -12]] },
  ...stabs,
  ...storyHits,
  { src: 'Discovery Hit.mp3', trackStart: 0, trackEnd: T_END - (T_HIT - DH0), videoStart: T_HIT - DH0, lufs: -12, fadeIn: 0, fadeOut: 1.4 },
];

module.exports = {
  FPS, shots, T_CUT: T_D, T_HIT, T_END, DH0, vadStart: 0, appDrift: true,
  audio: { clips },
  poster: T_HIT + 3.2,
  facts: {
    dhaka: fmt1(DHA.pop), multan: MUL.founded_year, everest: EV_M, wet: WET_MM, monsoon: monPct, maurya: MAUR, mughal: MUGH, popB, cold: COLD, hot: HOT,
    fxSources: FX_SOURCES, peak: gkM[1] + ' ' + gkM[2], heritage: WHS, rewindCuts: rewind.cuts, drift: drift_t, civ: CIV, T_HIT: +T_HIT.toFixed(2), T_END: +T_END.toFixed(2),
  },
};
