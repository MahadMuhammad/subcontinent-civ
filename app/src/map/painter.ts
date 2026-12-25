// Paints static map content (terrain/lens fill, relief, features, rivers, lines, disputes,
// borders) into a tile canvas. Pure function of (data, style, tile rect, scale).
import { parseColor, rgb, mix, scale, lighten, type RGB } from '../color';
import type { Data } from '../data';
import type { LensScale } from '../lens';
import type { LineItem } from '../types';
import { CORNERS, S, SQ3, hash01, clamp } from './geom';
import { IMP, type Derived } from './derive';
import * as A from './art';
import * as N from './land';
import { Ground } from './ground';
import { Sprites, stamp } from './sprites';
import { Sky, nightfall } from './night';
import { dayAmount, hasLight, paintDay, paintSnow } from './light';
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

const DEEP: RGB = [22, 62, 102];
/** "unexplored" fog beyond the hex grid (map.ts paints the background clouds around this colour; the
 *  minimap uses it too). The sea only exists where water hexes exist and dissolves into this fog. */
export const FOG_BG: RGB = [17, 27, 41];

/** the Night lights view is the painted land in full night */
const NIGHT = new Sky(null);
/** glyph pictures, kept when the painter is rebuilt for late data (their keys do not depend on it) */
const SPRITES = new Sprites();
/** up to this radius glyphs are stamped from pictures; closer in there are few enough to draw afresh */
const STAMP_R = 60;

interface LineIndex { key: string; items: { it: LineItem; x0: number; y0: number; x1: number; y1: number; order: number }[] }

export class Painter {
  terrainRGB: RGB[] = [];
  featureNames: string[];
  countryRGB: RGB[] = [];
  lineIdx = new Map<string, LineIndex>();
  private hatch: CanvasPattern | null = null;
  private grain: CanvasPattern | null = null;
  private swell: CanvasPattern | null = null;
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
      if (this.d.water[i]) continue; // the sea is painted underneath
      const v = this.baseColor(i, style, lo ? 3 : 10);
      if (!v) { nd[i] = 1; continue; }
      c[i] = (255 << 24) | (Math.min(255, v[2] | 0) << 16) | (Math.min(255, v[1] | 0) << 8) | Math.min(255, v[0] | 0);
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

  private gnd: Ground | null = null;
  /** the continuous land and sea surface (built on first use: it needs dv) */
  private get surface() { return (this.gnd ??= new Ground(this.d, this.dv, this.terrainRGB)); }

  /** the light the land is painted in (null = full day); data-coloured views are always in full day */
  sky: Sky | null = null;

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
      this.grain = ctx.createPattern(grainPicture(), 'repeat');
      this.swell = ctx.createPattern(swellPicture(), 'repeat');
    }
  }

  countryArr(style: PaintStyle) {
    return this.d.wvCountry[style.worldview] || this.d.wvCountry.defacto;
  }

  /** base fill colour for hex i */
  baseColor(i: number, style: PaintStyle, _R0 = 10): RGB | null {
    const d = this.d;
    const w = d.water[i];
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
      return scale(c, Math.pow(d.shade[i], 0.8) * 0.97);
    }
    if (w) {
      if (w === 3) return this.terrainRGB[d.terrain[i]] || [76, 152, 194];
      const coast = this.terrainRGB[d.terrainKeys.indexOf('coast')] || [90, 166, 200];
      const ocean = this.terrainRGB[d.terrainKeys.indexOf('ocean')] || [43, 106, 150];
      const dep = d.waterDepth[i];
      const c = dep <= 1 ? coast : dep === 2 ? mix(coast, ocean, 0.55) : dep < 6 ? mix(ocean, DEEP, clamp((dep - 3) / 3, 0, 1)) : DEEP;
      return this.featureNames[d.feature[i]] === 'reef' ? mix(c, [111, 211, 195], 0.3) : c;
    }
    return this.surface.colorAt(i);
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
    this.size = T;
    this.lit = this.light && hasLight('day');
    const lights = style.lens?.lens.key === 'lights', lens = lights ? null : style.lens, W = lens ? d.water : this.surface.wet;
    let land = false, sea = false, rim = false; // rim: land that ends in this tile (coast or edge of the map)
    for (const i of list) {
      if (W[i]) { sea = true; continue; }
      land = true;
      if (!rim) for (let k = 0; k < 6; k++) { const j = d.neighbors[i * 6 + k]; if (j < 0 || W[j]) { rim = true; break; } }
    }
    // 1. sea, then land clipped to the real coast
    const st = R < 1 ? 1 : R < 8 ? 2 : R < 16 ? 4 : R < 60 ? 8 : R < 120 ? 16 : 32;
    if (lens && R < 12) {
      this.pixelFill(ctx, s, ox, oy, T, style, R < 5);
      ctx.globalCompositeOperation = 'destination-over';
      if (sea) this.surface.paint(ctx, s, ox, oy, T, R > 2 && R < 8 ? 4 : st, false, true);
      ctx.globalCompositeOperation = 'source-over';
    } else {
      if (sea) {
        this.surface.paint(ctx, s, ox, oy, T, R > 2 && R < 8 ? 4 : st, false, !!lens);
        if (R >= 20) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = this.swell!; ctx.fillRect(0, 0, T, T); ctx.globalCompositeOperation = 'source-over'; }
        if (land && rim) this.surf(ctx, list, W, X, Y, R, !!lens);
      }
      if (lens) for (const i of list) {
        if (d.water[i]) continue;
        const c = this.baseColor(i, style, R);
        const cx = X(i), cy = Y(i);
        ctx.beginPath();
        ctx.moveTo(cx + CORNERS[0][0] * Rf, cy + CORNERS[0][1] * Rf);
        for (let k = 1; k < 6; k++) ctx.lineTo(cx + CORNERS[k][0] * Rf, cy + CORNERS[k][1] * Rf);
        ctx.closePath();
        ctx.fillStyle = c ? rgb(c) : this.nodataHatch!; ctx.fill();
      } else if (land) {
        ctx.save();
        if (rim) { ctx.setTransform(s, 0, 0, s, -ox, -oy); ctx.clip(this.surface.landPath); ctx.setTransform(1, 0, 0, 1, 0, 0); }
        this.surface.paint(ctx, s, ox, oy, T, this.lit && R > 2 && R < 8 ? 4 : st, true, false, this.lit, this.light && R > 60 ? (g, s1, x, y, n) => { paintSnow(g, s1, x, y, n); paintDay(g, s1, x, y, n, dayAmount(s)); } : undefined);
        // close in the light holds no more detail than the samples of the ground: it was laid over them
        if (this.light && R <= 60) { paintSnow(ctx, s, ox, oy, T); paintDay(ctx, s, ox, oy, T); }
        if (R >= 10) { ctx.fillStyle = this.grain!; ctx.fillRect(0, 0, T, T); }
        if (sea && rim && R >= 5) { // sand along the water
          ctx.strokeStyle = 'rgba(240,222,172,0.55)'; ctx.lineWidth = R * 0.36; ctx.lineCap = 'round'; ctx.stroke(this.shore!);
        }
        ctx.restore();
      }
    }
    if (lens && land && this.lit && R < 60) { // a third of the light: the lie of the land, without changing what a colour says
      ctx.save();
      ctx.setTransform(s, 0, 0, s, -ox, -oy); ctx.clip(this.surface.allLand); ctx.setTransform(1, 0, 0, 1, 0, 0);
      paintDay(ctx, s, ox, oy, T, 0.32);
      ctx.restore();
    }
    // 2. bevel of the data-coloured hexes
    if (lens && R >= 10) this.bevel(ctx, list, X, Y, R);
    // 3. grid (not on open sea)
    if (style.grid && R >= 9) {
      ctx.beginPath();
      for (const i of list) {
        if (W[i] && (!lens || d.waterDepth[i] > 2)) continue;
        const cx = X(i), cy = Y(i);
        // edges 0..2 own the shared boundary; 3..5 only where the neighbour will not draw it
        for (let k = 0; k < 6; k++) {
          if (k >= 3) { const j = d.neighbors[i * 6 + k]; if (j >= 0 && !(W[j] && (!lens || d.waterDepth[j] > 2))) continue; }
          ctx.moveTo(cx + CORNERS[k][0] * R, cy + CORNERS[k][1] * R);
          ctx.lineTo(cx + CORNERS[(k + 1) % 6][0] * R, cy + CORNERS[(k + 1) % 6][1] * R);
        }
      }
      ctx.strokeStyle = `rgba(20,25,20,${clamp(0.05 + R * 0.002, 0.06, 0.16)})`;
      ctx.lineWidth = R > 40 ? 1.5 : 1;
      ctx.stroke();
    }
    const vis = list.filter((i) => { const cx = X(i), cy = Y(i); return !(cx < -2 * R || cx > T + 2 * R || cy < -2 * R || cy > T + 2.6 * R); });
    const art = !lens && style.improvements !== false;
    if (lens) {
      // data colours: only the relief, then rivers and lines over it
      if (R >= 4.5) { ctx.globalAlpha = 0.5; for (const i of vis) this.relief(ctx, i, X(i), Y(i), R, true); ctx.globalAlpha = 1; }
      this.lines(ctx, s, ox, oy, T, R, style);
    } else {
      // 4. what lies flat on the ground, then rivers, railways and roads, then everything that stands on it
      if (R >= 5) for (const i of vis) this.flat(ctx, i, X(i), Y(i), R, art);
      this.lines(ctx, s, ox, oy, T, R, style);
      if (R >= 5) for (const i of vis) {
        const cx = X(i), cy = Y(i);
        if (art && this.built(ctx, i, cx, cy, R)) continue;
        this.relief(ctx, i, cx, cy, R, false);
        this.woods(ctx, i, cx, cy, R);
        if (art) this.works(ctx, i, cx, cy, R);
      }
    }
    // night comes before the borders, which stay as clear as by day
    const sky = lights ? NIGHT : lens ? null : this.sky;
    if (this.lit && !lens) this.calm(ctx, list, X, Y, R);
    if (sky) nightfall(ctx, sky, d, this.dv.cityCentres, list, s, ox, oy, T, R);
    // 6. disputes
    this.disputes(ctx, list, X, Y, R);
    // 7. admin borders, city territory borders, country borders
    if (style.admin !== false && style.lens?.lens.key !== '__history') this.adminBorders(ctx, list, X, Y, R, style);
    this.borders(ctx, list, X, Y, R, style);
  }

  /** light and dark hex edges (data views only: there each hex is a value of its own) */
  private bevel(ctx: CanvasRenderingContext2D, list: number[], X: (i: number) => number, Y: (i: number) => number, R: number) {
    const inR = R * 0.93, light = new Path2D(), dark = new Path2D();
    for (const i of list) {
      if (this.d.water[i]) continue;
      const cx = X(i), cy = Y(i);
      light.moveTo(cx + CORNERS[2][0] * inR, cy + CORNERS[2][1] * inR);
      for (const k of [3, 4, 5]) light.lineTo(cx + CORNERS[k][0] * inR, cy + CORNERS[k][1] * inR);
      dark.moveTo(cx + CORNERS[5][0] * inR, cy + CORNERS[5][1] * inR);
      for (const k of [0, 1, 2]) dark.lineTo(cx + CORNERS[k][0] * inR, cy + CORNERS[k][1] * inR);
    }
    ctx.lineWidth = Math.max(1, R * 0.06);
    ctx.strokeStyle = 'rgba(255,255,240,0.10)'; ctx.stroke(light);
    ctx.strokeStyle = 'rgba(0,0,0,0.10)'; ctx.stroke(dark);
  }

  /** the coast of this tile, kept from surf() for the strip of sand on the land side */
  private shore: Path2D | null = null;
  /** where land meets water: its shadow on the sea, then foam. Drawn under the land, so only the sea side shows */
  private surf(ctx: CanvasRenderingContext2D, list: number[], W: Uint8Array, X: (i: number) => number, Y: (i: number) => number, R: number, lens: boolean) {
    const d = this.d, p = (this.shore = new Path2D());
    for (const i of list) {
      if (W[i]) continue;
      const cx = X(i), cy = Y(i);
      for (let k = 0; k < 6; k++) {
        const j = d.neighbors[i * 6 + k];
        if (j < 0 || !W[j]) continue;
        p.moveTo(cx + CORNERS[k][0] * R, cy + CORNERS[k][1] * R);
        p.lineTo(cx + CORNERS[(k + 1) % 6][0] * R, cy + CORNERS[(k + 1) % 6][1] * R);
      }
    }
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.lineCap = 'round';
    if (R >= 5) {
      ctx.translate(R * 0.07, R * 0.1);
      ctx.strokeStyle = 'rgba(6,34,60,0.34)'; ctx.lineWidth = R * 0.22; ctx.stroke(p);
      ctx.translate(-R * 0.07, -R * 0.1);
    }
    if (!lens) {
      if (R >= 10) { ctx.setLineDash([R * 0.7, R * 0.3, R * 0.35, R * 0.25]); ctx.strokeStyle = 'rgba(232,250,246,0.30)'; ctx.lineWidth = R * 0.42; ctx.stroke(p); ctx.setLineDash([]); }
      ctx.strokeStyle = `rgba(244,253,250,${R < 5 ? 0.5 : 0.72})`; ctx.lineWidth = Math.max(1.4, R * 0.15); ctx.stroke(p);
    }
    ctx.restore();
  }

  /** the baked light of the real terrain is in: it replaces the modelled shading and the small ridges and hills */
  /** the baked light may be used. Turned on for all tiles at one moment (MapView.addLight), so that none are mixed */
  light = false;
  private lit = false;
  /** side of the tile being painted */
  private size = 512;
  /** draw a glyph at a hex: stamped from its picture, or drawn in place close in. Its box reaches l / t / r / b radii */
  private put(ctx: CanvasRenderingContext2D, key: string, x: number, y: number, R: number, l: number, t: number, r: number, b: number, draw: (g: CanvasRenderingContext2D) => void) {
    if (x + r * R < 0 || x - l * R > this.size || y + b * R < 0 || y - t * R > this.size) return; // not on this tile
    if (R <= STAMP_R) { stamp(ctx, SPRITES.get(key, R, l, t, r, b, draw), x, y); return; }
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); N.onTile(x, y, this.size); draw(ctx); N.whole(); ctx.restore();
  }
  /** one of n layouts for hex i */
  private pick(i: number, n: number) { return (hash01(this.d.q[i], this.d.r[i], 900 + n) * n) | 0; }
  private num(col: string, i: number) { const v = (this.d.cols[col] as unknown[] | undefined)?.[i]; return typeof v === 'number' ? v : 0; }

  private styles: Uint8Array | null = null;
  /** building style of hex i (land.ts STYLES), from its country, height and rainfall */
  private styleOf(i: number) {
    if (!this.styles) this.styles = new Uint8Array(this.d.n).fill(255);
    let s = this.styles[i];
    if (s === 255) {
      const e = this.d.elev ? this.d.elev[i] : NaN, p = this.num('precip', i);
      s = this.styles[i] = this.d.countryOf(i) === 'MDV' ? 4 : e > 1300 ? 3 : p && p < 480 ? 1 : p > 1750 ? 2 : 0;
    }
    return s;
  }

  private peaks: Uint8Array | null = null;
  /** a mountain hex whose highest point stands above every hex around it */
  private summit(i: number) {
    if (!this.peaks) {
      const d = this.d, o = (this.peaks = new Uint8Array(d.n));
      for (let a = 0; a < d.n; a++) {
        if (d.relief[a] !== 2 || d.water[a]) continue;
        const z = this.num('elev_max', a);
        let ok = 1;
        for (let k = 0; k < 6 && ok; k++) { const j = d.neighbors[a * 6 + k]; if (j >= 0 && this.num('elev_max', j) > z) ok = 0; }
        o[a] = ok;
      }
    }
    return this.peaks[i] === 1;
  }

  /** fields, dunes, salt, quarries, ice, marsh and reef: painted on the surface, under roads and rivers */
  private flat(ctx: CanvasRenderingContext2D, i: number, cx: number, cy: number, R: number, art: boolean) {
    const d = this.d, dv = this.dv, f = this.featureNames[d.feature[i]];
    if (d.water[i]) {
      if (f === 'reef') { const v = this.pick(i, 5); this.put(ctx, `reef${v}`, cx, cy, R, 1, 1, 1, 1, (g) => N.reef(g, R, v)); }
      return;
    }
    if (this.surface.wet[i]) { // an atoll: islets on the rim of its lagoon, or one built-up island
      const v = this.pick(i, 6), one = dv.cityCentres.has(i) || dv.districtAt.has(i);
      this.put(ctx, `atoll${one ? 'b' : v}`, cx, cy, R, 1.05, 1.05, 1.05, 1.05, (g) => N.atoll(g, R, v, one));
      return;
    }
    if (f === 'glacier') { const v = this.pick(i, 4); this.put(ctx, `ice${v}`, cx, cy, R, 1, 1, 1, 1, (g) => N.glacier(g, R, v)); return; }
    if (f === 'marsh') { const v = this.pick(i, 4); this.put(ctx, `marsh${v}`, cx, cy, R, 1, 1, 1, 1, (g) => N.marsh(g, R, v)); }
    if (f === 'oasis') this.put(ctx, 'oasis', cx, cy, R, 1, 1, 1, 1, (g) => { g.fillStyle = 'rgba(62,146,170,0.85)'; g.beginPath(); g.ellipse(0, R * 0.25, R * 0.32, R * 0.14, 0, 0, 6.283); g.fill(); });
    const over = dv.cityCentres.has(i) || dv.districtAt.has(i), k = dv.imp[i];
    if (R >= 9 && !d.relief[i] && d.terrainKeys[d.terrain[i]] === 'desert' && k !== IMP.FARM && !over && f !== 'floodplains') { const v = this.pick(i, 4); this.put(ctx, `dune${v}`, cx, cy, R, 1.1, 1.1, 1.1, 1.1, (g) => N.dunes(g, R, v)); }
    if (!art || over) return;
    if (k === IMP.FARM && R >= 9) {
      const g0 = dv.impSub[i], a = Math.min(4, Math.max(1, Math.round(dv.impAmt[i] * 4))), v = this.pick(i, 3);
      this.put(ctx, `farm${g0}.${a}.${v}`, cx, cy, R, 1, 1.12, 1, 1.12, (g) => N.fields(g, R, v, g0, a / 4));
    } else if (k === IMP.SALT && R >= 10) this.put(ctx, 'salt', cx, cy, R, 1, 1, 1, 1, (g) => A.saltPans(g, 0, 0, R));
    else if (k === IMP.QUARRY && R >= 10) { const v = this.pick(i, 5); this.put(ctx, `quarry${v}`, cx, cy, R, 1, 1, 1, 1, (g) => N.quarry(g, R, v)); }
  }

  /** city centres, city districts and built-up land: true when the hex is built over */
  private built(ctx: CanvasRenderingContext2D, i: number, cx: number, cy: number, R: number): boolean {
    const d = this.d, dv = this.dv;
    if (R < 6) return false;
    const c = dv.cityCentres.get(i);
    if (c) {
      const col = this.countryRGB[d.countryKeys.indexOf(c.country)] || [200, 160, 80], v = c.id % 3, st = this.styleOf(i);
      const sz = c.size < 8 ? 6 : c.size < 14 ? 11 : c.size < 22 ? 18 : c.size < 32 ? 27 : 40;
      this.put(ctx, `city${sz}.${st}.${v}.${c.country}`, cx, cy, R, 1.35, 1.8, 1.45, 1.2, (g) => N.city(g, R, v, sz, st, rgb(col)));
      return true;
    }
    const dd = dv.districtAt.get(i);
    if (dd && R >= 10) { this.put(ctx, `dist${dd.type}`, cx, cy, R, 1, 1.1, 1, 1, (g) => A.districtArt(g, dd.type, 0, 0, R, districtStyle(dd.type).color)); return true; }
    if (d.water[i] || !d.scope[i]) return false;
    const share = this.num('built', i), dens = this.num('density', i);
    if (share < 0.12 || dens < 1000) return false;
    const n = share * 34 + 5, q = n < 12 ? 10 : n < 18 ? 15 : 24, rise = share > 0.4 ? 0.9 : share > 0.24 ? 0.5 : 0.15, st = this.styleOf(i), v = this.pick(i, 4);
    this.put(ctx, `town${q}.${rise}.${st}.${v}`, cx, cy, R, 1.1, 1.2, 1.2, 1.1, (g) => N.houses(g, R, v, q, rise, st));
    return true;
  }

  private relief(ctx: CanvasRenderingContext2D, i: number, cx: number, cy: number, R: number, lens: boolean) {
    const d = this.d, rel = d.relief[i];
    if (!rel || d.water[i]) return;
    if (rel === 1) { if (R >= (this.lit ? 60 : 9)) { const v = this.pick(i, 4); this.put(ctx, `hill${v}`, cx, cy, R, 1.1, 1.1, 1.1, 1.1, (g) => N.hills(g, R, v)); } return; }
    const high = this.summit(i);
    if (!high && (R < 5 || (this.lit && (lens || R < 60)))) return;
    // close in, small ridges on every other hex: the light of the real terrain says the rest
    if (!high && this.lit && hash01(d.q[i], d.r[i], 917) < 0.5) return;
    const e = d.elev && Number.isFinite(d.elev[i]) ? d.elev[i] : 2500, top = Math.max(e, this.num('elev_max', i));
    const v = this.pick(i, high ? 5 : 8), tn = d.terrainKeys[d.terrain[i]];
    const snow = lens ? 0 : e > 5000 || (high && top > 7000) ? 3 : e > 4300 || top > 6200 ? 2 : tn === 'snow' || top > 4900 ? 1 : 0;
    const cover = lens ? 0 : tn === 'desert' ? 2 : e < 3000 && (this.num('forest', i) > 0.2 || tn === 'grassland') ? 1 : 0;
    if (!high) { this.put(ctx, `rg${v}.${cover}.${snow}`, cx, cy, R, 1.35, 1, 1.35, 0.9, (g) => N.ridge(g, R, v, cover, snow)); return; }
    const tall = top < 2200 ? 0 : top < 4000 ? 1 : top < 5800 ? 2 : top < 7400 ? 3 : 4;
    this.put(ctx, `mt${v}.${tall}.${cover}.${snow}`, cx, cy, R, 1.4, 1.75, 1.45, 0.9, (g) => N.mountain(g, R, v, tall, cover, snow));
  }

  /** what grows on the hex */
  private woods(ctx: CanvasRenderingContext2D, i: number, cx: number, cy: number, R: number) {
    const d = this.d, f = this.featureNames[d.feature[i]];
    if (d.water[i] || R < 9) return;
    if (f === 'oasis' && R >= 8) { this.put(ctx, 'palms', cx, cy, R, 1, 1, 1, 1, (g) => A.palm(g, -R * 0.2, R * 0.15, R * 0.2)); return; }
    if (f !== 'forest' && f !== 'jungle' && f !== 'mangrove') return;
    const e = d.elev ? d.elev[i] : 0, share = this.num('forest', i), v = this.pick(i, 4);
    const kind: N.WoodKind = f === 'mangrove' ? 2 : e > 1900 ? 3 : f === 'jungle' ? 1 : 0;
    // on a mountain the trees keep to its foot
    if (d.relief[i] === 2) { if (R >= 10) this.put(ctx, `foot${kind}.${v}`, cx, cy + R * 0.5, R, 1.1, 0.8, 1.1, 0.6, (g) => N.copse(g, R, v, kind)); return; }
    const dens = share > 0.62 || kind === 2 ? 2 : share > 0.34 ? 1 : 0, gap = !!d.river[i] && kind !== 2;
    this.put(ctx, `wood${kind}.${dens}.${gap ? 1 : 0}.${v}`, cx, cy, R, 1.3, 1.45, 1.4, 1.2, (g) => N.wood(g, R, v, kind, dens, gap));
  }

  /** disputed areas: the relief is held back under the hatching, so that the stripes read as clearly as on flat ground */
  private calm(ctx: CanvasRenderingContext2D, list: number[], X: (i: number) => number, Y: (i: number) => number, R: number) {
    const d = this.d;
    ctx.beginPath();
    for (const i of list) {
      if (d.dispute[i] < 0 || this.surface.wet[i]) continue;
      const cx = X(i), cy = Y(i);
      ctx.moveTo(cx + CORNERS[0][0] * R, cy + CORNERS[0][1] * R);
      for (let k = 1; k < 6; k++) ctx.lineTo(cx + CORNERS[k][0] * R, cy + CORNERS[k][1] * R);
      ctx.closePath();
    }
    ctx.fillStyle = 'rgba(168,160,132,0.17)';
    ctx.fill();
  }

  /** improvements, villages and infrastructure on open land */
  private works(ctx: CanvasRenderingContext2D, i: number, cx: number, cy: number, R: number) {
    const d = this.d, dv = this.dv;
    if (R < 7) return;
    const k = dv.imp[i], v = this.pick(i, 3), sub = dv.impSub[i];
    if (d.water[i]) { if (k === IMP.FISH && R >= 9) this.put(ctx, `fish${v}`, cx, cy, R, 1, 1, 1, 1, (g) => A.fishingBoats(g, 0, 0, R, v, 3)); return; }
    if (dv.cityCentres.has(i) || dv.districtAt.has(i)) return;
    if (R >= 9) {
      if (k === IMP.PLANT) this.put(ctx, `plant${sub}.${v}`, cx, cy, R, 1, 1.05, 1, 1.05, (g) => A.plantation(g, 0, 0, R, v, 5, sub));
      else if (k === IMP.PASTURE) this.put(ctx, `herd${sub}.${v}`, cx, cy, R, 1, 1, 1, 1, (g) => A.pasture(g, 0, 0, R, v, 7, sub === 1));
      else if (k === IMP.MINE) this.put(ctx, `mine${sub}`, cx, cy, R, 1, 1, 1, 1, (g) => A.mine(g, 0, 0, R, sub));
      else if (k === IMP.OIL) this.put(ctx, 'oil', cx, cy, R, 1, 1, 1, 1, (g) => A.oil(g, 0, 0, R));
      if (dv.lumber[i] && R >= 16) this.put(ctx, 'lumber', cx, cy, R, 1, 1, 1, 1, (g) => A.lumber(g, 0, 0, R));
    }
    // villages: built-up share and density
    if (d.scope[i]) {
      const share = this.num('built', i), dens = this.num('density', i);
      if ((share >= 0.04 && dens >= 400) || (share >= 0.025 && dens >= 1500)) {
        const n = Math.max(1, Math.min(R < 12 ? 3 : 6, Math.round(share * 40 + Math.log10(dens) - 2.5))), st = this.styleOf(i);
        this.put(ctx, `vil${n}.${st}.${v}`, cx - R * 0.25, cy - R * 0.25, R, 0.7, 0.8, 0.8, 0.7, (g) => N.houses(g, R * 0.62, v + 20, n, 0, st));
      }
    }
    // infrastructure from features (largest first; at most two per hex)
    const inf = dv.infra.get(i);
    if (!inf || R < 12) return;
    let drawn = 0;
    for (const o of inf) {
      if (drawn >= (R >= 30 ? 2 : 1)) break;
      const ox = drawn ? R * 0.35 : 0, oy = drawn ? -R * 0.3 : 0, RR = drawn ? R * 0.6 : R * 0.85, big = o.size > 1;
      const sub2 = o.kind === 'power' ? o.sub.toLowerCase() : '', fx = o.kind === 'factory' ? R * 0.3 - ox * 0.7 : 0, fy = o.kind === 'factory' ? R * 0.35 - oy * 0.7 : 0;
      this.put(ctx, `inf${o.kind}${sub2}.${big ? 1 : 0}.${drawn}`, cx + ox + fx, cy + oy + fy, R, 0.95, 1.1, 0.95, 0.8, (g) => {
        if (o.kind === 'airport') A.airport(g, 0, 0, RR, big);
        else if (o.kind === 'port') A.port(g, 0, 0, RR, big);
        else if (o.kind === 'power') A.powerPlant(g, 0, 0, RR, o.sub, big);
        else if (o.kind === 'dam') A.dam(g, 0, 0, RR * 0.8);
        else A.factory(g, 0, 0, RR * 0.9, big);
      });
      drawn++;
    }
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
      // one path per width: crossings do not darken, and each course is laid out once for all its passes
      const ties = /rail/i.test(key);
      const lay = (dashed: boolean) => {
        const byW = new Map<number, Path2D>();
        for (const o of vis) {
          if (key === 'rivers' && o.order < riverMinOrder(R)) continue;
          if (st.minR && o.order < 9 && R < st.minR * 1.8 && /road|highway/i.test(key)) continue;
          let p = byW.get(o.order);
          if (!p) byW.set(o.order, (p = new Path2D()));
          const c = o.it.coords, n = c.length, PX = (k: number) => c[k][0] * s - ox, PY = (k: number) => -c[k][1] * s - oy;
          // close in, bends are rounded through the middle of each stretch, and a plain line keeps only the stretches near
          // the tile. Sleepers start afresh on every stretch, so that neighbouring tiles agree on them; other dashed lines are
          // laid out whole for the same reason
          if (R <= 20 || n < 3) { p.moveTo(PX(0), PY(0)); for (let k = 1; k < n; k++) p.lineTo(PX(k), PY(k)); continue; }
          const far = (a: number, b: number) => (!dashed || ties) && ((a < -R && b < -R) || (a > T + R && b > T + R));
          let on = false;
          for (let k = 0; k < n - 1; k++) { // stretch k: from the middle before point k + 1 to the middle after it
            const x0 = k ? (PX(k) + PX(k + 1)) / 2 : PX(0), y0 = k ? (PY(k) + PY(k + 1)) / 2 : PY(0), x1 = PX(k + 1), y1 = PY(k + 1);
            const last = k === n - 2, x2 = last ? x1 : (x1 + PX(k + 2)) / 2, y2 = last ? y1 : (y1 + PY(k + 2)) / 2;
            if ((far(x0, x1) && far(x1, x2)) || (far(y0, y1) && far(y1, y2))) { on = false; continue; }
            if (!on || (dashed && ties)) { p.moveTo(x0, y0); on = true; }
            if (last) p.lineTo(x1, y1); else p.quadraticCurveTo(x1, y1, x2, y2);
          }
        }
        return byW;
      };
      const plain = st.passes.some((q) => !q.dash) ? lay(false) : null, dashes = st.passes.some((q) => q.dash) ? (R <= 20 && plain) || lay(true) : null;
      for (const p of st.passes) {
        ctx.setLineDash(p.dash ? p.dash.map((v) => v * clamp(R / 12, 0.6, 2.5)) : []);
        ctx.strokeStyle = p.color;
        for (const [order, path] of (p.dash ? dashes : plain)!) { const w = p.w(R, order); if (w > 0) { ctx.lineWidth = w; ctx.stroke(path); } }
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
      ctx.fillStyle = `rgba(255,250,230,${style.lens ? clamp((R - 10) / 40, 0.15, 0.35) : clamp((R - 10) / 90, 0.1, 0.22)})`;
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
        if (cj === 255 && j >= 0 && (!style.lens || style.lens.lens.key === 'lights')) continue; // on the painted land a coast is a coast, not a border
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
      ctx.strokeStyle = 'rgba(14,16,20,0.95)';
      ctx.lineWidth = clamp(R * 0.09, 1.2, 4.5);
      ctx.stroke();
      // the shadow: widening strokes under everything painted so far, so it only falls outside the land
      ctx.globalCompositeOperation = 'destination-over';
      const soft = R < 5 ? [1.6] : R < 40 ? [0.4, 0.9, 1.5] : [0.15, 0.3, 0.45, 0.62, 0.8, 1];
      ctx.strokeStyle = `rgba(2,5,10,${R < 40 ? 0.26 : 0.13})`;
      for (const w of soft) { ctx.lineWidth = clamp(R * w, 2 + w * 3, 60 * w); ctx.stroke(); }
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
      { color: 'rgba(30,72,92,0.42)', w: (R, o) => (R > 8 ? ww(R, o) + Math.max(1.6, R * 0.05) : 0) },
      { color: '#3f8dba', w: (R, o) => ww(R, o) },
      { color: 'rgba(150,212,232,0.75)', w: (R, o) => (R > 10 ? ww(R, o) * 0.4 : 0) },
    ] };
  }
  if (k.includes('rail')) return { color: '#4a3826', minR: 3.5, passes: [
    { color: 'rgba(52,40,30,0.50)', w: (R) => clamp(R * 0.05, 0.7, 4) },
    { color: 'rgba(58,44,32,0.72)', w: (R) => (R > 14 ? clamp(R * 0.085, 1.5, 7) : 0), dash: [1.1, 3.4] },
    { color: 'rgba(222,212,190,0.70)', w: (R) => (R > 14 ? clamp(R * 0.018, 0.6, 1.6) : 0) },
  ] };
  if (k.includes('road') || k.includes('highway')) return { color: '#d9bf86', minR: 7, passes: [
    { color: 'rgba(74,56,34,0.36)', w: (R) => clamp(R * 0.075, 0.8, 7) },
    { color: 'rgba(228,210,168,0.86)', w: (R) => clamp(R * 0.045, 0.6, 4.4) },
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

/** fine grain of the ground, laid over every land tile (its size divides the tile size, so tiles join) */
function grainPicture(): HTMLCanvasElement {
  const n = 256, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!, img = g.createImageData(n, n);
  const v = (x: number, y: number, s: number) => hash01((x & 255) >> s, (y & 255) >> s, 61 + s);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const h = v(x, y, 0) * 0.5 + (v(x, y, 1) + v(x + 1, y + 1, 1)) * 0.17 + (v(x, y, 2) + v(x + 2, y + 1, 2)) * 0.1 - 0.52, k = (y * n + x) * 4;
    const lit = h > 0;
    img.data[k] = lit ? 255 : 38; img.data[k + 1] = lit ? 250 : 34; img.data[k + 2] = lit ? 214 : 30;
    img.data[k + 3] = Math.min(44, Math.abs(h) * (lit ? 62 : 78));
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** the swell: small crests, lit from the upper left */
function swellPicture(): HTMLCanvasElement {
  const n = 512, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  g.lineCap = 'round';
  for (let k = 0; k < 90; k++) {
    const x = hash01(k, 1, 71) * n, y = hash01(k, 2, 71) * n, w = 7 + hash01(k, 3, 71) * 15, a = 0.08 + 0.14 * hash01(k, 4, 71);
    for (const dx of [0, -n]) for (const dy of [0, -n]) {
      const p = new Path2D();
      p.moveTo(x + dx - w, y + dy); p.quadraticCurveTo(x + dx - w * 0.3, y + dy - w * 0.34, x + dx + w * 0.2, y + dy - w * 0.05); p.quadraticCurveTo(x + dx + w * 0.6, y + dy + w * 0.14, x + dx + w, y + dy - w * 0.12);
      g.translate(0.8, 1.4); g.lineWidth = 2.2; g.strokeStyle = `rgba(10,50,84,${a})`; g.stroke(p); g.translate(-0.8, -1.4);
      g.lineWidth = 1.2; g.strokeStyle = `rgba(222,246,250,${a * 1.7})`; g.stroke(p);
    }
  }
  return c;
}
