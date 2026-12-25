// History mode: a time slider over eras.json snapshots. Hexes are coloured by the polity ruling them
// in that year (a synthetic LensScale handed to the painter), polity names are drawn as large map
// labels with realm borders, a legend lists the visible realms and clicking a hex opens a polity card.
// All animation runs on requestAnimationFrame timestamps (Playwright page.clock friendly).
import type { App } from './app';
import type { LensScale } from '../lens';
import type { PaintStyle } from '../map/painter';
import type { Lens } from '../types';
import { bus, state } from '../state';
import { esc, fmt, compact, safeUrl, wikidataUrl } from '../format';
import { parseColor, mix, desaturate, scale, type RGB } from '../color';
import { CORNERS, S, clamp } from '../map/geom';
import { DISPLAY_FONT } from '../map/map';
import { $ } from './dom';
import { coarsePointer } from './prefs';
import { cites } from './panels';
import { loadEras, loadPedia, fmtYear, fmtRange, parseYear, lonLatToXY, type ErasData, type Polity, type TimelineEvent } from './v2data';
import './pedia.css';

const KIND_ICON: Record<string, string> = { empire: '👑', event: '◆', culture: '🎭', science: '🔭', war: '⚔️', independence: '🏳️', religion: '🛕', trade: '⚓', disaster: '🌋' };
const TYPE_LABEL: Record<string, string> = { empire: 'Empire', kingdom: 'Kingdom', sultanate: 'Sultanate', colony: 'Colonial state', state: 'State', republic: 'Republic', confederacy: 'Confederacy', dynasty: 'Dynasty' };

/** "the Mughal Empire", but "Mysore" */
const article = (n: string) => (/^(the|janapada)\b/i.test(n) ? '' : /(empire|dynasty|kingdom|sultanate|confederacy|state|states|company|raj|khanate|emirate|caliphate|union|republic|culture|civilisation|kingdoms)\b|^(kingdom|empire|sultanate|khanate|emirate|republic|dominion|union) of/i.test(n) ? 'the ' : '');

interface Label { p: number; x: number; y: number; n: number; /** km the realm reaches around its name: across, up and down */ w: [number, number] }
const bestDepth = (depth: Int16Array, i: number) => (i >= 0 ? depth[i] : 0);
/** the name without what stands in brackets behind it */
const shortName = (s: string) => s.replace(/\s*\([^)]*\)/g, '');
/** words on k lines of about the same length */
function broken(words: string[], k: number): string[] {
  if (k <= 1) return [words.join(' ')];
  const out: string[] = [], rest = [...words];
  for (let left = k; left > 1; left--) {
    const goal = rest.join(' ').length / left;
    let line = rest.shift()!;
    while (rest.length > left - 1 && line.length + rest[0].length / 2 < goal) line += ' ' + rest.shift();
    out.push(line);
  }
  return [...out, rest.join(' ')];
}
interface Ev extends TimelineEvent { pos: number; wx?: number; wy?: number }

export class Eras {
  active = false;
  data: ErasData | null = null;
  idx = 0;
  playing = false;
  private grids = new Map<number, Int16Array | null>();
  private counts = new Map<number, Int32Array>();
  private labels = new Map<number, Label[]>();
  private edges = new Map<number, Float32Array>();
  private prgb: RGB[] = [];
  private base: Uint8Array | null = null; // terrain colours (n*3) for blending
  private events: Ev[] = [];
  private thumbPos = 0;
  private bar: HTMLElement | null = null;
  private legend: HTMLElement | null = null;
  /** timeline markers on the era bar: event indices per slot (a slot is one tappable marker) */
  private evSlots: number[][] = [];
  /** the open list of a marker that holds several events */
  private evList: { el: HTMLElement; slot: number; off: () => void } | null = null;
  private loading: Promise<ErasData> | null = null;
  /** the year History is about to open at, so that no other year is painted or written first */
  private wanted: number | null = null;
  private valToIdx: (v: number) => number = (v) => v;
  private playToken = 0;
  /** bumped by exit(): async work started in an earlier visit to History checks it after each await */
  private enterToken = 0;
  private saved: { wonders: boolean; layers: string[] } | null = null;

  constructor(private app: App) {
    bus.on('frame', () => this.drawOverlay());
  }

  get years(): number[] { return this.data?.years || []; }
  /** the newest snapshot is today's map (its source year is only when the snapshot was drawn) */
  private isNow(y: number | null | undefined): boolean {
    const ys = this.years;
    return y != null && ys.length > 0 && y === ys[ys.length - 1] && y >= new Date().getFullYear() - 10;
  }
  /** year label: "Today" for the present-day snapshot */
  private yl(y: number | null | undefined, opts: { era?: boolean } = {}): string { return this.isNow(y) ? 'Today' : fmtYear(y, opts); }
  /** "in 1650" / "today" for sentences */
  private yIn(y: number | null | undefined, opts: { era?: boolean } = {}): string { return this.isNow(y) ? 'today' : `in ${fmtYear(y, opts)}`; }
  get year(): number | null { return this.years[this.idx] ?? null; }

  private async ensure(): Promise<ErasData> {
    if (this.data) return this.data;
    if (!this.loading) this.loading = loadEras();
    const d = await this.loading;
    if (!d.years.length) { this.loading = null; return d; } // failed or empty: try again next time
    this.data = d;
    this.prgb = d.polities.map((p) => parseColor(p.color || '#888888'));
    // grid values are polity indices; tolerate numeric ids that differ from positions
    const byId = new Map<number, number>();
    d.polities.forEach((p, k) => { if (typeof p.id === 'number') byId.set(p.id, k); });
    const identity = d.polities.every((p, k) => p.id === k || p.id == null || typeof p.id !== 'number');
    this.valToIdx = identity ? (v) => v : (v) => byId.get(v) ?? v;
    // timeline: eras.json timeline + encyclopedia 'history' items that carry a year
    const evs: Ev[] = (d.timeline || []).map((e) => ({ ...e, pos: 0 }));
    try {
      const topics = await loadPedia();
      const seen = new Set(evs.map((e) => e.title.toLowerCase()));
      for (const t of topics.filter((t) => t.key === 'history' || t.key === 'timeline')) {
        for (const s of t.sections) for (const it of s.items || []) {
          const y = typeof it.year === 'number' ? it.year : parseYear(it.sub || '');
          if (y == null || seen.has(it.name.toLowerCase())) continue;
          seen.add(it.name.toLowerCase());
          evs.push({ year: y, title: it.name, text: it.text, ref: it.ref, url: it.url, kind: (it.kind as string) || 'event', lon: it.lon as number, lat: it.lat as number, x: it.x as number, y: it.y as number, pos: 0 });
        }
      }
    } catch { /* encyclopedia optional */ }
    const D = this.app.d;
    for (const e of evs) {
      if (typeof e.x === 'number' && typeof e.y === 'number') { e.wx = e.x; e.wy = e.y; }
      else if (typeof e.lon === 'number' && typeof e.lat === 'number') [e.wx, e.wy] = lonLatToXY(D, e.lon, e.lat);
      else if (e.ref?.type === 'city') { const c = this.app.findCity(e.ref.id); if (c) { e.wx = c.x; e.wy = c.y; } }
      else if (e.ref?.type === 'hex') { const i = D.indexById(String(e.ref.id)); if (i >= 0) { e.wx = D.x[i]; e.wy = D.y[i]; } }
    }
    this.events = evs.sort((a, b) => a.year - b.year);
    return d;
  }

  private grid(k: number): Int16Array | null {
    if (this.grids.has(k)) return this.grids.get(k)!;
    const d = this.data!, D = this.app.d;
    const b64 = d.grid[String(d.years[k])];
    let g: Int16Array | null = null;
    if (b64) {
      try {
        const bin = atob(b64);
        const u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        const dv = new DataView(u8.buffer);
        const n = u8.length >> 1;
        if (n !== D.n) console.warn(`[eras] grid ${d.years[k]} has ${n} values, hexes.json has ${D.n} — ignoring`);
        else {
          g = new Int16Array(n);
          for (let i = 0; i < n; i++) { const v = dv.getInt16(i * 2, true); g[i] = v < 0 ? -1 : this.valToIdx(v); }
        }
      } catch (e) { console.warn('[eras] bad grid', e); }
    }
    this.grids.set(k, g);
    return g;
  }

  /** hex count per polity for snapshot k */
  private countsFor(k: number): Int32Array {
    let c = this.counts.get(k);
    if (c) return c;
    c = new Int32Array(this.data!.polities.length);
    const g = this.grid(k);
    if (g) for (let i = 0; i < g.length; i++) if (g[i] >= 0 && g[i] < c.length) c[g[i]]++;
    this.counts.set(k, c);
    return c;
  }

  /** hex count per polity over the land hexes of today's seven countries (the basis facts.json and the
   *  intro films use: "77% of this land"), plus that land's total */
  private landCounts = new Map<number, { c: Int32Array; land: number }>();
  private landCountsFor(k: number): { c: Int32Array; land: number } {
    let r = this.landCounts.get(k);
    if (r) return r;
    const D = this.app.d, g = this.grid(k);
    const c = new Int32Array(this.data!.polities.length);
    let land = 0;
    for (let i = 0; i < D.n; i++) {
      if (D.water[i] || !D.scope[i]) continue;
      land++;
      const v = g ? g[i] : -1;
      if (v >= 0 && v < c.length) c[v]++;
    }
    r = { c, land };
    this.landCounts.set(k, r);
    return r;
  }

  polityAt(i: number, k = this.idx): Polity | null {
    const g = this.data ? this.grid(k) : null;
    if (!g || i < 0) return null;
    return this.data!.polities[g[i]] ?? null;
  }

  // ------------------------------------------------------------------ mode
  async enter(year?: number | null): Promise<void> {
    const wasActive = this.active;
    this.active = true;
    const tok = this.enterToken;
    state.lens = 'history';
    if (!wasActive) {
      // declutter: wonders and point layers are modern; restore them on exit
      this.saved = { wonders: state.showWonders, layers: [...state.featureLayers] };
      state.showWonders = false;
      state.featureLayers.clear();
      this.app.map.invalidate();
    }
    document.body.classList.add('era-on');
    this.app.syncSoundMode();
    this.buildBar();
    await this.ensure();
    if (!this.active || tok !== this.enterToken) return;
    // no historical snapshots (eras.json empty): leave history mode again; the dock hides the button
    if (!this.years.length) { this.app.setLens(null); return; }
    let k = this.idx;
    if (year != null && Number.isFinite(year)) k = this.nearest(year);
    else if (!wasActive) k = this.wanted != null ? this.nearest(this.wanted) : this.idx || this.nearest(1600);
    this.wanted = null;
    this.setIndex(k, true);
  }

  exit() {
    if (!this.active) return;
    this.active = false;
    this.enterToken++;
    this.playing = false;
    this.playToken++;
    this.closeEvList(false);
    document.body.classList.remove('era-on', 'era-playing');
    this.app.syncSoundMode();
    this.bar?.remove(); this.bar = null;
    this.legend?.remove(); this.legend = null;
    if (state.lens === 'history') state.lens = null;
    if (this.saved) { state.showWonders = this.saved.wonders; for (const k of this.saved.layers) state.featureLayers.add(k); this.saved = null; }
    this.app.setEraLens(null);
    this.setParam(null);
    if (this.app.panel === 'polity') this.app.closePanels();
  }

  nearest(year: number): number {
    const ys = this.years;
    let best = 0;
    for (let k = 0; k < ys.length; k++) if (Math.abs(ys[k] - year) < Math.abs(ys[best] - year)) best = k;
    return best;
  }

  /** latest snapshot at or before `year` (falls back to the first) */
  atOrBefore(year: number): number {
    const ys = this.years;
    let k = 0;
    while (k + 1 < ys.length && ys[k + 1] <= year) k++;
    return k;
  }

  setIndex(k: number, force = false) {
    if (!this.active || !this.data || !this.years.length) return;
    k = clamp(Math.round(k), 0, this.years.length - 1);
    if (k === this.idx && !force && this.app.eraLens) return;
    if (k !== this.idx) this.closeEvList(false);
    this.idx = k;
    if (!this.playing) this.thumbPos = k;
    const L = this.app.mapKey.lit;
    if (L && !this.countsFor(k).some((n, p) => n > 0 && this.data!.polities[p].name === L)) this.app.mapKey.reset(); // gone by this year
    this.app.setEraLens(this.makeScale(k));
    this.renderBar();
    this.renderLegend();
    this.setParam(String(this.years[k]));
    // screen readers hear the year and its largest realm (one polite status region, debounced)
    const cnt = this.countsFor(k);
    let top = -1;
    for (let p = 0; p < cnt.length; p++) if (cnt[p] > 0 && (top < 0 || cnt[p] > cnt[top])) top = p;
    this.app.announce(`History, ${this.yl(this.years[k], { era: true })}${top >= 0 ? `: ${this.data.polities[top].name}` : ''}`);
    if (this.app.panel === 'polity' && this.app.panelKey != null) this.openPolity(+String(this.app.panelKey).split('@')[0], true);
  }

  async setYear(year: number | null, fromUser = false): Promise<void> {
    if (year == null) { this.exit(); return; }
    const tok = this.enterToken;
    if (!this.active) { this.wanted = year; await (fromUser ? this.app.selectLens('history') : this.app.setLens('history')); }
    if (!this.active || tok !== this.enterToken) return;
    await this.ensure();
    // the user may have left History while the data loaded: do not repaint the map in history colours
    if (!this.active || tok !== this.enterToken) return;
    this.stop();
    this.setIndex(this.nearest(year));
    await this.app.map.idle();
  }

  step(dir: number) { if (this.active) { this.stop(); this.setIndex(this.idx + dir); } }

  stop() { this.playing = false; this.playToken++; document.body.classList.remove('era-playing'); this.thumbPos = this.idx; this.renderBar(); }

  /** animate through the snapshots; resolves when finished (or stopped) */
  async play(opts: { from?: number; to?: number; dwell?: number } = {}): Promise<void> {
    const tok = this.enterToken;
    if (!this.active) await this.app.setLens('history');
    if (!this.active || tok !== this.enterToken) return;
    await this.ensure();
    if (!this.active || tok !== this.enterToken) return;
    const ys = this.years;
    if (!ys.length) return;
    const from = opts.from != null ? this.nearest(opts.from) : this.idx >= ys.length - 1 ? 0 : this.idx;
    const to = opts.to != null ? this.nearest(opts.to) : ys.length - 1;
    const dwell = opts.dwell ?? 1600;
    const token = ++this.playToken;
    this.playing = true;
    document.body.classList.add('era-playing');
    this.setIndex(from);
    this.renderBar();
    return new Promise((resolve) => {
      let t0: number | null = null;
      const tick = (ts: number) => {
        if (token !== this.playToken || !this.active) { resolve(); return; }
        if (t0 === null) t0 = ts;
        const f = (ts - t0) / dwell;
        const k = from + Math.floor(f);
        if (k > to) {
          this.playing = false; document.body.classList.remove('era-playing');
          this.thumbPos = this.idx; this.renderBar();
          this.app.map.idle().then(resolve);
          return;
        }
        if (k !== this.idx) this.setIndex(k);
        // the thumb glides toward the next stop during the last third of each dwell
        const frac = f - Math.floor(f);
        this.thumbPos = k + (k < to ? clamp((frac - 0.66) / 0.34, 0, 1) : 0);
        this.moveThumb();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  /** ?era= follows the year: app.syncURL writes it (a new history entry per year chosen, none while playing) */
  private setParam(_v: string | null) {
    this.app.syncURL();
  }

  // ------------------------------------------------------------------ colour scale
  private terrainBase(): Uint8Array {
    if (this.base) return this.base;
    const D = this.app.d;
    const st: PaintStyle = { lens: null, worldview: 'defacto', lineLayers: [], grid: false };
    const b = new Uint8Array(D.n * 3);
    for (let i = 0; i < D.n; i++) {
      if (D.water[i]) continue;
      const c = this.app.map.painter.baseColor(i, st, 10) || [120, 120, 110];
      b[i * 3] = c[0]; b[i * 3 + 1] = c[1]; b[i * 3 + 2] = c[2];
    }
    return (this.base = b);
  }

  private makeScale(k: number): LensScale {
    const D = this.app.d;
    const g = this.grid(k);
    const base = this.terrainBase();
    const pr = this.prgb;
    const pol = this.data!.polities;
    const year = this.years[k];
    // column 'terrain' makes the painter colour context (out-of-scope) hexes too: empires crossed today's borders
    const lens: Lens = { key: '__history', name: `History · ${this.yl(year)}`, icon: '⏳', column: 'terrain', table: 'hex', scale: 'cat' };
    const colorOf = (i: number): RGB | null => {
      if (D.water[i]) return null;
      const t: RGB = [base[i * 3], base[i * 3 + 1], base[i * 3 + 2]];
      const v = g ? g[i] : -1;
      if (v < 0 || !pr[v]) return scale(desaturate(t, 0.75), 0.62);
      return mix(pr[v], t, 0.2);
    };
    return {
      lens, table: 'hex', kind: 'cat', domain: [], log: false, categories: [],
      valueOf: (i) => { const v = g ? g[i] : -1; return v >= 0 ? pol[v]?.name ?? null : null; },
      colorOfValue: () => null,
      colorOf,
    };
  }

  // ------------------------------------------------------------------ labels & borders
  private labelsFor(k: number): Label[] {
    let L = this.labels.get(k);
    if (L) return L;
    L = [];
    const D = this.app.d, g = this.grid(k);
    if (g) {
      // multi-source BFS from each realm's boundary: the label goes on its deepest hex (pole of inaccessibility)
      const depth = new Int16Array(D.n).fill(-1);
      let front: number[] = [];
      for (let i = 0; i < D.n; i++) {
        if (g[i] < 0) continue;
        for (let e = 0; e < 6; e++) { const j = D.neighbors[i * 6 + e]; if (j < 0 || g[j] !== g[i]) { depth[i] = 0; front.push(i); break; } }
      }
      let dd = 0;
      while (front.length) {
        dd++;
        const nx: number[] = [];
        for (const i of front) for (let e = 0; e < 6; e++) { const j = D.neighbors[i * 6 + e]; if (j >= 0 && depth[j] < 0 && g[j] === g[i]) { depth[j] = dd; nx.push(j); } }
        front = nx;
      }
      const np = this.data!.polities.length;
      const sx = new Float64Array(np), sy = new Float64Array(np), n = new Int32Array(np);
      for (let i = 0; i < D.n; i++) { const v = g[i]; if (v >= 0) { sx[v] += D.x[i]; sy[v] += D.y[i]; n[v]++; } }
      const best = new Int32Array(np).fill(-1), bs = new Float64Array(np).fill(-Infinity);
      for (let i = 0; i < D.n; i++) {
        const v = g[i];
        if (v < 0) continue;
        const cx = sx[v] / n[v], cy = sy[v] / n[v];
        const s = depth[i] * 40 - Math.hypot(D.x[i] - cx, D.y[i] - cy) * 0.35;
        if (s > bs[v]) { bs[v] = s; best[v] = i; }
      }
      // the name stands where the realm has most room for it: the middle of the widest stretch that is also tall enough
      const STEP = 10, tries = new Map<number, number[]>();
      const room = (x: number, y: number, v: number) => {
        const far = (px: number, dx: number, dy: number) => {
          let k = 0;
          while (k < 400) { const j = D.pick(px + dx * (k + 1), y + dy * (k + 1)); if (j < 0 || g[j] !== v) break; k++; }
          return k;
        };
        const r = far(x, STEP, 0), l = far(x, -STEP, 0), mx = x + ((r - l) / 2) * STEP;
        return { x: mx, w: (r + l + 1) * STEP, h: (Math.min(far(mx, 0, STEP), far(mx, 0, -STEP)) * 2 + 1) * STEP };
      };
      for (let i = 0; i < D.n; i++) { const v = g[i]; if (v >= 0 && n[v] >= 6 && depth[i] >= bestDepth(depth, best[v]) * 0.4) { const t = tries.get(v); if (t) t.push(i); else tries.set(v, [i]); } }
      for (const [v, list] of tries) {
        const by = Math.max(1, Math.floor(list.length / 48));
        const words = shortName(this.data!.polities[v]?.name || '').split(' ');
        let top = -1, at: Label | null = null;
        for (let k = -1; k < list.length; k += k < 0 ? 1 : by) {
          const i = k < 0 ? best[v] : list[k], q = room(D.x[i], D.y[i], v);
          // how large its letters could be here, on one line or more; near the middle of the realm when it makes no odds
          let s = 0;
          for (let r = 1; r <= Math.min(4, words.length); r++) s = Math.max(s, Math.min(q.w / (Math.max(...broken(words, r).map((x) => x.length)) * 0.95), q.h / (1.2 * r)));
          s = Math.min(s, n[v] > 900 ? 160 : 64) * (1 - Math.min(0.5, Math.hypot(q.x - sx[v] / n[v], D.y[i] - sy[v] / n[v]) / 3000));
          if (!at || s > top) { top = s; at = { p: v, x: q.x, y: D.y[i], n: n[v], w: [q.w, q.h] }; }
        }
        if (at) L.push(at);
      }
      L.sort((a, b) => b.n - a.n);
    }
    this.labels.set(k, L);
    return L;
  }

  private edgesFor(k: number): Float32Array {
    let E = this.edges.get(k);
    if (E) return E;
    const D = this.app.d, g = this.grid(k);
    const out: number[] = [];
    if (g) for (let i = 0; i < D.n; i++) {
      if (D.water[i]) continue;
      for (let e = 0; e < 6; e++) {
        const j = D.neighbors[i * 6 + e];
        if (j < 0 || j < i || D.water[j] || g[j] === g[i]) continue;
        if (g[i] < 0 && g[j] < 0) continue;
        const a = CORNERS[e], b = CORNERS[(e + 1) % 6];
        out.push(D.x[i] + a[0] * S, D.y[i] - a[1] * S, D.x[i] + b[0] * S, D.y[i] - b[1] * S);
      }
    }
    E = Float32Array.from(out);
    this.edges.set(k, E);
    return E;
  }

  private drawOverlay() {
    if (!this.active || !this.data || !this.years.length || !this.app.eraLens) return;
    const m = this.app.map;
    const ctx = m.ctx;
    const fade = m.viewFade(); // borders and names come in with the colours they belong to
    if (fade <= 0) return;
    const cam = m.cam;
    const W = m.W, H = m.H;
    ctx.save();
    ctx.setTransform(m.dpr, 0, 0, m.dpr, 0, 0);
    const tx = (x: number) => (x - cam.x) * cam.s + W / 2, ty = (y: number) => -(y - cam.y) * cam.s + H / 2;
    // realm borders
    const E = this.edgesFor(this.idx);
    if (E.length) {
      ctx.beginPath();
      for (let t = 0; t < E.length; t += 4) {
        const ax = tx(E[t]), ay = ty(E[t + 1]);
        if ((ax < -20 && tx(E[t + 2]) < -20) || (ax > W + 20 && tx(E[t + 2]) > W + 20)) continue;
        ctx.moveTo(ax, ay); ctx.lineTo(tx(E[t + 2]), ty(E[t + 3]));
      }
      const R = S * cam.s;
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(12,16,20,${0.55 * fade})`; ctx.lineWidth = clamp(R * 0.3, 1.6, 5); ctx.stroke();
      ctx.strokeStyle = `rgba(255,236,180,${0.75 * fade})`; ctx.lineWidth = clamp(R * 0.1, 0.7, 2); ctx.stroke();
    }
    // realm names
    const placed: [number, number, number, number][] = [];
    // on a map tipped toward the viewer (a film's tabletop view, see .ix-tilt) the picture grows down the screen
    const tipped = !!document.querySelector('#map.ix-tilt');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const l of this.labelsFor(this.idx)) {
      const p = this.data.polities[l.p];
      if (!p) continue;
      let size = clamp(Math.sqrt(l.n) * cam.s * 4.2, 10, Math.min(46, W / 16));
      let x = tx(l.x);
      const y = ty(l.y);
      if (x < -300 || x > W + 300 || y < -60 || y > H + 60) continue;
      const name = shortName(p.name).toUpperCase();
      ctx.font = `700 ${size}px ${DISPLAY_FONT}`;
      const sp = size * 0.16;
      (ctx as any).letterSpacing = `${sp}px`;
      let lines = [name];
      let w = ctx.measureText(name).width;
      // a name lies inside its realm: on one line or more, whichever lets it be largest; one too small to read is left out
      const roomW = l.w[0] * cam.s * 1.04, roomH = l.w[1] * cam.s * 1.04, words = name.split(' ');
      let best = 0;
      for (let k = 1; k <= Math.min(4, words.length); k++) {
        const ls = broken(words, k), lw = Math.max(...ls.map((s) => ctx.measureText(s).width));
        const f = Math.min(1, roomW / lw, roomH / (size * 1.15 * k));
        if (f > best * 1.08) { best = f; lines = ls; w = lw; }
      }
      if (size * best < 9.5) continue;
      if (best < 1) {
        size *= best; w *= best;
        ctx.font = `700 ${size}px ${DISPLAY_FONT}`;
        (ctx as any).letterSpacing = `${size * 0.16}px`;
      }
      // a name whose place is on screen is never cut off by the edge of a phone
      const seen = tipped ? W / (1.02 / Math.max(0.3, 1 - 0.00044 * y)) : W; // the width of the map that is on screen at this height
      const left = (W - seen) / 2;
      if (x > left && x < W - left) {
        if (w > seen - 20) {
          size *= (seen - 20) / w; w = seen - 20;
          ctx.font = `700 ${size}px ${DISPLAY_FONT}`;
          (ctx as any).letterSpacing = `${size * 0.16}px`;
        }
        const at = x;
        x = clamp(x, left + w / 2 + 8, W - left - w / 2 - 8);
        if (Math.abs(x - at) > Math.max(6, (roomW - w) / 2)) continue; // its realm is mostly off the screen
      }
      const hh = size * 1.15 * lines.length;
      const box: [number, number, number, number] = [x - w / 2, y - hh / 2, x + w / 2, y + hh / 2];
      if (placed.some((b) => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]))) continue;
      placed.push(box);
      const col = this.prgb[l.p] || [200, 200, 200];
      const a = fade * clamp((2.6 - cam.s) / 1.6, 0.3, 1);
      lines.forEach((s, li) => {
        const yy = y + (li - (lines.length - 1) / 2) * size * 1.12;
        ctx.lineJoin = 'round';
        ctx.shadowColor = `rgba(0,0,0,${0.55 * a})`; ctx.shadowBlur = size * 0.35;
        ctx.lineWidth = Math.max(3, size * 0.22);
        ctx.strokeStyle = `rgba(${(col[0] * 0.18) | 0},${(col[1] * 0.18) | 0},${(col[2] * 0.18) | 0},${0.88 * a})`;
        ctx.strokeText(s, x, yy);
        ctx.shadowBlur = 0;
        ctx.fillStyle = `rgba(255,248,230,${a})`;
        ctx.fillText(s, x, yy);
      });
      if (size >= 24) {
        ctx.font = `italic 600 ${Math.round(size * 0.42)}px 'Cormorant Garamond', Georgia, serif`;
        (ctx as any).letterSpacing = '0px';
        const sub = fmtRange(p.start ?? null, p.end ?? null);
        ctx.lineWidth = 3; ctx.strokeStyle = `rgba(0,0,0,${0.6 * a})`;
        const yy = y + hh / 2 + size * 0.32;
        ctx.strokeText(sub, x, yy);
        ctx.fillStyle = `rgba(255,232,170,${0.95 * a})`;
        ctx.fillText(sub, x, yy);
      }
    }
    (ctx as any).letterSpacing = '0px';
    ctx.restore();
  }

  // ------------------------------------------------------------------ era bar
  private buildBar() {
    if (this.bar) return;
    const el = document.createElement('div');
    el.id = 'era-bar';
    el.className = 'era-bar card';
    el.innerHTML = `<div class="era-head"><button class="era-play" title="Play through the eras (space)">▶</button>
      <div class="era-year"><span class="y">…</span></div><div class="era-title"><span class="kicker">History of the subcontinent</span><b class="era-realm">Loading the chronicles…</b></div>
      <div class="era-nav"><button data-step="-1" title="Previous era ([)" aria-label="Previous era">‹</button><button data-step="1" title="Next era (])" aria-label="Next era">›</button></div>
      <button class="era-x" title="Back to the plain map" aria-label="Back to the plain map">✕</button></div>
      <div class="era-track"><div class="era-events"></div><div class="era-rail"><div class="era-fill"></div><div class="era-stops"></div><div class="era-thumb"></div></div><div class="era-ticks"></div></div>`;
    const area = $('#lens-area');
    area.insertBefore(el, $('#lens-dock'));
    this.bar = el;
    new ResizeObserver(() => { if (this.bar === el) this.renderBar(); }).observe(el);
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('.era-x')) { this.app.setLens(null); return; }
      if (t.closest('.era-play')) { if (this.playing) this.stop(); else this.play(); return; }
      const st = t.closest('[data-step]') as HTMLElement | null;
      if (st) { this.step(+st.dataset.step!); return; }
      const ev = t.closest('[data-ev]') as HTMLElement | null;
      if (ev) { this.closeEvList(false); this.openEvent(+ev.dataset.ev!); return; }
      const evs = t.closest('[data-evs]') as HTMLElement | null;
      if (evs) { this.toggleEvList(+evs.dataset.evs!, evs); return; }
      const tk = t.closest('[data-k]') as HTMLElement | null;
      if (tk) { this.stop(); this.setIndex(+tk.dataset.k!); }
    });
    const rail = $('.era-rail', el);
    // the rail is a slider for keyboards and screen readers too (arrows, Page Up / Down, Home, End)
    rail.setAttribute('role', 'slider');
    rail.tabIndex = 0;
    rail.setAttribute('aria-label', 'Year');
    rail.addEventListener('keydown', (e) => {
      const n = this.years.length;
      if (!n) return;
      const k = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? this.idx + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? this.idx - 1
        : e.key === 'PageUp' ? this.idx + 5 : e.key === 'PageDown' ? this.idx - 5 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
      if (k == null) return;
      e.preventDefault();
      e.stopPropagation();
      this.stop();
      this.setIndex(k);
    });
    const fromX = (cx: number) => { const r = rail.getBoundingClientRect(); return clamp((cx - r.left) / r.width, 0, 1) * (this.years.length - 1); };
    rail.addEventListener('pointerdown', (e) => {
      if (!this.years.length) return;
      this.stop();
      rail.setPointerCapture(e.pointerId);
      const mv = (ev: PointerEvent) => { const f = fromX(ev.clientX); this.thumbPos = f; this.moveThumb(); this.setIndex(Math.round(f)); };
      mv(e);
      rail.onpointermove = mv;
      rail.onpointerup = () => { rail.onpointermove = null; this.thumbPos = this.idx; this.moveThumb(); };
    });
  }

  private posOfYear(y: number): number {
    const ys = this.years;
    if (!ys.length) return 0;
    if (y <= ys[0]) return 0;
    if (y >= ys[ys.length - 1]) return 1;
    let k = 0;
    while (ys[k + 1] < y) k++;
    return (k + (y - ys[k]) / (ys[k + 1] - ys[k])) / (ys.length - 1);
  }

  private moveThumb() {
    if (!this.bar) return;
    const n = Math.max(1, this.years.length - 1);
    const f = clamp(this.thumbPos / n, 0, 1) * 100;
    ($('.era-thumb', this.bar) as HTMLElement).style.left = f + '%';
    ($('.era-fill', this.bar) as HTMLElement).style.width = f + '%';
  }

  private renderBar() {
    const el = this.bar;
    if (!el || !this.data || !this.years.length || !this.app.eraLens) return;
    el.classList.remove('empty');
    const ys = this.years, k = this.idx, y = ys[k];
    const n = Math.max(1, ys.length - 1);
    ($('.era-year', el) as HTMLElement).innerHTML = this.isNow(y)
      ? `<span class="y">Today</span>`
      : `<span class="y">${esc(Math.abs(y))}</span><small>${y < 0 ? 'BCE' : 'CE'}</small>`;
    const cnt = this.countsFor(k);
    const top = [...cnt.keys()].filter((p) => cnt[p] > 0).sort((a, b) => cnt[b] - cnt[a]).slice(0, 2).map((p) => this.data!.polities[p].name);
    ($('.era-realm', el) as HTMLElement).textContent = top.length ? `${top[0]}${top[1] ? ` · ${top[1]}` : ''}` : 'No recorded realms';
    ($('.era-play', el) as HTMLElement).textContent = this.playing ? '❚❚' : '▶';
    ($('.era-play', el) as HTMLElement).classList.toggle('on', this.playing);
    const tk = $('.era-ticks', el), stops = $('.era-stops', el);
    if (tk.dataset.n !== String(ys.length)) {
      tk.dataset.n = String(ys.length);
      tk.innerHTML = ys.map((v, j) => `<span data-k="${j}" style="left:${(j / n) * 100}%">${esc(this.yl(v).replace(' CE', ''))}</span>`).join('');
      stops.innerHTML = ys.map((_, j) => `<i data-k="${j}" style="left:${(j / n) * 100}%"></i>`).join('');
      ($('.era-events', el) as HTMLElement).dataset.sig = '';
    }
    this.renderEvents();
    // thin out tick labels to fit the track (about 92 px per label, more when the reader's text is larger: the first and the last stand inside the track's ends)
    const every = Math.max(1, Math.ceil(ys.length * 92 * (parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1) / Math.max(120, tk.clientWidth || 800)));
    for (const s of tk.children) {
      const j = +(s as HTMLElement).dataset.k!;
      s.classList.toggle('on', j === k);
      // the current year's label is always shown; regular labels that would collide with it step aside
      s.classList.toggle('minor', j !== k && ((j % every !== 0 && j !== ys.length - 1) || (j > ys.length - 1 - every && j !== ys.length - 1) || Math.abs(j - k) < every));
    }
    for (const s of stops.children) s.classList.toggle('past', +(s as HTMLElement).dataset.k! <= k);
    const rail = $('.era-rail', el);
    rail.setAttribute('aria-valuemin', '0');
    rail.setAttribute('aria-valuemax', String(ys.length - 1));
    rail.setAttribute('aria-valuenow', String(k));
    rail.setAttribute('aria-valuetext', this.yl(y, { era: true }));
    // events of the current era glow
    const lo = k > 0 ? (ys[k - 1] + y) / 2 : -Infinity, hi = k < ys.length - 1 ? (ys[k + 1] + y) / 2 : Infinity;
    $('.era-events', el).querySelectorAll<HTMLElement>('[data-slot]').forEach((b) => {
      const js = this.evSlots[+b.dataset.slot!] || [];
      b.classList.toggle('now', js.some((j) => { const e = this.events[j]; return e.year >= lo && e.year < hi; }));
    });
    this.moveThumb();
  }

  /** the timeline markers above the rail. Events that would sit closer than one marker apart share a marker
   *  (it shows their number instead of an icon) that opens a short list, so every marker keeps a full target: 44 px slots on touch
   *  screens, 26 px (a 24 px marker) with a mouse. Re-laid out when the bar's width changes. */
  private renderEvents() {
    const row = this.bar ? $('.era-events', this.bar) as HTMLElement : null;
    if (!row || !this.years.length) return;
    const W = row.clientWidth;
    if (!W) return; // hidden (one-row bar on landscape phones)
    const coarse = coarsePointer();
    const n = Math.max(1, Math.floor(W / (coarse ? 44 : 26)));
    const sig = `${n}|${coarse ? 1 : 0}|${this.events.length}|${this.years.length}`;
    if (row.dataset.sig === sig) return;
    row.dataset.sig = sig;
    this.closeEvList(false);
    row.classList.toggle('coarse', coarse);
    const slots: number[][] = Array.from({ length: n }, () => []);
    this.events.forEach((e, j) => { slots[Math.min(n - 1, Math.floor(this.posOfYear(e.year) * n))].push(j); });
    this.evSlots = slots;
    const icon = (e: Ev) => KIND_ICON[e.kind || 'event'] || '◆';
    row.innerHTML = slots.map((js, k) => {
      if (!js.length) return '';
      const left = `left:${(((k + 0.5) / n) * 100).toFixed(3)}%`;
      const e = this.events[js[0]];
      if (js.length === 1) {
        const lab = `${fmtYear(e.year)}: ${e.title}`;
        return `<button type="button" class="ev k-${esc(e.kind || 'event')}" data-ev="${js[0]}" data-slot="${k}" style="${left}" title="${esc(lab)}" aria-label="${esc(lab)}">${icon(e)}</button>`;
      }
      const z = this.events[js[js.length - 1]];
      const span = e.year === z.year ? fmtYear(e.year) : `${fmtYear(e.year)} to ${fmtYear(z.year)}`;
      return `<button type="button" class="ev many k-${esc(e.kind || 'event')}" data-evs="${k}" data-slot="${k}" style="${left}" title="${js.length} events · ${esc(span)}"
        aria-label="${js.length} events, ${esc(span)}" aria-haspopup="true" aria-expanded="false"><b class="ev-n" aria-hidden="true">${js.length}</b></button>`;
    }).join('');
  }

  /** the list behind a shared marker (opens above the bar; Esc or a press outside closes it) */
  private toggleEvList(slot: number, btn: HTMLElement) {
    const open = this.evList?.slot === slot;
    this.closeEvList(false);
    if (open || !this.bar) return;
    const js = this.evSlots[slot] || [];
    const track = $('.era-track', this.bar) as HTMLElement;
    const list = document.createElement('div');
    list.className = 'ev-list';
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', btn.getAttribute('aria-label') || 'Events');
    list.innerHTML = js.map((j) => { const e = this.events[j]; return `<button type="button" data-ev="${j}"><span class="ic" aria-hidden="true">${KIND_ICON[e.kind || 'event'] || '◆'}</span><span class="yr">${esc(fmtYear(e.year))}</span><span class="tt">${esc(e.title)}</span></button>`; }).join('');
    track.appendChild(list);
    // centred on the marker, kept inside the bar
    const tr = track.getBoundingClientRect(), br = btn.getBoundingClientRect();
    const w = list.offsetWidth;
    list.style.left = `${clamp(br.left + br.width / 2 - tr.left - w / 2, -6, Math.max(-6, tr.width - w + 6))}px`;
    btn.setAttribute('aria-expanded', 'true');
    const onDown = (e: Event) => { if (!list.contains(e.target as Node) && !btn.contains(e.target as Node)) this.closeEvList(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); this.closeEvList(true); } };
    window.addEventListener('pointerdown', onDown, true);
    list.addEventListener('keydown', onKey);
    this.evList = { el: list, slot, off: () => { window.removeEventListener('pointerdown', onDown, true); btn.setAttribute('aria-expanded', 'false'); } };
    (list.querySelector('button') as HTMLElement | null)?.focus({ preventScroll: true });
  }

  private closeEvList(refocus: boolean) {
    const l = this.evList;
    if (!l) return;
    this.evList = null;
    l.off();
    l.el.remove();
    if (refocus) (this.bar?.querySelector(`[data-evs="${l.slot}"]`) as HTMLElement | null)?.focus({ preventScroll: true });
  }

  /** History at `year`, then that timeline event's card on the map (the Today card's anniversary) */
  async showEvent(year: number, title: string): Promise<void> {
    await this.setYear(year, true);
    if (!this.active) return;
    const j = this.events.findIndex((e) => e.year === year && e.title === title);
    if (j >= 0) this.openEvent(j);
  }

  private openEvent(j: number) {
    const e = this.events[j];
    if (!e) return;
    this.stop();
    this.setIndex(this.nearest(e.year));
    const m = this.app.map;
    const go = e.ref ? ` data-go="${esc(e.ref.type)}:${esc(e.ref.id)}"` : '';
    const html = `<span class="x" data-close>✕</span><div class="ev-pop"><div class="kicker">${KIND_ICON[e.kind || 'event'] || '◆'} ${esc(e.kind || 'event')} · ${esc(fmtRange(e.year, e.end_year ?? e.year).replace(/^(.+)–\1/, '$1') || fmtYear(e.year))}</div>
      <h4>${esc(e.title)}</h4>${e.text ? `<div class="ev-text">${esc(e.text)}</div>` : ''}
      <div class="small" style="margin-top:6px">${go ? `<span class="link"${go}>Show on map</span> ` : ''}${safeUrl(e.url) ? `<a href="${esc(safeUrl(e.url))}" target="_blank" rel="noopener noreferrer">Read more ↗</a>` : ''}${cites(this.app.d, e.sources || undefined)}</div></div>`;
    if (typeof e.wx === 'number' && typeof e.wy === 'number') {
      m.flyTo(e.wx, e.wy, clamp(Math.max(m.cam.s, 0.9), 0.9, 2.2)).then(() => this.app.popupAt(html, e.wx!, e.wy!, 0, -40));
    } else this.app.popup(html, m.W / 2, m.H / 2 - 80);
  }

  // ------------------------------------------------------------------ legend
  private renderLegend() {
    if (!this.data) return;
    if (!this.legend) {
      const el = document.createElement('div');
      el.id = 'era-legend';
      el.className = 'legend card era-legend';
      el.tabIndex = 0;
      el.setAttribute('role', 'region');
      el.setAttribute('aria-label', 'Realms in this year');
      $('#bottom-left').insertBefore(el, $('#bottom-left').firstChild);
      el.addEventListener('click', (e) => {
        const r = (e.target as HTMLElement).closest('[data-p]') as HTMLElement | null;
        if (r) this.openPolity(+r.dataset.p!, false, true);
        if ((e.target as HTMLElement).closest('.x')) this.app.setLens(null);
      });
      el.addEventListener('keydown', (e) => {
        const r = (e.target as HTMLElement).closest('[data-p], .x') as HTMLElement | null;
        if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); r.click(); }
      });
      this.legend = el;
    }
    // shares of the seven countries' land (not of every hex drawn, sea and neighbours included), so the
    // legend agrees with the facts and the intro ("1700 · The Mughals · 77% of this land")
    // (realms are still listed by everything they held on the map, neighbours beyond today's borders included)
    const k = this.idx, all = this.countsFor(k), { c: cnt, land } = this.landCountsFor(k);
    const ps = [...all.keys()].filter((p) => all[p] > 0).sort((a, b) => cnt[b] - cnt[a] || all[b] - all[a]);
    const shown = ps.slice(0, 12);
    this.legend.innerHTML = `<span class="x" title="Back to the plain map" role="button" tabindex="0" aria-label="Leave history mode">✕</span><h4><span class="ic">⏳</span>Realms ${esc(this.yIn(this.years[k], { era: true }))}</h4>
      <div class="desc">Coloured by who ruled there; % = share of today's seven countries' land. ${coarsePointer() ? 'Touch' : 'Click'} a realm for its story.</div>
      <div class="realms">${shown.map((p) => {
        const P = this.data!.polities[p];
        return `<div class="realm-row" data-p="${p}" tabindex="0" role="button" title="${esc(P.name)} · ${esc(fmtRange(P.start ?? null, P.end ?? null))}"><span class="sw" style="background:${esc(P.color || '#888')}"></span><span class="cl">${esc(P.name)}</span><span class="cn">${!cnt[p] ? '' : cnt[p] / Math.max(1, land) < 0.005 ? '<1%' : Math.round(cnt[p] / Math.max(1, land) * 100) + '%'}</span></div>`;
      }).join('')}</div>${ps.length > shown.length ? `<div class="small muted">+${ps.length - shown.length} smaller realms</div>` : ''}
      ${ps.length ? '' : '<div class="small muted">No realm recorded for this year.</div>'}`;
    this.app.mapKey.groups(this.yl(this.years[k], { era: true }), ps.filter((p) => cnt[p] > 0).slice(0, 24).map((p) => { const P = this.data!.polities[p]; return { key: P.name, label: P.name, color: P.color || '#888' }; }), false);
  }

  // ------------------------------------------------------------------ polity card
  /** who ruled hex i in the year on screen */
  rulerOf(i: number): { index: number; name: string | null; the: string; short: string; culture: boolean; year: string; now: boolean } | null {
    if (!this.active || !this.data || i < 0) return null;
    const p = this.polityAt(i), y = this.year;
    const name = p?.name.replace(/\s*\([^)]*\)$/, '') ?? null; // "… (archaeological)"
    return { index: p ? this.data.polities.indexOf(p) : -1, name, the: name ? article(name) : '', short: name && name.length <= 22 ? name : 'Who were they?', culture: String(p?.type || '').toLowerCase() === 'culture', year: fmtYear(y), now: this.isNow(y) };
  }

  /** a realm of the key was touched: what it held in this year, its page one touch away */
  askRealm(name: string) {
    this.app.slip.show(() => {
      const p = this.data ? this.data.polities.findIndex((q, k) => q.name === name && this.countsFor(this.idx)[k] > 0) : -1;
      if (p < 0) return null;
      const { c, land } = this.landCountsFor(this.idx), share = land ? c[p] / land * 100 : 0;
      const when = this.isNow(this.year) ? 'Today' : `In ${fmtYear(this.year)}`;
      return { title: name, text: share >= 1 ? `${when} it held about <b>${Math.round(share)}%</b> of the land of today's seven countries.` : `${when} it held less than 1% of the land of today's seven countries.`, buttons: [{ label: 'Its story', run: () => this.openPolity(p, false, true) }] };
    });
  }

  tooltipLine(i: number): string {
    if (!this.active || !this.data) return '';
    const p = this.polityAt(i);
    const y = this.year;
    return `<div class="lv era-tip">⏳ ${p ? `<b style="color:${esc(p.color || '#fff')}">●</b> <b>${esc(p.name)}</b>` : '<i>no recorded realm</i>'} <span class="muted">${esc(this.yIn(y))}</span></div>`;
  }

  /** polity card for the hex (history mode) — true when handled */
  openHex(i: number): boolean {
    if (!this.active || !this.data) return false;
    const g = this.grid(this.idx);
    if (!g) return false;
    const v = g[i];
    if (v < 0) {
      this.app.showPanel('polity', `-1@${i}`, `<div class="ph"><div class="kicker">${esc(this.yl(this.year))}</div><h2>No recorded realm</h2><div class="sub">The histories used here name no realm for this land ${esc(this.yIn(this.year))}.</div></div>${this.othersHTML()}`);
      return true;
    }
    this.openPolity(v);
    return true;
  }

  async openPolityByRef(id: string | number, fromUser = false) {
    const tok = this.enterToken;
    const d = await this.ensure();
    if (tok !== this.enterToken || !d.polities.length) return;
    let k = d.polities.findIndex((p) => String(p.id) === String(id) || p.key === id || p.name.toLowerCase() === String(id).toLowerCase());
    if (k < 0 && /^\d+$/.test(String(id))) k = +id;
    if (k < 0 || !d.polities[k]) return;
    const p = d.polities[k];
    // jump to the snapshot where it was largest
    let best = -1, bn = 0;
    this.years.forEach((_, j) => { const c = this.countsFor(j)[k]; if (c > bn) { bn = c; best = j; } });
    if (!this.active) { if (best >= 0) this.wanted = this.years[best]; await (fromUser ? this.app.selectLens('history') : this.app.setLens('history')); }
    if (!this.active || tok !== this.enterToken) return;
    if (best >= 0 && this.countsFor(this.idx)[k] === 0) this.setIndex(best);
    else if (best < 0 && p.start != null) this.setIndex(this.nearest(p.start));
    this.openPolity(k, false, true);
  }

  openPolity(k: number, refresh = false, fly = false) {
    const d = this.data;
    if (!d) return;
    const p = d.polities[k];
    if (!p) return;
    const D = this.app.d;
    const cnt = this.countsFor(this.idx)[k];
    const area = cnt * (D.meta.hex?.area_km2 || 346.4);
    const rulers = (Array.isArray(p.rulers) ? p.rulers : []);
    const present = this.years.map((y, j) => [y, j, this.countsFor(j)[k]] as const).filter((x) => x[2] > 0);
    const capGo = typeof p.x === 'number' && typeof p.y === 'number' ? ` data-go="xy:${p.x},${p.y}"` : '';
    const html = `<div class="ph polity-ph"><div class="stripe" style="background:${esc(p.color || '#888')}"></div>
      <div class="polity-crest" style="--pc:${esc(p.color || '#888')}"><span>${esc((p.name.replace(/^(The|Kingdom of|Empire of)\s+/i, '')[0] || '?').toUpperCase())}</span></div>
      <div class="ph-main"><div class="kicker">${esc(TYPE_LABEL[String(p.type || '').toLowerCase()] || p.type || 'Realm')} · ${esc(fmtRange(p.start ?? null, p.end ?? null))}</div>
      <h2>${esc(p.name)}</h2>${p.capital ? `<div class="sub">Capital: ${capGo ? `<span class="link"${capGo}>${esc(p.capital)}</span>` : esc(p.capital)}</div>` : ''}</div></div>
      <div class="sec"><div class="era-now">${cnt ? `${this.isNow(this.year) ? '<b>Today</b>' : `In <b>${esc(fmtYear(this.year))}</b>`} it held about <b>${esc(compact(area))} km²</b> of the land on this map.` : `Not on the map ${esc(this.yIn(this.year))}.`}</div>
      ${present.length ? `<div class="era-chips">${present.map(([y, j]) => `<button class="era-chip${j === this.idx ? ' on' : ''}" data-go="era:${y}">${esc(this.yl(y))}</button>`).join('')}</div>` : ''}</div>
      ${p.summary ? `<div class="sec"><p class="lede">${esc(p.summary)}</p></div>` : ''}
      ${p.impact ? `<div class="sec"><h3>World impact</h3><div class="quote impact">${esc(p.impact)}</div></div>` : ''}
      ${rulers.length ? `<div class="sec"><h3>Rulers</h3><ol class="rulers">${rulers.map((r) => `<li><span class="rn">${wikidataUrl(r.qid) ? `<a href="${esc(wikidataUrl(r.qid))}" target="_blank" rel="noopener noreferrer">${esc(r.name)}</a>` : esc(r.name)}</span>${r.reign ? `<span class="rr">${esc(r.reign)}</span>` : ''}${r.note ? `<div class="why">${esc(r.note)}</div>` : ''}</li>`).join('')}</ol></div>` : ''}
      <div class="sec">${p.wikidata || p.sources?.length ? `<h3>Sources</h3><div class="small muted">${wikidataUrl(p.wikidata) ? `<a href="${esc(wikidataUrl(p.wikidata))}" target="_blank" rel="noopener noreferrer">Read more ↗</a> ` : ''}${cites(D, p.sources || undefined)}</div>` : ''}
      <div class="small muted" style="margin-top:4px">Territories are approximate snapshots, not surveyed borders.</div></div>
      ${this.othersHTML(k)}`;
    if (refresh && this.app.panel !== 'polity') return;
    this.app.showPanel('polity', `${k}@${this.idx}`, html);
    if (fly && cnt) {
      const g = this.grid(this.idx)!, hs: number[] = [];
      for (let i = 0; i < D.n; i++) if (g[i] === k) hs.push(i);
      void this.app.map.frame({ hexes: hs }, { panel: true, maxZoom: 2.5 });
    }
  }

  private othersHTML(skip = -1): string {
    const cnt = this.countsFor(this.idx);
    const ps = [...cnt.keys()].filter((p) => cnt[p] > 0 && p !== skip).sort((a, b) => cnt[b] - cnt[a]);
    if (!ps.length) return '';
    return `<div class="sec"><h3>Other realms ${esc(this.yIn(this.year))}</h3><div class="realms two">${ps.map((p) => {
      const P = this.data!.polities[p];
      return `<div class="realm-row" data-go="polity:${p}"><span class="sw" style="background:${esc(P.color || '#888')}"></span><span class="cl">${esc(P.name)}</span></div>`;
    }).join('')}</div></div>`;
  }
}
