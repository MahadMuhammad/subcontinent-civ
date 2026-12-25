// Continental drift, painted as the map itself: "India breaks from Africa and crashes into Asia".
//
// A ~12 s film for the intros and the trailer, drawn the way the map draws (map/painter.ts): a flat hex map in
// the map's Albers plane, the map's terrain palette, bevels, mountain and forest glyphs, its sea colours and its
// unexplored fog. Gondwana → rift → India breaks away and races north-east across the hex ocean (a wake of
// churned sea hexes behind it) → Deccan eruption → impact with Asia (front tiles buckle, a dust cloud, a short
// shake) → the Himalaya rise → the camera settles exactly on the map's home view (app.home()), the rest of the
// world goes back under the fog and the coarse tiles resolve into the map's own hexes, so the real map can
// take over without a jump.
//
// Data: intro/drift.json from pipeline/80_drift/make_drift_hexes.py (world land from Natural Earth with terrain
// from NASA Blue Marble, the Indian slab from the map's own hexes, plate poses kept from the trailer's
// make_drift.py). PLATE MOTION IS SIMPLIFIED: Africa and Eurasia stay fixed, India / Antarctica / Australia
// move as rigid blocks; India docks into its present outline (no Greater India, no crustal shortening).
//
// render() is a pure function of t and the viewport: no clock, no unseeded randomness (hash01 only). Heavy
// pictures (world atlas, slab sprites, glyph sprites, the final fine map) are cached per viewport scale.
import { CORNERS, hash01, clamp } from '../../map/geom';
import { palm } from '../../map/art';
import * as N from '../../map/land';
import { hasLight, loadLight, paintDay, paintSnow } from '../../map/light';
import { FOG_BG } from '../../map/painter';

type RGB = [number, number, number];
type Ctx = CanvasRenderingContext2D;
type M6 = [number, number, number, number, number, number]; // canvas setTransform(a, b, c, d, e, f)

export interface DriftEvents {
  /** 140 Ma: India between Madagascar and Antarctica */
  gondwana: number;
  /** a crack of tiles opens along India's margins */
  rift: number;
  /** 88 Ma: India leaves Madagascar */
  breakAway: number;
  /** 66 Ma: Deccan eruption (lava tiles glow) */
  deccan: number;
  /** 50 Ma: contact with Asia (buckle, dust, shake) */
  impact: number;
  /** the Himalaya tiles start to rise */
  himalayaRise: number;
  /** from here on every frame is the map's home view (the real map can take over) */
  handoff: number;
}
export interface DriftView { x: number; y: number; s: number }
export interface DriftRenderOptions {
  /** map-style names (Africa, India, Asia, seas); default true */
  labels?: boolean;
  /** automation only (trailer capture): reframe the film camera — zoom by `zoom` about the screen centre, then move the
   *  picture `dx` CSS px right and `dy` CSS px down. Default: the film's own framing. */
  view?: { zoom?: number; dx?: number; dy?: number };
}
export interface Drift {
  /** seconds; the last second is the still home view */
  duration: number;
  events: DriftEvents;
  /** film time (s) -> millions of years ago (140 .. 0) */
  maAt(t: number): number;
  /** the map's home view (app.home()) for a viewport in CSS px: world centre (km) and CSS px per km */
  homeView(cssW: number, cssH: number): DriftView;
  /** the film camera at time t (same units as homeView) */
  cameraAt(t: number, cssW: number, cssH: number): DriftView;
  /** build the cached pictures for this viewport ahead of time (render() does it on first use) */
  prepare(cssW: number, cssH: number, dpr: number): void;
  /** draw frame t into ctx (its canvas is cssW*dpr x cssH*dpr device px); overwrites the whole canvas */
  render(ctx: Ctx, cssW: number, cssH: number, dpr: number, t: number, opts?: DriftRenderOptions): void;
  /** free every cached picture (world atlas tiles, slab sprites, glyphs, the fine map: ~75–215 MB of canvases
   *  on phones / HiDPI desktops). The film stays usable: the next prepare() / render() rebuilds them. */
  dispose(): void;
  /** where today's land is on the screen (css px): the middle of the Indian plate, its turn (rad, clockwise) and px per
   *  km. `t` null: today, in the map's own opening framing; else as the film draws it at that time */
  landIn(t: number | null, W: number, H: number): { x: number; y: number; a: number; s: number };
}

// ------------------------------------------------------------------------------------------------ timeline
const DURATION = 12.0;
const EV: DriftEvents = { gondwana: 0, rift: 1.4, breakAway: 2.6, deccan: 4.6, impact: 7.0, himalayaRise: 7.3, handoff: 11.0 };
const MA_KEYS: [number, number][] = [[0, 140], [1.4, 125], [2.6, 88], [4.6, 66], [5.9, 55], [7.0, 50], [8.6, 30], [10.2, 8], [11.0, 0]];
const T_DOCK = 10.4;       // the slab is home
const T_RESOLVE = [9.3, 10.75]; // coarse tiles flip into the map's own hexes
const T_WORLD_OUT = [9.5, 10.9]; // the rest of the world goes back under the fog

const SQ3 = Math.sqrt(3);
const sstep = (a: number, b: number, v: number) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const rgbS = (c: ArrayLike<number>, a = 1) => (a >= 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`);
const mixC = (a: ArrayLike<number>, b: ArrayLike<number>, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scaleC = (a: ArrayLike<number>, f: number): RGB => [Math.min(255, a[0] * f), Math.min(255, a[1] * f), Math.min(255, a[2] * f)];
const parseHex = (s: string): RGB => { const h = s.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
const DEEP: RGB = [22, 62, 102];

function monotone(keys: [number, number][]) {
  const n = keys.length, xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]);
  const d: number[] = [], m: number[] = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], u = (x - xs[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}
const maAt = monotone(MA_KEYS);

/** cubic Hermite through [t, ...values] keys with Catmull-Rom tangents (zero at the ends unless given) */
function hermite(keys: number[][], t: number, tan?: (number[] | null)[]): number[] {
  const n = keys.length, dim = keys[0].length - 1;
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
  let i = 0; while (t > keys[i + 1][0]) i++;
  const T = (j: number) => {
    if (tan && tan[j]) return tan[j]!;
    if (j === 0 || j === n - 1) return new Array(dim).fill(0);
    const a = keys[j - 1], b = keys[j + 1];
    return a.slice(1).map((v, c) => (b[c + 1] - v) / (b[0] - a[0]));
  };
  const k0 = keys[i], k1 = keys[i + 1], h = k1[0] - k0[0], u = (t - k0[0]) / h;
  const m0 = T(i), m1 = T(i + 1), u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  return k0.slice(1).map((v, c) => h00 * v + h10 * h * m0[c] + h01 * k1[c + 1] + h11 * h * m1[c]);
}

/** the southernmost land of the map (Addu, Maldives), km: the home view reaches down to it */
const SOUTH = -2268.99;

// ------------------------------------------------------------------------------------------------ data
interface Json {
  D: number; terrain: string[]; features: string[]; homeBox: [number, number, number, number];
  bounds: { minx: number; maxx: number; miny: number; maxy: number }; palette: Record<string, string>;
  worldBox: [number, number, number, number]; young: number[]; late: number[];
  pivots: Record<string, [number, number]>; poses: Record<string, [number, number, number, number][]>;
  points: Record<string, [number, number]>;
  sets: Record<string, { runs: [number, number, number][]; col: string; attr: string; terr: string; low?: string }>;
  fine: { D: number; runs: [number, number, number][]; lo: string; hi: string };
}
interface CSet {
  n: number; q: Int32Array; r: Int32Array; x: Float32Array; y: Float32Array; col: Uint8Array; attr: Uint8Array;
  low: Uint8Array; lowAt: Int32Array; idx: Map<number, number>; cx: number; cy: number;
}
type Pose = [number, number, number];
interface Sprite { land: HTMLCanvasElement; halo: HTMLCanvasElement; border: HTMLCanvasElement | null; x0: number; y1: number; s: number } // world x, y of the pivot, rotation (rad, counter-clockwise)

const key = (q: number, r: number) => (q + 32768) * 65536 + (r + 32768);
function b64(s: string): Uint8Array { const bin = atob(s); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }

function decodeSet(js: Json['sets'][string], D: number): CSet {
  let n = 0;
  for (const [, , k] of js.runs) n += k;
  const q = new Int32Array(n), r = new Int32Array(n), x = new Float32Array(n), y = new Float32Array(n), idx = new Map<number, number>();
  let i = 0, sx = 0, sy = 0;
  for (const [rr, q0, k] of js.runs) for (let j = 0; j < k; j++, i++) {
    q[i] = q0 + j; r[i] = rr; x[i] = D * (q[i] + rr / 2); y[i] = D * SQ3 / 2 * rr; idx.set(key(q[i], rr), i); sx += x[i]; sy += y[i];
  }
  const attr = b64(js.attr), low = js.low ? b64(js.low) : new Uint8Array(0), lowAt = new Int32Array(n).fill(-1);
  let l = 0;
  for (let k = 0; k < n; k++) if (attr[k] & 128) lowAt[k] = l++;
  return { n, q, r, x, y, col: b64(js.col), attr, low, lowAt, idx, cx: sx / n, cy: sy / n };
}

// attr bits: 0-3 feature index, 4-5 relief, 6 snowy, 7 rises with the Himalaya
const FEAT = (a: number) => a & 15, REL = (a: number) => (a >> 4) & 3, SNOWY = (a: number) => (a & 64) !== 0, RISES = (a: number) => (a & 128) !== 0;
const DQ = [1, 1, 0, -1, -1, 0], DR = [0, -1, -1, 0, 1, 1];

// ------------------------------------------------------------------------------------------------ fog (= map.ts)
function fogTexture(): HTMLCanvasElement {
  const N = 256;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  const oct: [number, number][] = [[3, 0.5], [6, 0.26], [12, 0.14], [24, 0.07], [48, 0.03]];
  const grids = oct.map(([f]) => { const a = new Float32Array(f * f); for (let k = 0; k < a.length; k++) a[k] = hash01(k, f, 131); return a; });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0;
    oct.forEach(([f, w], o) => {
      const gx = (x / N) * f, gy = (y / N) * f;
      const x0 = Math.floor(gx), y0 = Math.floor(gy), tx = gx - x0, ty = gy - y0;
      const G = grids[o];
      const at = (a: number, b: number) => G[((b % f) * f) + (a % f)];
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      v += w * ((at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy);
    });
    const t = clamp((v - 0.36) / 0.4, 0, 1);
    const cl = t * t * (3 - 2 * t);
    const k = (y * N + x) * 4;
    if (cl > 0.5) { img.data[k] = 78; img.data[k + 1] = 106; img.data[k + 2] = 138; img.data[k + 3] = Math.round((cl - 0.5) * 2 * 60); }
    else { img.data[k] = 5; img.data[k + 1] = 9; img.data[k + 2] = 16; img.data[k + 3] = Math.round((0.5 - cl) * 2 * 105); }
  }
  g.putImageData(img, 0, 0);
  return c;
}

// ------------------------------------------------------------------------------------------------ land art (= painter.ts)
/** what grows or lies on a cell, and its relief, in the map's own drawing (map/land.ts), around (0, 0) */
function drawGlyphArt(g: Ctx, f: string, rel: number, snowy: boolean, desert: boolean, R: number, v: number) {
  if (f === 'marsh' && R >= 8) N.marsh(g, R, v);
  else if (f === 'glacier' && R >= 7) N.glacier(g, R, v);
  else if (f === 'oasis' && R >= 8) palm(g, 0, R * 0.2, R * 0.2);
  if (rel === 1 && R >= 7) N.hills(g, R, v);
  if (rel === 2) {
    if (v < 2) N.mountain(g, R, v, snowy ? 3 : 1, desert ? 2 : snowy ? 0 : 1, snowy ? 3 : 0);
    else N.ridge(g, R, v, desert ? 2 : snowy ? 0 : 1, snowy ? 2 : 0);
    return;
  }
  if (R >= 7 && (f === 'forest' || f === 'jungle' || f === 'mangrove')) N.wood(g, R, v, f === 'mangrove' ? 2 : f === 'jungle' ? 1 : 0, f === 'jungle' ? 2 : 1, false);
}
/** cells over which the world's edges fade */
const RIM = 10;
const VARIANTS = 5;
/** a glyph's picture is this many radii wide (summits stand well above their cell) */
const wide = (rel: number) => rel === 2 ? 3.8 : 3;

/** the coast of a set of cells as a smooth line (km, y up): the hex outline with every corner rounded off */
function coastOf(cells: Iterable<[number, number]>, has: (q: number, r: number) => boolean, D: number): Path2D {
  const RK = D / SQ3, RS = D * SQ3 / 2, next = new Map<string, [number, number][]>();
  const id = (x: number, y: number) => `${Math.round(x)},${Math.round(y)}`;
  for (const [q, r] of cells) {
    const cx = D * (q + r / 2), cy = RS * r;
    for (let e = 0; e < 6; e++) {
      if (has(q + DQ[e], r + DR[e])) continue;
      const a = CORNERS[e], b = CORNERS[(e + 1) % 6];
      const k = id(cx + a[0] * RK, cy - a[1] * RK), to: [number, number] = [cx + b[0] * RK, cy - b[1] * RK];
      const l = next.get(k); if (l) l.push(to); else next.set(k, [to]);
    }
  }
  const p = new Path2D();
  while (next.size) {
    const start = next.keys().next().value as string;
    let pts: [number, number][] = [];
    for (let k = start; ;) {
      const l = next.get(k);
      if (!l) break;
      const to = l.pop()!;
      if (!l.length) next.delete(k);
      pts.push(to);
      k = id(to[0], to[1]);
      if (k === start) break;
    }
    const n = pts.length;
    if (n < 3) continue;
    // (a lone cell stays round; a long coast loses its teeth)
    for (let e = 0; e < (n > 12 ? 3 : 0); e++) pts = pts.map((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
    const mid = (i: number): [number, number] => { const a = pts[i % n], b = pts[(i + 1) % n]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    const m0 = mid(n - 1);
    p.moveTo(m0[0], m0[1]);
    for (let i = 0; i < n; i++) { const m = mid(i); p.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
    p.closePath();
  }
  return p;
}

/** a fine unevenness of the ground, laid over the colours */
function grainTexture(): HTMLCanvasElement {
  const W = 128, c = document.createElement('canvas');
  c.width = c.height = W;
  const g = c.getContext('2d')!, img = g.createImageData(W, W);
  const at = (x: number, y: number, f: number) => hash01(Math.floor((x % W) / f), Math.floor((y % W) / f), 400 + f);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const v = at(x, y, 1) * 0.3 + at(x, y, 2) * 0.35 + at(x + (y & 3), y, 4) * 0.35 - 0.5, k = (y * W + x) * 4;
    img.data[k] = img.data[k + 1] = v > 0 ? 255 : 30; img.data[k + 2] = v > 0 ? 226 : 24;
    img.data[k + 3] = Math.min(255, Math.abs(v) * 52);
  }
  g.putImageData(img, 0, 0);
  return c;
}

function hexAt(ctx: Ctx | Path2D, cx: number, cy: number, R: number) {
  ctx.moveTo(cx + CORNERS[0][0] * R, cy + CORNERS[0][1] * R);
  for (let k = 1; k < 6; k++) ctx.lineTo(cx + CORNERS[k][0] * R, cy + CORNERS[k][1] * R);
  ctx.closePath();
}

// ------------------------------------------------------------------------------------------------ the film
class DriftFilm implements Drift {
  duration = DURATION;
  events = EV;
  maAt = (t: number) => Math.max(0, maAt(t));
  private D: number;
  private RK: number; // coarse corner radius (km)
  private india: CSet; private world: CSet; private ant: CSet; private aus: CSet;
  private pal: Record<string, RGB> = {};
  private feats: string[];
  private young = new Set<number>(); private late = new Set<number>();
  private oceanDepth = new Map<number, number>();
  private fogTex = fogTexture();
  private fogPat: CanvasPattern | null = null;
  private grain = grainTexture();
  private low: HTMLCanvasElement | null = null; // (scratch, see soft())
  private coasts = new Map<string, Path2D>();
  private cache: { key: string; sA: number; tiles: Map<string, HTMLCanvasElement>; sprites: Record<string, Sprite>; fine: { c: HTMLCanvasElement; land: HTMLCanvasElement | null; ox: number; oy: number; sl: number; lit?: boolean } | null; fineKey: string } | null = null;
  private glyphs = new Map<string, HTMLCanvasElement>();
  private dust: HTMLCanvasElement[] = [];
  private veil: HTMLCanvasElement | null = null;
  // precomputed event geometry
  private rift: number[] = [];        // india-local segments x0,y0,x1,y1
  private riftCells: number[] = [];
  private wakeQ: Int32Array; private wakeR: Int32Array; private wakeT: Float32Array; // sea cells the slab sailed over, and when it left each
  private deccanCells: { i: number; d: number; volcano: boolean }[] = [];
  private frontIndia: { i: number; st: number; amp: number }[] = [];
  private frontWorld: { i: number; st: number; amp: number }[] = [];
  private riseIndia: { i: number; st: number }[] = [];
  private riseWorld: { i: number; st: number }[] = [];
  private resolveSt: Float32Array;
  private homeBox: [number, number, number, number];
  private bounds: Json['bounds'];
  private worldBox: [number, number, number, number];
  private piv: Record<string, [number, number]>;
  private poses: Json['poses'];
  private pts: Record<string, [number, number]>;
  private fineJ: Json['fine'];
  private fineDec: { q: Int32Array; r: Int32Array; lo: Uint32Array; hi: Uint32Array; dense: Int32Array; qmin: number; rmin: number; qspan: number; rspan: number; x0: number; x1: number; y0: number; y1: number } | null = null;
  private indiaKeys: number[][];
  private impactPt: [number, number];

  constructor(j: Json) {
    this.D = j.D; this.RK = j.D / SQ3;
    for (const [k, v] of Object.entries(j.palette)) this.pal[k] = parseHex(v);
    this.feats = j.features;
    this.india = decodeSet(j.sets.india, j.D);
    this.world = decodeSet(j.sets.world, j.D);
    this.ant = decodeSet(j.sets.ant, j.D);
    this.aus = decodeSet(j.sets.aus, j.D);
    for (const k of j.young) this.young.add(k);
    for (const k of j.late) this.late.add(k);
    this.homeBox = j.homeBox; this.bounds = j.bounds; this.worldBox = j.worldBox;
    this.piv = j.pivots; this.poses = j.poses; this.pts = j.points; this.fineJ = j.fine;
    this.impactPt = j.points.impact;
    // India's track in film time: rests in Gondwana, accelerates away, races, stops dead at contact, docks
    const P = (ma: number) => { const k = j.poses.india.find((p) => p[0] === ma)!; return [k[1], k[2], k[3]]; };
    const fit = P(140), p66 = P(66), p55 = P(55), pc = P(50);
    this.indiaKeys = [[0, ...fit], [EV.breakAway, ...fit], [EV.deccan, ...p66], [5.9, ...p55], [EV.impact, ...pc]];
    // ocean rings around the fixed land (sea colours as painter.ts: coast, shelf, ocean, deep)
    let fr: number[] = [];
    for (let i = 0; i < this.world.n; i++) fr.push(key(this.world.q[i], this.world.r[i]));
    for (let d = 1; d <= 6 && fr.length; d++) {
      const nx: number[] = [];
      for (const k of fr) {
        const q = Math.floor(k / 65536) - 32768, r = (k % 65536) - 32768;
        for (let e = 0; e < 6; e++) {
          const kk = key(q + DQ[e], r + DR[e]);
          if (this.world.idx.has(kk) || this.oceanDepth.has(kk)) continue;
          this.oceanDepth.set(kk, d); nx.push(kk);
        }
      }
      fr = nx;
    }
    this.wakeQ = new Int32Array(0); this.wakeR = new Int32Array(0); this.wakeT = new Float32Array(0);
    this.resolveSt = new Float32Array(this.india.n);
    this.precompute();
    for (let v = 0; v < 3; v++) this.dust.push(dustSprite(v));
  }

  // ---------------------------------------------------------------------------------------------- poses
  poseIndia(t: number): Pose {
    const j = this.poses.india, p0 = j[j.length - 1];
    if (t <= EV.impact) {
      const ks = this.indiaKeys;
      const tan: (number[] | null)[] = [null, [0, 0, 0], null, null, ks[4].slice(1).map((v, c) => (v - ks[3][c + 1]) / (ks[4][0] - ks[3][0]) * 0.9)];
      const p = hermite(ks, t, tan) as Pose;
      // the slab strains against Madagascar during the rift (a few km, seeded)
      const sh = sstep(EV.rift + 0.4, EV.breakAway - 0.1, t) * (1 - sstep(EV.breakAway, EV.breakAway + 0.25, t));
      if (sh > 0) { p[0] += Math.sin(t * 71) * 3 * sh; p[1] += Math.sin(t * 53 + 1) * 3 * sh; }
      return p;
    }
    const pc = this.indiaKeys[4];
    const u = clamp((t - EV.impact) / (T_DOCK - EV.impact), 0, 1);
    // contact stops it dead (a small recoil), then a slow push home
    const e = u < 0.06 ? -0.08 * Math.sin((u / 0.06) * Math.PI) : 1 - Math.pow(1 - (u - 0.06) / 0.94, 2.4);
    return [lerp(pc[1], p0[1], e), lerp(pc[2], p0[2], e), lerp(pc[3], p0[3], e)];
  }

  landIn(t: number | null, W: number, H: number) {
    const v = t === null ? this.homeView(W, H) : this.cameraAt(t, W, H);
    const [x, y] = t === null ? [this.india.cx, this.india.cy] : this.indiaCentre(t);
    return { x: W / 2 + (x - v.x) * v.s, y: H / 2 - (y - v.y) * v.s, a: t === null ? 0 : -this.poseIndia(t)[2], s: v.s };
  }

  private poseBlock(name: 'ant' | 'aus', t: number): Pose {
    const ks = this.poses[name], ma = this.maAt(t);
    for (let i = 0; i < ks.length - 1; i++) {
      const a = ks[i], b = ks[i + 1];
      if (ma <= a[0] && ma >= b[0]) { const u = (a[0] - ma) / (a[0] - b[0]); return [lerp(a[1], b[1], u), lerp(a[2], b[2], u), lerp(a[3], b[3], u)]; }
    }
    const k = ks[ks.length - 1];
    return [k[1], k[2], k[3]];
  }

  private applyPose(p: Pose, piv: [number, number], x: number, y: number): [number, number] {
    const c = Math.cos(p[2]), s = Math.sin(p[2]), dx = x - piv[0], dy = y - piv[1];
    return [p[0] + c * dx - s * dy, p[1] + s * dx + c * dy];
  }

  private indiaCentre(t: number): [number, number] {
    return this.applyPose(this.poseIndia(t), this.piv.india, this.india.cx, this.india.cy);
  }

  // ---------------------------------------------------------------------------------------------- camera
  homeView(W: number, H: number): DriftView {
    // = app.ts homeView(): fit all seven countries (scopeBox()), then MapView.flyTo clamps the scale
    const [x0, x1, , y1] = this.homeBox, yb = SOUTH;
    const narrow = W < 820;
    const topPad = narrow ? 118 : 70, botPad = narrow ? (H > 500 ? 138 : 70) : 64, sidePad = narrow ? 8 : 40;
    const b = this.bounds;
    const minS = Math.min(W / (b.maxx - b.minx), H / (b.maxy - b.miny)) * 0.6;
    const s0 = Math.min((W - 2 * sidePad) / (x1 - x0 + 20), (H - topPad - botPad) / (y1 - yb + 20));
    const cy = (yb + y1) / 2 + ((topPad - botPad) / 2) / s0;
    const s = clamp(s0, minS, 14);
    return { x: clamp((x0 + x1) / 2, b.minx - 200, b.maxx + 200), y: clamp(cy, b.miny - 200, b.maxy + 200), s };
  }

  cameraAt(t: number, W: number, H: number): DriftView {
    // frames (centre, half-width, half-height in km) that must stay in view, then the home view
    // portrait screens: let the sides crop a little rather than shrink the action to a strip
    const crop = clamp(0.5 + 0.5 * (W / H), 0.72, 1);
    const fit = (cx: number, cy: number, hw: number, hh: number) => [cx, cy, Math.log(Math.min(W / (2 * hw * crop), H / (2 * hh)))];
    const ci = (tt: number) => this.indiaCentre(tt);
    const c0 = ci(0), c4 = ci(EV.deccan), c6 = ci(6.2), cE = ci(DURATION);
    const home = this.homeView(W, H);
    const keys = [
      [0, ...fit(c0[0] - 650, c0[1] - 120, 2750, 2200)],
      [EV.breakAway, ...fit(c0[0] - 450, c0[1] - 60, 2550, 2050)],
      [EV.deccan, ...fit(c4[0] - 650, c4[1] + 350, 2900, 2050)],
      [6.2, ...fit(c6[0] - 250, c6[1] + 750, 2900, 2150)],
      [EV.impact + 0.2, ...fit(cE[0] + 50, cE[1] + 650, 2500, 1900)],
      [9.0, ...fit(cE[0] + 55, cE[1] + 540, 2430, 1950)], // (close on the rising mountains: nothing on screen says it)
      [EV.handoff, home.x, home.y, Math.log(home.s)],
    ];
    const v = hermite(keys, t);
    return { x: v[0], y: v[1], s: Math.exp(v[2]) };
  }

  private shake(t: number): [number, number] {
    const u = t - EV.impact;
    if (u < 0 || u > 0.9) return [0, 0];
    const a = 18 * Math.exp(-u * 5.5) * Math.min(1, u * 30);
    return [a * Math.sin(u * 61 + 0.7) + a * 0.4 * Math.sin(u * 137), a * 0.8 * Math.sin(u * 47 + 2.1) + a * 0.3 * Math.sin(u * 113 + 1)];
  }

  /** the strike: the camera punches in 7% within 120 ms and settles over 0.9 s */
  private punch(t: number): number {
    const u = t - EV.impact;
    if (u <= 0 || u >= 1.02) return 1;
    return 1 + 0.07 * (u < 0.12 ? sstep(0, 0.12, u) : 1 - sstep(0.12, 1.02, u));
  }

  /** the strike's light: the picture falls to about a third for one breath before the contact, comes back with it a
   *  third brighter than it was (once, for 120 ms, settling over half a second), and then the new snow catches the light */
  private drawStrike(ctx: Ctx, t: number, Wd: number, Hd: number, peak: [number, number]) {
    const u = t - EV.impact;
    if (u < -0.45 || u > 2.6) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (u < 0.03) {
      ctx.globalAlpha = 0.65 * sstep(-0.45, -0.08, u) * (1 - clamp(u / 0.03, 0, 1));
      ctx.fillStyle = '#000306';
      ctx.fillRect(0, 0, Wd, Hd);
    }
    // (color-dodge by g multiplies the light by 1 / (1 - g): the night around the land stays night)
    const g = u < 0 ? 0 : 0.23 * (u < 0.12 ? 1 : 1 - sstep(0.12, 0.62, u));
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'color-dodge';
    if (g > 0.004) { const c = Math.round(255 * g); ctx.fillStyle = `rgb(${c},${Math.round(c * 0.94)},${Math.round(c * 0.82)})`; ctx.fillRect(0, 0, Wd, Hd); }
    const snow = 0.3 * sstep(0.8, 1.5, u) * (1 - sstep(1.7, 2.6, u));
    if (snow > 0.004) {
      const rad = Math.max(Wd, Hd) * 0.34, gr = ctx.createRadialGradient(peak[0], peak[1], 0, peak[0], peak[1], rad);
      const c = (k: number) => `rgb(${Math.round(255 * snow * k)},${Math.round(232 * snow * k)},${Math.round(190 * snow * k)})`;
      gr.addColorStop(0, c(1)); gr.addColorStop(0.5, c(0.5)); gr.addColorStop(1, 'rgb(0,0,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, Wd, Hd);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---------------------------------------------------------------------------------------------- precompute
  private precompute() {
    const I = this.india, W = this.world, Dk = this.D;
    const fit = this.poseIndia(0), pivI = this.piv.india;
    // rift: India's margin edges that face Madagascar / Antarctica / Australia at the fit
    const antP = this.poseBlock('ant', 0), ausP = this.poseBlock('aus', 0);
    const near: [number, number][] = [];
    const addNear = (S: CSet, p: Pose | null, piv: [number, number] | null) => {
      for (let i = 0; i < S.n; i++) near.push(p && piv ? this.applyPose(p, piv, S.x[i], S.y[i]) : [S.x[i], S.y[i]]);
    };
    addNear(W, null, null); addNear(this.ant, antP, this.piv.ant); addNear(this.aus, ausP, this.piv.aus);
    // spatial hash of the neighbours' cells
    const G = 300, grid = new Map<number, [number, number][]>();
    for (const p of near) { const k = key(Math.floor(p[0] / G), Math.floor(p[1] / G)); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(p); }
    const close = (x: number, y: number, d: number) => {
      const gx = Math.floor(x / G), gy = Math.floor(y / G);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of grid.get(key(gx + a, gy + b)) || []) if ((p[0] - x) ** 2 + (p[1] - y) ** 2 < d * d) return true;
      return false;
    };
    const rc = new Set<number>();
    for (let i = 0; i < I.n; i++) {
      if (this.young.has(i) || this.late.has(i)) continue;
      for (let k = 0; k < 6; k++) {
        if (I.idx.has(key(I.q[i] + DQ[k], I.r[i] + DR[k]))) continue;
        const a = CORNERS[k], b = CORNERS[(k + 1) % 6];
        const ax = I.x[i] + a[0] * this.RK, ay = I.y[i] - a[1] * this.RK, bx = I.x[i] + b[0] * this.RK, by = I.y[i] - b[1] * this.RK;
        const [mx, my] = this.applyPose(fit, pivI, (ax + bx) / 2, (ay + by) / 2);
        if (!close(mx, my, Dk * 1.45)) continue;
        this.rift.push(ax, ay, bx, by);
        rc.add(i);
      }
    }
    this.riftCells = [...rc];
    // wake: world sea cells the slab sails over, and when it leaves each one
    const last = new Map<number, number>();
    for (let t = EV.breakAway; t <= EV.impact + 0.3; t += 0.04) {
      const p = this.poseIndia(t);
      for (let i = 0; i < I.n; i += 1) {
        if (this.young.has(i) || this.late.has(i)) continue;
        const [x, y] = this.applyPose(p, pivI, I.x[i], I.y[i]);
        const rf = y / (Dk * SQ3 / 2), qf = x / Dk - rf / 2;
        let q = Math.round(qf), r = Math.round(rf);
        const sf = -qf - rf, s = Math.round(sf);
        const dq = Math.abs(q - qf), dr = Math.abs(r - rf), ds = Math.abs(s - sf);
        if (dq > dr && dq > ds) q = -r - s; else if (dr > ds) r = -q - s;
        const kk = key(q, r);
        if (W.idx.has(kk)) continue;
        last.set(kk, t);
      }
    }
    const wk = [...last.entries()].filter(([, t]) => t < EV.impact + 0.25);
    this.wakeQ = new Int32Array(wk.length); this.wakeR = new Int32Array(wk.length); this.wakeT = new Float32Array(wk.length);
    wk.forEach(([kk, t], n) => { this.wakeQ[n] = Math.floor(kk / 65536) - 32768; this.wakeR[n] = (kk % 65536) - 32768; this.wakeT[n] = t; });
    // Deccan: the cells around the traps (plate-local = present-day position)
    const [dx, dy] = this.pts.deccan;
    for (let i = 0; i < I.n; i++) {
      const d = Math.hypot(I.x[i] - dx, I.y[i] - dy);
      if (d < 340) this.deccanCells.push({ i, d, volcano: d < 260 && hash01(I.q[i], I.r[i], 77) < 0.3 });
    }
    // impact front: slab cells touching fixed land in the final position, and the fixed cells they touch
    const [ix, iy] = this.impactPt;
    const sp = 2400; // km/s along the front
    const wf = new Map<number, number>(), inf = new Map<number, number>();
    for (let i = 0; i < I.n; i++) {
      if (this.young.has(i) || this.late.has(i)) continue;
      for (let k = 0; k < 6; k++) {
        const kk = key(I.q[i] + DQ[k], I.r[i] + DR[k]);
        const w = W.idx.get(kk);
        if (w === undefined) continue;
        inf.set(i, 1); wf.set(w, 1);
      }
    }
    // second rows
    for (const i of [...inf.keys()]) for (let k = 0; k < 6; k++) { const j = I.idx.get(key(I.q[i] + DQ[k], I.r[i] + DR[k])); if (j !== undefined && !inf.has(j) && !this.young.has(j) && !this.late.has(j)) inf.set(j, 0.55); }
    for (const w of [...wf.keys()]) for (let k = 0; k < 6; k++) { const j = W.idx.get(key(W.q[w] + DQ[k], W.r[w] + DR[k])); if (j !== undefined && !wf.has(j)) wf.set(j, 0.5); }
    for (const [i, amp] of inf) this.frontIndia.push({ i, amp, st: EV.impact + Math.hypot(I.x[i] - ix, I.y[i] - iy) / sp + hash01(I.q[i], I.r[i], 5) * 0.08 });
    for (const [w, amp] of wf) this.frontWorld.push({ i: w, amp, st: EV.impact + Math.hypot(W.x[w] - ix, W.y[w] - iy) / sp + hash01(W.q[w], W.r[w], 5) * 0.08 + 0.03 });
    // Himalaya / Tibet rise: a wave from the first contact along the arc
    for (let i = 0; i < I.n; i++) if (RISES(I.attr[i])) this.riseIndia.push({ i, st: EV.himalayaRise + Math.hypot(I.x[i] - ix, I.y[i] - iy) / 1500 + hash01(I.q[i], I.r[i], 9) * 0.25 });
    for (let i = 0; i < W.n; i++) if (RISES(W.attr[i])) this.riseWorld.push({ i, st: EV.himalayaRise + 0.25 + Math.hypot(W.x[i] - ix, W.y[i] - iy) / 1500 + hash01(W.q[i], W.r[i], 9) * 0.3 });
    // resolve order: from the middle outward, with a seeded scatter
    let md = 0;
    for (let i = 0; i < I.n; i++) md = Math.max(md, Math.hypot(I.x[i] - I.cx, I.y[i] - I.cy));
    for (let i = 0; i < I.n; i++) {
      const u = 0.55 * Math.hypot(I.x[i] - I.cx, I.y[i] - I.cy) / md + 0.45 * hash01(I.q[i], I.r[i], 21);
      this.resolveSt[i] = lerp(T_RESOLVE[0], T_RESOLVE[1] - 0.25, u);
    }
  }

  // ---------------------------------------------------------------------------------------------- colours
  private landRGB(S: CSet, i: number, low: boolean): RGB {
    const k = low && S.lowAt[i] >= 0 ? S.lowAt[i] * 3 : -1;
    return k >= 0 ? [S.low[k], S.low[k + 1], S.low[k + 2]] : [S.col[i * 3], S.col[i * 3 + 1], S.col[i * 3 + 2]];
  }

  /** the fixed world a shade quieter than the slab (foreign land in a game: a little greyed) */
  private mute(c: RGB): RGB {
    const l = (c[0] + c[1] + c[2]) / 3;
    return [lerp(c[0], l, 0.2) * 0.9, lerp(c[1], l, 0.2) * 0.9, lerp(c[2], l, 0.2) * 0.9];
  }

  private oceanRGB(q: number, r: number): RGB {
    const dep = this.oceanDepth.get(key(q, r)) ?? 9;
    const coast = this.pal.coast || [90, 166, 200], ocean = this.pal.ocean || [43, 106, 150];
    const c = dep <= 1 ? coast : dep === 2 ? mixC(coast, ocean, 0.55) : dep < 6 ? mixC(ocean, DEEP, clamp((dep - 3) / 3, 0, 1)) : DEEP;
    const jit = 1 + (hash01(q, r) - 0.5) * 0.07;
    return scaleC(c, 1 + (jit - 1) * 0.5 * clamp((5 - dep) / 3, 0, 1) + (dep >= 6 ? (jit - 1) * 0.35 : 0));
  }

  // ---------------------------------------------------------------------------------------------- caches
  /** the camera path's bounding box (world km) for a viewport */
  private pathBox(W: number, H: number) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, smax = 0;
    for (let t = 0; t <= DURATION; t += 0.1) {
      const c = this.cameraAt(t, W, H);
      const hw = (W / 2 + 20) / c.s, hh = (H / 2 + 20) / c.s;
      x0 = Math.min(x0, c.x - hw); x1 = Math.max(x1, c.x + hw); y0 = Math.min(y0, c.y - hh); y1 = Math.max(y1, c.y + hh);
      smax = Math.max(smax, c.s);
    }
    return { x0, x1, y0, y1, smax };
  }

  prepare(W: number, H: number, dpr: number) {
    const k = `${W}x${H}@${dpr}`;
    if (this.cache?.key === k) return;
    const pb = this.pathBox(W, H);
    const [bx0, bx1, by0, by1] = this.worldBox;
    const ax = Math.max(0, Math.min(bx1, pb.x1) - Math.max(bx0, pb.x0)), ay = Math.max(0, Math.min(by1, pb.y1) - Math.max(by0, pb.y0));
    // atlas scale: sharp at the film's closest zoom, within a pixel budget (phones)
    const budget = 14e6;
    const sA = Math.max(0.08, Math.min(pb.smax * dpr * 1.02, 0.42, Math.sqrt(budget / Math.max(1, ax * ay))));
    const old = this.cache;
    const reuse = old && Math.abs(old.sA - sA) < 1e-6;
    // a new viewport (rotation, resize): give the pictures that cannot be reused back at once
    if (old) { this.cache = reuse ? { ...old, tiles: new Map(), sprites: {} } : old; this.dispose(); }
    this.cache = { key: k, sA, tiles: reuse ? old!.tiles : new Map(), sprites: reuse ? old!.sprites : {}, fine: null, fineKey: '' };
    if (!reuse) {
      this.cache.sprites.india = this.blockSprite(this.india, sA, (i) => !this.young.has(i) && !this.late.has(i), true);
      this.cache.sprites.ant = this.blockSprite(this.ant, sA, () => true, false);
      this.cache.sprites.aus = this.blockSprite(this.aus, sA, () => true, false);
    }
    // world tiles along the camera path
    const T = 1024, tx0 = Math.floor((Math.max(bx0, pb.x0) - bx0) * sA / T), tx1 = Math.floor((Math.min(bx1, pb.x1) - bx0) * sA / T);
    const ty0 = Math.floor((by1 - Math.min(by1, pb.y1)) * sA / T), ty1 = Math.floor((by1 - Math.max(by0, pb.y0)) * sA / T);
    for (let j = ty0; j <= ty1; j++) for (let i = tx0; i <= tx1; i++) this.tile(i, j);
    this.fineSprite(W, H, dpr);
    this.lightUp(0);
  }

  /** the map's baked light on the land the film ends on. It may arrive while the film is running, but never changes
   *  a land that is already on screen */
  private lightUp(t: number) {
    const f = this.cache?.fine;
    if (!f || f.lit || t >= T_RESOLVE[0] || !hasLight('day')) return;
    f.lit = true;
    const c = document.createElement('canvas'), T = Math.max(f.c.width, f.c.height);
    c.width = f.c.width; c.height = f.c.height;
    const g = c.getContext('2d')!;
    g.drawImage(f.c, 0, 0);
    paintSnow(g, f.sl, f.ox, f.oy, T); paintDay(g, f.sl, f.ox, f.oy, T, 0.82); // (its colours have a little modelling of their own)
    // only on land: the sea and the clear edges stay as they were
    g.globalCompositeOperation = 'destination-in'; g.drawImage(f.land!, 0, 0);
    g.globalCompositeOperation = 'destination-over'; g.drawImage(f.c, 0, 0);
    for (const old of [f.c, f.land!]) old.width = old.height = 0;
    f.c = c; f.land = null;
  }

  private tile(i: number, j: number): HTMLCanvasElement {
    const c0 = this.cache!;
    const k = `${i},${j}`;
    let c = c0.tiles.get(k);
    if (c) return c;
    const T = 1024, P = 2, sA = c0.sA;
    c = document.createElement('canvas');
    c.width = c.height = T + 2 * P;
    const g = c.getContext('2d')!;
    const [bx0, , , by1] = this.worldBox;
    const wx0 = bx0 + (i * T - P) / sA, wy1 = by1 - (j * T - P) / sA, wx1 = wx0 + (T + 2 * P) / sA, wy0 = wy1 - (T + 2 * P) / sA;
    const X = (x: number) => (x - wx0) * sA, Y = (y: number) => (wy1 - y) * sA;
    this.paintRegion(g, wx0 - this.D * 2, wx1 + this.D * 2, wy0 - this.D * 2, wy1 + this.D * 3, X, Y, this.RK * sA);
    c0.tiles.set(k, c);
    return c;
  }

  /** the fixed world (sea + land, glyphs, bevels) for a world rectangle, painted like painter.ts tiles */
  private paintRegion(g: Ctx, x0: number, x1: number, y0: number, y1: number, X: (x: number) => number, Y: (y: number) => number, R: number) {
    const D = this.D, Wd = this.world, [bx0, bx1, by0, by1] = this.worldBox;
    const RS = D * SQ3 / 2;
    const cells: [number, number, number][] = []; // q, r, world index (-1 sea)
    for (let r = Math.ceil(y1 / RS); r >= Math.floor(y0 / RS); r--) {
      const qa = Math.floor(x0 / D - r / 2) - 1, qb = Math.ceil(x1 / D - r / 2) + 1;
      for (let q = qa; q <= qb; q++) {
        const cx = D * (q + r / 2), cy = RS * r;
        if (cx < bx0 || cx > bx1 || cy < by0 || cy > by1) continue;
        cells.push([q, r, Wd.idx.get(key(q, r)) ?? -1]);
      }
    }
    // 1. the sea, one soft colour into the next, with the surf along the coast; then the land inside its coast
    const land = cells.filter((c) => c[2] >= 0), W = g.canvas.width, H = g.canvas.height;
    const kmX = X(0), kmY = Y(0), sA = X(1) - X(0);
    const coast = this.coast('world', Wd, () => true);
    g.save();
    g.beginPath(); g.rect(X(bx0 + D), Y(by1 - D), (bx1 - bx0 - 2 * D) * sA, (by1 - by0 - 2 * D) * sA); g.clip(); // (the known world ends before its last cells)
    g.fillStyle = rgbS(DEEP); g.fillRect(0, 0, W, H);
    this.soft(g, W, H, R, X(bx0), Y(by1), (l) => {
      for (const [q, r, w] of cells) {
        l.fillStyle = rgbS(w >= 0 ? this.pal.coast || [90, 166, 200] : this.oceanRGB(q, r));
        l.beginPath(); hexAt(l, X(D * (q + r / 2)), Y(RS * r), R * 1.12); l.fill();
      }
    });
    g.save(); g.setTransform(sA, 0, 0, -sA, kmX, kmY); this.surf(g, coast, R, sA); g.restore();
    g.save();
    g.setTransform(sA, 0, 0, -sA, kmX, kmY); g.clip(coast); g.setTransform(1, 0, 0, 1, 0, 0);
    this.soft(g, W, H, R, X(bx0), Y(by1), (l) => {
      for (const [q, r, w] of land) {
        l.fillStyle = rgbS(this.mute(this.landRGB(Wd, w, true)));
        l.beginPath(); hexAt(l, X(D * (q + r / 2)), Y(RS * r), R * 1.25); l.fill();
      }
    });
    this.ground(g, W, H, X(bx0), Y(by1));
    g.restore();
    // 2. what stands on it, north to south (the Himalaya / Tibet cells rise later: nothing here)
    for (const [q, r, w] of land) {
      const a = Wd.attr[w];
      if (RISES(a)) continue;
      this.drawGlyph(g, Wd, w, X(D * (q + r / 2)), Y(RS * r), R);
    }
    g.restore();
    // the ends of the known world go into the mist (a tall screen reaches the north, a wide one the west and the east)
    g.globalCompositeOperation = 'destination-out';
    const fade = (a: number, b: number, across: boolean) => { // solid at a, gone at b
      if (b > a ? b < 0 : b > (across ? W : H)) return; // (this tile is well inside)
      const mist = across ? g.createLinearGradient(a, 0, b, 0) : g.createLinearGradient(0, a, 0, b);
      for (let i = 0; i <= 4; i++) { const u = i / 4; mist.addColorStop(u, `rgba(0,0,0,${1 - u * u * (3 - 2 * u)})`); }
      g.fillStyle = mist; g.fillRect(0, 0, W, H);
    };
    fade(Y(by1 - D) + 2, Y(by1 - RIM * D), false);
    fade(Y(by0 + D) - 2, Y(by0 + RIM * D), false);
    fade(X(bx0 + D) + 2, X(bx0 + RIM * D), true);
    fade(X(bx1 - D) - 2, X(bx1 - RIM * D), true);
    g.globalCompositeOperation = 'source-over';
  }

  private coast(name: string, S: CSet, keep: (i: number) => boolean): Path2D {
    let p = this.coasts.get(name);
    if (!p) {
      const cells: [number, number][] = [];
      for (let i = 0; i < S.n; i++) if (keep(i)) cells.push([S.q[i], S.r[i]]);
      this.coasts.set(name, (p = coastOf(cells, (q, r) => { const i = S.idx.get(key(q, r)); return i !== undefined && keep(i); }, this.D)));
    }
    return p;
  }

  /** colour laid down cell by cell, then smoothed: drawn very small and enlarged, so that one ground runs into the
   *  next as it does on the map. (gx, gy): where the picture's grid starts, so that neighbouring tiles agree */
  private soft(ctx: Ctx, W: number, H: number, R: number, gx: number, gy: number, draw: (g: Ctx) => void) {
    const k = Math.max(1, R / 1.5), ox = gx + (Math.floor(-gx / k) - 3) * k, oy = gy + (Math.floor(-gy / k) - 3) * k;
    const w = Math.ceil((W - ox) / k) + 3, h = Math.ceil((H - oy) / k) + 3;
    const c = (this.low ||= document.createElement('canvas'));
    if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); }
    const g = c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, c.width, c.height);
    g.setTransform(1 / k, 0, 0, 1 / k, -ox / k, -oy / k);
    draw(g);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(c, 0, 0, w, h, ox, oy, w * k, h * k);
  }

  /** white water and a little depth along a coast (km transform already set; painter.surf) */
  private surf(g: Ctx, coast: Path2D, R: number, s: number) {
    g.lineJoin = 'round';
    g.save(); g.translate(R * 0.07 / s, -R * 0.1 / s);
    g.strokeStyle = 'rgba(6,34,60,0.34)'; g.lineWidth = R * 0.3 / s; g.stroke(coast); g.restore();
    g.strokeStyle = 'rgba(232,250,246,0.2)'; g.lineWidth = R * 0.62 / s; g.stroke(coast);
    g.strokeStyle = 'rgba(244,253,250,0.62)'; g.lineWidth = Math.max(1.4, R * 0.2) / s; g.stroke(coast);
  }

  /** the grain of the ground over everything painted so far (or inside the clip) */
  private ground(g: Ctx, W: number, H: number, gx: number, gy: number) {
    const p = g.createPattern(this.grain, 'repeat')!;
    g.save(); g.translate(Math.round(gx) % 128, Math.round(gy) % 128);
    g.fillStyle = p; g.fillRect(-256, -256, W + 512, H + 512);
    g.restore();
  }

  /** a moving block: land (no glyphs: they are drawn upright per frame) and the shallow sea around it */
  private blockSprite(S: CSet, sA: number, keep: (i: number) => boolean, lowRise: boolean) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < S.n; i++) { x0 = Math.min(x0, S.x[i]); x1 = Math.max(x1, S.x[i]); y0 = Math.min(y0, S.y[i]); y1 = Math.max(y1, S.y[i]); }
    const pad = this.D * 4;
    x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
    const w = Math.ceil((x1 - x0) * sA), h = Math.ceil((y1 - y0) * sA);
    const X = (x: number) => (x - x0) * sA, Y = (y: number) => (y1 - y) * sA, R = this.RK * sA;
    const land = document.createElement('canvas'); land.width = w; land.height = h;
    const g = land.getContext('2d')!;
    const coast = this.coast(S === this.india ? 'india' : S === this.ant ? 'ant' : 'aus', S, keep);
    const inKm = (c: Ctx) => c.setTransform(sA, 0, 0, -sA, X(0), Y(0));
    inKm(g); g.save(); g.clip(coast); g.setTransform(1, 0, 0, 1, 0, 0);
    this.soft(g, w, h, R, 0, 0, (l) => {
      for (let i = 0; i < S.n; i++) {
        if (!keep(i)) continue;
        l.fillStyle = rgbS(this.landRGB(S, i, lowRise));
        l.beginPath(); hexAt(l, X(S.x[i]), Y(S.y[i]), R * 1.25); l.fill();
      }
    });
    this.ground(g, w, h, 0, 0);
    g.restore();
    // the shallows: two rings of lighter sea and a third that fades out, with the surf
    const halo = document.createElement('canvas'); halo.width = w; halo.height = h;
    const hg = halo.getContext('2d')!;
    const ring = new Map<number, number>();
    let fr: number[] = [];
    for (let i = 0; i < S.n; i++) if (keep(i)) fr.push(key(S.q[i], S.r[i]));
    const inSet = (kk: number) => { const i = S.idx.get(kk); return i !== undefined && keep(i); };
    for (let d = 1; d <= 3; d++) {
      const nx: number[] = [];
      for (const kk of fr) {
        const q = Math.floor(kk / 65536) - 32768, r = (kk % 65536) - 32768;
        for (let e = 0; e < 6; e++) { const k2 = key(q + DQ[e], r + DR[e]); if (inSet(k2) || ring.has(k2)) continue; ring.set(k2, d); nx.push(k2); }
      }
      fr = nx;
    }
    const shore = this.pal.coast || [90, 166, 200], ocean = this.pal.ocean || [43, 106, 150];
    const D = this.D, RS = D * SQ3 / 2;
    this.soft(hg, w, h, R, 0, 0, (l) => {
      for (let i = 0; i < S.n; i++) if (keep(i)) { l.fillStyle = rgbS(shore); l.beginPath(); hexAt(l, X(S.x[i]), Y(S.y[i]), R * 1.1); l.fill(); }
      for (const [kk, d] of ring) {
        const q = Math.floor(kk / 65536) - 32768, r = (kk % 65536) - 32768;
        l.fillStyle = rgbS(d === 1 ? shore : d === 2 ? mixC(shore, ocean, 0.55) : ocean, d === 3 ? 0.4 : 1);
        l.beginPath(); hexAt(l, X(D * (q + r / 2)), Y(RS * r), d === 3 ? R : R * 1.1); l.fill();
      }
    });
    inKm(hg); this.surf(hg, coast, R, sA);
    // India's edge as the map draws a nation's border: a bright band with a soft glow inside the coast
    let border: HTMLCanvasElement | null = null;
    if (lowRise) {
      border = document.createElement('canvas'); border.width = w; border.height = h;
      const bg = border.getContext('2d')!;
      inKm(bg); bg.clip(coast); bg.lineJoin = 'round';
      bg.strokeStyle = 'rgba(240,200,120,0.26)'; bg.lineWidth = clamp(R * 0.8, 4, 36) / sA; bg.stroke(coast);
      bg.strokeStyle = 'rgba(246,222,160,0.9)'; bg.lineWidth = clamp(R * 0.18, 1.6, 8) / sA; bg.stroke(coast);
    }
    return { land, halo, border, x0, y1, s: sA };
  }

  /** the map's own hexes for the home view: painter.pixelFill at the tile level MapView would use */
  private fineSprite(W: number, H: number, dpr: number) {
    const c0 = this.cache!;
    const home = this.homeView(W, H);
    const sDev = home.s * dpr;
    const L = clamp(Math.ceil(Math.log2(sDev / (1 / 16)) - 0.15), 0, 10);
    const sl = (1 / 16) * 2 ** L;
    const fk = `${sl}`;
    if (c0.fine && c0.fineKey === fk) return;
    const F = this.fineDecode();
    const lo = S_FINE * sl < 5;
    const ox = Math.floor((F.x0 - 12) * sl), oy = Math.floor(-(F.y1 + 12) * sl);
    const w = Math.ceil((F.x1 + 12) * sl) - ox, h = Math.ceil(-(F.y0 - 12) * sl) - oy;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d')!;
    const img = g.createImageData(w, h);
    const buf = new Uint32Array(img.data.buffer);
    const mask = g.createImageData(w, h), mb = new Uint32Array(mask.data.buffer);
    const col = lo ? F.lo : F.hi;
    const inv = 1 / sl, k1 = SQ3 / 3 / S_FINE, k2 = 1 / 3 / S_FINE, k3 = 2 / 3 / S_FINE;
    for (let py = 0; py < h; py++) {
      const wy = -(py + oy + 0.5) * inv, rf = k3 * wy, row = py * w;
      for (let px = 0; px < w; px++) {
        const wx = (px + ox + 0.5) * inv;
        const qf = k1 * wx - k2 * wy, sf = -qf - rf;
        let q = Math.round(qf), r = Math.round(rf);
        const ss = Math.round(sf);
        const dq = Math.abs(q - qf), dr = Math.abs(r - rf), ds = Math.abs(ss - sf);
        if (dq > dr && dq > ds) q = -r - ss; else if (dr > ds) r = -q - ss;
        const a = q - F.qmin, b = r - F.rmin;
        let i = -1;
        if (a >= 0 && b >= 0 && a < F.qspan && b < F.rspan) i = F.dense[a * F.rspan + b];
        if (i < 0) continue;
        const v = (buf[row + px] = col[i]);
        // (land, unless it is as blue as the shallows)
        if (((v >> 16) & 255) < (v & 255) + 26) mb[row + px] = 0xff000000;
      }
    }
    g.putImageData(img, 0, 0);
    const land = document.createElement('canvas'); land.width = w; land.height = h;
    land.getContext('2d')!.putImageData(mask, 0, 0);
    c0.fine = { c, land, ox, oy, sl };
    c0.fineKey = fk;
  }

  private fineDecode() {
    if (this.fineDec) return this.fineDec;
    const J = this.fineJ;
    let n = 0;
    for (const [, , k] of J.runs) n += k;
    const q = new Int32Array(n), r = new Int32Array(n);
    let i = 0, qmin = 1e9, qmax = -1e9, rmin = 1e9, rmax = -1e9;
    for (const [rr, q0, k] of J.runs) for (let j = 0; j < k; j++, i++) { q[i] = q0 + j; r[i] = rr; qmin = Math.min(qmin, q[i]); qmax = Math.max(qmax, q[i]); rmin = Math.min(rmin, rr); rmax = Math.max(rmax, rr); }
    const qspan = qmax - qmin + 1, rspan = rmax - rmin + 1, dense = new Int32Array(qspan * rspan).fill(-1);
    const loB = b64(J.lo), hiB = b64(J.hi), lo = new Uint32Array(n), hi = new Uint32Array(n);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let k = 0; k < n; k++) {
      dense[(q[k] - qmin) * rspan + (r[k] - rmin)] = k;
      const a = loB[k * 4 + 3];
      lo[k] = ((a << 24) | (loB[k * 4 + 2] << 16) | (loB[k * 4 + 1] << 8) | loB[k * 4]) >>> 0;
      hi[k] = ((a << 24) | (hiB[k * 3 + 2] << 16) | (hiB[k * 3 + 1] << 8) | hiB[k * 3]) >>> 0;
      const x = 20 * (q[k] + r[k] / 2), y = 10 * SQ3 * r[k];
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    this.fineDec = { q, r, lo, hi, dense, qmin, rmin, qspan, rspan, x0, x1, y0, y1 };
    return this.fineDec;
  }

  /** a glyph's picture for an R bucket */
  private glyph(feat: string, rel: number, snowy: boolean, desert: boolean, variant: number, R: number): HTMLCanvasElement | null {
    if (rel === 2 ? R < 4 : R < 7 || (!rel && (feat === 'none' || feat === 'floodplains' || feat === 'reef'))) return null;
    const Rb = Math.pow(2, Math.round(Math.log2(R) * 8) / 8);
    const k = `${feat}|${rel}|${snowy ? 1 : 0}${desert ? 1 : 0}|${variant}|${Rb.toFixed(3)}`;
    let c = this.glyphs.get(k);
    if (c) return c;
    const sz = Math.ceil(Rb * wide(rel));
    c = document.createElement('canvas'); c.width = c.height = sz;
    const g = c.getContext('2d')!;
    g.translate(sz / 2, sz / 2);
    drawGlyphArt(g, feat, rel, snowy, desert, Rb, variant);
    if (this.glyphs.size > 600) this.glyphs.clear();
    this.glyphs.set(k, c);
    return c;
  }

  private drawGlyph(ctx: Ctx, S: CSet, i: number, x: number, y: number, R: number, opts?: { rise?: number; alpha?: number; feat?: string; rel?: number; snowy?: boolean }): void {
    const a = S.attr[i];
    const feat = opts?.feat ?? this.feats[FEAT(a)], rel = opts?.rel ?? REL(a), snowy = opts?.snowy ?? SNOWY(a);
    const v = Math.floor(hash01(S.q[i], S.r[i], 99) * VARIANTS), c = i * 3, desert = !snowy && S.col[c] > 190 && S.col[c] > S.col[c + 1] + 14;
    const rise = opts?.rise ?? 1, al = opts?.alpha ?? 1;
    if (rise <= 0.01 || al <= 0.01) return;
    if (rel === 2) {
      // a range of fewer, larger mountains, none of them standing in rows
      const h = hash01(S.q[i], S.r[i], 98);
      if (h < 0.4) return;
      x += (h - 0.7) * R * 1.5; y += (hash01(S.q[i], S.r[i], 97) - 0.5) * R * 0.9; R *= 1.25 + 0.5 * h;
    }
    if (rise < 1 && rel !== 2) { opts = { ...opts, rise: 1, alpha: al * rise }; this.drawGlyph(ctx, S, i, x, y, R, opts); return; }
    if (rise < 1 && rel === 2) {
      // a rising mountain: the peaks grow from the ground, the snow comes last
      const base = this.glyph('none', 2, false, desert, v, R);
      if (!base) return;
      const sz = R * wide(2), pivotY = y + R * 0.55;
      const h = sz * rise, top = pivotY + (y - sz / 2 - pivotY) * rise;
      ctx.globalAlpha = al * Math.min(1, rise * 2.5);
      ctx.drawImage(base, x - sz / 2, top, sz, h);
      const sa = snowy ? sstep(0.6, 1, rise) : 0;
      if (sa > 0) { const sn = this.glyph('none', 2, true, desert, v, R); if (sn) { ctx.globalAlpha = al * sa; ctx.drawImage(sn, x - sz / 2, top, sz, h); } }
      ctx.globalAlpha = 1;
      return;
    }
    const spr = this.glyph(feat, rel, snowy, desert, v, R);
    if (!spr) return;
    const sz = R * wide(rel);
    if (al < 1) ctx.globalAlpha = al;
    ctx.drawImage(spr, x - sz / 2, y - sz / 2, sz, sz);
    if (al < 1) ctx.globalAlpha = 1;
  }

  dispose() {
    // a canvas shrunk to 0x0 gives its backing store back at once (Safari counts canvas memory until GC)
    const free = (c: HTMLCanvasElement | null | undefined) => { if (c) { c.width = 0; c.height = 0; } };
    const c0 = this.cache;
    if (c0) {
      for (const c of c0.tiles.values()) free(c);
      for (const s of Object.values(c0.sprites)) { free(s.land); free(s.halo); free(s.border); }
      free(c0.fine?.c); free(c0.fine?.land);
    }
    this.cache = null;
    for (const c of this.glyphs.values()) free(c);
    this.glyphs.clear();
    free(this.veil);
    this.veil = null;
    free(this.low);
    this.low = null;
    this.fogPat = null; // a pattern belongs to the context it was made for (the next film has a new canvas)
  }

  // ---------------------------------------------------------------------------------------------- render
  render(ctx: Ctx, W: number, H: number, dpr: number, t: number, opts: DriftRenderOptions = {}) {
    t = clamp(t, 0, DURATION);
    this.prepare(W, H, dpr);
    this.lightUp(t);
    const c0 = this.cache!;
    const Wd = Math.round(W * dpr), Hd = Math.round(H * dpr);
    const cam0 = this.cameraAt(t, W, H), v = opts.view;
    cam0.s *= this.punch(t);
    const vs = cam0.s * (v?.zoom || 1);
    const cam: DriftView = v ? { x: cam0.x - (v.dx || 0) / vs, y: cam0.y + (v.dy || 0) / vs, s: vs } : cam0;
    const [shx, shy] = this.shake(t);
    const sd = cam.s * dpr;
    const Ex = Wd / 2 + shx * dpr - cam.x * sd, Ey = Hd / 2 + shy * dpr + cam.y * sd;
    const toDev = (x: number, y: number): [number, number] => [x * sd + Ex, -y * sd + Ey];
    const poseM = (p: Pose, piv: [number, number]): M6 => {
      const c = Math.cos(p[2]), s = Math.sin(p[2]);
      const tx = p[0] - c * piv[0] + s * piv[1], ty = p[1] - s * piv[0] - c * piv[1];
      return [sd * c, -sd * s, -sd * s, -sd * c, sd * tx + Ex, -sd * ty + Ey];
    };
    const mul = (M: M6, x: number, y: number): [number, number] => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
    const R = this.RK * sd;
    const visible = (x: number, y: number, m = 2) => x > -m * R && x < Wd + m * R && y > -m * R - R && y < Hd + m * R;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    // 1. the unexplored fog (map.ts drawFog), drifting slowly until the hand-off
    const drift = Math.max(0, EV.handoff - t) * 26; // km of cloud drift still to go
    // (skipped while the opaque sea of the world atlas covers the whole screen)
    const aW0 = 1 - sstep(T_WORLD_OUT[0], T_WORLD_OUT[1], t), [wb0, wb1, wb2, wb3] = this.worldBox, rim = RIM * this.D;
    const covered = aW0 >= 1 && cam.x - (W / 2 + 12) / cam.s > wb0 + rim && cam.x + (W / 2 + 12) / cam.s < wb1 - rim &&
      cam.y - (H / 2 + 12) / cam.s > wb2 + rim && cam.y + (H / 2 + 12) / cam.s < wb3 - rim;
    if (!covered) this.drawFog(ctx, Wd, Hd, cam, dpr, shx, shy, drift);
    // 2. the fixed world (atlas tiles)
    const aWorld = 1 - sstep(T_WORLD_OUT[0], T_WORLD_OUT[1], t);
    if (aWorld > 0) {
      ctx.globalAlpha = aWorld;
      const T = 1024, P = 2, sA = c0.sA, k = sd / sA;
      const [bx0, , , by1] = this.worldBox;
      const ox = (bx0 * sd + Ex), oy = (-by1 * sd + Ey); // device px of the atlas origin
      const i0 = Math.floor(-ox / (T * k)), i1 = Math.floor((Wd - ox) / (T * k)), j0 = Math.floor(-oy / (T * k)), j1 = Math.floor((Hd - oy) / (T * k));
      ctx.imageSmoothingQuality = k > 1.2 ? 'low' : 'medium';
      for (let j = Math.max(0, j0); j <= j1; j++) for (let i = Math.max(0, i0); i <= i1; i++) {
        if ((bx0 + i * T / sA) > this.worldBox[1] || (by1 - j * T / sA) < this.worldBox[2]) continue;
        const tile = this.tile(i, j);
        // whole pixels, or the joints show while the world fades
        const xa = Math.round(ox + i * T * k), ya = Math.round(oy + j * T * k);
        ctx.drawImage(tile, P, P, T, T, xa, ya, Math.round(ox + (i + 1) * T * k) - xa, Math.round(oy + (j + 1) * T * k) - ya);
      }
      ctx.globalAlpha = 1;
      // 2b. churned sea behind the slab
      this.drawWake(ctx, t, toDev, R, aWorld);
      // 2c. Tibet and the Pamirs rise behind the front; Asian tiles buckle
      this.drawWorldRise(ctx, t, toDev, R, visible, aWorld);
    }
    // 3. fog veil at the frame edges (unexplored) over the world, never over the moving blocks
    this.drawVeil(ctx, Wd, Hd, cam, dpr, shx, shy, drift, aWorld);
    // 4. Antarctica and Australia (early), then India
    for (const name of ['ant', 'aus'] as const) {
      const p = this.poseBlock(name, t);
      const spr = c0.sprites[name];
      const M = poseM(p, this.piv[name]);
      const S = name === 'ant' ? this.ant : this.aus;
      // cull by the sprite's corners on screen
      const sw = spr.land.width / spr.s, sh = spr.land.height / spr.s;
      const cs = [mul(M, spr.x0, spr.y1), mul(M, spr.x0 + sw, spr.y1), mul(M, spr.x0, spr.y1 - sh), mul(M, spr.x0 + sw, spr.y1 - sh)];
      if (Math.max(...cs.map((c) => c[0])) < 0 || Math.min(...cs.map((c) => c[0])) > Wd || Math.max(...cs.map((c) => c[1])) < 0 || Math.min(...cs.map((c) => c[1])) > Hd) continue;
      this.blitSprite(ctx, spr, M, sstep(EV.rift, EV.breakAway, t) * 0.9, 1);
      this.blockGlyphs(ctx, S, M, R, visible, 1);
    }
    const pI = this.poseIndia(t), MI = poseM(pI, this.piv.india);
    const haloA = sstep(EV.breakAway - 0.2, EV.breakAway + 0.8, t) * (1 - sstep(EV.impact - 0.25, EV.impact + 0.1, t));
    const aCoarse = t < T_RESOLVE[0] ? 1 : 0; // during the resolve the coarse slab is drawn cell by cell
    // after contact the land behind the front closes up: India's footprint fills in under the moving slab
    const aGhost = sstep(EV.impact - 0.05, EV.impact + 0.35, t);
    if (aGhost > 0 && aCoarse) this.blitSprite(ctx, c0.sprites.india, poseM([this.piv.india[0], this.piv.india[1], 0], this.piv.india), 0, aGhost);
    if (aCoarse) this.blitSprite(ctx, c0.sprites.india, MI, haloA, 1);
    else this.drawResolve(ctx, t, MI);
    this.drawIndiaExtras(ctx, t, MI, mul, R, visible);
    const aBorder = sstep(EV.gondwana + 0.3, EV.rift, t) * (1 - sstep(T_RESOLVE[0] - 0.4, T_RESOLVE[0] + 0.2, t));
    if (aBorder > 0) this.blitSprite(ctx, c0.sprites.india, MI, 0, 0, aBorder * 0.9);
    // 5. impact: India's front buckles, dust
    this.drawBuckle(ctx, t, MI, mul, toDev, R);
    this.drawDust(ctx, t, MI, mul, R);
    this.drawStrike(ctx, t, Wd, Hd, toDev(this.impactPt[0], this.impactPt[1] + 60));
    // 6. names on the map
    if (opts.labels !== false) this.drawLabels(ctx, t, W, H, dpr, toDev);
    ctx.restore();
  }

  private drawFog(ctx: Ctx, Wd: number, Hd: number, cam: DriftView, dpr: number, shx: number, shy: number, drift: number) {
    if (!this.fogPat) this.fogPat = ctx.createPattern(this.fogTex, 'repeat');
    const p = this.fogPat!;
    const k = dpr * cam.s;
    const ox = Wd / 2 - (cam.x + drift) * k + shx * dpr, oy = Hd / 2 + (cam.y + drift * 0.35) * k + shy * dpr;
    ctx.fillStyle = rgbS(FOG_BG);
    ctx.fillRect(0, 0, Wd, Hd);
    p.setTransform(new DOMMatrix().translate(ox, oy).scale(k * 14));
    ctx.fillStyle = p;
    ctx.fillRect(0, 0, Wd, Hd);
    p.setTransform(new DOMMatrix().translate(ox + 0.37 * Wd, oy + 0.21 * Hd).scale(k * 5).rotate(31));
    ctx.globalAlpha = 0.45;
    ctx.fillRect(0, 0, Wd, Hd);
    ctx.globalAlpha = 1;
    const gr = ctx.createRadialGradient(Wd / 2, Hd / 2, Math.min(Wd, Hd) * 0.35, Wd / 2, Hd / 2, Math.max(Wd, Hd) * 0.75);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(4,6,10,0.4)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, Wd, Hd);
  }

  /** the fog closing over the edges of the known world (a low-res copy of the background, masked) */
  private drawVeil(ctx: Ctx, Wd: number, Hd: number, cam: DriftView, dpr: number, shx: number, shy: number, drift: number, aWorld: number) {
    if (aWorld <= 0) return;
    const f = 4, w = Math.ceil(Wd / f), h = Math.ceil(Hd / f);
    if (!this.veil) this.veil = document.createElement('canvas');
    const v = this.veil;
    if (v.width !== w || v.height !== h) { v.width = w; v.height = h; }
    const g = v.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, w, h);
    g.save(); g.scale(1 / f, 1 / f);
    const pat = this.fogPat;
    this.fogPat = null; // a pattern belongs to its context
    this.drawFog(g, Wd, Hd, cam, dpr, shx, shy, drift);
    this.fogPat = pat;
    g.restore();
    g.globalCompositeOperation = 'destination-in';
    g.save();
    g.translate(w / 2, h / 2); g.scale(w / 2, h / 2);
    const gr = g.createRadialGradient(0, 0, 0.72, 0, 0, 1.32);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0.92)');
    g.fillStyle = gr;
    g.fillRect(-1.5, -1.5, 3, 3);
    g.restore();
    ctx.globalAlpha = aWorld;
    ctx.drawImage(v, 0, 0, w, h, 0, 0, w * f, h * f);
    ctx.globalAlpha = 1;
  }

  private blitSprite(ctx: Ctx, spr: Sprite, M: M6, haloA: number, landA: number, borderA = 0) {
    // sprite px -> local km: x = x0 + px / s, y = y1 - py / s
    const s = spr.s;
    const a = M[0] / s, b = M[1] / s, c = -M[2] / s, d = -M[3] / s;
    const e = M[0] * spr.x0 + M[2] * spr.y1 + M[4], f = M[1] * spr.x0 + M[3] * spr.y1 + M[5];
    ctx.setTransform(a, b, c, d, e, f);
    ctx.imageSmoothingQuality = 'medium';
    if (haloA > 0.01) { ctx.globalAlpha = haloA; ctx.drawImage(spr.halo, 0, 0); }
    if (landA > 0.01) { ctx.globalAlpha = landA; ctx.drawImage(spr.land, 0, 0); }
    if (borderA > 0.01 && spr.border) { ctx.globalAlpha = borderA; ctx.drawImage(spr.border, 0, 0); }
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  private blockGlyphs(ctx: Ctx, S: CSet, M: M6, R: number, visible: (x: number, y: number) => boolean, alpha: number, skip?: (i: number) => boolean) {
    for (let i = S.n - 1; i >= 0; i--) { // runs are south-first: draw north to south
      const a = S.attr[i];
      if (!FEAT(a) && !REL(a)) continue;
      if (skip && skip(i)) continue;
      const x = M[0] * S.x[i] + M[2] * S.y[i] + M[4], y = M[1] * S.x[i] + M[3] * S.y[i] + M[5];
      if (!visible(x, y)) continue;
      this.drawGlyph(ctx, S, i, x, y, R, { alpha });
    }
  }

  /** young islands, the Andamans, rift crack, Deccan lava, the Himalaya rising, glyphs: all on the slab */
  private drawIndiaExtras(ctx: Ctx, t: number, M: M6, mul: (M: M6, x: number, y: number) => [number, number], R: number, visible: (x: number, y: number) => boolean) {
    const I = this.india, RK = this.RK;
    const resolving = t >= T_RESOLVE[0];
    const gone = (i: number) => resolving && t >= this.resolveSt[i] + 0.12;
    /** colour that spreads over the slab without showing where one cell ends */
    const onSlab = (draw: (g: Ctx) => void) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.soft(ctx, ctx.canvas.width, ctx.canvas.height, R, M[4], M[5], (g) => { g.transform(M[0], M[1], M[2], M[3], M[4], M[5]); draw(g); });
      ctx.setTransform(M[0], M[1], M[2], M[3], M[4], M[5]);
    };
    ctx.setTransform(M[0], M[1], M[2], M[3], M[4], M[5]);
    // islands that join later: the hotspot track after the Deccan, the Andamans after the collision
    const aY = sstep(EV.deccan + 0.6, EV.deccan + 1.6, t), aL = sstep(EV.impact + 0.3, EV.impact + 1.3, t);
    for (const [set, a] of [[this.young, aY], [this.late, aL]] as [Set<number>, number][]) {
      if (a <= 0) continue;
      ctx.save();
      ctx.clip(this.coast(set === this.young ? 'young' : 'late', I, (i) => set.has(i)));
      for (const i of set) {
        if (gone(i)) continue;
        ctx.fillStyle = rgbS(this.landRGB(I, i, false), a);
        ctx.beginPath(); hexW(ctx, I.x[i], I.y[i], RK * 1.02); ctx.fill();
      }
      ctx.restore();
    }
    // rift: a dark crack with a faint ember line along the margins that face Madagascar and Antarctica
    const rA = sstep(EV.rift, EV.rift + 0.7, t) * (1 - sstep(EV.breakAway + 0.2, EV.breakAway + 1.3, t));
    if (rA > 0) {
      onSlab((g) => { g.beginPath(); for (const i of this.riftCells) hexW(g, I.x[i], I.y[i], RK); g.fillStyle = `rgba(52,34,22,${(0.34 * rA).toFixed(3)})`; g.fill(); });
      const p = new Path2D();
      for (let k = 0; k < this.rift.length; k += 4) { p.moveTo(this.rift[k], this.rift[k + 1]); p.lineTo(this.rift[k + 2], this.rift[k + 3]); }
      const sd = Math.hypot(M[0], M[1]);
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(28,16,10,${(0.75 * rA).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.5, R * 0.32) / sd;
      ctx.stroke(p);
      const fl = 0.75 + 0.25 * Math.sin(t * 23) * Math.sin(t * 7.3);
      ctx.strokeStyle = `rgba(255,150,70,${(0.7 * rA * fl).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.8, R * 0.09) / sd;
      ctx.stroke(p);
    }
    // Deccan: basalt floods out of a few vents, glows, cools
    const dt = t - EV.deccan;
    if (dt > -0.1 && t < EV.impact) {
      const heat = (c: { i: number; d: number }): [number, number] => {
        const u = dt - c.d / 900 - hash01(I.q[c.i], I.r[c.i], 3) * 0.25;
        return u <= 0 || gone(c.i) ? [0, 0] : [Math.exp(-Math.max(0, u - 0.35) / 0.6) * Math.min(1, u * 4), 0.42 * (1 - sstep(EV.deccan + 1.2, EV.impact - 0.2, t)) * Math.min(1, u * 3)];
      };
      onSlab((g) => {
        for (const c of this.deccanCells) {
          const [hot, cool] = heat(c), a = Math.max(cool, hot * 0.7);
          if (a <= 0) continue;
          g.fillStyle = `rgba(${(52 + 60 * hot) | 0},${(36 + 10 * hot) | 0},${(30 - 8 * hot) | 0},${a.toFixed(3)})`;
          g.beginPath(); hexW(g, I.x[c.i], I.y[c.i], RK * 1.05); g.fill();
        }
      });
      for (const c of this.deccanCells) {
        const [hot] = heat(c);
        if (hot > 0.02) {
          // lava runs: two short glowing streaks per tile
          const fl = 0.8 + 0.2 * Math.sin(t * 19 + c.i);
          const sdv = Math.hypot(M[0], M[1]);
          ctx.strokeStyle = `rgba(255,${(105 + 70 * hot) | 0},40,${(0.85 * hot * fl).toFixed(3)})`;
          ctx.lineWidth = Math.max(1, R * 0.11) / sdv; ctx.lineCap = 'round';
          ctx.beginPath();
          for (let k = 0; k < 2; k++) {
            const a = hash01(I.q[c.i], I.r[c.i], 60 + k) * 6.283, l = RK * (0.35 + 0.3 * hash01(I.q[c.i], I.r[c.i], 62 + k));
            const x0 = I.x[c.i] + Math.cos(a) * RK * 0.25, y0 = I.y[c.i] + Math.sin(a) * RK * 0.25;
            ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + Math.cos(a + 0.8) * l * 0.5, y0 + Math.sin(a + 0.8) * l * 0.5, x0 + Math.cos(a) * l, y0 + Math.sin(a) * l);
          }
          ctx.stroke();
        }
      }
    }
    // the Himalaya rise: mountain colour comes in under the growing peaks
    if (t > EV.himalayaRise - 0.5) onSlab((g) => {
      for (const c of this.riseIndia) {
        const u = gone(c.i) ? 0 : sstep(c.st, c.st + 1.0, t);
        if (u <= 0) continue;
        g.fillStyle = rgbS(this.landRGB(I, c.i, false), u);
        g.beginPath(); hexW(g, I.x[c.i], I.y[c.i], RK * 1.05); g.fill();
      }
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // glyphs, upright, north to south
    const riseU = new Map<number, number>();
    for (const c of this.riseIndia) riseU.set(c.i, sstep(c.st, c.st + 1.0, t));
    for (let i = I.n - 1; i >= 0; i--) {
      const a = I.attr[i];
      if (!FEAT(a) && !REL(a)) continue;
      if (this.young.has(i) && aY <= 0) continue;
      if (this.late.has(i) && aL <= 0) continue;
      const [x, y] = mul(M, I.x[i], I.y[i]);
      if (!visible(x, y)) continue;
      let alpha = this.young.has(i) ? aY : this.late.has(i) ? aL : 1;
      if (resolving) alpha *= 1 - sstep(this.resolveSt[i], this.resolveSt[i] + 0.12, t);
      if (alpha <= 0.01) continue;
      if (RISES(a)) { this.drawGlyph(ctx, I, i, x, y, R, { rise: riseU.get(i) ?? 0, alpha }); continue; }
      this.drawGlyph(ctx, I, i, x, y, R, { alpha });
    }
    // volcanoes on the traps, with smoke in the map's cloud style
    if (dt > 0 && dt < 2.4) {
      for (const c of this.deccanCells) {
        if (!c.volcano) continue;
        const u = dt - c.d / 900;
        if (u <= 0) continue;
        const [x, y] = mul(M, I.x[c.i], I.y[c.i]);
        const grow = Math.min(1, u * 3), hot = Math.exp(-Math.max(0, u - 0.5) / 0.9);
        const h = R * 0.95 * grow, w = R * 0.62;
        const by = y + R * 0.45;
        ctx.globalAlpha = Math.min(1, (2.4 - dt) * 1.6);
        ctx.fillStyle = '#6a5040';
        ctx.beginPath(); ctx.moveTo(x - w, by); ctx.lineTo(x - w * 0.18, by - h); ctx.lineTo(x + w * 0.05, by); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#40302a';
        ctx.beginPath(); ctx.moveTo(x - w * 0.18, by - h); ctx.lineTo(x + w * 0.18, by - h); ctx.lineTo(x + w, by); ctx.lineTo(x + w * 0.05, by); ctx.closePath(); ctx.fill();
        if (hot > 0.03) {
          ctx.fillStyle = `rgba(255,140,50,${(0.95 * hot).toFixed(3)})`;
          ctx.beginPath(); ctx.ellipse(x, by - h, w * 0.2, R * 0.07, 0, 0, 6.283); ctx.fill();
          ctx.strokeStyle = `rgba(255,120,40,${(0.8 * hot).toFixed(3)})`; ctx.lineWidth = Math.max(1, R * 0.07);
          ctx.beginPath(); ctx.moveTo(x - w * 0.05, by - h); ctx.lineTo(x - w * 0.3, by - h * 0.45); ctx.moveTo(x + w * 0.1, by - h); ctx.lineTo(x + w * 0.35, by - h * 0.4); ctx.stroke();
        }
        // smoke: three soft puffs rising and spreading
        for (let k = 0; k < 3; k++) {
          const v = (u - k * 0.35);
          if (v <= 0 || v > 2.2) continue;
          const pr = R * (0.45 + v * 0.75), py = by - h - R * (0.2 + v * 1.1), px = x + R * 0.25 * v * (k - 1) + R * 0.3 * v;
          ctx.globalAlpha = 0.55 * (1 - v / 2.2) * Math.min(1, v * 4) * Math.min(1, (2.4 - dt) * 1.6);
          ctx.drawImage(this.dust[(c.i + k) % 3], px - pr, py - pr, pr * 2, pr * 2);
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  private drawWake(ctx: Ctx, t: number, toDev: (x: number, y: number) => [number, number], R: number, a0: number) {
    if (t < EV.breakAway || t > EV.impact + 2.8) return;
    const D = this.D, RS = D * SQ3 / 2, N = 6;
    const fills: Path2D[] = [], waves: Path2D[] = [];
    for (let k = 0; k < N; k++) { fills.push(new Path2D()); waves.push(new Path2D()); }
    let any = false;
    for (let n = 0; n < this.wakeT.length; n++) {
      const age = t - this.wakeT[n] - 0.05;
      if (age <= 0 || age > 2.6) continue;
      const q = this.wakeQ[n], r = this.wakeR[n];
      const v = Math.exp(-age / 1.1) * (0.5 + 0.5 * hash01(q, r, 31)) * Math.min(1, age * 6);
      const b = Math.min(N - 1, Math.floor(v * N));
      if (b <= 0) continue;
      const [cx, cy] = toDev(D * (q + r / 2), RS * r);
      hexAt(fills[b], cx, cy, R * 0.98);
      if (R >= 7 && hash01(q, r, 33) < 0.7) {
        const a = hash01(q, r, 34) * 6.283, rr = Math.sqrt(hash01(q, r, 35)) * R * 0.5;
        const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr, ww = R * 0.24;
        waves[b].moveTo(px - ww, py); waves[b].quadraticCurveTo(px - ww / 2, py - ww * 0.5, px, py); waves[b].quadraticCurveTo(px + ww / 2, py + ww * 0.5, px + ww, py);
      }
      any = true;
    }
    if (!any) return;
    const coast = this.pal.coast || [90, 166, 200];
    const o = toDev(0, 0);
    this.soft(ctx, ctx.canvas.width, ctx.canvas.height, R, o[0], o[1], (g) => {
      for (let b = 1; b < N; b++) { g.fillStyle = rgbS(coast, 0.62 * (b + 0.5) / N * a0); g.fill(fills[b]); }
    });
    ctx.lineWidth = Math.max(1, R * 0.06);
    ctx.lineCap = 'round';
    for (let b = 1; b < N; b++) {
      const v = (b + 0.5) / N;
      ctx.strokeStyle = `rgba(236,250,255,${(0.8 * v * a0).toFixed(3)})`;
      ctx.stroke(waves[b]);
    }
  }

  private drawWorldRise(ctx: Ctx, t: number, toDev: (x: number, y: number) => [number, number], R: number, visible: (x: number, y: number) => boolean, a0: number) {
    if (t < EV.himalayaRise) return;
    const Wd = this.world;
    const list: [number, number, number, number][] = [];
    for (const c of this.riseWorld) {
      const u = sstep(c.st, c.st + 1.1, t);
      if (u <= 0) continue;
      const [x, y] = toDev(Wd.x[c.i], Wd.y[c.i]);
      if (!visible(x, y)) continue;
      list.push([c.i, x, y, u]);
    }
    const o = toDev(0, 0);
    this.soft(ctx, ctx.canvas.width, ctx.canvas.height, R, o[0], o[1], (g) => {
      for (const [i, x, y, u] of list) { g.fillStyle = rgbS(this.mute(this.landRGB(Wd, i, false)), u * a0); g.beginPath(); hexAt(g, x, y, R * 1.1); g.fill(); }
    });
    list.sort((a, b) => a[2] - b[2]);
    for (const [i, x, y, u] of list) this.drawGlyph(ctx, Wd, i, x, y, R, { rise: u, alpha: a0 });
  }

  /** contact: tiles along the front tip up like lifted paving stones and drop back */
  private drawBuckle(ctx: Ctx, t: number, M: M6, mul: (M: M6, x: number, y: number) => [number, number], toDev: (x: number, y: number) => [number, number], R: number) {
    if (t < EV.impact || t > EV.impact + 2.4) return;
    const items: [number, number, number, number, RGB][] = []; // x, y, phase 0..1, amp, colour
    const dur = 0.8;
    for (const f of this.frontWorld) {
      const u = (t - f.st) / dur;
      if (u <= 0 || u >= 1) continue;
      const [x, y] = toDev(this.world.x[f.i], this.world.y[f.i]);
      items.push([x, y, u, f.amp, this.mute(this.landRGB(this.world, f.i, RISES(this.world.attr[f.i]) && t < 7.9))]);
    }
    for (const f of this.frontIndia) {
      const u = (t - f.st) / dur;
      if (u <= 0 || u >= 1) continue;
      const [x, y] = mul(M, this.india.x[f.i], this.india.y[f.i]);
      items.push([x, y, u, f.amp, this.landRGB(this.india, f.i, RISES(this.india.attr[f.i]))]);
    }
    items.sort((a, b) => a[1] - b[1]);
    for (const [x, y, u, amp] of items) {
      // the socket left behind
      const s = Math.sin(Math.PI * u);
      ctx.fillStyle = `rgba(32,22,14,${(0.55 * s * amp).toFixed(3)})`;
      ctx.beginPath(); hexAt(ctx, x, y, R * 0.98); ctx.fill();
    }
    for (const [x, y, u, amp, col] of items) {
      const s = Math.sin(Math.PI * Math.min(1, u * 1.15)) * amp;
      const phi = s * 1.25; // up to ~70 deg
      const c = Math.cos(phi), lift = Math.sin(phi) * R * 1.0, th = R * 0.45 * Math.sin(phi);
      const hingeY = y + R; // the tile tips about its south corner
      ctx.save();
      ctx.translate(x, hingeY - lift);
      ctx.scale(1, Math.max(0.25, c));
      // side (earth) below the top face
      ctx.fillStyle = rgbS(scaleC(col, 0.42));
      ctx.beginPath(); hexAt(ctx, 0, -R + th / Math.max(0.25, c), R); ctx.fill();
      ctx.fillStyle = rgbS(scaleC(col, 1 + 0.22 * Math.sin(phi)));
      ctx.beginPath(); hexAt(ctx, 0, -R, R); ctx.fill();
      ctx.strokeStyle = 'rgba(20,14,8,0.35)'; ctx.lineWidth = Math.max(1, R * 0.06);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawDust(ctx: Ctx, t: number, M: M6, mul: (M: M6, x: number, y: number) => [number, number], R: number) {
    if (t < EV.impact || t > EV.impact + 3.2) return;
    const I = this.india;
    for (let n = 0; n < this.frontIndia.length; n++) {
      const f = this.frontIndia[n];
      if (f.amp < 1 || hash01(I.q[f.i], I.r[f.i], 44) > 0.6) continue;
      const u = (t - f.st) / 2.4;
      if (u <= 0 || u >= 1) continue;
      const [x, y] = mul(M, I.x[f.i], I.y[f.i] + this.D * 0.6);
      for (let k = 0; k < 3; k++) {
        const h = hash01(I.q[f.i], I.r[f.i], 50 + k);
        const v = clamp(u * 1.1 - k * 0.06, 0, 1);
        if (v <= 0) continue;
        const pr = R * (1.1 + 3.2 * Math.sqrt(v)) * (0.8 + 0.4 * h);
        const px = x + (h - 0.5) * R * 2.2 * (0.5 + v), py = y - R * (0.4 + 1.6 * v) - k * R * 0.3;
        ctx.globalAlpha = 0.8 * Math.pow(1 - v, 1.4) * Math.min(1, v * 10);
        ctx.drawImage(this.dust[(n + k) % 3], px - pr, py - pr * 0.8, pr * 2, pr * 1.6);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** the slab resolves into the map's own hexes, cell by cell */
  private drawResolve(ctx: Ctx, t: number, M: M6) {
    const c0 = this.cache!, I = this.india;
    const fine = c0.fine;
    if (fine) {
      // the map's hexes, placed exactly as MapView blits its tiles (painter.pixelFill at level scale sl)
      const sl = fine.sl, sd = Math.hypot(M[0], M[1]), k = sd / sl;
      // sprite px -> local km: x = (px + ox) / sl, y = -(py + oy) / sl
      const a = M[0] / sl, b = M[1] / sl, c = -M[2] / sl, d = -M[3] / sl;
      const e = M[0] * fine.ox / sl - M[2] * fine.oy / sl + M[4], f = M[1] * fine.ox / sl - M[3] * fine.oy / sl + M[5];
      ctx.setTransform(a, b, c, d, e, f);
      ctx.imageSmoothingQuality = k > 1.5 ? 'low' : 'medium';
      ctx.globalAlpha = sstep(T_RESOLVE[0], T_RESOLVE[0] + 0.12, t);
      ctx.drawImage(fine.c, 0, 0);
      ctx.globalAlpha = 1;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (t >= T_RESOLVE[1]) return;
    // coarse cells still standing: clip the coarse sprite to them
    const spr = c0.sprites.india;
    const clip = new Path2D(), flash = new Path2D();
    let any = false;
    for (let i = 0; i < I.n; i++) {
      if (this.young.has(i) || this.late.has(i)) continue;
      const st = this.resolveSt[i];
      if (t < st) { hexW(clip, I.x[i], I.y[i], this.RK * 1.01); any = true; }
      else if (t < st + 0.22) hexW(flash, I.x[i], I.y[i], this.RK);
    }
    ctx.save();
    ctx.setTransform(M[0], M[1], M[2], M[3], M[4], M[5]);
    ctx.fillStyle = 'rgba(255,246,214,0.22)';
    ctx.fill(flash);
    if (any) {
      ctx.clip(clip);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.blitSprite(ctx, spr, M, 0, 1);
      // the risen mountains' colour is an overlay (drawIndiaExtras): keep it under the clip as well
      ctx.setTransform(M[0], M[1], M[2], M[3], M[4], M[5]);
      for (const c of this.riseIndia) {
        ctx.fillStyle = rgbS(this.landRGB(I, c.i, false), sstep(c.st, c.st + 1.0, t));
        ctx.beginPath(); hexW(ctx, I.x[c.i], I.y[c.i], this.RK * 1.01); ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawLabels(ctx: Ctx, t: number, W: number, H: number, dpr: number, toDev: (x: number, y: number) => [number, number]) {
    const DISPLAY = "'Cinzel', 'Cormorant Garamond', Georgia, serif", SERIF = "'Cormorant Garamond', Georgia, serif";
    const k = clamp(Math.min(W, H) / 900, 0.62, 1.35);
    const env = (a: number, b: number, c: number, d: number) => sstep(a, b, t) * (1 - sstep(c, d, t));
    const P = this.pts;
    const ant = this.poseBlock('ant', t);
    const [ax, ay] = this.applyPose(ant, this.piv.ant, this.ant.cx, this.ant.cy + 900);
    const L: [string, 'land' | 'sea' | 'small', number, number, number][] = [
      ['AFRICA', 'land', ...toDev(P.africa[0] + 900, P.africa[1] - 1300), env(0.2, 0.9, 7.2, 8.0)],
      ['MADAGASCAR', 'small', ...toDev(P.madagascar[0] - 60, P.madagascar[1] - 80), env(0.4, 1.1, 5.0, 5.8)],
      ['ANTARCTICA', 'land', ...toDev(ax, ay), env(0.3, 1.0, 2.8, 3.6)],
      ['ASIA', 'land', ...toDev(P.asia[0], P.asia[1] - 400), env(5.4, 6.2, 9.0, 9.6)],
      ['Tethys Ocean', 'sea', ...toDev(P.tethys[0] + 900, P.tethys[1] + 1300), env(2.8, 3.6, 5.0, 5.6)],
      ['Indian Ocean', 'sea', ...toDev(P.indianOcean[0], P.indianOcean[1] - 300), env(5.2, 6.0, 8.8, 9.5)],
    ];
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    const lsp = ctx as unknown as { letterSpacing: string };
    for (const [text, kind, dx, dy, a] of L) {
      if (a <= 0.01) continue;
      const x = dx / dpr, y = dy / dpr;
      if (x < -200 || x > W + 200 || y < -40 || y > H + 40) continue;
      let size: number, font: string, spacing: number, fill: string, halo: string;
      if (kind === 'sea') {
        size = 21 * k; font = `italic 500 ${size}px ${SERIF}`; spacing = size * 0.3;
        fill = `rgba(170,210,235,${0.8 * a})`; halo = `rgba(8,24,40,${0.5 * a})`;
      } else {
        size = (kind === 'small' ? 13 : 27) * k; font = `600 ${size}px ${DISPLAY}`; spacing = size * (kind === 'small' ? 0.18 : 0.25);
        fill = `rgba(255,248,225,${(kind === 'small' ? 0.7 : 0.82) * a})`; halo = `rgba(10,20,30,${0.55 * a})`;
      }
      ctx.font = font; lsp.letterSpacing = `${spacing}px`;
      // keep the whole name on screen (portrait phones crop the continents at the sides)
      const hw = ctx.measureText(text).width / 2 + spacing + 6;
      const xc = clamp(x, Math.min(hw, W / 2), Math.max(W - hw, W / 2));
      ctx.lineWidth = 3.2; ctx.strokeStyle = halo; ctx.strokeText(text, xc + spacing / 2, y);
      ctx.fillStyle = fill; ctx.fillText(text, xc + spacing / 2, y);
    }
    lsp.letterSpacing = '0px';
    ctx.restore();
  }
}

/** hex path in world / local km (y up) under a y-flipping transform */
function hexW(ctx: Ctx | Path2D, cx: number, cy: number, R: number) {
  ctx.moveTo(cx + CORNERS[0][0] * R, cy - CORNERS[0][1] * R);
  for (let k = 1; k < 6; k++) ctx.lineTo(cx + CORNERS[k][0] * R, cy - CORNERS[k][1] * R);
  ctx.closePath();
}

const S_FINE = 20 / SQ3; // the map's hex corner radius (km)

/** a soft billowy puff (the fog's cloud colours, warmed to dust) */
function dustSprite(v: number): HTMLCanvasElement {
  const N = 96;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d')!;
  for (let k = 0; k < 7; k++) {
    const a = hash01(v, k, 3) * 6.283, d = hash01(v, k, 4) * N * 0.2;
    const x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d * 0.7, r = N * (0.18 + 0.14 * hash01(v, k, 5));
    const gr = g.createRadialGradient(x, y - r * 0.25, 0, x, y, r);
    gr.addColorStop(0, 'rgba(238,234,224,0.8)'); gr.addColorStop(0.5, 'rgba(196,188,172,0.5)'); gr.addColorStop(1, 'rgba(110,106,100,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
  }
  return c;
}

let loading: Promise<Drift> | null = null;
let request: AbortController | null = null;
/** the prologue is not wanted any more: its file, if still on the way, leaves the line to the map (a replay asks again) */
export function dropDrift() { request?.abort(); }

/** load intro/drift.json (once) and the map's fonts; resolves to the film. A request that hangs is given up
 *  after 20 s (the director stops waiting much sooner and skips the prologue), so a later replay can retry.
 *  `arrived`: its file is here, the line is free for others. */
export function loadDrift(url = 'intro/drift.json', arrived?: () => void): Promise<Drift> {
  if (!loading) {
    loading = (async () => {
      const ac = typeof AbortController === 'function' ? new AbortController() : null;
      request = ac;
      const giveUp = ac ? window.setTimeout(() => ac.abort(), 20000) : 0;
      let j: Json;
      try {
        const res = await fetch(url, ac ? { signal: ac.signal } : undefined);
        if (!res.ok) throw new Error(`drift: ${res.status} ${url}`);
        j = (await res.json()) as Json;
        arrived?.();
        void loadLight('day'); void loadLight('snow'); // the last picture is the map, in the map's light
      } finally { window.clearTimeout(giveUp); request = null; }
      // the labels use the map's fonts; never wait long for them (a missing font only changes the face)
      const fonts = Promise.all([document.fonts.load("600 27px 'Cinzel'"), document.fonts.load("italic 500 21px 'Cormorant Garamond'")]).catch(() => {});
      await Promise.race([fonts, new Promise((r) => window.setTimeout(r, 1500))]);
      return new DriftFilm(j);
    })();
    loading.catch(() => { loading = null; });
  }
  return loading;
}
