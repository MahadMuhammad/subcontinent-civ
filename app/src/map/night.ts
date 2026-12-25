// Night and dusk, painted into the map tiles: the sun's real height over each place darkens the land and the sea,
// and the towns light up from the satellite measurement of their own light (column `ntl`). The single lamps are
// drawn (as many as the measured light calls for, scattered inside the hex), the brightness is measured.
import type { Data } from '../data';
import { hash01, clamp } from './geom';
import { glowAmount, hasLight, loadLight, paintGlow } from './light';

const RAD = Math.PI / 180;
// the map projection (Albers, parallels 8 and 32 N, origin 20 N 80 E) backwards, on a sphere: good to a few km
const P0 = 20 * RAD, P1 = 8 * RAD, P2 = 32 * RAD, NN = (Math.sin(P1) + Math.sin(P2)) / 2, CC = Math.cos(P1) ** 2 + 2 * NN * Math.sin(P1), ER = 6371;
const RHO0 = (ER * Math.sqrt(CC - 2 * NN * Math.sin(P0))) / NN;
const lonLat = (x: number, y: number): [number, number] => {
  const rho = Math.hypot(x, RHO0 - y);
  return [80 * RAD + Math.atan2(x, RHO0 - y) / NN, Math.asin(clamp((CC - ((rho * NN) / ER) ** 2) / (2 * NN), -1, 1))];
};
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** degrees of sun height: full day above DAY, full night below NIGHT; the warm band is centred on the horizon */
const DAY = 2, NIGHT = -9, DUSK = 6;

/** the light of one moment. `at` null = full night everywhere (the Night lights view) */
export class Sky {
  /** full night over the whole map: every tile gets the same darkness */
  private dec = 0; private gha = 0;
  constructor(public at: number | null) {
    if (at === null) return;
    const J = at / 86400000 + 2440587.5 - 2451545, g = (357.529 + 0.98560028 * J) * RAD, q = 280.459 + 0.98564736 * J;
    const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = 23.439 * RAD;
    this.dec = Math.asin(Math.sin(e) * Math.sin(L));
    this.gha = (280.46062 + 360.98564737 * J) * RAD - Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  }
  /** deep night all over the map, whatever the hour */
  static midnight() { return new Sky(Date.UTC(2026, 0, 1, 18, 45)); }
  /** height of the sun in degrees at a point of the map (km) */
  sun(x: number, y: number): number {
    if (this.at === null) return -90;
    const [lo, la] = lonLat(x, y);
    return Math.asin(Math.sin(la) * Math.sin(this.dec) + Math.cos(la) * Math.cos(this.dec) * Math.cos(this.gha + lo)) / RAD;
  }
  /** 0 = day .. 1 = night */
  dark(x: number, y: number) { return smooth(DAY, NIGHT, this.sun(x, y)); }
}

/** a moment worth repainting for? 'day' and 'night' while they hold over the whole map, else the time in ten-minute steps */
export function skyKey(d: Data, at: number): string {
  const b = d.meta.bounds, s = new Sky(at);
  let lo = 90, hi = -90;
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const a = s.sun(b.minx + ((b.maxx - b.minx) * i) / 4, b.miny + ((b.maxy - b.miny) * j) / 4); if (a < lo) lo = a; if (a > hi) hi = a; }
  return lo > DUSK ? 'day' : hi < NIGHT ? 'night' : String(Math.floor(at / 600000) * 600000);
}

// ------------------------------------------------------------------ lamps
const JIT = 512, MOST = 80, BRIGHT = 8;
let jitter: Float32Array | null = null; // lamp places inside a hex, in hex radii
let lampOf: Uint8Array | null = null; // lamps of each hex
let bright: Int32Array | null = null; // hexes with city light, whose glow reaches past their own neighbours
let lampFor: Data | null = null;
function lamps(d: Data, cities: Map<number, unknown>) {
  if (!jitter) {
    jitter = new Float32Array(JIT * 2);
    for (let k = 0; k < JIT; k++) { const a = hash01(k, 1, 711) * 6.2832, r = Math.pow(hash01(k, 2, 711), 0.62) * 0.98; jitter[k * 2] = Math.cos(a) * r; jitter[k * 2 + 1] = Math.sin(a) * r; }
  }
  if (lampFor !== d || !lampOf) {
    lampFor = d;
    const o = (lampOf = new Uint8Array(d.n)), v = (d.cols.ntl || []) as unknown[];
    for (let i = 0; i < d.n; i++) {
      const x = typeof v[i] === 'number' ? (v[i] as number) : 0, g = x / 440, f = g < 4 ? 4 * Math.pow(g / 4, 0.65) : g, n = Math.floor(f); // faint light is lifted, as the eye does in the dark
      o[i] = Math.min(MOST, n + (hash01(d.q[i], d.r[i], 712) < f - n ? 1 : 0));
    }
    for (const i of cities.keys()) if (o[i] < 2) o[i] = 2; // no town on the map stays dark
    bright = Int32Array.from([...o.keys()].filter((i) => o[i] >= BRIGHT || cities.has(i)));
  }
  return lampOf;
}

/** colour of a hex on the small map at darkness k: sunk into the night, warm where there are lamps */
export function nightTint(d: Data, cities: Map<number, unknown>, i: number, c: [number, number, number], k: number): [number, number, number] {
  const a = 0.72 * k, w = k * Math.min(0.95, Math.pow(lamps(d, cities)[i] / 26, 0.95));
  return [0, 1, 2].map((q) => { const v = c[q] * (1 - a) + [9, 20, 46][q] * a; return Math.round(v + ([255, 196, 112][q] - v) * w); }) as [number, number, number];
}

/** the picture of the city glow is fetched when the first tile falls dark; map.ts repaints when it is in */
export const glowIn = { asked: false, then: () => {} };

let halo: HTMLCanvasElement | null = null, shroud: HTMLCanvasElement | null = null, veil: HTMLCanvasElement | null = null, glow: HTMLCanvasElement | null = null, points: HTMLCanvasElement | null = null;
const canvas = (n: number) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };

/** Darken a painted tile and light its towns. Only what is already painted is darkened; the halos may spill over it. */
export function nightfall(ctx: CanvasRenderingContext2D, sky: Sky, d: Data, cities: Map<number, unknown>, list: number[], s: number, ox: number, oy: number, T: number, R: number) {
  // 1. the veil: dusk and dark change slowly, so a few samples per tile are enough
  const full = sky.at === null, N = 10, st = T / (N - 2);
  veil ||= canvas(N);
  const vg = veil.getContext('2d', { willReadFrequently: true })!, im = vg.createImageData(N, N), p = im.data;
  let most = 0, any = 0, least = 1;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (ox + (i - 0.5) * st) / s, y = -(oy + (j - 0.5) * st) / s, a = sky.sun(x, y), k = smooth(DAY, NIGHT, a), o = (j * N + i) * 4;
    const w = clamp(1 - Math.abs(a + 0.5) / DUSK, 0, 1) * 0.42, n = k * (full ? 0.84 : 0.73);
    // dark over dusk, as one colour with one opacity
    const al = n + w * (1 - n);
    most = Math.max(most, k); least = Math.min(least, k); any = Math.max(any, al);
    if (al <= 0) continue;
    const m = (cn: number, cw: number) => (cn * n + cw * w * (1 - n)) / al;
    p[o] = m(9, 178); p[o + 1] = m(22, 92); p[o + 2] = m(55, 54); p[o + 3] = al * 255;
  }
  if (any < 0.004) return;
  vg.putImageData(im, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
  const veilOn = (g: CanvasRenderingContext2D, m: number, z: number) => g.drawImage(veil!, 0, 0, N, N, (m - st) / z, (m - st) / z, (N * st) / z, (N * st) / z);
  if (most < 0.03) {
    ctx.globalCompositeOperation = 'source-atop'; veilOn(ctx, 0, 1); ctx.globalCompositeOperation = 'source-over';
    return;
  }

  if (!glowIn.asked) { glowIn.asked = true; void loadLight('night').then((ok) => { if (ok) glowIn.then(); }); }

  // 2. the towns' glow, blurred by drawing it small and scaling it up: a warm halo over the dark, and close in also a
  //    clearing in the veil, so that streets and roofs show in their own light
  const num = lamps(d, cities), J = jitter!, M = 64, Q = 4, H = (T + 2 * M) / Q, near = R > 9;
  if (!glow) {
    glow = canvas(64);
    const g = glow.getContext('2d')!, q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    q.addColorStop(0, 'rgba(255,190,104,1)'); q.addColorStop(0.2, 'rgba(255,150,62,0.60)'); q.addColorStop(0.5, 'rgba(226,98,32,0.20)'); q.addColorStop(1, 'rgba(190,70,20,0)');
    g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  }
  halo ||= canvas(H); shroud ||= canvas(H);
  const start = (c: HTMLCanvasElement) => { const g = c.getContext('2d')!; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, H, H); return g; };
  const hg = start(halo), sg = near ? start(shroud) : null;
  hg.globalCompositeOperation = 'lighter';
  if (sg) { sg.imageSmoothingEnabled = true; veilOn(sg, M, Q); sg.globalCompositeOperation = 'destination-out'; }
  let lit = false;
  const baked = hasLight('night'), own = baked ? 1 - 0.55 * glowAmount(s) : 1, whole = full || least > 0.99; // the same night all over the tile
  for (const i of bright!) {
    const cx = d.x[i] * s - ox, cy = -d.y[i] * s - oy;
    if (cx < -M || cy < -M || cx > T + M || cy > T + M) continue;
    if (R < 9 && baked && num[i] < 26) continue; // far out the measured glow is enough for all but the big cities
    const k = whole ? 1 : sky.dark(d.x[i], d.y[i]);
    if (k < 0.06) continue;
    lit = true;
    const f = Math.pow(Math.max(2, num[i]) / MOST, 1.35), gr = Math.min(M, Math.max(R * (1.3 + 0.7 * f), 5 + 17 * Math.sqrt(f))) / Q, z = ((hash01(d.q[i], d.r[i], 713) * JIT) | 0) * 2;
    const x = (cx + J[z] * R * 0.25 + M) / Q - gr, y = (cy + J[z + 1] * R * 0.25 + M) / Q - gr;
    hg.globalAlpha = clamp((near ? 0.2 + 0.4 * f : 0.1 + 0.8 * f) * k * own, 0, 1);
    hg.drawImage(glow, x, y, gr * 2, gr * 2);
    if (sg) { sg.globalAlpha = 0.46 + 0.42 * Math.sqrt(f); sg.drawImage(glow, x, y, gr * 2, gr * 2); }
  }
  ctx.globalCompositeOperation = 'source-atop';
  if (sg) ctx.drawImage(shroud, 0, 0, H, H, -M, -M, H * Q, H * Q); else veilOn(ctx, 0, 1);
  if (baked) paintGlow(ctx, s, ox, oy, T, 1, whole ? undefined : (g) => { // the glow follows the dark across the tile
    const im = vg.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) im.data[(j * N + i) * 4 + 3] = 255 * sky.dark((ox + (i - 0.5) * st) / s, -(oy + (j - 0.5) * st) / s);
    vg.putImageData(im, 0, 0);
    veilOn(g, 0, 1);
  });
  if (lit) { ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(halo, 0, 0, H, H, -M, -M, H * Q, H * Q); }
  ctx.globalCompositeOperation = 'source-over';

  // 3. the lamps themselves, tiny and near white; those of a village are dimmer than those of a city
  const each = (f: (i: number, cx: number, cy: number, n: number, k: number) => void) => {
    for (const i of list) {
      const n = num[i];
      if (!n) continue;
      const cx = d.x[i] * s - ox, cy = -d.y[i] * s - oy;
      if (cx < -R || cy < -R || cx > T + R || cy > T + R) continue;
      const k = whole ? 1 : sky.dark(d.x[i], d.y[i]);
      if (k >= 0.06) f(i, cx, cy, n, k * (n >= 26 ? 1 : n >= 8 ? 0.72 : 0.42));
    }
  };
  if (R < 9) { // thousands of single points: set them in one picture
    points ||= canvas(T);
    const pg = points.getContext('2d', { willReadFrequently: true })!, img = pg.createImageData(T, T), buf = new Uint32Array(img.data.buffer), share = R < 4 ? 0.6 : 0.85;
    each((i, cx, cy, n, v) => {
      const hs = hash01(d.q[i], d.r[i], 713), seed = (hs * JIT) | 0, m = Math.floor(n * share + hs), c = v > 0.75 ? 0xebc8eeff : v > 0.42 ? 0xb38ed4ff : 0x6b6ebeff;
      for (let q = 0; q < m; q++) { const z = ((seed + q) % JIT) * 2, x = Math.floor(cx + J[z] * R), y = Math.floor(cy + J[z + 1] * R); if (x >= 0 && y >= 0 && x < T && y < T) buf[y * T + x] = c; }
    });
    pg.putImageData(img, 0, 0);
    ctx.drawImage(points, 0, 0);
    return;
  }
  const w = Math.ceil(clamp(R * 0.034, 1.3, 3.4)), h = R > 30 ? w + 1 : w;
  const col = R > 20 ? ['rgba(255,186,104,0.50)', 'rgba(255,202,124,0.78)', 'rgba(255,220,156,0.92)'] : ['rgba(255,190,110,0.42)', 'rgba(255,212,142,0.70)', 'rgba(255,238,200,0.92)'];
  each((i, cx, cy, n, v) => {
    const hs = hash01(d.q[i], d.r[i], 713), seed = (hs * JIT) | 0, m = Math.floor(n + hs);
    ctx.fillStyle = col[v > 0.75 ? 2 : v > 0.42 ? 1 : 0];
    for (let q = 0; q < m; q++) { const z = ((seed + q) % JIT) * 2; ctx.fillRect(Math.floor(cx + J[z] * R - w / 2), Math.floor(cy + J[z + 1] * R - h / 2), w, h); }
  });
}
