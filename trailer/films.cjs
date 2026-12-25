// Shared by the two films (shots_feed.cjs, shots_full.cjs): the beat of "Naraina", reading time, fact checks.
//
// Naraina keeps exactly 81 beats a minute. Beat n of the track falls at 177.907 + n * 60/81 s (measured on the drum
// attacks; the librosa beats in build/music.json are 0.1-0.2 s off). Landmarks: n = -57 a swell starts, -49 the great
// hit, -48 the groove, -20 the drums drop out, 0 everything comes back, 32 the last hit and its decay.
const fs = require('fs');
const path = require('path');
const BEAT = 60 / 81;
const nar = (n) => 177.907 + n * BEAT;

/** a piece of Naraina from beat a to beat b that starts at film time `at` (ends may be given as seconds of tail) */
const piece = (a, b, at, o = {}) => ({ src: 'Naraina.mp3', from: nar(a), to: nar(b) + (o.tail || 0), at, ...o });

function smooth(keys, t) { // a curve through [[t, v], ...] that never overshoots and has no corners (monotone cubic)
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0][1];
  if (t >= keys[n - 1][0]) return keys[n - 1][1];
  const d = keys.slice(1).map((k, i) => (k[1] - keys[i][1]) / (k[0] - keys[i][0]));
  const m = keys.map((k, i) => (k[2] != null ? k[2] : i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i])));
  let i = 0; while (t > keys[i + 1][0]) i++;
  const h = keys[i + 1][0] - keys[i][0], u = (t - keys[i][0]) / h;
  return (1 + 2 * u) * (1 - u) ** 2 * keys[i][1] + u * (1 - u) ** 2 * h * m[i] + u * u * (3 - 2 * u) * keys[i + 1][1] + u * u * (u - 1) * h * m[i + 1];
}

/** the drift film's own clock (app/src/ui/intro/drift.ts): film second -> million years ago */
const MA = [[0, 140], [1.4, 125], [2.6, 88], [4.6, 66], [5.9, 55], [7, 50], [8.6, 30], [10.2, 8], [11, 0]];
/** a count that follows the drift: [[t, years ago], ...] every tenth of a second */
const maKeys = (drift, a, b) => { const o = []; for (let t = a; t <= b + 1e-6; t += 0.1) o.push([t, smooth(MA, smooth(drift, t))]); return o; };

/** words need max(1.1 s, 0.5 s + 0.32 s a word) on screen; returns the cards that are too short */
function reading(shots) {
  const out = [];
  for (const it of shots.flatMap((s) => s.items || [])) {
    if (it.type !== 'title' || it.flash) continue;
    const text = it.lines.filter((l) => l.size >= 38).map((l) => l.text).join(' ');
    const need = Math.max(1.1, 0.5 + 0.32 * text.split(/\s+/).length), has = it.t1 - it.t0;
    if (has + 0.12 < need) out.push(`"${text}" is up ${has.toFixed(2)} s, needs ${need.toFixed(2)} s`);
  }
  return out;
}

/** every number and date said on screen is looked up in the published files before a frame is drawn */
function facts() {
  const D = path.join(__dirname, '..', 'app', 'public', 'data');
  const J = (f) => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8'));
  const need = (ok, what) => { if (!ok) throw new Error('fact check failed: ' + what); };
  const cities = J('cities.json'), wonders = J('wonders.json'), eras = J('eras.json');
  const nations = new Set(cities.map((c) => c.country));
  need(['IND', 'PAK', 'BGD', 'NPL', 'BTN', 'LKA', 'MDV'].every((c) => nations.has(c)) && nations.size === 7, 'seven countries');
  const drift = fs.readFileSync(path.join(D, '..', '..', 'src', 'ui', 'intro', 'drift.ts'), 'utf8');
  need(/impact: 7\.0/.test(drift) && drift.includes('[5.9, 55], [7.0, 50]'), 'the drift film still strikes at 7.0 s, 50 million years ago');
  need(eras.years.includes(-250), 'the Mauryas in 250 BCE');
  need(/undeciphered/.test(eras.timeline.find((x) => x.title === 'Mature Harappan cities').text), 'the Indus script is unread');
  need(/drilled teeth/.test(eras.timeline.find((x) => /^Mehrgarh/.test(x.title)).text), 'drilled teeth at Mehrgarh');
  const bhim = wonders.find((w) => /^Bhimbetka/.test(w.name));
  need(bhim && bhim.country === 'IND', 'Bhimbetka, India');
  const at = (name) => { const c = cities.find((x) => x.name === name); need(c, name); return [c.x, c.y]; };
  // the summit stands on the very edge: the peak drawn for it is on the next piece of land to the south-east (the taller-looking
  // one to the north-west is Cho Oyu)
  const everest = wonders.find((w) => w.name === 'Mount Everest');
  return { need, at, years: eras.years, everest: [everest.x + 7.7, everest.y - 14.8], bhimbetka: [bhim.x, bhim.y] };
}
module.exports = { BEAT, nar, piece, smooth, maKeys, reading, facts };
