// Flashing light in the homecoming, worked out for every city without a browser: the colours that pass over a city's
// land while the years roll (src/ui/roll.ts, the code the page runs) are laid over every kind of ground the way the canvas
// lays them (homecoming.ts wash), 10 ms at a time, and the opposite changes of light and of saturated red are counted.
// Limit (WCAG 2.3.1): 3 flashes, that is 6 changes, in any second. The whole of the land is taken as one ground changing at
// once, and its size on the screen is not made use of: what passes here passes on any screen.
//   node --experimental-strip-types app/tests/flash.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const app = new URL('../', import.meta.url);
const ts = (f) => import(pathToFileURL(fileURLToPath(new URL(f, app))).href);
const json = (f) => JSON.parse(readFileSync(new URL(`public/data/${f}`, app), 'utf8'));

const lin = (c) => { const v = Math.max(0, Math.min(255, c)) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum601 = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
/** canvas 'color': hue and saturation of `s`, lightness of `b` */
function colour(b, s) {
  const k = lum601(b) - lum601(s), c = [s[0] + k, s[1] + k, s[2] + k], l = lum601(c), lo = Math.min(...c), hi = Math.max(...c);
  if (lo < 0) for (let i = 0; i < 3; i++) c[i] = l + ((c[i] - l) * l) / (l - lo);
  if (hi > 255) for (let i = 0; i < 3; i++) c[i] = l + ((c[i] - l) * (255 - l)) / (hi - l);
  return c;
}
const over = (b, s, a) => [b[0] + (s[0] - b[0]) * a, b[1] + (s[1] - b[1]) * a, b[2] + (s[2] - b[2]) * a];
const wash = (b, t) => (t && t.a > 0 ? over(over(b, colour(b, t.rgb), t.a), t.rgb, t.a * t.soft) : b);

/** the light of one state: relative luminance, how red it is, and whether that red is saturated */
function light(c) {
  const [r, g, b] = c.map(lin), sum = r + g + b;
  return { L: 0.2126 * r + 0.7152 * g + 0.0722 * b, red: Math.max(0, r - g - b) * 320, sat: sum > 0 && r / sum >= 0.8 };
}
/** the most opposite changes in any one second. `size(x)`: the measure; `counts(x, y)`: the pair is a real change */
function changes(states, size, counts) {
  let last = states[0], dir = 0;
  const at = [];
  for (const s of states) {
    const d = size(s) - size(last);
    if ((dir === 1 && d > 0) || (dir === -1 && d < 0)) { last = s; continue; } // further the same way
    if (counts(last, s)) { at.push(s.t); dir = Math.sign(d); last = s; }
  }
  let most = 0;
  for (let i = 0, j = 0; j < at.length; j++) { while (at[j] - at[i] >= 1000) i++; most = Math.max(most, j - i + 1); }
  return most;
}

// every kind of ground: 5 steps of red, green and blue
const GROUND = [];
for (const r of [10, 70, 130, 190, 250]) for (const g of [10, 70, 130, 190, 250]) for (const b of [10, 70, 130, 190, 250]) GROUND.push([r, g, b]);

/** the worst second of a roll, in flashes: [light, red] */
export function worst(steps, comeIn, between) {
  const end = steps[steps.length - 1].to + 400;
  let w = 0, red = 0;
  for (const g of GROUND) {
    const states = [{ t: -10, ...light(g) }];
    let k = 0;
    for (let t = 0; t < end; t += 10) {
      while (k < steps.length - 1 && t >= steps[k].to) k++;
      const x = steps[k];
      let c = wash(g, between(steps[k - 1]?.tint ?? null, x.tint, comeIn(x, t)));
      if (!x.r) c = over(c, [255, 244, 214], 0.16 * Math.min(1, (t - x.from) / 300) * (1 - Math.max(0, Math.min(1, (t - x.from - 300) / 800))));
      states.push({ t, ...light(c) });
    }
    w = Math.max(w, changes(states, (s) => s.L, (p, q) => Math.abs(p.L - q.L) >= 0.1 && Math.min(p.L, q.L) < 0.8));
    red = Math.max(red, changes(states, (s) => s.red, (p, q) => Math.abs(p.red - q.red) > 20 && (p.sat || q.sat)));
  }
  return [w / 2, red / 2];
}
export const rgbOf = (hex) => { const h = hex.replace('#', ''), f = h.length === 3 ? [...h].map((x) => x + x).join('') : h; return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)); };

export async function rolls(plan, tintOf) {
  const { readGround, longestReign } = await ts('src/ui/reigns.ts');
  const eras = json('eras.json'), cities = json('cities.json'), hex = json('hexes.json').cols;
  eras.years.sort((a, b) => a - b);
  const at = new Map(hex.id.map((h, i) => [h, i])), squares = { n: hex.id.length, x: hex.x, y: hex.y };
  return cities.map((c) => {
    const g = at.has(c.hex) ? readGround(squares, eras, at.get(c.hex), c) : null;
    return { c, steps: g ? plan(g.reigns, longestReign(g)).map((b) => ({ ...b, tint: b.r ? tintOf(rgbOf(b.r.color), b.named) : null })) : [] };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { beats, between, comeIn, tintOf } = await ts('src/ui/roll.ts');
  const fail = [], all = await rolls(beats, tintOf);
  let light1 = 0, red1 = 0, long = 0, n = 0;
  for (const { c, steps } of all) {
    if (!steps.length) continue;
    n++;
    const [w, r] = worst(steps, comeIn, between);
    light1 = Math.max(light1, w); red1 = Math.max(red1, r); long = Math.max(long, steps[steps.length - 1].to);
    if (w > 3 || r > 3) fail.push(`${c.name}: ${w} flashes in a second, red ${r}`);
  }
  // and whatever the maps may say one day: the colour itself never changes more than 6 times in a second
  for (let k = 1; k <= 40; k++) for (let l = 0; l < k; l++) {
    const rs = Array.from({ length: k }, (_, i) => ({ drawn: 1 + ((i * 7) % 5) })), b = beats(rs, rs[l]);
    for (const x of b) if (b.filter((y) => y.from >= x.from && y.from < x.from + 1000).length > 6) fail.push(`${k} realms, longest ${l}: more than 6 changes in a second`);
  }
  if (all.length < 500) fail.push(`only ${all.length} cities read`);
  if (fail.length) { console.error(`flash: FAILED\n  ${fail.slice(0, 20).join('\n  ')}`); process.exit(1); }
  console.log(`flash: passed (${all.length} cities, ${n} with rolling years; worst second: ${light1} flashes of light, ${red1} of red, limit 3; longest roll ${(long / 1000).toFixed(1)} s)`);
}
