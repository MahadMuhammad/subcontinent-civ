// The feed film for X: 4:5, about 28 s, understood without sound. One thought: this land was an island, it hit Asia, and
// tonight your city is one of its lights. Music: "Naraina" alone; every cut stands on its beat (films.cjs).
const { BEAT, piece, smooth, reading, facts } = require('./films.cjs');
const F = facts(), DHAKA = F.at('Dhaka'), EVEREST = F.everest;
const FPS = 30, T_END = 28.6;
const HIT = 4 * BEAT, k = (i) => HIT + i * BEAT;       // the strike is four beats in: two of swell, two of silence
const LAND = [-61, -200, 0.15];                        // the whole land, the seven countries, room for words under it
const PUSH = [-40, -160, 0.158];

const D1 = [[0, 5.6, 0.75], [2 * BEAT, 6.55], [HIT, 7.0, 0.3]];
const D2 = [[HIT, 7.0, 1], [k(1.6), 8.0], [k(5), 9.0, 0.2]];
const NIGHT = [[k(9), 17.6], [k(17.2), 20.0]];
const big = (y) => ({ y, in: 0.12, out: 0.1 });

const shots = [
  { name: 'island', t0: 0, t1: k(0), cam: { from: LAND, to: LAND }, drift: D1, driftView: [[0, 1.0, 0, -62]], setup: { hide: '^(?!ASIA$)' }, items: [
    { type: 'title', t0: 0, t1: k(0), y: 0.835, lines: [{ text: '60 MILLION YEARS AGO', size: 40, k: 1 }, { text: 'THIS WAS', size: 116, gap: 10 }, { text: 'AN ISLAND.', size: 116 }] }] },
  { name: 'strike', t0: k(0), t1: k(5), cam: { from: LAND, to: LAND }, drift: D2, driftView: [[0, 1.0, 0, -62]], setup: { hide: '^(?!ASIA$)' }, items: [
    { type: 'title', t0: k(1), t1: k(5), y: 0.855, out: 0.1, lines: [{ text: 'IT HIT ASIA.', size: 128 }] }] },
  // the whole snow line at first light, one lamp on the true summit; a slow push towards it while the sun comes along the range
  { name: 'everest', t0: k(5), t1: k(9), cam: { from: [EVEREST[0] + -75.6 / 0.86, EVEREST[1] + 135 / 0.86, 0.86], to: [EVEREST[0] + -54 / 0.98, EVEREST[1] + 121.5 / 0.98, 0.98], ease: 'linear' }, daylight: [[k(5), 5.72], [k(9), 6.08]], setup: { range: true }, items: [
    { type: 'lamp', t0: k(5), t1: k(9), at: EVEREST, r: 300, size: 1.5, room: false },
    { type: 'title', t0: k(5), t1: k(9), y: 0.19, lines: [{ text: 'THE TOP OF EVEREST', size: 74 }, { text: 'WAS SEABED.', size: 116, gap: 8, at: k(6.5) }] }] },
  { name: 'dusk', t0: k(9), t1: k(17), cam: { from: LAND, to: LAND }, daylight: NIGHT, items: [
    { type: 'title', t0: k(12.5), t1: k(17), ...big(0.875), lines: [{ text: 'NEARLY 1 IN 4 HUMANS', size: 70 }, { text: 'LIVES HERE NOW.', size: 70, gap: 6 }] }] },
  { name: 'lights', t0: k(17), t1: k(21), cam: { from: LAND, to: PUSH, ease: 'linear' }, daylight: 22, items: [
    { type: 'title', t0: k(17), t1: k(21), y: 0.875, lines: [{ text: 'WHICH LIGHT', size: 100 }, { text: 'IS YOURS?', size: 100 }] }] },
  { name: 'city', t0: k(21), t1: k(29), cam: { from: PUSH, to: PUSH }, daylight: 22, home: { city: 'Dhaka', at: k(21), size: 1.6, bottom: 14, insets: { top: 50, left: 0, right: 0, bottom: 320 }, speed: 1 } },
  { name: 'address', t0: k(29), t1: T_END, cam: { from: LAND, to: [-61, -200, 0.146], ease: 'linear' }, daylight: 22, items: [
    { type: 'title', t0: k(29), t1: T_END, y: 0.865, lines: [{ text: 'FIND YOUR CITY.', size: 92 }, { text: 'maps.mmahad.com', size: 78, i: 1, gap: 4 }, { text: 'Music: Kevin MacLeod, CC BY 4.0 · Map data © OpenStreetMap contributors', size: 25, i: 1, gap: 14 }] }] },
];
const short = reading(shots);
if (short.length) console.log('too short to read:\n  ' + short.join('\n  '));

module.exports = {
  films: true, FPS, T_END, T_HIT: k(29), shots, poster: 0, clock: '2026-03-21T06:00:00Z', view: { w: 540, h: 675, dpr: 2 },
  facts: { strike: HIT, last: k(29), short },
  audio: {
    clips: [
      piece(-53, -51, 0, { in: 0.05, out: 0.09 }),
      piece(-49, -40, k(0), { out: 0.03 }),                 // the great hit and three bars
      piece(-24, -20, k(9), { tail: 0.55, out: 0.5 }),      // the same bar sixteen beats on: it leads into the track's own drop-out
      piece(-4, 4, k(13), { in: 0.06, out: 0.03 }),         // the quiet bar, and everything comes back with the lights
      piece(24, 32, k(21), { tail: 8 }),                    // the last two bars, the last hit, its own decay
      { sfx: 'boom-1', at: k(0), db: -3, lp: 700 },
    ],
    still: [[2 * BEAT + 0.14, HIT - 0.03]],
    endFade: 0.8,
  },
};
