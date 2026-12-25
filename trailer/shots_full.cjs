// The full film: 16:9, about 78 s. One thought: this land was not always here. Back through the years in the dark, the
// strike, the empires, the seven countries, tonight's lights, one home. Music: "Dhaka", then "Naraina" (films.cjs).
const { BEAT, piece, smooth, maKeys, reading, facts } = require('./films.cjs');
const F = facts(), EV = F.everest;
const FPS = 30, T_END = 78.5;
const HIT = 40, k = (i) => HIT + i * BEAT;             // Naraina's great hit
const LAND = [1230, 105, 0.193];                       // the whole land on the left, words on the right; the camera stays
const X = 0.59;                                        // where the words start
const MOHENJO = [-1156, 868], MEHRGARH = [-1190, 1101];

const BACK = [[24.2, 11, -0.6], [25.6, 9.2], [27.4, 5], [29.05, 0, 0]];
const FORTH = [[k(-10), 0, 0], [k(-8.6), 1.2], [k(-5), 4.3], [k(-2), 6.6, 0.45], [k(0), 7.0, 0.2]];
const AFTER = [[k(0), 7.0, 1], [k(1.6), 8.0], [k(5), 9.0, 0.2]];
// the drifting land stands a little lower while there are words above it, and comes closer in the silence
const WIDE = [[24.2, 1, 0, 0], [26, 0.94, 0, 44], [k(-2.6), 0.94, 0, 44], [k(0), 1, 0, 0]];
const NIGHT = [[k(21), 16.75], [k(33), 20.2]];
// the borders change every half beat; the years between 1900 and today are left out
const RACE = [-100, 400, 800, 1000, 1500, 1700, 1900, 2024];
RACE.forEach((y) => F.need(F.years.includes(y), `borders of ${y}`));
const yr = (y) => (y < 0 ? `${-y} BCE` : y === 2024 ? 'TODAY' : `${y}`);
const left = (y, lines, o = {}) => ({ type: 'title', align: 'left', x: X, y, lines, ...o });
const NAMES = [['PAKISTAN', [-1060, 990], 38], ['INDIA', [-180, 330], 64], ['NEPAL', [330, 1210], 36], ['BHUTAN', [1060, 1130], 36], ['BANGLADESH', [1130, 170], 36], ['SRI LANKA', [640, -1300], 36], ['MALDIVES', [-1180, -1560], 36]];

const shots = [
  { name: 'tonight', t0: 0, t1: 9.0, cam: { from: LAND, to: LAND }, daylight: 22, black: [[6.1, 0], [6.4, 1]], items: [
    left(0.5, [{ text: 'NEARLY', size: 86 }, { text: '1 IN 4 HUMANS', size: 86 }, { text: 'LIVES HERE.', size: 86 }], { t0: 0, t1: 3.6 }),
    { type: 'iris', at: { city: 'Dhaka' }, t0: 3.6, t1: 9.0, keys: [[3.6, 7000], [3.601, 1900], [3.7, 1050], [4.2, 1000], [4.28, 640], [4.8, 610], [4.88, 330], [5.4, 310], [5.48, 62], [6.4, 56]] },
    { type: 'title', t0: 6.4, t1: 9.0, in: 0.35, out: 0.2, lines: [{ text: 'THIS LAND', size: 118 }, { text: 'WAS NOT ALWAYS HERE.', size: 118 }] }] },
  { name: 'count-1', t0: 9.0, t1: 10.4, cam: { from: LAND, to: LAND }, black: [[0, 1]], items: [
    { type: 'count', t0: 9.0, t1: 10.4, y: 0.5, size: 230, small: 54, step: 10, line: 'YEARS AGO', keys: [[9.0, 100], [9.5, 900], [10.05, 4500], [10.4, 4500]], plus: [] }] },
  { name: 'mohenjo-daro', t0: 10.4, t1: 13.4, cam: { from: [MOHENJO[0] - 60, MOHENJO[1] + 10, 1.75], to: [MOHENJO[0] - 45, MOHENJO[1] + 5, 1.95], ease: 'linear' }, dim: [[10.4, 0.42]], items: [
    { type: 'title', t0: 10.4, t1: 13.4, lines: [{ text: 'MOHENJO-DARO, PAKISTAN', size: 48, k: 1 }, { text: 'A SCRIPT', size: 122, gap: 14 }, { text: 'NO ONE CAN READ', size: 122 }] }] },
  { name: 'count-2', t0: 13.4, t1: 14.7, cam: { from: LAND, to: LAND }, black: [[0, 1]], items: [
    { type: 'count', t0: 13.4, t1: 14.7, y: 0.5, size: 230, small: 54, step: 10, line: 'YEARS AGO', keys: [[13.4, 4500], [14.35, 7500]], plus: [[14.35, 99]] }] },
  { name: 'mehrgarh', t0: 14.7, t1: 17.5, cam: { from: [MEHRGARH[0] - 20, MEHRGARH[1] - 20, 1.9], to: [MEHRGARH[0] - 10, MEHRGARH[1] - 14, 2.1], ease: 'linear' }, dim: [[14.7, 0.6]], items: [
    { type: 'title', t0: 14.7, t1: 17.5, lines: [{ text: 'MEHRGARH, PAKISTAN', size: 48, k: 1 }, { text: 'THEY DRILLED TEETH', size: 122, gap: 14 }] }] },
  { name: 'count-3', t0: 17.5, t1: 19.3, cam: { from: LAND, to: LAND }, black: [[0, 1]], items: [
    { type: 'count', t0: 17.5, t1: 19.3, out: 0.3, y: 0.5, size: 230, small: 54, step: 100, line: 'YEARS AGO', keys: [[17.5, 7500], [18.0, 22000], [18.55, 100000]], plus: [[18.55, 99]] }] },
  { name: 'fire', t0: 19.3, t1: 23.0, cam: { from: LAND, to: LAND }, black: [[0, 1]], items: [
    { type: 'ember', t0: 19.4, t1: 23.0, in: 0.5, out: 0.35, y: 0.4 },
    { type: 'title', t0: 20.55, t1: 23.0, in: 0.35, out: 0.35, y: 0.68, lines: [{ text: 'BHIMBETKA, INDIA', size: 48, k: 1 }, { text: 'EARLY HUMANS SHELTERED HERE', size: 88, gap: 10 }] }] },
  { name: 'older', t0: 23.0, t1: 24.2, cam: { from: LAND, to: LAND }, black: [[0, 1]], items: [
    { type: 'title', t0: 23.1, t1: 24.2, in: 0.2, lines: [{ text: 'OLDER STILL.', size: 130 }] }] },
  { name: 'back', t0: 24.2, t1: k(-10), cam: { from: LAND, to: LAND }, drift: BACK, driftView: WIDE, setup: { hide: '^(?!(ASIA|AFRICA)$)' }, black: [[24.2, 0.6], [24.7, 0]], items: [
    { type: 'count', t0: 24.2, t1: k(-2), out: 0.15, x: 0.845, y: 0.36, size: 150, small: 36, kick: 'ABOUT', line: 'MILLION YEARS AGO', keys: [...maKeys(BACK, 24.2, k(-10) - 0.1), ...maKeys(FORTH, k(-10), k(-2))] },
    { type: 'title', t0: 29.2, t1: k(-10), in: 0.25, out: 0.2, y: 0.115, lines: [{ text: 'IT LAY BESIDE AFRICA.', size: 112 }] }] },
  { name: 'forth', t0: k(-10), t1: k(0), cam: { from: LAND, to: LAND }, drift: FORTH, driftView: WIDE, setup: { hide: '^(?!(ASIA|AFRICA)$)' }, items: [
    { type: 'title', t0: k(-6), t1: k(-2), in: 0.25, out: 0.2, y: 0.115, lines: [{ text: 'IT BECAME AN ISLAND.', size: 112 }] }] },
  { name: 'strike', t0: k(0), t1: k(5), cam: { from: LAND, to: LAND }, drift: AFTER, setup: { hide: '^(?!(ASIA|AFRICA)$)' }, items: [
    { type: 'title', t0: k(1), t1: k(5), y: 0.84, lines: [{ text: 'IT HIT ASIA.', size: 170 }] }] },
  { name: 'everest', t0: k(5), t1: k(9), cam: { from: [EV[0] - 14, EV[1] + 27, 3.7], to: [EV[0] - 24, EV[1] + 25, 3.95], ease: 'linear' }, items: [
    { type: 'title', t0: k(5), t1: k(9), y: 0.2, lines: [{ text: 'THE TOP OF EVEREST', size: 118 }, { text: 'WAS SEABED.', size: 118, at: k(6.5) }] }] },
  { name: 'mauryas', t0: k(9), t1: k(13), cam: { from: LAND, to: LAND }, setup: { era: -250, hide: '.' }, items: [
    left(0.5, [{ text: '250 BCE', size: 46, k: 1 }, { text: 'THE MAURYAS', size: 88, gap: 12 }, { text: '86%', size: 200, at: k(10) }, { text: 'OF THIS LAND', size: 80, at: k(10) }], { t0: k(9), t1: k(13) })] },
  { name: 'borders', t0: k(13), t1: k(17), cam: { from: LAND, to: LAND }, setup: { era: RACE[0], hide: '.' }, eras: RACE.map((y, i) => [k(13 + i / 2), y]), items:
    RACE.map((y, i) => left(0.5, [{ text: yr(y), size: 150 }], { t0: k(13 + i / 2), t1: k(13.5 + i / 2), flash: 1 })) },
  { name: 'seven', t0: k(17), t1: k(21), cam: { from: LAND, to: LAND }, daylight: 'day', items: [
    { type: 'names', t0: k(17), t1: k(23), out: 0.7, list: NAMES.map(([name, at, size], i) => ({ name, at, size, t: k(17 + i / 2) })) },
    left(0.5, [{ text: 'SEVEN', size: 150 }, { text: 'COUNTRIES', size: 104 }], { t0: k(17), t1: k(21), out: 0.15 })] },
  { name: 'nightfall', t0: k(21), t1: k(37), cam: { from: LAND, to: LAND }, daylight: NIGHT, items: [
    left(0.5, [{ text: 'YOUR HOME', size: 104 }, { text: 'IS ON', size: 104 }, { text: 'THIS MAP.', size: 104 }], { t0: k(33), t1: k(37) })] },
  { name: 'home', t0: k(37), t1: k(45), cam: { from: LAND, to: LAND }, daylight: 22, home: { city: 'Dhaka', at: k(37), insets: { top: 44, left: 0, right: 0, bottom: 340 }, size: 1.3, bottom: 56, speed: 1 } },
  { name: 'address', t0: k(45), t1: T_END, cam: { from: LAND, to: [1230, 105, 0.189], ease: 'linear' }, daylight: 22, black: [[T_END - 0.5, 0], [T_END - 0.05, 1]], items: [
    left(0.5, [{ text: 'WHAT WILL', size: 100 }, { text: 'YOU FIND?', size: 100 }, { text: 'maps.mmahad.com', size: 82, i: 1, gap: 22, at: k(46) }, { text: 'SUBCONTINENT CIV', size: 34, k: 1, gap: 20, at: k(46) }, { text: 'Music: Kevin MacLeod, CC BY 4.0', size: 30, i: 1, gap: 26, at: k(46) }, { text: 'Map data © OpenStreetMap contributors', size: 30, i: 1, at: k(46) }], { t0: k(45), t1: T_END })] },
];
const short = reading(shots);
if (short.length) console.log('too short to read:\n  ' + short.join('\n  '));

module.exports = {
  films: true, FPS, T_END, T_HIT: k(45), shots, poster: k(34.5), clock: '2026-03-21T06:00:00Z', view: { w: 1280, h: 720, dpr: 1.5 },
  facts: { strike: HIT, last: k(45), short },
  audio: {
    clips: [
      { src: 'Dhaka.mp3', from: 1.46, to: 35.2, at: 0, db: 4, in: 1.2, out: 3.2 },   // its sarod enters at 10.4 s, on Mohenjo-daro
      piece(-59, -51, k(-10), { in: 1.2, out: 0.09 }),      // the break and its swell, cut two beats before the strike
      piece(-49, -36, k(0), { out: 0.03 }),                 // the great hit, the groove
      piece(-28, -16, k(13), { out: 0.05 }),                // on into the track's own drop-out
      piece(-8, 4, k(25), { in: 0.05, out: 0.03 }),         // the quiet, and everything comes back with the last lights
      piece(24, 32, k(37), { tail: 8 }),                    // the last two bars, the last hit, its own decay
      { sfx: 'boom-1', at: k(0), db: -3, lp: 700 },
      { sfx: 'boom-1', at: 0.03, db: -9, lp: 500 },
      ...[3.6, 4.2, 4.8, 5.4].map((at, i) => ({ sfx: 'thump-1', at, db: -9 - i, lp: 900 })),   // the lights go out
    ],
    still: [[k(-2) + 0.14, HIT - 0.03]],
    endFade: 0.6,
  },
};
