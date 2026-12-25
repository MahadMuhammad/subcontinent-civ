// The feed film for X: 4:5, 30 s, understood without sound, the same film as the full one in small: gold titles, the years
// run back on the beat, the drop, the lights, "Your turn." It opens on the island, goes silent, and strikes.
// Music: "Naraina" alone; every cut stands on its beat (films.cjs). The strike is k(0), its bars start at k(1), k(5), ...
const { BEAT, piece, facts } = require('./films.cjs');
const F = facts(), { need, at } = F;
const FPS = 30, T_END = 30;
const HIT = 4 * BEAT, k = (i) => HIT + i * BEAT;       // two beats of swell, two of silence
const LAND = [-61, -600, 0.28];                       // the whole land, room for words under it
const fact = (t0, t1, text, size, o = {}) => ({ type: 'fact', t0, t1, text, size, bdH: 560, ...o });
const flashAt = (t, a = 0.4, d = 0.2) => [[t - 0.001, 0], [t, a], [t + d, 0]];
const burst = (t, y, seed) => ({ type: 'burst', t0: t, t1: t + 1.4, x: 540, y, n: 40, power: 620, seed });
const NAMES = { hide: '^(?!ASIA$)' }, VIEW = [[0, 1.0, 0, -165]];
const shots = [], add = (name, t0, t1, setup, from, to, items = [], o = {}) => shots.push({ name, t0, t1, setup, cam: { from, to: to || from, ease: 'linear' }, items, ...o });

add('island', 0, k(0), NAMES, LAND, LAND, [
  fact(-2, k(0), 'THIS WAS<br>AN ISLAND.', 132, { kick: '<span style="font-size:52px;letter-spacing:.13em;color:#e8f1ec">65 MILLION YEARS AGO</span>' })], { drift: [[0, 4.8, 0.7], [2 * BEAT, 6.1], [HIT, 7.0, 0.5]], driftView: VIEW });
add('strike', k(0), k(5), NAMES, LAND, LAND, [
  fact(k(0), k(3), 'IT HIT ASIA', 132, { kick: '<span style="font-size:36px">ABOUT 50 MILLION YEARS AGO</span>' }), fact(k(3), k(5), 'THE HIMALAYAS<br>ROSE', 98), burst(k(0), 470, 7013),
], { drift: [[k(0), 7.0], [k(5), 10.6]], driftView: VIEW, flash: [[k(0) - 0.02, 0], [k(0), 0.85], [k(0) + 0.45, 0], [k(3) - 0.001, 0], [k(3), 0.3], [k(3) + 0.2, 0]] });

// the years run back: 3 on the beat, 6 on the half beat, 8 on the quarter beat; every beat has another empire
const YEARS = [2024, 1900, 1800, 1700, 1550, 1500, 1400, 1300, 1200, 1000, 1000, 800, 800, 640, 500, 400, 150], steps = [];
{ let e = 5; YEARS.forEach((y, i) => { need(F.years.includes(y), `borders of ${y}`); steps.push(e); e += i < 3 ? 1 : i < 9 ? 0.5 : 0.25; }); need(Math.abs(e - 13) < 1e-9, 'the run back ends on the bar'); }
const VIEWS = [[-60, 200, 0.4], [-200, 700, 0.62], [380, 500, 0.7], [-500, 880, 0.7], [-120, 60, 0.62], [560, 380, 0.7], [-700, 760, 0.7], [0, -360, 0.66], [-300, 900, 0.72]];
steps.forEach((s, i) => {
  const [cx, cy, z] = VIEWS[i < 3 ? 0 : 1 + (i % 8)];
  add('rw_' + i, k(s), k(steps[i + 1] ?? 13), { era: YEARS[i], hide: '.' }, [cx, cy, z * 1.05], [cx + 12, cy - 8, z], i ? [] : [
    { type: 'rewind', t0: k(5), t1: k(13), cutOut: true, kick: 'REWIND', steps: steps.map((s, j) => [k(s), `${YEARS[j]}`, j ? '' : 'SEVEN COUNTRIES']).filter((x, j) => !j || YEARS[j] !== YEARS[j - 1]) }],
  { tilt: [[k(5), 0], [k(5.6), 30], [k(12.6), 38], [k(13), 0]], tiltZ: [[k(5), 0], [k(9), -6], [k(12.6), 4], [k(13), 0]], flash: i < 3 ? flashAt(k(s), 0.22, 0.15) : null });
});
add('mauryas', k(13), k(17), { era: -250, hide: '.' }, [-60, 100, 0.34], [-60, 90, 0.318], [
  { type: 'ans', pos: 'c', kick: '250 BCE', kickSize: 50, t0: k(13), t1: k(17), cutOut: true, title: 'THE MAURYAS', size: 108, t1a: k(13) + 0.35, count: { from: 0, to: 86, dec: 0, big: '%', suffix: 'OF THIS LAND', tc: 0.9, odo: true } }, burst(k(13), 600, 911),
], { flash: [[k(13), 1], [k(13) + 0.5, 0]] });

// the quiet bar in the dark: the first two cities light up on its two low notes, the others on the drums; the last hit: all the lights
const PINS = [['Lahore', 'l'], ['Delhi', 'l'], ['Kathmandu', 'u', 40], ['Thimphu', 'r'], ['Dhaka', 'r'], ['Colombo', 'r'], ['Malé', 'l']];
const PIN_AT = [18, 19, 21, 22, 24, 25, 27];
const NEAR = [-20, -590, 0.288], mid = (u) => LAND.map((v, i) => v + (NEAR[i] - v) * u);     // a slow push in from the first frame of the hush
add('yourcity', k(17), k(21), { lamps: false }, LAND, mid(1 / 3), [fact(k(17), k(29), 'YOUR CITY<br>IS ON THIS MAP.', 96)], { daylight: 22, dim: [[k(17), 0.35], [k(18), 0.35], [k(21), 0]] });
add('pins', k(21), k(29), { lamps: false }, mid(1 / 3), NEAR, [
  { type: 'pins', t0: k(17), t1: k(29), cutOut: true, size: 36, pins: PINS.map(([n, side, lx], i) => { const p = at(n); return { x: p[0], y: p[1], label: n.toUpperCase(), side, lx, t: k(PIN_AT[i]) }; }) }], { daylight: 22 });
add('end', k(29), T_END, {}, NEAR, LAND, [
  fact(k(29), T_END + 1, 'YOUR TURN.', 124, { kick: 'SUBCONTINENT CIV', sub: '<span style="font-size:66px;color:#ffe9b0;letter-spacing:.02em">maps.mmahad.com</span><br><span style="font:600 23px/1.5 TrlCinzel;letter-spacing:.04em;opacity:.8;display:inline-block;margin-top:14px">Music: “Naraina”, “Mountain Emperor” by Kevin MacLeod<br>(incompetech.com), CC BY 4.0, edited<br>Map data © OpenStreetMap contributors</span>', dy: 40 }), burst(k(29), 520, 4021),
], { daylight: 22, flash: [[k(29) - 0.001, 0], [k(29), 1], [k(29) + 0.6, 0]], black: [[T_END - 0.7, 0], [T_END - 0.05, 1]] });

module.exports = {
  films: true, gold: true, FPS, T_END, T_HIT: k(29), shots, poster: 0, clock: '2026-03-21T06:00:00Z', view: { w: 1080, h: 1350, dpr: 1 },
  facts: { strike: HIT, last: k(29) },
  audio: {
    clips: [
      piece(-53, -51, 0, { in: 0.05, out: 0.09 }),
      piece(-49, -36, k(0), { out: 0.03 }),                 // the great hit, three bars of groove under the run back
      piece(-24, -20, k(13), { tail: 0.55, out: 0.5 }),     // the Mauryas: the bar that leads into the track's own drop-out
      piece(-4, 4, k(17), { in: 0.06, out: 0.03 }),         // the quiet bar, and everything comes back with the first city
      piece(28, 32, k(25), { tail: 8 }),                    // the last bar, the last hit, its own decay
      { sfx: 'boom-1', at: k(0), db: -3, lp: 700 }, { sfx: 'boom-1', at: k(13), db: -8, lp: 600 },
    ],
    still: [[2 * BEAT + 0.14, HIT - 0.03]],
    endFade: 0.8,
  },
};
