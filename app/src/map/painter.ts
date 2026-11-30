// Paints static map content (terrain/lens fill, relief, features, rivers, lines, disputes,
// borders) into a tile canvas. Pure function of (data, style, tile rect, scale).
import { parseColor, rgb, mix, scale, desaturate, lighten, type RGB } from '../color';
import type { Data } from '../data';
import type { LensScale } from '../lens';
import type { LineItem } from '../types';
import { CORNERS, S, SQ3, hash01, clamp } from './geom';
import { IMP, type Derived } from './derive';
import * as A from './art';
import { districtStyle } from '../ui/icons';

export interface PaintStyle {
  lens: LensScale | null;
  worldview: string;
  lineLayers: string[]; // keys of lines.json layers to draw
  grid: boolean;
  /** draw improvements, buildings and settlements (default on) */
  improvements?: boolean;
  /** state / district borders (default on) */
  admin?: boolean;
}

const FEATURE_TINT: Record<string, [string, number]> = {
  forest: ['#3f6b2c', 0.42], jungle: ['#245a2c', 0.55], marsh: ['#6b8f6a', 0.35], mangrove: ['#2f6a55', 0.5],
  floodplains: ['#a9c26a', 0.28], oasis: ['#7fb36a', 0.18], glacier: ['#e8f1f7', 0.75], reef: ['#6fd3c3', 0.25],
};
const ROCK: RGB = [139, 125, 107];
const FOG: RGB = [96, 104, 116];
const DEEP: RGB = [22, 62, 102];
/** "unexplored" fog beyond the hex grid (map.ts paints the background clouds around this colour; the
 *  minimap uses it too). The sea only exists where water hexes exist and dissolves into this fog. */
export const FOG_BG: RGB = [27, 31, 38];
/** dark sea tone the outer water rings blend toward before they turn transparent */
const SEA_FOG: RGB = [24, 40, 56];

interface LineIndex { key: string; items: { it: LineItem; x0: number; y0: number; x1: number; y1: number; order: number }[] }

export class Painter {
  terrainRGB: RGB[] = [];
  featureNames: string[];
  countryRGB: RGB[] = [];
  lineIdx = new Map<string, LineIndex>();
  private hatch: CanvasPattern | null = null;
  private colorCache = new Map<string, { c: Uint32Array; nd: Uint8Array }>();

  invalidate() { this.colorCache.clear(); }

  /** packed ABGR colours for all hexes for the current style (cached until invalidate) */
  private colors(style: PaintStyle, lo: boolean) {
    const key = lo ? 'lo' : 'hi';
    let e = this.colorCache.get(key);
    if (e) return e;
    const n = this.d.n;
    const c = new Uint32Array(n), nd = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const v = this.baseColor(i, style, lo ? 3 : 10);
      if (!v) { nd[i] = 1; continue; }
      const al = Math.round(this.alphaOf(i) * 255);
      c[i] = (al << 24) | (Math.min(255, v[2] | 0) << 16) | (Math.min(255, v[1] | 0) << 8) | Math.min(255, v[0] | 0);
    }
    e = { c, nd };
    this.colorCache.set(key, e);
    return e;
  }

  /** per-pixel hex fill (fast for small hexes, no seams) */
  private pixelFill(ctx: CanvasRenderingContext2D, s: number, ox: number, oy: number, T: number, style: PaintStyle, lo: boolean) {
    const d = this.d;
    const { c, nd } = this.colors(style, lo);
    const img = ctx.createImageData(T, T);
    const buf = new Uint32Array(img.data.buffer);
    const bg = 0; // transparent: fog shows through
    const NDa = (255 << 24) | (98 << 16) | (92 << 8) | 88, NDb = (255 << 24) | (160 << 16) | (155 << 8) | 150;
    const inv = 1 / s, k1 = SQ3 / 3 / S, k2 = 1 / 3 / S, k3 = 2 / 3 / S;
    const { qmin, rmin, rspan, qspan, dense } = d;
    for (let py = 0; py < T; py++) {
      const wy = -(py + oy + 0.5) * inv;
      const rf = k3 * wy;
      const row = py * T;
      for (let px = 0; px < T; px++) {
        const wx = (px + ox + 0.5) * inv;
        const qf = k1 * wx - k2 * wy;
        const sf = -qf - rf;
        let q = Math.round(qf), r = Math.round(rf);
        const ss = Math.round(sf);
        const dq = Math.abs(q - qf), dr = Math.abs(r - rf), ds = Math.abs(ss - sf);
        if (dq > dr && dq > ds) q = -r - ss; else if (dr > ds) r = -q - ss;
        const a = q - qmin, b = r - rmin;
        let i = -1;
        if (a >= 0 && b >= 0 && a < qspan && b < rspan) i = dense[a * rspan + b];
        if (i < 0) buf[row + px] = bg;
        else buf[row + px] = nd[i] ? (((px + py + (oy | 0) + (ox | 0)) % 6) === 0 ? NDb : NDa) : c[i];
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  private nodataHatch: CanvasPattern | null = null;

  /** opacity of hex i: 1 on land; the outer sea rings fade out so the water dissolves into the fog */
  alphaOf(i: number): number {
    if (!this.d.water[i] || this.d.water[i] === 3) return 1;
    const ed = this.dv ? this.dv.edgeDist[i] : 255;
    if (ed >= 4) return 1;
    const t = (ed + 0.35) / 4.35;
    return t * t * (3 - 2 * t);
  }

  dv!: Derived;
  constructor(private d: Data) {
    const t = d.meta.terrain || {};
    this.terrainRGB = d.terrainKeys.map((k) => parseColor(t[k]?.color || '#999999'));
    this.featureNames = d.featureKeys;
    this.countryRGB = d.countryKeys.map((k) => parseColor(d.meta.countries[k]?.color || '#8A8F98'));
    for (const [key, items] of Object.entries(d.lines || {})) {
      if (!Array.isArray(items)) continue;
      const li: LineIndex = { key, items: [] };
      for (const it of items) {
        if (!it || !Array.isArray(it.coords) || it.coords.length < 2) continue;
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const [x, y] of it.coords) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        const p = it.props || {};
        let order = Number(p.order ?? p.strahler ?? p.ord_stra ?? p.ORD_STRA ?? p.width_class ?? p.rank ?? 5) || 5;
        if (/road|highway/i.test(key)) order = /motorway/i.test(String(p.road_class ?? p.kind ?? '')) ? 9 : 5;
        li.items.push({ it, x0, y0, x1, y1, order });
      }
      this.lineIdx.set(key, li);
    }
  }

  private patterns(ctx: CanvasRenderingContext2D) {
    if (!this.hatch) {
      const c = document.createElement('canvas');
      c.width = c.height = 8;
      const g = c.getContext('2d')!;
      g.strokeStyle = 'rgba(120,20,20,0.45)';
      g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(-2, 10); g.lineTo(10, -2); g.moveTo(-2, 2); g.lineTo(2, -2); g.moveTo(6, 10); g.lineTo(10, 6); g.stroke();
      this.hatch = ctx.createPattern(c, 'repeat');
      const c2 = document.createElement('canvas');
      c2.width = c2.height = 6;
      const g2 = c2.getContext('2d')!;
      g2.fillStyle = 'rgb(88,92,98)'; g2.fillRect(0, 0, 6, 6);
      g2.strokeStyle = 'rgba(150,155,160,0.6)'; g2.lineWidth = 1;
      g2.beginPath(); g2.moveTo(0, 6); g2.lineTo(6, 0); g2.stroke();
      this.nodataHatch = ctx.createPattern(c2, 'repeat');
    }
  }

  countryArr(style: PaintStyle) {
    return this.d.wvCountry[style.worldview] || this.d.wvCountry.defacto;
  }

  /** base fill colour for hex i */
  baseColor(i: number, style: PaintStyle, R0 = 10): RGB | null {
    const d = this.d;
    const w = d.water[i];
    const jit = 1 + (hash01(d.q[i], d.r[i]) - 0.5) * 0.07;
    if (style.lens) {
      const L = style.lens;
      if (w) {
        if (L.lens.column === 'terrain') { const c = L.colorOf(i); if (c) return c; }
        const dep = d.waterDepth[i];
        const base: RGB = w === 3 ? [70, 110, 140] : dep <= 1 ? [74, 118, 148] : mix([58, 98, 130], [24, 50, 78], clamp((dep - 1) / 6, 0, 1));
        return base;
      }
      let c: RGB | null;
      if (L.lens.column === 'admin') {
        const cc = this.countryArr(style)[i];
        c = cc === 255 ? null : this.countryRGB[cc];
      } else c = L.colorOf(i);
      if (!c) return null; // no data -> hatch
      return scale(c, Math.pow(d.shade[i], 0.8) * (0.97 + (jit - 1) * 0.5));
    }
    if (w) {
      if (w === 3) return scale(this.terrainRGB[d.terrain[i]] || [76, 152, 194], jit * 0.98);
      const coast = this.terrainRGB[d.terrainKeys.indexOf('coast')] || [90, 166, 200];
      const ocean = this.terrainRGB[d.terrainKeys.indexOf('ocean')] || [43, 106, 150];
      const dep = d.waterDepth[i];
      let c = dep <= 1 ? coast : dep === 2 ? mix(coast, ocean, 0.55) : dep < 6 ? mix(ocean, DEEP, clamp((dep - 3) / 3, 0, 1)) : DEEP;
      if (this.featureNames[d.feature[i]] === 'reef') c = mix(c, [111, 211, 195], 0.3);
      const ed = this.dv ? this.dv.edgeDist[i] : 255;
      if (ed < 4) c = mix(c, SEA_FOG, 0.5 * (1 - ed / 4));
      return scale(c, 1 + (jit - 1) * 0.5 * clamp((5 - dep) / 3, 0, 1));
    }
    let c = this.terrainRGB[d.terrain[i]] || [180, 170, 100];
    const f = this.featureNames[d.feature[i]];
    const ft = FEATURE_TINT[f];
    if (ft) c = mix(c, parseColor(ft[0]), ft[1]);
    const rel = d.relief[i];
    const tname = d.terrainKeys[d.terrain[i]];
    if (rel === 2 && tname !== 'snow') c = mix(c, ROCK, R0 < 5 ? 0.62 : 0.5);
    if (rel === 2 && R0 < 5) { const e = d.elev ? d.elev[i] : NaN; if (tname === 'snow' || (Number.isFinite(e) && e > 4500)) c = mix(c, [236, 240, 245], 0.55); }
    else if (rel === 1) c = scale(c, 0.94);
    c = scale(c, d.shade[i] * jit);
    return c;
  }

  paint(ctx: CanvasRenderingContext2D, s: number, ox: number, oy: number, T: number, style: PaintStyle) {
    const d = this.d;
    this.patterns(ctx);
    const R = S * s; // device px corner radius
    const pad = 2 * 20; // km
    const wx0 = ox / s - pad, wx1 = (ox + T) / s + pad;
    const wy1 = -oy / s + pad, wy0 = -(oy + T) / s - pad; // world y range
    const RS = 20 * Math.sqrt(3) / 2;
    const r0 = Math.floor(wy0 / RS) - 1, r1 = Math.ceil(wy1 / RS) + 1;
    const list: number[] = [];
    for (let r = r1; r >= r0; r--) { // north (top) first
      const qa = Math.floor(wx0 / 20 - r / 2) - 1, qb = Math.ceil(wx1 / 20 - r / 2) + 1;
      for (let q = qa; q <= qb; q++) { const i = d.index(q, r); if (i >= 0) list.push(i); }
    }
    ctx.clearRect(0, 0, T, T);
    if (!list.length) return;
    const X = (i: number) => d.x[i] * s - ox;
    const Y = (i: number) => -d.y[i] * s - oy;
    const Rf = R + (R < 6 ? 0.6 : 0.35);
    // 1. fills
    const nodata: number[] = [];
    if (R < 12) this.pixelFill(ctx, s, ox, oy, T, style, R < 5);
    else for (const i of list) {
      const c = this.baseColor(i, style, R);
      const cx = X(i), cy = Y(i);
      const al = this.alphaOf(i);
      // translucent outer sea: no overdraw padding (overlapping edges would show as a lattice)
      const Rh = al < 1 ? R : Rf;
      ctx.beginPath();
      ctx.moveTo(cx + CORNERS[0][0] * Rh, cy + CORNERS[0][1] * Rh);
      for (let k = 1; k < 6; k++) ctx.lineTo(cx + CORNERS[k][0] * Rh, cy + CORNERS[k][1] * Rh);
      ctx.closePath();
      if (c) { ctx.fillStyle = al < 1 ? rgb(c, al) : rgb(c); ctx.fill(); } else { ctx.fillStyle = this.nodataHatch!; ctx.fill(); nodata.push(i); }
    }
    // 2. texture & bevel
    if (R >= 10) this.texture(ctx, list, X, Y, R, style);
    // 3. grid (not on open sea)
    if (style.grid && R >= 9) {
      ctx.beginPath();
      for (const i of list) {
        if (d.water[i] && d.waterDepth[i] > 2) continue;
        const cx = X(i), cy = Y(i);
        // edges 0..2 own the shared boundary; 3..5 only where the neighbour will not draw it
        for (let k = 0; k < 6; k++) {
          if (k >= 3) { const j = d.neighbors[i * 6 + k]; if (j >= 0 && !(d.water[j] && d.waterDepth[j] > 2)) continue; }
          ctx.moveTo(cx + CORNERS[k][0] * R, cy + CORNERS[k][1] * R);
          ctx.lineTo(cx + CORNERS[(k + 1) % 6][0] * R, cy + CORNERS[(k + 1) % 6][1] * R);
        }
      }
      ctx.strokeStyle = `rgba(20,25,20,${clamp(0.05 + R * 0.002, 0.06, 0.16)})`;
      ctx.lineWidth = R > 40 ? 1.5 : 1;
      ctx.stroke();
    }
    // 4a. flat ground art (fields, salt pans, quarries) — under every upright glyph
    const vis = list.filter((i) => { const cx = X(i), cy = Y(i); return !(cx < -2 * R || cx > T + 2 * R || cy < -2 * R || cy > T + 2.5 * R); });
    const art = !style.lens && style.improvements !== false;
    if (art && R >= 6) for (const i of vis) this.ground(ctx, i, X(i), Y(i), R);
    // 4b. features, relief, improvements and buildings (north to south)
    if (R >= 2.6) {
      for (const i of vis) {
        const cx = X(i), cy = Y(i);
        const built = art && this.upright(ctx, i, cx, cy, R, true);
        if (!style.lens && !built) this.feature(ctx, i, cx, cy, R);
        if (!built) this.relief(ctx, i, cx, cy, R, style);
        if (art) this.upright(ctx, i, cx, cy, R, false);
      }
    }
    // 5. rivers and other lines
    this.lines(ctx, s, ox, oy, T, R, style);
    // 6. disputes
    this.disputes(ctx, list, X, Y, R);
    // 7. admin borders, city territory borders, country borders
    if (style.admin !== false && style.lens?.lens.key !== '__history') this.adminBorders(ctx, list, X, Y, R, style);
    this.borders(ctx, list, X, Y, R, style);
  }

  private texture(ctx: CanvasRenderingContext2D, list: number[], X: (i: number) => number, Y: (i: number) => number, R: number, style: PaintStyle) {
    // everything batched into a handful of paths (one fill/stroke per style)
    const d = this.d;
    const n = R < 16 ? 3 : R < 40 ? 7 : 14;
    const inR = R * 0.93;
    const light = new Path2D(), dark = new Path2D(), spD = new Path2D(), spL = new Path2D(), wv1 = new Path2D(), wv2 = new Path2D();
    const ex = R * 0.1, ey = R * 0.06;
    for (const i of list) {
      const cx = X(i), cy = Y(i);
      const w = d.water[i];
      if (R >= 10 && (!w || w === 3)) {
        light.moveTo(cx + CORNERS[2][0] * inR, cy + CORNERS[2][1] * inR);
        for (const k of [3, 4, 5]) light.lineTo(cx + CORNERS[k][0] * inR, cy + CORNERS[k][1] * inR);
        dark.moveTo(cx + CORNERS[5][0] * inR, cy + CORNERS[5][1] * inR);
        for (const k of [0, 1, 2]) dark.lineTo(cx + CORNERS[k][0] * inR, cy + CORNERS[k][1] * inR);
      }
      if ((style.lens && !w) || R < 16) continue;
      const q = d.q[i], r = d.r[i];
      if (w) {
        if (R < 14 || w === 3 || this.alphaOf(i) < 0.9) continue;
        const p = d.waterDepth[i] <= 1 ? wv1 : wv2;
        for (let k = 0; k < Math.min(4, n / 2); k++) {
          const a = hash01(q, r, k + 10) * 6.283, rr = Math.sqrt(hash01(q, r, k + 20)) * R * 0.6;
          const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr * 0.85, ww = R * 0.18;
          p.moveTo(px - ww, py);
          p.quadraticCurveTo(px - ww / 2, py - ww * 0.45, px, py);
          p.quadraticCurveTo(px + ww / 2, py + ww * 0.45, px + ww, py);
        }
        continue;
      }
      for (let k = 0; k < n; k++) {
        const a = hash01(q, r, k + 1) * 6.283, rr = Math.sqrt(hash01(q, r, k + 31)) * R * 0.75;
        const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr * 0.9;
        const p = hash01(q, r, k + 61) < 0.55 ? spD : spL;
        p.rect(px - ex, py - ey, ex * 2, ey * 2);
      }
    }
    ctx.fillStyle = 'rgba(40,30,10,0.09)'; ctx.fill(spD);
    ctx.fillStyle = 'rgba(255,255,220,0.09)'; ctx.fill(spL);
    if (R >= 10) {
      ctx.lineWidth = Math.max(1, R * 0.06);
      ctx.strokeStyle = 'rgba(255,255,240,0.10)'; ctx.stroke(light);
      ctx.strokeStyle = 'rgba(0,0,0,0.10)'; ctx.stroke(dark);
    }
    if (R >= 14) {
      ctx.lineWidth = Math.max(1, R * 0.035);
      ctx.strokeStyle = 'rgba(230,250,255,0.22)'; ctx.stroke(wv1);
      ctx.strokeStyle = 'rgba(200,230,255,0.12)'; ctx.stroke(wv2);
    }
  }

  private builtV: (number | null)[] | null = null;
  private densV: (number | null)[] | null = null;

  /** flat improvements painted on the ground, clipped to the hex */
  private ground(ctx: CanvasRenderingContext2D, i: number, cx: number, cy: number, R: number) {
    const d = this.d, dv = this.dv;
    if (d.water[i] || dv.cityCentres.has(i) || dv.districtAt.has(i)) return;
    const k = dv.imp[i];
    if (k === IMP.FARM) A.fields(ctx, cx, cy, R, d.q[i], d.r[i], dv.impSub[i], dv.impAmt[i]);
    else if (k === IMP.SALT && R >= 10) A.saltPans(ctx, cx, cy, R);
    else if (k === IMP.QUARRY && R >= 10) A.quarry(ctx, cx, cy, R);
  }

  /** upright glyphs: buildings (pre = city centres / districts / sprawl, returns true if the hex is built over)
   *  and, after the natural features, improvements and infrastructure */
  private upright(ctx: CanvasRenderingContext2D, i: number, cx: number, cy: number, R: number, pre: boolean): boolean {
    const d = this.d, dv = this.dv;
    const q = d.q[i], r = d.r[i];
    if (pre) {
      const city = dv.cityCentres.get(i);
      if (city && R >= 6) {
        const col = this.countryRGB[this.d.countryKeys.indexOf(city.country)] || [200, 160, 80];
        A.cityCentre(ctx, cx, cy, R, city.size, city.id, rgb(col));
        return true;
      }
      const dd = dv.districtAt.get(i);
      if (dd && R >= 10) {
        A.districtArt(ctx, dd.type, cx, cy, R, districtStyle(dd.type).color);
        return true;
      }
      if (!d.water[i] && d.scope[i] && R >= 7) {
        if (!this.builtV) { this.builtV = (d.cols.built || []) as (number | null)[]; this.densV = (d.cols.density || []) as (number | null)[]; }
        const built = this.builtV[i] ?? 0, dens = this.densV![i] ?? 0;
        if (built >= 0.12 && dens >= 1000) {
          // urban sprawl: blocks over the whole hex
          const n = Math.round(clamp(built * 40, 5, R < 14 ? 6 : 16));
          A.houses(ctx, cx, cy, R, q, r, n, clamp((built - 0.12) * 2, 0, 1));
          return true;
        }
      }
      return false;
    }
    if (d.water[i]) {
      if (dv.imp[i] === IMP.FISH && R >= 9) A.fishingBoats(ctx, cx, cy, R, q, r);
      return false;
    }
    if (dv.cityCentres.has(i) || dv.districtAt.has(i)) return false;
    const k = dv.imp[i];
    if (R >= 9) {
      if (k === IMP.PLANT) A.plantation(ctx, cx, cy, R, q, r, dv.impSub[i]);
      else if (k === IMP.PASTURE) A.pasture(ctx, cx, cy, R, q, r, dv.impSub[i] === 1);
      else if (k === IMP.MINE) A.mine(ctx, cx, cy, R, dv.impSub[i]);
      else if (k === IMP.OIL) A.oil(ctx, cx, cy, R);
      if (dv.lumber[i] && R >= 16) A.lumber(ctx, cx, cy, R);
    }
    // villages: built-up share and density
    if (R >= 7 && d.scope[i]) {
      const built = this.builtV?.[i] ?? 0, dens = this.densV?.[i] ?? 0;
      if ((built >= 0.04 && dens >= 400) || (built >= 0.025 && dens >= 1500)) {
        const n = Math.max(1, Math.min(R < 12 ? 3 : 6, Math.round(built * 40 + Math.log10(dens) - 2.5)));
        A.houses(ctx, cx - R * 0.25, cy - R * 0.25, R * 0.6, q, r, n, 0);
      }
    }
    // infrastructure from features (largest first; at most two per hex)
    const inf = dv.infra.get(i);
    if (inf && R >= 12) {
      let drawn = 0;
      for (const o of inf) {
        if (drawn >= (R >= 30 ? 2 : 1)) break;
        const ox = drawn ? R * 0.35 : 0, oy = drawn ? -R * 0.3 : 0, RR = drawn ? R * 0.6 : R * 0.85;
        if (o.kind === 'airport') A.airport(ctx, cx + ox, cy + oy, RR, o.size > 1);
        else if (o.kind === 'port') A.port(ctx, cx + ox, cy + oy, RR, o.size > 1);
        else if (o.kind === 'power') A.powerPlant(ctx, cx + ox, cy + oy, RR, o.sub, o.size > 1);
        else if (o.kind === 'dam') A.dam(ctx, cx + ox, cy + oy, RR * 0.8);
        else if (o.kind === 'factory') A.factory(ctx, cx + R * 0.3 + ox * 0.3, cy + R * 0.35 + oy * 0.3, RR * 0.9, o.size > 1);
        drawn++;
      }
    }
    return false;
  }

  private feature(ctx: CanvasRenderingContext2D, i: number, cx: number, cy: number, R: number) {
    const d = this.d;
    const f = this.featureNames[d.feature[i]];
    if (!f || f === 'none' || R < 4) return;
    const q = d.q[i], r = d.r[i];
    const t = R * 0.2;
    const spots = (n: number, spread = 0.6) => {
      const out: [number, number][] = [];
      for (let k = 0; k < n; k++) {
        const a = hash01(q, r, k + 101) * 6.283, rr = (0.25 + 0.75 * Math.sqrt(hash01(q, r, k + 131))) * R * spread;
        out.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8 + R * 0.1]);
      }
      return out.sort((a, b) => a[1] - b[1]);
    };
    const many = R < 10 ? 1 : R < 22 ? 4 : 7;
    switch (f) {
      case 'forest':
        for (const [x, y] of spots(many + 1)) A.tree(ctx, x, y, t, hash01(x | 0, y | 0) < 0.5, '#2e5a24', '#4d8a39');
        break;
      case 'jungle':
        for (const [x, y] of spots(many + 1)) {
          if (hash01(x | 0, y | 0, 3) < 0.45 && R > 8) A.palm(ctx, x, y, t);
          else A.tree(ctx, x, y, t * 1.1, true, '#1e5129', '#2f7a3a');
        }
        break;
      case 'mangrove':
        for (const [x, y] of spots(many)) {
          ctx.strokeStyle = '#4a3a25'; ctx.lineWidth = Math.max(0.8, t * 0.12);
          ctx.beginPath(); ctx.moveTo(x - t * 0.5, y + t * 0.2); ctx.quadraticCurveTo(x, y - t * 0.6, x + t * 0.5, y + t * 0.2); ctx.stroke();
          A.tree(ctx, x, y - t * 0.2, t * 0.9, true, '#2a6650', '#3f8a6a');
        }
        break;
      case 'marsh':
        for (const [x, y] of spots(many, 0.55)) {
          ctx.fillStyle = 'rgba(70,130,160,0.55)';
          ctx.beginPath(); ctx.ellipse(x, y + t * 0.3, t * 0.9, t * 0.3, 0, 0, 6.283); ctx.fill();
          ctx.strokeStyle = '#3d5c2e'; ctx.lineWidth = Math.max(0.8, t * 0.12);
          ctx.beginPath();
          for (let k = -1; k <= 1; k++) { ctx.moveTo(x + k * t * 0.3, y + t * 0.2); ctx.lineTo(x + k * t * 0.45, y - t * (0.9 + 0.2 * k * k)); }
          ctx.stroke();
        }
        break;
      case 'floodplains': {
        ctx.lineWidth = Math.max(1, R * 0.07);
        for (let k = -1; k <= 1; k++) {
          const yy = cy + k * R * 0.38;
          ctx.strokeStyle = k === 0 ? 'rgba(110,170,200,0.45)' : 'rgba(230,225,140,0.45)';
          ctx.beginPath();
          ctx.moveTo(cx - R * 0.62, yy);
          ctx.bezierCurveTo(cx - R * 0.2, yy - R * 0.12, cx + R * 0.2, yy + R * 0.12, cx + R * 0.62, yy);
          ctx.stroke();
        }
        break;
      }
      case 'oasis':
        ctx.fillStyle = 'rgba(60,140,170,0.85)';
        ctx.beginPath(); ctx.ellipse(cx, cy + R * 0.25, R * 0.32, R * 0.14, 0, 0, 6.283); ctx.fill();
        if (R > 8) A.palm(ctx, cx - R * 0.2, cy + R * 0.15, t);
        break;
      case 'reef':
        for (const [x, y] of spots(many + 2, 0.7)) {
          ctx.fillStyle = hash01(x | 0, y | 0) < 0.5 ? 'rgba(240,150,140,0.75)' : 'rgba(150,235,215,0.8)';
          ctx.beginPath(); ctx.arc(x, y, Math.max(0.8, t * 0.35), 0, 6.283); ctx.fill();
        }
        break;
      case 'glacier':
        ctx.strokeStyle = 'rgba(110,160,200,0.6)'; ctx.lineWidth = Math.max(0.8, R * 0.03);
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const a = hash01(q, r, k + 7) * 3, x0 = cx - R * 0.5 + k * R * 0.35, y0 = cy - R * 0.3 + a * R * 0.1;
          ctx.moveTo(x0, y0); ctx.lineTo(x0 + R * 0.15, y0 + R * 0.25); ctx.lineTo(x0 + R * 0.05, y0 + R * 0.5);
        }
        ctx.stroke();
        break;
    }
    ctx.globalAlpha = 1;
  }

  private relief(ctx: CanvasRenderingContext2D, i: number, cx: number, cy: number, R: number, style: PaintStyle) {
    const d = this.d;
    const rel = d.relief[i];
    if (!rel || d.water[i]) return;
    const q = d.q[i], r = d.r[i];
    const lens = !!style.lens;
    const alpha = lens ? 0.5 : 1;
    ctx.globalAlpha = alpha;
    if (rel === 1) {
      if (R < 6) { ctx.globalAlpha = 1; return; }
      const nb = R < 12 ? 2 : 3;
      for (let k = 0; k < nb; k++) {
        const bx = cx + (k - (nb - 1) / 2) * R * 0.5 + (hash01(q, r, k + 3) - 0.5) * R * 0.2;
        const by = cy + R * 0.12 + (k % 2) * R * 0.22 - R * 0.08;
        const rb = R * (0.3 + 0.08 * hash01(q, r, k));
        ctx.fillStyle = lens ? 'rgba(255,255,255,0.25)' : 'rgba(255,245,210,0.22)';
        ctx.beginPath(); ctx.moveTo(bx - rb, by); ctx.quadraticCurveTo(bx - rb * 0.1, by - rb * 1.25, bx + rb, by); ctx.closePath(); ctx.fill();
        ctx.fillStyle = lens ? 'rgba(0,0,0,0.25)' : 'rgba(40,25,5,0.25)';
        ctx.beginPath(); ctx.moveTo(bx + rb * 0.05, by - rb * 0.62); ctx.quadraticCurveTo(bx + rb * 0.6, by - rb * 0.45, bx + rb, by); ctx.lineTo(bx + rb * 0.25, by); ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
      return;
    }
    // mountains
    if (R < 4.5) { ctx.globalAlpha = 1; return; }
    const e = d.elev ? d.elev[i] : NaN;
    const tname = d.terrainKeys[d.terrain[i]];
    const snowy = tname === 'snow' || tname === 'tundra' || (Number.isFinite(e) ? e > 3800 : true);
    const peaks = R < 6 ? 1 : R < 14 ? 2 : 3;
    const pts: [number, number, number][] = [];
    if (peaks === 1) pts.push([0, 0.15, 1.1]);
    else if (peaks === 2) pts.push([-0.28, 0.25, 0.85], [0.22, 0.32, 1.05]);
    else pts.push([-0.38, 0.22, 0.75], [0.36, 0.25, 0.8], [0, 0.38, 1.1]);
    for (const [ox, oy, sz] of pts) {
      const jx = (hash01(q, r, (ox * 10) | 0) - 0.5) * R * 0.08;
      const bx = cx + ox * R + jx, by = cy + oy * R + R * 0.25;
      const h = R * 0.95 * sz, w = R * 0.5 * sz;
      const tipx = bx + w * 0.05, tipy = by - h;
      // light face
      ctx.fillStyle = lens ? 'rgba(235,235,235,0.85)' : '#a89a86';
      ctx.beginPath(); ctx.moveTo(bx - w, by); ctx.lineTo(tipx, tipy); ctx.lineTo(bx + w * 0.15, by); ctx.closePath(); ctx.fill();
      // dark face
      ctx.fillStyle = lens ? 'rgba(60,60,60,0.85)' : '#5f5246';
      ctx.beginPath(); ctx.moveTo(tipx, tipy); ctx.lineTo(bx + w, by); ctx.lineTo(bx + w * 0.15, by); ctx.closePath(); ctx.fill();
      if (snowy && R >= 5) {
        const f = 0.36;
        ctx.fillStyle = '#f4f7fa';
        ctx.beginPath();
        ctx.moveTo(tipx, tipy);
        ctx.lineTo(tipx - w * f * 1.05, tipy + h * f);
        ctx.lineTo(tipx - w * f * 0.4, tipy + h * f * 0.8);
        ctx.lineTo(tipx - w * 0.05, tipy + h * f * 1.05);
        ctx.lineTo(tipx + w * f * 0.4, tipy + h * f * 0.78);
        ctx.lineTo(tipx + w * f * 0.95, tipy + h * f);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(120,140,170,0.45)';
        ctx.beginPath(); ctx.moveTo(tipx, tipy); ctx.lineTo(tipx + w * f * 0.95, tipy + h * f); ctx.lineTo(tipx + w * f * 0.4, tipy + h * f * 0.78); ctx.lineTo(tipx - w * 0.05, tipy + h * f * 1.05); ctx.closePath(); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private lines(ctx: CanvasRenderingContext2D, s: number, ox: number, oy: number, T: number, R: number, style: PaintStyle) {
    const wx0 = ox / s - 30, wx1 = (ox + T) / s + 30, wy1 = -oy / s + 30, wy0 = -(oy + T) / s - 30;
    const layers = style.lineLayers;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // draw lines only over painted hexes (no rivers/rails floating over the fog beyond the grid)
    ctx.globalCompositeOperation = 'source-atop';
    for (const key of layers) {
      const li = this.lineIdx.get(key);
      if (!li) {
        if (key === 'rivers') this.riverFlags(ctx, s, ox, oy, T, R);
        continue;
      }
      const st = lineStyle(key);
      if (st.minR && R < st.minR) continue;
      const vis = li.items.filter((o) => o.x1 >= wx0 && o.x0 <= wx1 && o.y1 >= wy0 && o.y0 <= wy1);
      if (!vis.length) continue;
      const passes = st.passes;
      for (const p of passes) {
        ctx.setLineDash(p.dash ? p.dash.map((v) => v * clamp(R / 12, 0.6, 2.5)) : []);
        for (const o of vis) {
          let w = p.w(R, o.order);
          if (w <= 0) continue;
          if (key === 'rivers' && o.order < riverMinOrder(R)) continue;
          if (st.minR && o.order < 9 && R < st.minR * 1.8 && /road|highway/i.test(key)) continue;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = w;
          ctx.beginPath();
          const c = o.it.coords;
          ctx.moveTo(c[0][0] * s - ox, -c[0][1] * s - oy);
          for (let k = 1; k < c.length; k++) ctx.lineTo(c[k][0] * s - ox, -c[k][1] * s - oy);
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  private riverFlags(ctx: CanvasRenderingContext2D, s: number, ox: number, oy: number, T: number, R: number) {
    const d = this.d;
    if (R < 4) return;
    ctx.strokeStyle = '#3d8ec9';
    ctx.lineWidth = clamp(R * 0.1, 1, 5);
    ctx.beginPath();
    const x0 = ox / s - 20, x1 = (ox + T) / s + 20, y1 = -oy / s + 20, y0 = -(oy + T) / s - 20;
    for (let i = 0; i < d.n; i++) {
      if (!d.river[i]) continue;
      const x = d.x[i], y = d.y[i];
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      for (const k of [0, 4, 5]) {
        const j = d.neighbors[i * 6 + k];
        if (j >= 0 && (d.river[j] || d.water[j])) {
          ctx.moveTo(x * s - ox, -y * s - oy);
          ctx.lineTo(d.x[j] * s - ox, -d.y[j] * s - oy);
        }
      }
    }
    ctx.stroke();
  }

  private disputes(ctx: CanvasRenderingContext2D, list: number[], X: (i: number) => number, Y: (i: number) => number, R: number) {
    const d = this.d;
    const dl = list.filter((i) => d.dispute[i] >= 0);
    if (!dl.length) return;
    ctx.fillStyle = this.hatch!;
    ctx.beginPath();
    for (const i of dl) {
      const cx = X(i), cy = Y(i), Rr = R + 0.4;
      ctx.moveTo(cx + CORNERS[0][0] * Rr, cy + CORNERS[0][1] * Rr);
      for (let k = 1; k < 6; k++) ctx.lineTo(cx + CORNERS[k][0] * Rr, cy + CORNERS[k][1] * Rr);
      ctx.closePath();
    }
    ctx.fill();
    // dashed boundary of each disputed area
    ctx.beginPath();
    for (const i of dl) {
      const cx = X(i), cy = Y(i);
      for (let k = 0; k < 6; k++) {
        const j = d.neighbors[i * 6 + k];
        if (j >= 0 && d.dispute[j] === d.dispute[i]) continue;
        if (j >= 0 && d.water[j] && d.water[i] === 0 && d.dispute[j] < 0) continue; // coast
        ctx.moveTo(cx + CORNERS[k][0] * R, cy + CORNERS[k][1] * R);
        ctx.lineTo(cx + CORNERS[(k + 1) % 6][0] * R, cy + CORNERS[(k + 1) % 6][1] * R);
      }
    }
    ctx.strokeStyle = 'rgba(255,240,220,0.9)';
    ctx.lineWidth = clamp(R * 0.1, 1, 3.5);
    ctx.setLineDash([clamp(R * 0.35, 3, 12), clamp(R * 0.25, 2, 8)]);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(170,30,30,0.95)';
    ctx.lineWidth = clamp(R * 0.06, 0.8, 2.2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /** state / province borders (admin1 of the hex's census district) and, closer in, district borders */
  private adminBorders(ctx: CanvasRenderingContext2D, list: number[], X: (i: number) => number, Y: (i: number) => number, R: number, style: PaintStyle) {
    if (R < 2.2) return;
    const d = this.d, A1 = this.dv.admin1, C = this.countryArr(style);
    const st = new Path2D(), di = new Path2D();
    const withDistricts = R >= 13;
    for (const i of list) {
      const a = A1[i];
      if (a < 0 || d.water[i]) continue;
      const cx = X(i), cy = Y(i);
      for (let k = 0; k < 3; k++) {
        const j = d.neighbors[i * 6 + k];
        if (j < 0 || d.water[j] || C[j] !== C[i]) continue;
        const b = A1[j];
        if (b < 0) continue;
        const p = b !== a ? st : withDistricts && d.district[j] !== d.district[i] && d.district[j] >= 0 ? di : null;
        if (!p) continue;
        p.moveTo(cx + CORNERS[k][0] * R, cy + CORNERS[k][1] * R);
        p.lineTo(cx + CORNERS[(k + 1) % 6][0] * R, cy + CORNERS[(k + 1) % 6][1] * R);
      }
    }
    ctx.lineCap = 'round';
    if (withDistricts) {
      ctx.setLineDash([Math.max(1.5, R * 0.06), Math.max(2, R * 0.08)]);
      ctx.strokeStyle = 'rgba(255,250,232,0.42)';
      ctx.lineWidth = clamp(R * 0.022, 0.7, 1.6);
      ctx.stroke(di);
    }
    const w = clamp(R * 0.05, 0.8, 3.2);
    ctx.setLineDash([]);
    ctx.strokeStyle = `rgba(35,25,15,${clamp(0.18 + R * 0.006, 0.2, 0.4)})`;
    ctx.lineWidth = w + clamp(R * 0.04, 1, 3);
    ctx.stroke(st);
    if (R >= 8) ctx.setLineDash([R * 0.32, R * 0.12]);
    ctx.strokeStyle = style.lens ? 'rgba(255,255,255,0.8)' : `rgba(255,244,214,${clamp(0.45 + R * 0.01, 0.5, 0.9)})`;
    ctx.lineWidth = w;
    ctx.stroke(st);
    ctx.setLineDash([]);
  }

  private band(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number, k: number, g: number) {
    const a = CORNERS[k], b = CORNERS[(k + 1) % 6];
    const Ri = Math.max(0, R - g * 1.1547);
    ctx.moveTo(cx + a[0] * R, cy + a[1] * R);
    ctx.lineTo(cx + b[0] * R, cy + b[1] * R);
    ctx.lineTo(cx + b[0] * Ri, cy + b[1] * Ri);
    ctx.lineTo(cx + a[0] * Ri, cy + a[1] * Ri);
    ctx.closePath();
  }

  private borders(ctx: CanvasRenderingContext2D, list: number[], X: (i: number) => number, Y: (i: number) => number, R: number, style: PaintStyle) {
    const d = this.d;
    const C = this.countryArr(style);
    const scopeSet = new Set(d.meta.scope || []);
    // city territory borders
    if (R >= 10) {
      ctx.beginPath();
      const g = clamp(R * 0.045, 0.8, 3);
      for (const i of list) {
        const o = d.owner[i];
        if (o < 0 || d.water[i]) continue;
        const cx = X(i), cy = Y(i);
        for (let k = 0; k < 6; k++) {
          const j = d.neighbors[i * 6 + k];
          if (j < 0 || d.water[j] || d.owner[j] === o || C[j] !== C[i]) continue;
          this.band(ctx, cx, cy, R, k, g);
        }
      }
      ctx.fillStyle = `rgba(255,250,230,${clamp((R - 10) / 40, 0.15, 0.35)})`;
      ctx.fill();
    }
    // worldview: tint hexes that this government's map assigns differently from de facto control
    if (style.worldview !== 'defacto') {
      const D0 = d.wvCountry.defacto;
      const byClaim = new Map<number, number[]>();
      for (const i of list) {
        if (d.water[i] || C[i] === D0[i] || C[i] === 255) continue;
        let a = byClaim.get(C[i]);
        if (!a) byClaim.set(C[i], (a = []));
        a.push(i);
      }
      for (const [c, arr] of byClaim) {
        ctx.beginPath();
        for (const i of arr) {
          const cx = X(i), cy = Y(i);
          ctx.moveTo(cx + CORNERS[0][0] * R, cy + CORNERS[0][1] * R);
          for (let k = 1; k < 6; k++) ctx.lineTo(cx + CORNERS[k][0] * R, cy + CORNERS[k][1] * R);
          ctx.closePath();
        }
        ctx.fillStyle = rgb(this.countryRGB[c] || [140, 140, 140], style.lens ? 0.3 : 0.38);
        ctx.fill();
      }
    }
    // country borders: group edges per country colour. Edge type: 0 land border, 1 coast,
    // 2 frontier (the grid ends: the land continues into a neighbouring country that is not mapped)
    const narrow = clamp(R * 0.13, 1.3, 6.5), glow = R >= 5 ? clamp(R * 0.34, 2, 18) : 0;
    const byC = new Map<number, number[]>(); // country -> [i,k,type,...]
    const front: number[] = [];
    for (const i of list) {
      const c = C[i];
      if (c === 255 || d.water[i]) continue;
      for (let k = 0; k < 6; k++) {
        const j = d.neighbors[i * 6 + k];
        const cj = j >= 0 && !d.water[j] ? C[j] : 255;
        if (cj === c) continue;
        let a = byC.get(c);
        if (!a) byC.set(c, (a = []));
        const type = j < 0 ? 2 : cj === 255 ? 1 : 0;
        a.push(i, k, type);
        if (type === 2) front.push(i, k);
      }
    }
    // frontier: a dark rim with a soft shadow falling onto the fog, so land borders with unmapped
    // neighbours read as a clean edge of the known world (not as a coastline)
    if (front.length) {
      ctx.save();
      ctx.beginPath();
      for (let t = 0; t < front.length; t += 2) {
        const i = front[t], k = front[t + 1], cx = X(i), cy = Y(i);
        ctx.moveTo(cx + CORNERS[k][0] * R, cy + CORNERS[k][1] * R);
        ctx.lineTo(cx + CORNERS[(k + 1) % 6][0] * R, cy + CORNERS[(k + 1) % 6][1] * R);
      }
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = clamp(R * 0.6, 3, 16);
      ctx.strokeStyle = 'rgba(14,16,20,0.95)';
      ctx.lineWidth = clamp(R * 0.09, 1.2, 4.5);
      ctx.stroke();
      ctx.restore();
    }
    for (const [c, arr] of byC) {
      const code = d.countryKeys[c];
      const inScope = scopeSet.has(code);
      const col = this.countryRGB[c] || [140, 140, 140];
      if (glow && inScope) {
        ctx.beginPath();
        for (let t = 0; t < arr.length; t += 3) this.band(ctx, X(arr[t]), Y(arr[t]), R, arr[t + 1], arr[t + 2] === 1 ? glow * 0.6 : glow);
        ctx.fillStyle = rgb(col, style.lens ? 0.14 : 0.34);
        ctx.fill();
      }
      ctx.beginPath();
      for (let t = 0; t < arr.length; t += 3) {
        if (arr[t + 2] === 1 && !inScope) continue;
        this.band(ctx, X(arr[t]), Y(arr[t]), R, arr[t + 1], inScope ? (arr[t + 2] === 1 ? narrow * 0.6 : narrow) : narrow * 0.55);
      }
      ctx.fillStyle = inScope ? rgb(lighten(col, 0.08)) : rgb(col, 0.8);
      ctx.fill();
    }
    // dark hairline on land-land country boundaries
    if (R >= 3) {
      ctx.beginPath();
      for (const i of list) {
        const c = C[i];
        if (c === 255 || d.water[i]) continue;
        const cx = X(i), cy = Y(i);
        for (let k = 0; k < 3; k++) {
          const j = d.neighbors[i * 6 + k];
          if (j < 0 || d.water[j] || C[j] === c) continue;
          ctx.moveTo(cx + CORNERS[k][0] * R, cy + CORNERS[k][1] * R);
          ctx.lineTo(cx + CORNERS[(k + 1) % 6][0] * R, cy + CORNERS[(k + 1) % 6][1] * R);
        }
      }
      ctx.strokeStyle = 'rgba(20,15,10,0.65)';
      ctx.lineWidth = clamp(R * 0.035, 0.7, 2);
      ctx.stroke();
    }
  }
}

function riverMinOrder(R: number) {
  return R < 2 ? 7 : R < 3.5 ? 6 : R < 6 ? 5 : R < 10 ? 4 : R < 18 ? 3 : 0;
}

interface LinePass { color: string; w: (R: number, order: number) => number; dash?: number[] }

export function lineStyle(key: string): { passes: LinePass[]; color: string; minR?: number } {
  const k = key.toLowerCase();
  if (k.includes('river') || k.includes('canal')) {
    const ww = (R: number, o: number) => clamp(R * 0.09, 0.6, 6) * (0.45 + 0.55 * clamp((o - 2) / 6, 0, 1));
    return { color: '#3d8ec9', passes: [
      { color: '#2f78b0', w: (R, o) => ww(R, o) + (R > 8 ? 1 : 0) },
      { color: '#5fb0e0', w: (R, o) => (R > 10 ? ww(R, o) * 0.45 : 0) },
    ] };
  }
  if (k.includes('rail')) return { color: '#4a3826', minR: 3.5, passes: [
    { color: 'rgba(40,28,18,0.55)', w: (R) => clamp(R * 0.075, 0.7, 3.2) },
    { color: 'rgba(60,45,30,0.9)', w: (R) => (R > 14 ? clamp(R * 0.11, 1.5, 5) : 0), dash: [1.2, 3.2] },
    { color: 'rgba(235,222,190,0.85)', w: (R) => (R > 9 ? clamp(R * 0.03, 0.6, 1.4) : 0) },
  ] };
  if (k.includes('road') || k.includes('highway')) return { color: '#d9bf86', minR: 7, passes: [
    { color: 'rgba(70,50,25,0.45)', w: (R) => clamp(R * 0.085, 0.8, 4.5) },
    { color: 'rgba(226,205,150,0.92)', w: (R) => clamp(R * 0.05, 0.6, 2.8) },
  ] };
  if (k.includes('cyclone') || k.includes('storm') || k.includes('track')) return { color: '#c060e0', passes: [
    { color: 'rgba(200,90,230,0.85)', w: (R) => clamp(R * 0.08, 1.2, 4), dash: [6, 5] },
  ] };
  if (k.includes('loc') || k.includes('control') || k.includes('border')) return { color: '#d03030', passes: [
    { color: 'rgba(255,240,220,0.9)', w: (R) => clamp(R * 0.09, 1.2, 4) },
    { color: 'rgba(190,20,20,0.95)', w: (R) => clamp(R * 0.06, 0.8, 2.5), dash: [5, 4] },
  ] };
  if (k.includes('pipe')) return { color: '#707070', passes: [{ color: 'rgba(80,80,80,0.9)', w: (R) => clamp(R * 0.05, 0.6, 2.5), dash: [2, 3] }] };
  const h = Math.floor(hash01(k.length, k.charCodeAt(0), k.charCodeAt(k.length - 1)) * 360);
  return { color: `hsl(${h},60%,45%)`, passes: [{ color: `hsl(${h},60%,45%)`, w: (R) => clamp(R * 0.06, 0.8, 3) }] };
}
