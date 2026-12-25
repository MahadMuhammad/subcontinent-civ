// The full film: 16:9, 98 s. REWIND, then PLAY: today, "you think you know this land?", the question on the drop; the years
// race back on the beat to one empire; the music stops dead and the counters go on in the dark; the land itself runs
// backwards, then forwards into Asia; one short fact a bar; your city; the lights. The music is score.cjs, bar for bar the
// one of the first REWIND / PLAY cut. Big gold titles (overlay/overlay.js) over the land by itself (overlay/films.js).
const { smooth, facts } = require('./films.cjs');
const M = require('./score.cjs');
const F = facts(), { need, at } = F, EV = F.everest;
const { JB, vb, nv, n8, E_RW, E_RE, E_STOP, T_D, T_STOP, T_N, T_END, T_IMP, T_M7, T_GAP, T_M8, T_HIT, T_FADE } = M;
const FPS = 30;
const MOHENJO = [-1156, 868], MEHRGARH = [-1190, 1101], GANGKHAR = [1014.24, 939.47];
const LHR = at('Lahore'), PAT = at('Patna'), DHA = at('Dhaka'), MLE = at('Malé');

const shots = [], reading = [];
const words = (s) => s.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
/** every card: words on screen against the time a reader needs, max(1.1 s, 0.5 s + 0.32 s a word) */
const read = (id, t0, t1, ...texts) => { const n = texts.reduce((a, s) => a + (s ? words(s) : 0), 0); reading.push([id, +(t1 - t0).toFixed(2), n, +Math.max(1.1, 0.5 + 0.32 * n).toFixed(2)]); };
const add = (name, t0, t1, setup, from, to, items = [], o = {}) => shots.push({ name, t0, t1, setup, cam: { from, to: to || from, ease: o.ease || 'linear' }, items, ...o });
/** the place p stands dx, dy pixels from the middle of the frame */
const aim = (p, z, dx = 0, dy = 0) => [p[0] - dx / z, p[1] + dy / z, z];
const flashAt = (t, a = 0.4, d = 0.2) => [[t - 0.001, 0], [t, a], [t + d, 0]];
const burst = (id, t, y, o = {}) => ({ id, type: 'burst', t0: t, t1: t + 1.4, x: 960, y, n: 36, power: 640, seed: id.length * 977 + 13, ...o });
const BOARD = { board: true, hide: '.' }, TOWNS = { board: true, towns: true, hide: '.' };
const ERA = (y) => ({ era: y, hide: '.' });
const ALL = [-70, 292, 0.33];

// ---- TODAY: the land at night; the lights come on in the first bar -------------------------------------------------
add('today', 0, JB[4], {}, [-70, 170, 0.33], [-70, 160, 0.315], [
  { type: 'fact', t0: -0.15, t1: JB[4], text: '1.94 BILLION', sub: 'NEARLY 1 IN 4 ON EARTH', size: 170 },
  burst('b0', -0.15, 820, { n: 26, power: 560 }),
], { daylight: [[0, 18.6], [JB[1], 19.4], [JB[3], 21]], flash: [[0, 0.3], [0.35, 0]] });
read('today', 0, JB[4], '1.94 BILLION NEARLY 1 IN 4 ON EARTH');

const SEVEN = [['BANGLADESH', [1030, 440]], ['BHUTAN', [965, 885]], ['INDIA', [-93, 130]], ['MALDIVES', [-731, -1610]], ['NEPAL', [420, 960]], ['PAKISTAN', [-1000, 1080]], ['SRI LANKA', [45, -1400]]];
const T_ONE = JB[10], HB = (JB[8] - JB[4]) / 8, SEV = [1210, -190, 0.265];
add('seven', JB[4], JB[8], { lamps: false }, SEV, SEV, [
  { type: 'points', t0: JB[4], t1: T_ONE, list: SEVEN.map(([, p], i) => ({ at: p, t: JB[4] + i * HB })) },
  { type: 'roll', pos: 'col', t0: JB[4], t1: T_ONE, final: 'ONE MAP.', tf: JB[8], finalSize: 118, cutOut: true, kick: 'SEVEN COUNTRIES', words: SEVEN.map(([n]) => n), tw: SEVEN.map((_, i) => JB[4] + i * HB), perRow: 1, size: 68 },
], { daylight: 22 });

add('one', JB[8], T_ONE, {}, SEV, SEV, [], { daylight: 22, flash: flashAt(JB[8], 0.35, 0.3) });      // the bar: every light on the one map
read('seven', JB[4], T_ONE, 'SEVEN COUNTRIES', ...SEVEN.map(([n]) => n), 'ONE MAP');

// low over the plain towards the snow; then the words in the dark over the bar before the drop, and one black breath
const W0 = 8.2, T_BREATH = T_D - 0.5, wStep = JB[13] - JB[12];
add('board', T_ONE, T_D, BOARD, [PAT[0] - 330, PAT[1] - 40, 1.2], [PAT[0] - 60, PAT[1] + 60, 1.5], [
  { type: 'line', t0: W0, t1: T_BREATH, lines: ['YOU THINK…', 'YOU KNOW…', 'THIS LAND?'], goldLine: 2, fin: 0.5, stagger: wStep * 1.2, cutOut: true, size: 104 },
], { daylight: 17.3, flash: flashAt(T_ONE, 0.25), tilt: [[T_ONE, 40], [T_D, 47]], tiltZ: [[T_ONE, -4], [T_D, 2]],
  dim: [[8.0, 0], [8.45, 0.8]], black: [[T_BREATH - 0.01, 0], [T_BREATH, 1], [T_D, 1]] });
read('you', W0, T_BREATH, 'YOU THINK YOU KNOW THIS LAND');

// ---- THE QUESTION on the drop, then what it is, one picture a beat ------------------------------------------------------
const HEART = [-40, 330], RING = [0, 1, 2, 3].flatMap((i) => [[vb(i), [0, 560, 1080, 1650][i]], [vb(i) + 0.34, [560, 1080, 1650, 2700][i]]]);
add('title', vb(0), vb(4), {}, [-70, 170, 0.33], [-60, 210, 0.375], [
  { type: 'ring', t0: vb(0), t1: vb(4), at: HEART, keys: RING, beats: [0, 1, 2, 3].map(vb) },
  { type: 'quiz', t0: vb(0), t1: vb(8), ts: vb(4), lines: ['WHAT IF THE SUBCONTINENT', 'WERE A GAME OF', 'CIVILIZATION?'], goldLine: 2, cutOut: true, size: 88, sizes: [84, 84, 160], scrim: 'radial-gradient(ellipse 48% 30% at 50% 50%, rgba(3,10,16,.7) 0%, rgba(3,10,16,.5) 60%, rgba(3,10,16,0) 100%)' },
], { daylight: 21.2, rings: { at: HEART, keys: RING }, flash: [[vb(0), 0.6], [vb(0) + 0.4, 0]] });
read('title', vb(0), vb(8), 'WHAT IF THE SUBCONTINENT WERE A GAME OF CIVILIZATION');
add('m_city', vb(4), vb(5), TOWNS, aim([LHR[0] - 10, LHR[1] - 6], 4.2, 0, 60), aim(LHR, 5, 0, 60), [
  { type: 'roll', pos: 'bc', t0: vb(4), t1: vb(8), cutOut: true, words: ['CITIES', 'EMPIRES', 'MONSOON', 'WONDERS'], tw: [4, 5, 6, 7].map(vb), size: 64 },
], { daylight: 19.4, flash: flashAt(vb(4)), tilt: [[0, 30]] });
read('game', vb(4), vb(8), 'CITIES EMPIRES MONSOON WONDERS');
add('m_empires', vb(5), vb(6), ERA(1700), [-60, 300, 0.36], [-60, 300, 0.33], [], { eras: [[vb(5.5), 1550]], flash: flashAt(vb(5)) });
add('m_monsoon', vb(6), vb(7), { month: 6, hide: '.' }, [-70, 260, 0.34], [-70, 280, 0.32], [], { months: [[vb(6), 6], [vb(6.5), 7]], flash: flashAt(vb(6)) });
add('m_wonders', vb(7), vb(8), { range: true }, aim(EV, 1.7, 0, 60), aim(EV, 1.9, 0, 60), [
  { type: 'lamp', t0: vb(7), t1: vb(8), at: EV, r: 300, size: 1.5, room: false }], { daylight: 6.0, flash: flashAt(vb(7)) });

// ---- REWIND ----------------------------------------------------------------------------------------------------------
add('tee-up', vb(8), vb(E_RW), {}, [-60, 300, 0.4], [-60, 280, 0.44], [
  { type: 'quiz', t0: vb(8) + 0.3, t1: vb(E_RW + 3) + 0.3, ts: vb(E_RW) - 0.35, kick: 'TIME TO GO BACK', lines: ['BEFORE THE BRITISH,', 'ONE EMPIRE SPANNED', '86% OF THIS LAND.'], goldLine: 2, size: 100 },
], { daylight: 22, dim: [[vb(8), 0.82]], black: [[vb(8) - 0.001, 1], [vb(8) + 0.3, 1], [vb(8) + 0.301, 0]] });
read('tee-up', vb(8) + 0.3, vb(E_RW + 3) + 0.3, 'TIME TO GO BACK BEFORE THE BRITISH ONE EMPIRE SPANNED 86% OF THIS LAND');
// 28 cuts, as the music has them: 4 on the beat, 8 on the half beat, 16 on the quarter beat; every beat has another empire.
// The counter goes from today straight to 1900. In the last run a year is seen from two or three places.
const ONE = [2024, 1900, 1800, 1700], HALF = [1600, 1550, 1500, 1400, 1300, 1200, 1100, 1000];
const QUART = [900, 900, 800, 800, 640, 640, 640, 500, 500, 500, 400, 400, 150, 150, -100, -100];
const YEARS = [...ONE, ...HALF, ...QUART], steps = [];
{ let e = E_RW; YEARS.forEach((_, i) => { steps.push(e); e += i < 4 ? 1 : i < 12 ? 0.5 : 0.25; }); need(steps.length === 28 && Math.abs(e - E_RE) < 1e-9, 'the run back ends on 250 BCE'); }
[...YEARS, -250].forEach((y) => need(F.years.includes(y), `borders of ${y}`));
need(!YEARS.some((y) => y > 1900 && y < 2024), 'no stop between 1900 and today');
const VIEWS = [[-60, 300, 0.42], [-270, 760, 0.72], [420, 540, 0.8], [-540, 980, 0.8], [-120, 120, 0.7], [680, 380, 0.8], [-780, 820, 0.8], [60, -360, 0.75], [-320, 980, 0.85]];
steps.forEach((s, i) => {
  const [cx, cy, cz] = i < 4 ? VIEWS[0] : VIEWS[1 + (i % 8)], z = i < 4 ? cz + i * 0.03 : cz, y = YEARS[i];
  add('rw_' + i, vb(s), vb(i + 1 < 28 ? steps[i + 1] : E_RE), ERA(y), [cx, cy, z * 1.06], [cx + 15, cy - 8, z], i ? [] : [
    { type: 'rewind', t0: vb(E_RW), t1: vb(E_RE), cutOut: true, kick: 'REWIND', dy: 40, steps: steps.map((s, j) => [vb(s), YEARS[j] < 0 ? `${-YEARS[j]} BCE` : `${YEARS[j]}`, j ? '' : 'SEVEN COUNTRIES']).filter((x, j, a) => !j || a[j - 1][1] !== x[1]) }],
  { tilt: [[vb(E_RW), 0], [vb(E_RW) + 0.45, 34], [vb(E_RE - 0.4), 42], [vb(E_RE), 0]], tiltZ: [[vb(E_RW), 0], [vb(E_RW + 6), -6], [vb(E_RE - 0.4), 4], [vb(E_RE), 0]] });
});
add('mauryas', vb(E_RE), T_STOP, ERA(-250), [-60, 300, 0.36], [-60, 280, 0.31], [
  { type: 'ans', pos: 'c', kick: '250 BCE', kickSize: 56, t0: vb(E_RE), t1: T_STOP, cutOut: true, title: 'THE MAURYAS', size: 150, t1a: vb(E_RE) + 0.5,
    count: { from: 0, to: 86, dec: 0, big: '%', suffix: 'OF THIS LAND', tc: 1.3, odo: true } },
  burst('b4', vb(E_RE), 470, { n: 48, power: 860 }),
], { ease: 'out', flash: [[vb(E_RE), 1], [vb(E_RE) + 0.5, 0]] });
read('mauryas', vb(E_RE), T_STOP, '250 BCE THE MAURYAS 86% OF THIS LAND');

// ---- OLDER: the music stops dead, the bars close; a counter in the black, then one lamp at the true place ------------------
const yrs = (n) => [n.toLocaleString('en-US') + (n >= 100000 ? '+' : ''), 'YEARS AGO'];
const OLDER = [
  { t0: T_STOP, roll: 35.9, reveal: 37.95, t1: 42.6, p: MOHENJO, dx: -330, steps: [[0, '250 BCE'], [0.62, '320 BCE'], [0.86, '500 BCE'], [1.08, '1000 BCE'], [1.28, '1500 BCE'], [1.46, '2000 BCE'], [1.66, '2600 BCE']],
    kick: 'MOHENJO-DARO, PAKISTAN', title: '2600 BCE', l1: 'A SCRIPT NO ONE CAN READ' },
  { t0: 42.6, roll: 42.75, reveal: 44.55, t1: 47.8, p: MEHRGARH, dx: 330, steps: [[0, '2600 BCE'], [0.55, '3000 BCE'], [0.78, '3500 BCE'], [0.98, '4000 BCE'], [1.16, '4500 BCE'], [1.36, '5000 BCE']],
    kick: 'MEHRGARH, BALOCHISTAN, PAKISTAN', title: 'ABOUT 7,000 YEARS AGO', l1: 'THEY DRILLED TEETH', size: 106 },
  { t0: 47.8, roll: 47.95, reveal: 49.75, t1: 53.3, p: F.bhimbetka, dx: 0, steps: [[0, ...yrs(7000)], [0.55, ...yrs(10000)], [0.78, ...yrs(20000)], [0.98, ...yrs(50000)], [1.25, ...yrs(100000)]],
    kick: 'BHIMBETKA, INDIA', title: '100,000+ YEARS AGO', l1: 'SHELTERED EARLY HUMANS', size: 118 },
];
OLDER.forEach((d, i) => {
  add('older_' + i, d.t0, d.t1, { plain: true }, aim(d.p, 1.9, d.dx, -230), aim(d.p, 2.15, d.dx, -230), [
    { type: 'rewind', overBlack: true, cutOut: true, t0: d.roll, t1: d.reveal + 0.05, kick: 'OLDER', steps: d.steps.map(([dt, y, n]) => [d.roll + dt, y, n || '']) },
    { type: 'lamp', t0: d.reveal, t1: d.t1, at: d.p, r: 1000, size: 2, dark: 0.78 },
    { type: 'ans', pos: 'c', noBd: true, dy: 175, t0: d.reveal, t1: d.t1, cutOut: true, kick: d.kick, kickSize: 44, title: d.title, size: d.size || 168, t1a: d.reveal + 0.45, l1: d.l1 },
  ], { bars: i ? [[0, 1]] : [[T_STOP, 0], [T_STOP + 0.6, 1]], black: [[d.t0 - 0.001, 1], [d.reveal, 1], [d.reveal + 0.6, 0], [d.t1 - 0.4, 0], [d.t1, 1]] });
  read('older_' + i, d.reveal + 0.3, d.t1 - 0.2, d.kick, d.title, d.l1);
});

// ---- THE LAND RUNS BACKWARDS (drift second -> million years: films.cjs MA; 0.9 = 140, 4.6 = 66, 7 = the strike, 11 = today) ------------
const T_STILL = 53.3, T_RV0 = 54.25, T_RV1 = 57.3, T_LINE = T_N - 0.25, T_NORTH = T_LINE + 1.8, T_VOLC = T_NORTH + 1.5, T_CALM = 65.25, T_HIM = nv(4);
const T_X = 55.0;                                       // the land pulls out of Asia for a whole second, then the years run
const BACK = [[T_RV0, 11], [T_X, 7.15, -1.2], [T_X + 1, 5.95, -1.6], [T_RV1, 0.9]], VIEW = [1.3, 200, 280];
const FORTH = [[T_N, 0.9], [T_NORTH, 2.55], [T_VOLC, 4.65], [T_CALM, 5.4], [T_IMP, 7.0, 3.2]];
const AFTER = [[T_IMP, 7.0], [T_HIM, 11]];
const MA = [[0, 140], [1.4, 125], [2.6, 88], [4.6, 66], [5.9, 55], [7, 50], [8.6, 30], [10.2, 8], [11, 0]];
const NAMES = { hide: '^(?!(ASIA|AFRICA)$)' };
// about how long ago: rises to 140 by tens, falls again, stands at 66 while the volcanoes erupt and at 50 while it hits Asia
const mya = [];
{
  const when = (keys, a, b, v, up) => { for (let t = a; t < b; t += 1 / 60) if ((smooth(MA, smooth(keys, t)) >= v) === up) return +t.toFixed(3); return b; };
  const put = (t, v) => mya.push([t, String(v), 'MILLION YEARS AGO']);
  for (let v = 10; v < 140; v += 10) put(when(BACK, T_RV0, T_RV1, v, true), v);
  put(T_RV1, 140);
  for (let v = 130; v >= 70; v -= 10) put(when(FORTH, T_N, T_VOLC, v, false), v);
  put(T_VOLC, 66); put(when(FORTH, T_CALM, T_IMP, 60, false), 60); put(T_IMP, 50);
  mya.forEach((s, i) => need(!i || s[0] >= mya[i - 1][0], 'the counter runs in order'));
}
add('still', T_STILL, T_RV0, { plain: true }, ALL, ALL, [
  { type: 'line', overBlack: true, t0: T_STILL + 0.1, t1: T_RV0 + 0.55, lines: ['OLDER STILL.'], goldLine: 0, fin: 0.45, fout: 0.4 },
], { bars: [[0, 1]], black: [[0, 1]] });
read('still', T_STILL + 0.1, T_RV0 + 0.35, 'OLDER STILL');
const LOW = { dy: -52 };                                // words at the foot stand clear of the lower bar
add('back', T_RV0, T_RV1, { ...NAMES, still: true }, ALL, ALL, [
  { type: 'rewind', pos: 't', t0: mya[0][0], t1: nv(2), cutOut: true, kick: 'ABOUT', steps: mya },
], { bars: [[0, 1]], drift: BACK, driftView: [[T_RV0, 1, 0, 0], [55.9, 1, 0, 0], [56.7, ...VIEW], [T_RV1, ...VIEW]], black: [[T_RV0, 1], [T_RV0 + 0.7, 0]] });
add('bottom', T_RV1, T_N, NAMES, ALL, ALL, [
  { type: 'line', dy: 160, t0: T_RV1 + 0.05, t1: T_LINE, lines: ['THIS LAND LAY', 'BESIDE AFRICA.'], goldLine: 1, fin: 0.6, fout: 0.3, size: 96 },
  { type: 'line', dy: 160, t0: T_LINE, t1: T_NORTH, lines: ['NOW PLAY IT FORWARD.'], goldLine: 0, goldSize: 104, fin: 0.4, fout: 0.25 },
], { bars: [[0, 1]], drift: [[T_RV1, 0.9], [T_N, 0.9]], driftView: [[T_RV1, ...VIEW], [T_N, 1.38, 210, 300]], dim: [[T_RV1, 0], [T_RV1 + 0.6, 0.38], [T_N, 0.38]] });
read('africa', T_RV1 + 0.05, T_LINE, 'THIS LAND LAY BESIDE AFRICA'); read('forward', T_LINE, T_NORTH, 'NOW PLAY IT FORWARD');
add('forth', T_N, T_IMP, NAMES, ALL, ALL, [
  { type: 'fact', ...LOW, t0: T_NORTH, t1: T_VOLC, text: 'IT RACED NORTH', size: 140 },
  { type: 'fact', ...LOW, t0: T_VOLC, t1: T_CALM, text: 'VOLCANOES ERUPTED', sub: 'THE DINOSAURS DIED', size: 124 },
], { bars: [[0, 1]], drift: FORTH, driftView: [[T_N, 1.38, 210, 300], [T_NORTH, 1.15, 90, 60], [T_VOLC, 1.12, 0, -70], [T_CALM, 1.12, 0, -70], [T_IMP, 1, 0, 0]], dim: [[T_N, 0.38], [T_NORTH, 0]] });
read('north', T_NORTH, T_VOLC, 'IT RACED NORTH'); read('volcanoes', T_VOLC, T_CALM, 'VOLCANOES ERUPTED THE DINOSAURS DIED');
add('strike', T_IMP, T_HIM, NAMES, ALL, ALL, [
  { type: 'fact', t0: T_IMP, t1: nv(2), text: 'IT HIT ASIA', size: 170 },
  { type: 'fact', t0: nv(2), t1: T_HIM, text: 'THE HIMALAYAS ROSE', size: 130 },
  burst('b7', T_IMP, 430, { n: 48, power: 900 }),
], { drift: AFTER, bars: [[T_IMP, 1], [T_IMP + 0.3, 0]], flash: [[T_IMP - 0.02, 0], [T_IMP, 0.85], [T_IMP + 0.45, 0], [nv(2) - 0.001, 0], [nv(2), 0.3], [nv(2) + 0.2, 0]] });
read('hit', T_IMP, nv(2), 'IT HIT ASIA'); read('rose', nv(2), T_HIM, 'THE HIMALAYAS ROSE');

// ---- one short fact a bar ----------------------------------------------------------------------------------------------
const card = (name, b, setup, from, to, w, items, o) => {
  add(name, nv(b), nv(b + 4), setup, from, to, [...items, { type: 'fact', t0: nv(b), t1: nv(b + 4), ...w }], { flash: flashAt(nv(b), 0.4, 0.22), ...o });
  read(name, nv(b), nv(b + 4), w.kick, w.text, w.sub);
};
const SKY = { dy: -590, noBd: true };                   // these words stand in the dark sky over the snow line
card('everest', 4, { range: true }, aim(EV, 1.62, 115, 259), aim(EV, 1.83, 57, 248), { kick: 'NEPAL', text: 'EVEREST', sub: 'ITS TOP WAS ONCE SEABED', size: 160, ...SKY },
  [{ type: 'lamp', t0: nv(4), t1: nv(8), at: EV, r: 300, size: 1.5, room: false }], { daylight: [[nv(4), 5.72], [nv(8), 6.08]] });
card('gangkhar', 8, { range: true }, aim(GANGKHAR, 2.3, -90, 230), aim(GANGKHAR, 2.6, -40, 250), { kick: 'THE HIGHEST MOUNTAIN', text: 'NEVER CLIMBED', sub: 'GANGKHAR PUENSUM, BHUTAN', size: 150, ...SKY },
  [{ type: 'lamp', t0: nv(8), t1: nv(12), at: GANGKHAR, r: 260, size: 1.3, room: false }], { daylight: [[nv(8), 17.5], [nv(12), 18.0]] });
card('maldives', 12, { plain: true }, aim(MLE, 0.8, 0, -190), aim(MLE, 0.86, 0, -190), { kick: 'MALDIVES', text: 'THE LOWEST COUNTRY', sub: 'ON EARTH', size: 118 },
  [{ type: 'points', t0: nv(12), t1: nv(16), list: [{ at: MLE, t: nv(13) }] }], {});
card('dhaka', 16, BOARD, aim(DHA, 2.6, 0, -110), aim(DHA, 3.3, 0, -110), { kick: 'BANGLADESH', text: '“BOSON”', sub: 'NAMED AFTER BOSE · DHAKA, 1924', size: 150 },
  [], { daylight: 21, tilt: [[nv(16), 22], [nv(20), 30]], tiltZ: [[nv(16), 5], [nv(20), -4]] });
need(Math.abs(nv(20) - T_M7) < 1e-9, 'the facts fill the groove');

// ---- YOUR CITY: the lights go out; one city of every country lights up on the drum fills; the last hit: all the lights ----------
add('people', T_M7, T_GAP, {}, ALL, [-70, 284, 0.323], [{ type: 'fact', t0: T_M7, t1: T_GAP, text: '1.94 BILLION', sub: 'PEOPLE', size: 170 }], { daylight: 22, flash: flashAt(T_M7, 0.5, 0.3) });
read('people', T_M7, T_GAP, '1.94 BILLION PEOPLE');
add('yourcity', T_GAP, T_M8, {}, [-70, 284, 0.323], [-70, 280, 0.32], [
  { type: 'line', t0: T_GAP, t1: T_M8, lines: ['YOUR CITY', 'IS ON THIS MAP.'], goldLine: 1, fin: 0.35, cutOut: true, size: 100 }], { daylight: 22, dim: [[T_GAP, 0], [T_GAP + 0.25, 0.72]] });
const PINS = [['Lahore', 'LAHORE', 'l'], ['Delhi', 'DELHI', 'l'], ['Kathmandu', 'KATHMANDU', 'u', 120], ['Thimphu', 'THIMPHU', 'r'], ['Dhaka', 'DHAKA', 'r'], ['Colombo', 'COLOMBO', 'r'], ['Malé', 'MALÉ', 'l']];
const T_PINS1 = n8(8), T_PULL = n8(12), PC = [150, -190, 0.29];
const pins = PINS.map(([n, label, side, lx], i) => { const p = at(n); return { x: p[0], y: p[1], label, side, lx, t: n8(i) }; });
add('pins', T_M8, T_PINS1, { lamps: false }, PC, [150, -190, 0.298], [{ type: 'pins', t0: T_M8, t1: T_PINS1, cutOut: true, kick: 'YOUR CITY IS ON THIS MAP', pins }], { daylight: 22 });
read('your city', T_GAP, T_PINS1, 'YOUR CITY IS ON THIS MAP');
// "the one you've heard the most about": another city at night on every beat, its name beside it
[['Lahore', 'LAHORE'], ['Colombo', 'COLOMBO', 6.2, -430], ['Kathmandu', 'KATHMANDU'], ['Delhi', 'DELHI']].forEach(([c, label, z = 2.6, dx = 0], i) => {
  const t0 = n8(8 + i), t1 = n8(9 + i), p = at(c);
  add('city_' + i, t0, t1, BOARD, aim(p, z, dx, -270), aim(p, z * 1.07, dx, -270), [
    { type: 'pins', t0, t1, cutOut: true, back: true, size: 58, pins: [{ x: p[0], y: p[1], label, side: 'r', lx: 14, t: t0 }] }, ...(i ? [] : [
      { type: 'line', dy: 90, t0: T_PINS1, t1: T_HIT, lines: ["AND THE ONE YOU'VE", 'HEARD THE MOST ABOUT.'], goldLine: 1, fin: 0.4, cutOut: true, size: 84, goldSize: 96 }])],
  { daylight: 21, dim: [[t0, 0.2]], flash: flashAt(t0, 0.18, 0.12) });
});
read('heard', T_PINS1, T_HIT, "AND THE ONE YOU'VE HEARD THE MOST ABOUT.");
add('pull', T_PULL, T_HIT, { lamps: false }, [-70, 300, 0.5], [1950, -240, 0.236], [], { ease: 'out', daylight: 22, tilt: [[T_PULL, 30], [T_HIT, 0]] });
add('end', T_HIT, T_END, {}, [1950, -240, 0.236], [1950, -240, 0.23], [
  burst('b8', T_HIT, 470, { n: 48, power: 900, x: 1400 }),
  { type: 'end', t0: T_HIT, t1: T_END + 1, title: 'YOUR TURN.', titlePx: 120, dx: 440, noBd: true, noEmblem: true, tag: ['Share what surprised you.'], tagPx: 50, tw: [T_HIT + 0.55], creditsPx: 28,
    cta: 'SUBCONTINENT CIV<br><span class="url" style="margin:26px 0 0">maps.mmahad.com</span>', tcta: T_HIT + 0.3, tc: T_HIT + 1.0,
    credits: ['<span class="lbl">Music</span>“Jalandhar”, “Dhaka”, “Naraina”, “Ambush”, “Mountain Emperor”,', '“Sneak ’n Get Caught” by Kevin MacLeod (incompetech.com), CC BY 4.0, edited',
      '<span class="lbl">Map</span>© OpenStreetMap contributors'] },
], { daylight: 22, flash: [[T_HIT - 0.001, 0], [T_HIT, 1], [T_HIT + 0.6, 0]],
  black: [[T_FADE, 0], [T_FADE + 0.6, 0.12], [T_FADE + 1.2, 0.4], [T_FADE + 1.7, 0.78], [T_END - 0.08, 1]] });
read('end', T_HIT, T_FADE + 1, 'YOUR TURN Share what surprised you SUBCONTINENT CIV maps.mmahad.com');

const short = reading.filter(([, has, , want]) => has + 0.05 < want);
if (short.length) console.log('short to read:\n  ' + short.map(([id, a, n, b]) => `${id}: ${n} words in ${a} s, wants ${b} s`).join('\n  '));
module.exports = {
  films: true, gold: true, mixer: 'mix_audio.py', FPS, T_END, T_HIT, T_CUT: T_D, shots, poster: vb(3), clock: '2026-03-21T06:00:00Z', view: { w: 1920, h: 1080, dpr: 1 },
  facts: { drop: +T_D.toFixed(2), stop: +T_STOP.toFixed(2), strike: +T_IMP.toFixed(2), last: +T_HIT.toFixed(2) },
  audio: M.audio({ steps, reveals: OLDER.map((d) => d.reveal), dock: T_RV1 }),
};
