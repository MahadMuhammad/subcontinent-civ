// The ground under every glyph: land and sea painted as one continuous surface instead of flat hexes.
// Colours, relief light, depth and haze are worked out once per hex from the data (terrain, elevation, forest,
// rainfall, crops, built-up share, distance to land) and blended between hex centres for each tile on a coarse
// sample grid, which is then scaled up. The hex a point belongs to never changes: land is clipped to the real
// coast, and only the seam between two land types wanders by a few kilometres.
import { mix, parseColor, type RGB } from '../color';
import type { Data } from '../data';
import { CORNERS, S, SQ3, clamp, hash01 } from './geom';
import { IMP, type Derived } from './derive';
import { CROP_TINT } from './art';

const NL = 512; // noise look-up size (samples); one step = 2 km close in, one sample far out
const KM = 2;
let NOISE: Int8Array | null = null; // soft cloud noise, -127..127
let CRAG: Int8Array | null = null; // light on broken ground (lit from the upper left), -127..127

function makeNoise() {
  if (NOISE) return;
  const h = new Float32Array(NL * NL);
  const oct: [number, number][] = [[8, 0.42], [17, 0.27], [37, 0.17], [79, 0.1], [167, 0.06]];
  oct.forEach(([f, w], o) => {
    const g = new Float32Array(f * f);
    for (let k = 0; k < g.length; k++) g[k] = hash01(k, f, 77 + o) * 2 - 1;
    const x0 = new Int16Array(NL), x1 = new Int16Array(NL), fx = new Float32Array(NL);
    for (let x = 0; x < NL; x++) { const v = (x / NL) * f, a = Math.floor(v), t = v - a; x0[x] = a; x1[x] = (a + 1) % f; fx[x] = t * t * (3 - 2 * t); }
    for (let y = 0; y < NL; y++) {
      const a = x0[y] * f, b = x1[y] * f, ty = fx[y], row = y * NL;
      for (let x = 0; x < NL; x++) {
        const u = g[a + x0[x]], v = g[b + x0[x]], t = fx[x];
        const p = u + (g[a + x1[x]] - u) * t, q = v + (g[b + x1[x]] - v) * t;
        h[row + x] += w * (p + (q - p) * ty);
      }
    }
  });
  NOISE = new Int8Array(NL * NL);
  CRAG = new Int8Array(NL * NL);
  for (let k = 0; k < h.length; k++) NOISE[k] = clamp(h[k] * 210, -127, 127);
  const M = NL - 1;
  const rid = (x: number, y: number) => 1 - Math.abs(h[((y & M) * NL) + (x & M)]) * 2.4;
  for (let y = 0; y < NL; y++) for (let x = 0; x < NL; x++) CRAG[y * NL + x] = clamp((rid(x + 1, y + 1) - rid(x - 1, y - 1)) * -330, -127, 127);
}

const SEA_STOPS: [number, RGB][] = [
  [0, [150, 214, 204]], [0.45, [98, 190, 200]], [1, [62, 153, 188]], [1.8, [42, 122, 168]], [3, [30, 90, 138]], [4.5, [22, 66, 108]], [8, [18, 52, 88]],
];
const SEA_MUTED: [number, RGB][] = [
  [0, [104, 146, 164]], [0.6, [80, 126, 150]], [1.5, [58, 100, 128]], [3, [40, 74, 102]], [5, [28, 54, 78]], [8, [24, 46, 68]],
];
function seaTable(stops: [number, RGB][]): Uint8Array {
  const o = new Uint8Array(256 * 3);
  for (let k = 0; k < 256; k++) {
    const v = (k / 255) * 8;
    let a = 0;
    while (a < stops.length - 2 && v > stops[a + 1][0]) a++;
    const [v0, c0] = stops[a], [v1, c1] = stops[a + 1];
    const c = mix(c0, c1, clamp((v - v0) / (v1 - v0), 0, 1));
    o[k * 3] = c[0]; o[k * 3 + 1] = c[1]; o[k * 3 + 2] = c[2];
  }
  return o;
}
const SEA = seaTable(SEA_STOPS), SEAM = seaTable(SEA_MUTED);

/** closed loops around a set of hexes in map km (screen orientation: y down), as one path */
export function outline(d: Data, inside: (i: number) => boolean): Path2D {
  const next = new Map<string, [number, number, string]>();
  const key = (i: number, k: number) => { // a corner is shared by three hexes: name it by its rounded position
    const x = d.x[i] + CORNERS[k][0] * S, y = -d.y[i] + CORNERS[k][1] * S;
    return [x, y, `${Math.round(x)},${Math.round(y)}`] as [number, number, string];
  };
  for (let i = 0; i < d.n; i++) {
    if (!inside(i)) continue;
    for (let k = 0; k < 6; k++) {
      const j = d.neighbors[i * 6 + k];
      if (j >= 0 && inside(j)) continue;
      next.set(key(i, k)[2], key(i, (k + 1) % 6));
    }
  }
  const p = new Path2D();
  while (next.size) {
    const start = next.keys().next().value as string;
    let c: string | undefined = start, first = true;
    while (c !== undefined) {
      const n: [number, number, string] | undefined = next.get(c);
      if (!n) break;
      next.delete(c);
      if (first) p.moveTo(n[0], n[1]); else p.lineTo(n[0], n[1]);
      first = false;
      c = n[2];
    }
    p.closePath();
  }
  return p;
}

const ROCK: RGB = [142, 126, 110], SNOW: RGB = [238, 243, 248], WOOD: RGB = [62, 106, 50], TOWN: RGB = [182, 164, 144];

export class Ground {
  landPath: Path2D;
  private all: Path2D | null = null;
  /** the coast with the atolls as land (the data-coloured views colour them) */
  get allLand() { return (this.all ??= outline(this.d, (i) => !this.d.water[i])); }
  /** padded look-up: axial cell -> hex + 1 (0 = nothing there) */
  private cell: Int32Array;
  private q0: number; private r0: number; private rs: number; private qs: number;
  private col: Float32Array; // land colour (3 per hex)
  private shade: Float32Array; // relief light, 1 = flat
  private rug: Float32Array; // how broken the ground is, 0..1
  private haze: Float32Array; // mist in the valley, 0..1
  private deep: Float32Array; // distance from land (water), 0 on land
  private reef: Float32Array;
  private alpha: Float32Array;
  /** hexes painted as sea: the water itself, and the atolls (land hexes that are nearly all lagoon) */
  wet: Uint8Array;
  private scratch: HTMLCanvasElement;
  private sctx: CanvasRenderingContext2D;

  constructor(private d: Data, dv: Derived, terrainRGB: RGB[]) {
    makeNoise();
    const n = d.n, C = d.cols;
    const num = (a: unknown[] | undefined, i: number, f = 0) => { const v = a ? a[i] : null; return typeof v === 'number' ? v : f; };
    this.q0 = d.qmin - 2; this.r0 = d.rmin - 2; this.rs = d.rspan + 4; this.qs = d.qspan + 4;
    this.cell = new Int32Array(this.qs * this.rs);
    for (let i = 0; i < n; i++) this.cell[(d.q[i] - this.q0) * this.rs + d.r[i] - this.r0] = i + 1;
    this.col = new Float32Array(n * 3); this.shade = new Float32Array(n).fill(1); this.rug = new Float32Array(n);
    this.haze = new Float32Array(n); this.deep = new Float32Array(n); this.reef = new Float32Array(n); this.alpha = new Float32Array(n);
    const wet = (this.wet = Uint8Array.from(d.water));
    for (let i = 0; i < n; i++) if (!wet[i] && d.terrainKeys[d.terrain[i]] === 'coast') wet[i] = 1;
    const z = new Float32Array(n), top = C.elev_max as unknown[] | undefined;
    for (let i = 0; i < n; i++) { const e = d.elev ? d.elev[i] : NaN; z[i] = wet[i] ? 0 : Number.isFinite(e) ? e : [150, 900, 3500][d.relief[i]] ?? 150; }
    const forest = C.forest as unknown[] | undefined, rain = C.precip as unknown[] | undefined, built = C.built as unknown[] | undefined;
    for (let i = 0; i < n; i++) {
      const w = wet[i], f = d.featureKeys[d.feature[i]];
      if (w) {
        this.deep[i] = w === 3 ? 0.9 : d.water[i] ? Math.min(8, d.waterDepth[i]) : 0.55;
        this.reef[i] = f === 'reef' ? (d.water[i] ? 1 : 1.25) : d.water[i] ? 0 : 0.9;
        const ed = dv.edgeDist[i];
        // the outer rings of sea thin out until they are fog
        this.alpha[i] = w === 3 || !d.water[i] || ed >= 4 ? 1 : (ed + 0.35) / 4.35;
        continue;
      }
      this.alpha[i] = 1;
      const tn = d.terrainKeys[d.terrain[i]];
      let c = terrainRGB[d.terrain[i]] || ([180, 170, 100] as RGB);
      const p = num(rain, i, 900), fo = num(forest, i), e = z[i];
      if (tn === 'grassland') c = p > 1500 ? mix(c, [84, 142, 66], clamp((p - 1500) / 2200, 0, 0.6)) : mix(c, [164, 168, 84], clamp((950 - p) / 900, 0, 0.6));
      else if (tn === 'plains') c = p > 900 ? mix(c, [150, 164, 80], clamp((p - 900) / 1200, 0, 0.55)) : mix(c, [214, 188, 118], clamp((650 - p) / 600, 0, 0.7));
      else if (tn === 'desert') c = mix([228, 202, 142], [214, 178, 118], clamp(e / 1800, 0, 1));
      if (f === 'floodplains') c = mix(c, [150, 180, 88], 0.35);
      else if (f === 'marsh') c = mix(c, [104, 142, 104], 0.4);
      else if (f === 'mangrove') c = mix(c, [44, 98, 76], 0.62);
      else if (f === 'jungle') c = mix(c, [40, 92, 46], 0.5);
      else if (f === 'oasis') c = mix(c, [127, 179, 106], 0.2);
      if (f !== 'mangrove') c = mix(c, WOOD, clamp(fo * 0.75, 0, 0.6));
      if (dv.imp[i] === IMP.FARM) c = mix(c, parseColor(CROP_TINT[dv.impSub[i]] || CROP_TINT[5]), 0.12 + 0.28 * dv.impAmt[i]);
      if (d.relief[i] === 2 && tn !== 'snow') c = mix(c, ROCK, clamp(0.3 + (e - 900) / 5200, 0.25, 0.75));
      else if (d.relief[i] === 1) c = mix(c, ROCK, 0.14);
      const sn = clamp((e - 3700) / 1900, 0, 1);
      if (sn > 0 && tn !== 'desert') c = mix(c, SNOW, sn * 0.85);
      if (f === 'glacier') c = mix(c, [226, 238, 247], 0.8);
      c = mix(c, TOWN, clamp(num(built, i) * 1.3 - 0.02, 0, 0.62));
      this.col[i * 3] = c[0]; this.col[i * 3 + 1] = c[1]; this.col[i * 3 + 2] = c[2];
      this.rug[i] = clamp((num(top, i, e) - e - 60) / 2000, 0, 1) * (d.relief[i] ? 1 : 0.5);
    }
    // Light: one lamp in the north-north-west, on two readings of the land (each hex against its neighbours, and
    // against the country around it), quiet in the plains and strong in high country. Over the high ranges the lamp
    // swings to the west, or the long southern face of the Himalaya (Nepal, Bhutan) would lie in the dark.
    // Mist lies where the ground is far below its neighbours.
    let broad = Float32Array.from(z);
    for (let it = 0; it < 6; it++) {
      const o = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let s = broad[i] * 2, w = 2;
        if (wet[i]) { continue; }
        for (let k = 0; k < 6; k++) { const j = d.neighbors[i * 6 + k]; if (j >= 0 && !wet[j]) { s += broad[j]; w++; } }
        o[i] = s / w;
      }
      broad = o;
    }
    const grad = (a: Float32Array, i: number): [number, number] => { // rise per km toward the east and the north
      const nb = (k: number) => { const j = d.neighbors[i * 6 + k]; return j >= 0 && !wet[j] ? a[j] : a[i]; };
      return [(2 * (nb(0) - nb(3)) + nb(1) + nb(5) - nb(2) - nb(4)) / 120, (nb(4) + nb(5) - nb(1) - nb(2)) / (4 * 17.32)];
    };
    for (let i = 0; i < n; i++) {
      if (wet[i]) continue;
      const az = ((332 - 44 * clamp((broad[i] - 700) / 2200, 0, 1)) * Math.PI) / 180, lx = Math.sin(az), ly = Math.cos(az);
      const [fx, fy] = grad(z, i), [gx, gy] = grad(broad, i);
      const s = Math.tanh(-(fx * lx + fy * ly) * 0.015 - (gx * lx + gy * ly) * 0.05) * (0.4 + 0.6 * Math.sqrt(clamp(z[i] / 2600, 0, 1)));
      this.shade[i] = 1 + (s < 0 ? s * 0.44 : s * 0.32);
      let up = 0;
      for (let k = 0; k < 6; k++) { const j = d.neighbors[i * 6 + k]; if (j >= 0) up += Math.max(0, z[j] - z[i] - 350); }
      this.haze[i] = z[i] > 4200 ? 0 : clamp(up / 6 / 1900, 0, 0.26);
    }
    // the rings of sea are whole numbers per hex: even them out, or the fade steps along with the hex rows
    for (let it = 0; it < 3; it++) {
      const a = Float32Array.from(this.deep), b = Float32Array.from(this.alpha);
      for (let i = 0; i < n; i++) {
        if (!wet[i] || d.water[i] === 3 || !d.water[i]) continue;
        let s = a[i] * 2, u = b[i] * 2;
        for (let k = 0; k < 6; k++) { const j = d.neighbors[i * 6 + k]; s += j < 0 ? 6 : wet[j] ? a[j] : 0; u += j < 0 ? 0 : b[j]; }
        this.deep[i] = s / 8; this.alpha[i] = u / 8;
      }
    }
    this.landPath = outline(d, (i) => !wet[i]);
    this.scratch = document.createElement('canvas');
    this.sctx = this.scratch.getContext('2d', { willReadFrequently: true })!;
  }

  /** hex colour as the surface shows it at its centre (null on water) */
  colorAt(i: number): RGB { const f = this.shade[i]; return [this.col[i * 3] * f, this.col[i * 3 + 1] * f, this.col[i * 3 + 2] * f]; }

  /** paint land and / or sea into a tile. st = tile px per sample. lit = the baked light follows, so no light here */
  paint(ctx: CanvasRenderingContext2D, s: number, ox: number, oy: number, T: number, st: number, land: boolean, muted: boolean, lit = false, over?: (g: CanvasRenderingContext2D, s: number, ox: number, oy: number, T: number) => void) {
    const N = Math.ceil(T / st) + 2; // any picture size: the cards people send are not whole samples wide
    if (this.scratch.width !== N) this.scratch.width = this.scratch.height = N;
    const img = this.sctx.createImageData(N, N);
    const buf = new Uint32Array(img.data.buffer);
    const inv = 1 / s, k1 = SQ3 / 3 / S, k2 = 1 / 3 / S, k3 = 2 / 3 / S;
    const { cell, q0, r0, rs, qs, col, shade, rug, haze, deep, reef, alpha, wet } = this;
    const no = NOISE!, cr = CRAG!, M = NL - 1, sea = muted ? SEAM : SEA;
    // noise steps by the ground covered, never by more than one look-up step per sample (that would sparkle)
    const stepK = Math.min(1, (st * inv) / KM), bx = ox / st - 1, by = oy / st - 1;
    const warp = 5.5; // km: never enough to leave the ring of hexes around the one a point is in
    for (let py = 0; py < N; py++) {
      const wy0 = -(oy + (py - 0.5) * st) * inv, ny = Math.floor((by + py) * stepK) & M;
      for (let px = 0; px < N; px++) {
        const nx = Math.floor((bx + px) * stepK) & M, nk = ny * NL + nx;
        const n1 = no[nk] / 127, n2 = no[((ny + 201) & M) * NL + ((nx + 331) & M)] / 127;
        const wx = (ox + (px - 0.5) * st) * inv + n1 * warp, wy = wy0 + n2 * warp;
        const qf = k1 * wx - k2 * wy, rf = k3 * wy;
        const a = Math.floor(qf), b = Math.floor(rf), u = qf - a, v = rf - b;
        const A = a - q0, B = b - r0;
        if (A < 0 || B < 0 || A >= qs - 1 || B >= rs - 1) continue;
        const o = A * rs + B;
        let i0: number, w0: number, w1: number, w2: number;
        if (u + v < 1) { i0 = cell[o] - 1; w0 = 1 - u - v; w1 = u; w2 = v; } else { i0 = cell[o + rs + 1] - 1; w0 = u + v - 1; w1 = 1 - v; w2 = 1 - u; }
        const i1 = cell[o + rs] - 1, i2 = cell[o + 1] - 1;
        if (land) {
          // smooth light, crisper colour: squared weights keep each hex its own colour round its centre
          let W = 0, R = 0, G = 0, Bl = 0, Ws = 0, sh = 0, ru = 0, hz = 0;
          if (i0 >= 0 && !wet[i0]) { const w = w0 * w0; W += w; R += w * col[i0 * 3]; G += w * col[i0 * 3 + 1]; Bl += w * col[i0 * 3 + 2]; Ws += w0; sh += w0 * shade[i0]; ru += w0 * rug[i0]; hz += w0 * haze[i0]; }
          if (i1 >= 0 && !wet[i1]) { const w = w1 * w1; W += w; R += w * col[i1 * 3]; G += w * col[i1 * 3 + 1]; Bl += w * col[i1 * 3 + 2]; Ws += w1; sh += w1 * shade[i1]; ru += w1 * rug[i1]; hz += w1 * haze[i1]; }
          if (i2 >= 0 && !wet[i2]) { const w = w2 * w2; W += w; R += w * col[i2 * 3]; G += w * col[i2 * 3 + 1]; Bl += w * col[i2 * 3 + 2]; Ws += w2; sh += w2 * shade[i2]; ru += w2 * rug[i2]; hz += w2 * haze[i2]; }
          if (W < 1e-6) continue;
          W = 1 / W; Ws = 1 / Ws; ru *= Ws; hz *= Ws;
          const f = (lit ? 1 : sh * Ws + (cr[nk] / 127) * (0.03 + ru * 0.42)) + n2 * 0.035;
          R *= W * f; G *= W * f; Bl *= W * (f < 1 ? f + (1 - f) * 0.2 : f - (f - 1) * 0.35);
          if (hz > 0.01) { const m = hz * (0.75 + 0.5 * n1); R += (206 - R) * m; G += (216 - G) * m; Bl += (220 - Bl) * m; }
          buf[py * N + px] = 0xff000000 | ((Bl > 255 ? 255 : Bl) << 16) | ((G > 255 ? 255 : G) << 8) | (R > 255 ? 255 : R);
        } else {
          let dd = 0, al = 0, rf2 = 0;
          if (i0 >= 0) { dd += w0 * deep[i0]; al += w0 * alpha[i0]; rf2 += w0 * reef[i0]; } else dd += w0 * 6;
          if (i1 >= 0) { dd += w1 * deep[i1]; al += w1 * alpha[i1]; rf2 += w1 * reef[i1]; } else dd += w1 * 6;
          if (i2 >= 0) { dd += w2 * deep[i2]; al += w2 * alpha[i2]; rf2 += w2 * reef[i2]; } else dd += w2 * 6;
          if (al < 0.02) continue;
          al = al * al * (3 - 2 * al);
          dd += n2 * 0.3 * (dd < 2 ? dd * 0.5 : 1);
          let k = (dd * 31.875) | 0; k = k < 0 ? 0 : k > 255 ? 255 : k;
          let R = sea[k * 3], G = sea[k * 3 + 1], Bl = sea[k * 3 + 2];
          if (rf2 > 0.05 && !muted) {
            // lagoons: pale water over sand, broken into patches
            let m = rf2 * 1.1 + n1 * 0.55 - 0.3; m = m < 0 ? 0 : m > 0.72 ? 0.72 : m;
            R += (132 - R) * m; G += (222 - G) * m; Bl += (206 - Bl) * m;
          }
          const f = 1 + n1 * 0.05 + (cr[nk] / 127) * 0.035;
          buf[py * N + px] = ((al * 255) << 24) | ((Bl * f > 255 ? 255 : Bl * f) << 16) | ((G * f > 255 ? 255 : G * f) << 8) | (R * f > 255 ? 255 : R * f);
        }
      }
    }
    this.sctx.putImageData(img, 0, 0);
    over?.(this.sctx, s / st, ox / st - 1, oy / st - 1, N); // laid over the samples, before they are enlarged
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    ctx.drawImage(this.scratch, 0, 0, N, N, -st, -st, N * st, N * st);
  }
}
