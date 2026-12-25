// MapView: camera, cached tile pyramid for static content, per-frame overlays, input.
import { interpolateZoom } from 'd3-interpolate';
import type { Data } from '../data';
import type { LensScale } from '../lens';
import { bus, state } from '../state';
import type { City, FeatureLayer, Wonder } from '../types';
import { parseColor, rgb, scale as scaleC, lighten } from '../color';
import { CORNERS, S, clamp, hash01 } from './geom';
import { Painter, FOG_BG, type PaintStyle } from './painter';
import { Daylight, type LightChoice } from './daylight';
import { loadLight } from './light';
import { glowIn, nightTint, type Sky } from './night';
import { wonderFame } from './fame';
import { derive, describeHex, type Derived } from './derive';
import { MapLabels } from './labels';
import { cameraFor, measureInsets, type FrameOptions, type FrameTarget, type Insets } from './frame';
import { FAR, Overview, type Dot, type Nation, type Rect } from './overview';
import { reducedMotion } from '../ui/prefs';
import { districtStyle, iconPath, signName, wonderSign, type IconName } from '../ui/icons';

const T = 512; // tile size (device px)
const BASE = 1 / 16; // level 0 scale, device px per km
const MAX_LEVEL = 10;
/** longest a change of view waits for the new picture before it starts to fade (ms) */
const HOLD = 700;
const MAX_TILES = 110; // cache budget on a roomy desktop; it still grows to hold every visible tile (big HiDPI screens need 140+)

/** How many 512² tile canvases (1 MB of pixels each) to keep. Phones and tablets (and computers that
 *  report little memory) get a smaller budget: about two screens' worth of tiles, less again on devices
 *  that report 1–4 GB (navigator.deviceMemory, Chromium only).
 *  The cache always holds every tile visible in the current frame on top of this (see draw()). */
export function tileBudget(screenPx: number): number {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const mem = typeof nav.deviceMemory === 'number' && nav.deviceMemory > 0 ? nav.deviceMemory : null;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  // a desktop with memory to spare keeps the full cache
  if (!coarse && (mem == null || mem > 4)) return MAX_TILES;
  // by memory: <= 1 GB 24 tiles, 2 GB 36, 3–4 GB 64; touch devices that do not say (iOS) 64
  const byMem = mem != null ? (mem <= 1 ? 24 : mem <= 2 ? 36 : mem <= 4 ? 64 : MAX_TILES) : 64;
  // by screen: a tile shows as 230–460 device px, so one screen needs up to screenPx / (0.45 T)² tiles
  const byScreen = Math.ceil(screenPx / (0.45 * T) ** 2) * 2;
  return Math.max(24, Math.min(byMem, byScreen, MAX_TILES));
}

interface Tile { c: HTMLCanvasElement; gen: number; used: number; key: string }
interface Hit { x0: number; y0: number; x1: number; y1: number; kind: 'city' | 'feature' | 'wonder' | 'cluster'; id: unknown; extra?: unknown }
interface Anim { from: [number, number, number]; to: [number, number, number]; interp: (t: number) => number[]; dur: number; start: number | null; resolve: () => void }

export const DISPLAY_FONT = "'Cinzel', 'Cormorant Garamond', Georgia, serif";
export const UI_FONT = "'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif";

export class MapView {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = 0; H = 0;
  cam = { x: 0, y: 0, s: 0.2 };
  private tapsOffUntil = 0;
  private touchDown = false;
  private tileCap = MAX_TILES;
  private onScreen = 0;
  /** tile cache size for this device and screen (tileBudget()); tileCap = this or every visible tile + margin */
  private budget = MAX_TILES;
  minS = 0.05; maxS = 7; // closer than this there is nothing new to see
  painter: Painter;
  style: PaintStyle;
  gen = 0;
  tiles = new Map<string, Tile>();
  queue: string[] = [];
  dirty = true;
  frameNo = 0;
  syncTiles = false;
  maxTilesPerFrame = 6;
  anim: Anim | null = null;
  hits: Hit[] = [];
  private spriteCache = new Map<string, HTMLCanvasElement>();
  private idleWaiters: (() => void)[] = [];
  private paintWaiters: (() => void)[] = [];
  private pendingVisible = 0;
  private districtEdgeCache = new Map<number, Float32Array>();
  dv: Derived;
  labels: MapLabels;
  showLabels = true;
  /** deep time (an intro film far before today): today's cities (banners, district medallions), country /
   *  state names, feature icons and every wonder but the one at `ancientFocus` stay off the map */
  ancient = false;
  /** deep time: the map point (km) of the place the scene is about; a wonder within 25 km of it stays */
  ancientFocus: [number, number] | null = null;
  /** an intro film is playing: one subject at a time. Every city banner but the subject's, every feature icon and every
   *  wonder away from `ancientFocus` stay off the map; country and sea names only with `names` */
  film: { city: number | null; names: boolean } | null = null;
  /** no map frames are drawn before this time (performance.now): an intro film keeps a slow device's main thread
   *  free for a moment around a cut on the music. Camera moves are timed, so they simply catch up. */
  holdUntil = 0;
  /** time between drawn frames (ms, smoothed): how busy this device is */
  frameGap = 16;
  private gapTs = 0;
  /** what the hex art on hex i represents (tooltip line) */
  describeHex(i: number) { return describeHex(this.d, this.dv, i); }
  private lastTs = 0;
  private vel = { x: 0, y: 0, t: 0 };
  onHover: (i: number, ev: PointerEvent | null) => void = () => {};
  /** land was touched, close enough in (or with a view on) for the place itself to be the answer */
  onClickHex: (i: number) => void = () => {};
  /** something was touched, whatever it was (a card left over from the last touch goes) */
  onTouchMap: () => void = () => {};
  /** a tap on open land far out: the map moves closer there. The app may say a view is on, which answers at once. */
  answersLand: () => boolean = () => false;
  onHoverCity: (c: City, ev: PointerEvent) => void = () => {};
  onClickCity: (c: City) => void = () => {};
  onClickFeature: (layer: string, idx: number, x: number, y: number) => void = () => {};
  onClickWonder: (w: Wonder) => void = () => {};
  onView: () => void = () => {};

  constructor(private host: HTMLElement, public d: Data) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'map-canvas';
    // the canvas is one picture to assistive tech; everything it shows is also reachable from the
    // search box, panels and Civilopedia
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Map of Bangladesh, Bhutan, India, the Maldives, Nepal, Pakistan and Sri Lanka. Drag or use the arrow keys to pan, + and − to zoom; search for any place with the / key.');
    host.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d', { alpha: false })!;
    this.painter = new Painter(d);
    this.dv = derive(d);
    this.painter.dv = this.dv;
    this.districtAt = this.dv.districtAt;
    this.cityCentres = this.dv.cityCentres;
    this.labels = new MapLabels(this, d, this.dv);
    this.overview = new Overview(d);
    this.style = { lens: null, worldview: 'defacto', lineLayers: [...state.lineLayers], grid: true };
    const b = d.meta.bounds;
    this.cam.x = (b.minx + b.maxx) / 2;
    this.cam.y = (b.miny + b.maxy) / 2;
    this.resize();
    new ResizeObserver(() => this.resize()).observe(host);
    this.watchDpr();
    this.bindInput();
    this.bindTouch();
    const loop = (ts: number) => { this.tick(ts); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  /** Data that arrives after the first map frame (Data.LATE_PARTS: rivers / roads / rail, the district
   *  table, feature layers) changes what the map derives at start-up (line index, improvements, state and
   *  mountain-range labels, river names). Rebuild those and repaint the tiles in place: the old tiles stay
   *  on screen until their replacements are drawn, so nothing flashes. */
  refreshData() {
    const p = new Painter(this.d);
    this.dv = derive(this.d);
    p.dv = this.dv;
    p.sky = this.painter.sky; p.light = this.painter.light;
    this.painter = p;
    this.districtAt = this.dv.districtAt;
    this.cityCentres = this.dv.cityCentres;
    this.labels = new MapLabels(this, this.d, this.dv);
    this.districtEdgeCache.clear();
    this.spotCache.clear();
    this.setStyle({ lineLayers: [...state.lineLayers] });
    this.addLight();
  }

  private lightAsked = false;
  /** the baked light of the terrain, fetched once everything else is in, and dissolved in. Never in the middle of a
   *  film: there it waits for the end, unless the gate or a drawn scene covers the map */
  private addLight() {
    if (this.lightAsked) return;
    this.lightAsked = true;
    glowIn.then = () => { if (!reducedMotion()) this.crossfade(700); this.setStyle({}); };
    setTimeout(async () => {
      if (this.painter.light) return;
      const [ok] = await Promise.all([loadLight('day'), loadLight('snow')]);
      if (!ok) return;
      // a film keeps the look it began with
      const seen = () => document.body.classList.contains('ix-film') && !document.querySelector('.ix-gate, canvas.ix-drift:not(.out)');
      while (seen()) await new Promise((r) => setTimeout(r, 250));
      if (this.painter.light) return;
      this.painter.light = true;
      if (!reducedMotion()) this.crossfade(700);
      this.setStyle({});
    }, 1500);
  }
  /** the same light, straight away and without a dissolve: for the map behind an opening film */
  async lightNow() {
    const [ok] = await Promise.all([loadLight('day'), loadLight('snow')]);
    if (!ok || this.painter.light) return;
    this.painter.light = true;
    this.setStyle({});
  }

  // ------------------------------------------------------------------ camera
  resize() {
    // the laid-out size, not the one on screen: a film scene may have the map tilted
    this.W = Math.max(1, this.host.clientWidth); this.H = Math.max(1, this.host.clientHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    // sprites are rasterised at the device pixel ratio: redraw them after a DPR change (zoom, another monitor)
    if (dpr !== this.dpr) this.spriteCache.clear();
    this.dpr = dpr;
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    this.canvas.style.width = this.W + 'px';
    this.canvas.style.height = this.H + 'px';
    this.budget = tileBudget(this.canvas.width * this.canvas.height);
    const b = this.d.meta.bounds;
    this.minS = Math.min(this.W / (b.maxx - b.minx), this.H / (b.maxy - b.miny)) * 0.6;
    if (this.cam.s < this.minS) this.cam.s = this.minS;
    this.dirty = true;
    this.freeAt = 0;
    // sizing a canvas clears it: draw again before that empty frame is shown
    if (this.labels) this.draw();
  }

  /** the ResizeObserver misses a devicePixelRatio change at the same CSS size (window dragged to another
   * monitor), so watch the current resolution and re-arm for the new one each time it changes */
  private watchDpr() {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    const on = () => {
      if (mq.removeEventListener) mq.removeEventListener('change', on); else mq.removeListener?.(on);
      this.resize();
      this.watchDpr();
    };
    if (mq.addEventListener) mq.addEventListener('change', on); else mq.addListener?.(on);
  }

  fitScale(pad = 0.92) {
    const b = this.d.meta.bounds;
    return Math.min(this.W / (b.maxx - b.minx), this.H / (b.maxy - b.miny)) * pad;
  }

  toScreen(x: number, y: number): [number, number] {
    return [(x - this.cam.x) * this.cam.s + this.W / 2, -(y - this.cam.y) * this.cam.s + this.H / 2];
  }

  toWorld(sx: number, sy: number): [number, number] {
    return [(sx - this.W / 2) / this.cam.s + this.cam.x, -(sy - this.H / 2) / this.cam.s + this.cam.y];
  }

  setView(x: number, y: number, s: number) {
    this.cam.x = x; this.cam.y = y; this.cam.s = clamp(s, this.minS, this.maxS);
    this.clampCam();
    this.dirty = true;
    this.onView();
  }

  private clampCam() {
    const b = this.d.meta.bounds;
    this.cam.x = clamp(this.cam.x, b.minx - 200, b.maxx + 200);
    this.cam.y = clamp(this.cam.y, b.miny - 200, b.maxy + 200);
  }

  /** van Wijk smooth zoom/pan. Resolves when done. ms<=0 jumps. */
  flyTo(x: number, y: number, s?: number, ms?: number): Promise<void> {
    const s1 = clamp(s ?? this.cam.s, this.minS, this.maxS);
    if (this.anim) { this.anim.resolve(); this.anim = null; }
    // prefers-reduced-motion: every flight is an instant jump
    if ((ms !== undefined && ms <= 0) || reducedMotion()) {
      // not clamped, like the end of a flight: a place framed above a phone's sheet may need the camera past the coast
      this.cam.x = x; this.cam.y = y; this.cam.s = s1;
      this.dirty = true;
      this.onView();
      return Promise.resolve();
    }
    const from: [number, number, number] = [this.cam.x, this.cam.y, this.W / this.cam.s];
    const to: [number, number, number] = [x, y, this.W / s1];
    const interp = ((interpolateZoom as any).rho ? (interpolateZoom as any).rho(1.3) : interpolateZoom)(from, to);
    const dur = ms ?? clamp(interp.duration * 0.75, 450, 3200);
    return new Promise((resolve) => {
      this.anim = { from, to, interp: interp as unknown as (t: number) => number[], dur, start: null, resolve };
      this.dirty = true;
    });
  }

  /** Bring a city, district, set of hexes (a realm, a state), box or point into the middle of the part of the
   *  map that the bars and panels leave free. The one framing function: see frame.ts for the options.
   *  Resolves when the camera lands (or something else takes the camera). */
  frame(target: FrameTarget, opts: FrameOptions = {}): Promise<void> {
    const ins = { ...measureInsets(this.canvas, opts.panel), ...opts.insets };
    const v = cameraFor(this.d, target, this.W, this.H, ins, opts.maxZoom, this.outS());
    return v ? this.flyTo(v.x, v.y, v.s, opts.ms) : Promise.resolve();
  }

  cancelAnim() {
    if (this.anim) { this.anim.resolve(); this.anim = null; }
  }

  // ------------------------------------------------------------------ style
  setStyle(p: Partial<PaintStyle>) {
    Object.assign(this.style, p);
    this.painter.invalidate();
    this.gen++;
    this.dirty = true;
  }

  invalidate() { this.dirty = true; }

  // ------------------------------------------------------------------ daylight (see daylight.ts)
  private light = new Daylight(this);
  /** 'auto' = the real time of day (always day during films, tours and automation), 'day', or a fixed moment:
   *  an hour of Indian time (0 to 24) or a time stamp in ms */
  get daylight() { return this.light.mode; }
  set daylight(v: 'auto' | 'day' | number) { this.light.mode = v; }
  /** the visitor's own choice, remembered */
  get lightChoice() { return this.light.choice; }
  set lightChoice(v: LightChoice) { this.light.choice = v; }
  /** called whenever the light of the map changes */
  set onLight(f: () => void) { this.light.onChange = f; }
  /** a colour of the painted land in the light of the moment (the small map) */
  inLight(i: number, c: [number, number, number]) { const k = this.painter.sky?.dark(this.d.x[i], this.d.y[i]) ?? 0; return k > 0.01 && !this.d.water[i] ? nightTint(this.d, this.cityCentres, i, c, k) : k > 0.01 ? c.map((v, q) => Math.round(v + ([8, 18, 42][q] - v) * 0.6 * k)) as [number, number, number] : c; }
  /** how dark the painted land is at a point of the map: 0 day .. 1 night (0 in the data-coloured views) */
  darkAt(x: number, y: number) { return this.light.darkAt(x, y); }

  /** One dissolve for every change of view. Call it just before the change: the picture on screen (land and sea,
   *  not the names) is kept at full strength until the new one is completely painted, then fades over `ms`, so old
   *  and new colours never stand side by side. It moves with the camera. If painting takes longer than HOLD the
   *  fade starts anyway. Timed on rAF timestamps. Reduced motion holds, then cuts. */
  private ghost: { c: HTMLCanvasElement; x: number; y: number; s: number; at: number | null; start: number | null; dur: number; frame: number; day: boolean; sky: Sky | null } | null = null;
  private spare: HTMLCanvasElement | null = null;
  crossfade(ms = 320) {
    // deterministic capture paints everything in one frame: nothing to hide
    if (!this.canvas.width || ms <= 0 || this.syncTiles) return;
    if (reducedMotion()) ms = 1;
    const old = this.ghost;
    if (old && old.start === null && old.frame === this.frameNo) { old.dur = ms; return; }
    const c = this.spare || document.createElement('canvas');
    this.spare = null;
    if (c.width !== this.canvas.width || c.height !== this.canvas.height) { c.width = this.canvas.width; c.height = this.canvas.height; }
    const g = c.getContext('2d', { alpha: false })!;
    this.paintLand(g);
    if (old) { this.paintGhost(g, old); this.spare = old.c; }
    this.ghost = { c, x: this.cam.x, y: this.cam.y, s: this.cam.s, at: null, start: null, dur: ms, frame: this.frameNo, day: !this.style.lens, sky: this.painter.sky };
    this.dirty = true;
  }

  private ghostT(g: NonNullable<MapView['ghost']>) { return g.start === null ? 0 : clamp((this.lastTs - g.start) / g.dur, 0, 1); }

  /** the look of a name at a place: `day` = dark ink on daylight land, else light on dark (data views, and the land
   *  once dusk has passed there); `a` = its strength. During a change of view or light a name changes colour at the
   *  half-way point of the fade, while it is faint */
  nameLookAt(x: number, y: number): { day: boolean; a: number } {
    const g = this.ghost, light = (s: Sky | null) => !s || s.dark(x, y) < 0.35;
    return this.lookAt(!this.style.lens && light(this.painter.sky), !!g && g.day && light(g.sky));
  }
  private lookAt(now: boolean, was: boolean): { day: boolean; a: number } {
    const g = this.ghost;
    if (!g || was === now) return { day: now, a: 1 };
    const t = this.ghostT(g);
    return { day: t < 0.5 ? was : now, a: Math.abs(1 - 2 * t) };
  }

  /** 0..1: how far the new view has come through (1 when nothing is changing) */
  viewFade(): number { return this.ghost ? this.ghostT(this.ghost) : 1; }

  private paintGhost(ctx: CanvasRenderingContext2D, g: NonNullable<MapView['ghost']>) {
    const t = this.ghostT(g), k = this.cam.s / g.s;
    const Wd = this.canvas.width, Hd = this.canvas.height;
    const cx = (g.x - this.cam.x) * this.cam.s * this.dpr + Wd / 2, cy = -(g.y - this.cam.y) * this.cam.s * this.dpr + Hd / 2;
    ctx.globalAlpha = 1 - t * t * (3 - 2 * t);
    if (Math.abs(k - 1) < 1e-6 && Math.abs(cx - Wd / 2) < 0.01 && Math.abs(cy - Hd / 2) < 0.01) ctx.drawImage(g.c, 0, 0);
    else ctx.drawImage(g.c, cx - (g.c.width * k) / 2, cy - (g.c.height * k) / 2, g.c.width * k, g.c.height * k);
    ctx.globalAlpha = 1;
  }

  private dropGhost() { if (this.ghost) { this.spare = this.ghost.c; this.ghost = null; } }

  /** resolves once a frame has every visible tile rendered at the current style (camera moves do not count,
   *  unlike idle()) */
  painted(): Promise<void> {
    if (!this.pendingVisible && !this.dirty) return Promise.resolve();
    return new Promise((r) => this.paintWaiters.push(r));
  }

  /** resolves when every visible tile is rendered at the current style */
  idle(): Promise<void> {
    if (!this.pendingVisible && !this.anim && !this.dirty && !this.ghost) return Promise.resolve();
    return new Promise((r) => this.idleWaiters.push(r));
  }

  /** tiles of a view a film is about to cut to, painted one a frame while the picture stands still */
  private ahead: string[] = [];
  /** a film cuts to this view next (km, px per km): have it ready, as far as the tile cache has room beside this one */
  warm(x: number, y: number, s: number) {
    const sl = BASE * 2 ** this.level(s * this.dpr), k = (s * this.dpr) / sl;
    const hw = this.canvas.width / 2 / k, hh = this.canvas.height / 2 / k, cx = x * sl, cy = -y * sl;
    const L = this.level(s * this.dpr), out: { key: string; d: number }[] = [];
    for (let j = Math.floor((cy - hh) / T); j <= Math.floor((cy + hh) / T); j++) for (let i = Math.floor((cx - hw) / T); i <= Math.floor((cx + hw) / T); i++) {
      out.push({ key: this.tileKey(L, i, j), d: ((i + 0.5) * T - cx) ** 2 + ((j + 0.5) * T - cy) ** 2 });
    }
    this.ahead = out.sort((a, b) => a.d - b.d).slice(0, Math.max(0, this.tileCap - this.onScreen)).map((t) => t.key);
  }

  // ------------------------------------------------------------------ frame
  private level(sDev: number) {
    return clamp(Math.ceil(Math.log2(sDev / BASE) - 0.15), 0, MAX_LEVEL);
  }

  private tick(ts: number) {
    if (this.holdUntil && performance.now() < this.holdUntil) { this.gapTs = 0; return; }
    if (this.gapTs && this.dirty) this.frameGap += (Math.min(1000, ts - this.gapTs) - this.frameGap) * 0.25;
    this.gapTs = ts;
    this.frameNo++;
    const dt = ts - (this.lastTs || ts);
    this.lastTs = ts;
    if (this.anim) {
      const a = this.anim;
      if (a.start === null) a.start = ts;
      const t = clamp((ts - a.start) / a.dur, 0, 1);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const v = a.interp(e);
      this.cam.x = v[0]; this.cam.y = v[1]; this.cam.s = clamp(this.W / v[2], this.minS, this.maxS);
      this.dirty = true;
      if (t >= 1) { this.anim = null; this.cam.x = a.to[0]; this.cam.y = a.to[1]; this.cam.s = clamp(this.W / a.to[2], this.minS, this.maxS); a.resolve(); }
      this.onView();
    } else if (!this.dragging && (Math.abs(this.vel.x) > 0.02 || Math.abs(this.vel.y) > 0.02)) {
      // inertia (px/ms)
      const k = Math.min(dt, 50);
      this.cam.x -= (this.vel.x * k) / this.cam.s;
      this.cam.y += (this.vel.y * k) / this.cam.s;
      const decay = Math.pow(0.95, k / 16.7);
      this.vel.x *= decay; this.vel.y *= decay;
      if (Math.abs(this.vel.x) <= 0.02 && Math.abs(this.vel.y) <= 0.02) this.settled();
      this.clampCam();
      this.dirty = true;
      this.onView();
    }
    if (this.settleAt && performance.now() > this.settleAt && !this.anim && !this.pointers.size) this.settled();
    if (!this.dirty && !this.queue.length) {
      for (let key = this.ahead.shift(); key; key = this.ahead.shift()) {
        const t = this.tiles.get(key);
        if (t && t.gen === this.gen) { t.used = this.frameNo; continue; }
        this.renderTile(key);
        return;
      }
      this.fillBase();
      return;
    }
    this.draw();
  }

  /** The whole map at a coarse level, never thrown away: wherever the camera jumps, a soft picture of the land is
   *  there at once instead of a black patch. Painted, and repainted after a change of view, one tile per idle frame. */
  private pinned = new Set<string>();
  private genSeen = -1;
  private genAt = 0;
  private baseL = 2;
  private base() {
    if (this.pinned.size) return this.pinned;
    // about 12 tiles; 4 on devices with little memory
    const b = this.d.meta.bounds, L = this.baseL = this.budget <= 36 ? 1 : 2, sl = BASE * 2 ** L;
    for (let j = Math.floor((-b.maxy * sl) / T); j <= Math.floor((-b.miny * sl) / T); j++) for (let i = Math.floor((b.minx * sl) / T); i <= Math.floor((b.maxx * sl) / T); i++) this.pinned.add(this.tileKey(L, i, j));
    return this.pinned;
  }
  private fillBase() {
    if (this.genSeen !== this.gen) { this.genSeen = this.gen; this.genAt = performance.now(); }
    if (performance.now() - this.genAt < 350) return;
    this.base();
    for (const key of this.pinned) { const t = this.tiles.get(key); if (!t || t.gen !== this.gen) { this.renderTile(key); return; } }
  }

  private tileKey(L: number, i: number, j: number) { return `${L}/${i}/${j}`; }

  private renderTile(key: string) {
    const [L, i, j] = key.split('/').map(Number);
    const sl = BASE * 2 ** L;
    let t = this.tiles.get(key);
    if (!t) {
      // reuse an evicted canvas if over budget
      let c: HTMLCanvasElement | null = null;
      if (this.tiles.size - this.pinned.size >= this.tileCap) {
        let oldest: Tile | null = null;
        for (const tt of this.tiles.values()) if (!this.pinned.has(tt.key) && (!oldest || (tt.gen !== this.gen ? tt.used - 1e6 : tt.used) < (oldest.gen !== this.gen ? oldest.used - 1e6 : oldest.used))) oldest = tt;
        if (oldest) { this.tiles.delete(oldest.key); c = oldest.c; }
      }
      if (!c) { c = document.createElement('canvas'); c.width = c.height = T; }
      t = { c, gen: -1, used: this.frameNo, key };
      this.tiles.set(key, t);
    }
    const g = t.c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    this.painter.paint(g, sl, i * T, j * T, T, this.style);
    t.gen = this.gen;
    t.used = this.frameNo;
  }

  /** the budget shrank (rotation, smaller window): free the least recently used tiles beyond it, never one
   *  drawn in the last frame. A canvas sized 0×0 gives its pixel memory back at once. */
  private trimTiles() {
    const old = [...this.tiles.values()].filter((t) => t.used < this.frameNo - 1 && !this.pinned.has(t.key))
      .sort((a, b) => (a.gen !== this.gen ? a.used - 1e6 : a.used) - (b.gen !== this.gen ? b.used - 1e6 : b.used));
    for (const t of old) {
      if (this.tiles.size - this.pinned.size <= this.tileCap) break;
      this.tiles.delete(t.key);
      t.c.width = t.c.height = 0;
    }
  }

  draw() {
    const ctx = this.ctx;
    const dpr = this.dpr;
    const Wd = this.canvas.width, Hd = this.canvas.height;
    const sDev = this.cam.s * dpr;
    const L = this.level(sDev);
    const sl = BASE * 2 ** L;
    const k = sDev / sl; // level px -> device px
    // level-space px of screen origin
    const lx0 = this.cam.x * sl - (Wd / 2) / k;
    const ly0 = -this.cam.y * sl - (Hd / 2) / k;
    const i0 = Math.floor(lx0 / T), i1 = Math.floor((lx0 + Wd / k) / T);
    const j0 = Math.floor(ly0 / T), j1 = Math.floor((ly0 + Hd / k) / T);
    // the cache must hold at least every visible tile plus a margin, or tiles drawn this frame get evicted
    // before they are shown and the map never settles (map.idle() would never resolve)
    this.onScreen = (i1 - i0 + 1) * (j1 - j0 + 1);
    this.tileCap = Math.max(this.budget, this.onScreen + 12);
    if (this.tiles.size - this.pinned.size > this.tileCap + 8) this.trimTiles();
    // 1. render missing / stale tiles first (nearest the centre first, within the frame budget), so
    //    each tile is drawn exactly once per frame (translucent sea must not be blended twice)
    const cxT = (i0 + i1) / 2, cyT = (j0 + j1) / 2;
    const need: { key: string; d: number }[] = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const key = this.tileKey(L, i, j);
      const t = this.tiles.get(key);
      if (!t || t.gen !== this.gen) need.push({ key, d: (i - cxT) ** 2 + (j - cyT) ** 2 });
    }
    need.sort((a, b) => a.d - b.d);
    let done = 0;
    if (need.length) {
      const t0 = performance.now();
      const limit = this.syncTiles ? Infinity : this.maxTilesPerFrame;
      for (const n of need) {
        this.renderTile(n.key);
        done++;
        if (done >= limit || (!this.syncTiles && performance.now() - t0 > 14)) break;
      }
    }
    this.queue = need.slice(done).map((n) => n.key);
    this.pendingVisible = need.length - done;
    // 2. fog and tiles
    this.paintLand(ctx);
    this.dirty = this.pendingVisible > 0;
    const gh = this.ghost;
    if (gh) {
      const now = this.lastTs;
      if (gh.at === null) gh.at = now;
      if (gh.start === null && (!this.pendingVisible || now - gh.at > HOLD)) gh.start = now;
      const k = this.cam.s / gh.s;
      if (this.ghostT(gh) >= 1 || k > 4 || k < 0.25) this.dropGhost();
      else { this.paintGhost(ctx, gh); this.dirty = true; }
    }
    // overlays in CSS px
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawOverlays();
    if (!this.pendingVisible && this.paintWaiters.length) {
      const w = this.paintWaiters; this.paintWaiters = [];
      w.forEach((f) => f());
    }
    if (!this.pendingVisible && !this.anim && !this.ghost) {
      const w = this.idleWaiters; this.idleWaiters = [];
      w.forEach((f) => f());
    }
    bus.emit('frame');
  }

  /** fog, then every visible tile: the current one, else a coarser one in the current colours, else whatever is left */
  private paintLand(ctx: CanvasRenderingContext2D) {
    const Wd = this.canvas.width, Hd = this.canvas.height;
    const sDev = this.cam.s * this.dpr;
    const L = this.level(sDev);
    const sl = BASE * 2 ** L;
    const k = sDev / sl;
    const lx0 = this.cam.x * sl - (Wd / 2) / k;
    const ly0 = -this.cam.y * sl - (Hd / 2) / k;
    const i0 = Math.floor(lx0 / T), i1 = Math.floor((lx0 + Wd / k) / T);
    const j0 = Math.floor(ly0 / T), j1 = Math.floor((ly0 + Hd / k) / T);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    this.drawFog(ctx, Wd, Hd);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = k > 1.5 ? 'low' : 'medium';
    // a film never shows two looks side by side: where the new one is not painted yet, its coarse tile is painted now,
    // unless the picture before still covers everything (crossfade)
    const gh = this.ghost, covered = !!gh && this.ghostT(gh) === 0 && gh.x === this.cam.x && gh.y === this.cam.y && gh.s === this.cam.s;
    const oneLook = !!this.film && !covered;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      let t = this.tiles.get(this.tileKey(L, i, j));
      const dx = (i * T - lx0) * k, dy = (j * T - ly0) * k, sz = T * k;
      if (t && t.gen === this.gen) { t.used = this.frameNo; blit(ctx, t.c, 0, 0, T, dx, dy, sz); continue; }
      if (oneLook) { // (the kids below are sharper, but they may be of the look before)
        const pins = this.base(), up = Math.max(0, L - this.baseL), f = 2 ** up, key = this.tileKey(L - up, Math.floor(i / f), Math.floor(j / f));
        if ((!up || pins.has(key)) && this.tiles.get(key)?.gen !== this.gen) this.renderTile(key);
        if (!up) t = this.tiles.get(key);
        if (t && t.gen === this.gen) { t.used = this.frameNo; blit(ctx, t.c, 0, 0, T, dx, dy, sz); continue; }
      }
      const coarser = (current: boolean) => {
        for (let up = 1; L - up >= 0; up++) {
          const f = 2 ** up;
          const pt = this.tiles.get(this.tileKey(L - up, Math.floor(i / f), Math.floor(j / f)));
          if (!pt || (current && pt.gen !== this.gen)) continue;
          const sub = T / f;
          blit(ctx, pt.c, (i - Math.floor(i / f) * f) * sub, (j - Math.floor(j / f) * f) * sub, sub, dx, dy, sz);
          return true;
        }
        return false;
      };
      if (t) { if (!coarser(true)) blit(ctx, t.c, 0, 0, T, dx, dy, sz); continue; }
      // zooming out: the finer tiles that were just on screen are sharper than anything coarser, if all four are there
      const kids = [0, 1, 2, 3].map((n) => this.tiles.get(this.tileKey(L + 1, i * 2 + (n >> 1), j * 2 + (n & 1))));
      if (kids.every((c) => c && c.gen === this.gen)) { kids.forEach((c, n) => blit(ctx, c!.c, 0, 0, T, dx + (n >> 1) * sz / 2, dy + (n & 1) * sz / 2, sz / 2)); continue; }
      if (coarser(true) || (!oneLook && coarser(false))) continue;
      kids.forEach((c, n) => { if (c && (!oneLook || c.gen === this.gen)) blit(ctx, c.c, 0, 0, T, dx + (n >> 1) * sz / 2, dy + (n & 1) * sz / 2, sz / 2); });
    }
  }

  private fogPat: CanvasPattern | null = null;
  /** Everything beyond the hex grid is unexplored: dark Civ-style fog with slow, soft cloud banks.
   *  The texture is anchored to the world (it pans and zooms with the map) and drawn at two scales
   *  so the tiling never shows; the sea exists only where water hexes exist and dissolves into it. */
  private drawFog(ctx: CanvasRenderingContext2D, Wd: number, Hd: number) {
    if (!this.fogPat) this.fogPat = ctx.createPattern(fogTexture(), 'repeat');
    const p = this.fogPat!;
    const ox = Wd / 2 - this.cam.x * this.cam.s * this.dpr, oy = Hd / 2 + this.cam.y * this.cam.s * this.dpr;
    ctx.fillStyle = rgb(FOG_BG);
    ctx.fillRect(0, 0, Wd, Hd);
    const k = this.dpr * this.cam.s;
    // broad cloud banks (one texel = 14 km) and a finer, fainter layer (5 km) offset against them
    p.setTransform(new DOMMatrix().translate(ox, oy).scale(k * 14));
    ctx.fillStyle = p;
    ctx.fillRect(0, 0, Wd, Hd);
    p.setTransform(new DOMMatrix().translate(ox + 0.37 * Wd, oy + 0.21 * Hd).scale(k * 5).rotate(31));
    ctx.globalAlpha = 0.45;
    ctx.fillRect(0, 0, Wd, Hd);
    ctx.globalAlpha = 1;
    // vignette toward the screen edges
    const gr = ctx.createRadialGradient(Wd / 2, Hd / 2, Math.min(Wd, Hd) * 0.35, Wd / 2, Hd / 2, Math.max(Wd, Hd) * 0.75);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(4,6,10,0.4)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, Wd, Hd);
  }

  // ------------------------------------------------------------------ overlays
  get R() { return S * this.cam.s; } // css px corner radius

  private visibleHexes(margin = 1): number[] {
    const d = this.d;
    const [x0, y1] = this.toWorld(-40 * margin, -40 * margin);
    const [x1, y0] = this.toWorld(this.W + 40 * margin, this.H + 40 * margin);
    const RS = 17.3205;
    const out: number[] = [];
    for (let r = Math.ceil(y1 / RS) + 1; r >= Math.floor(y0 / RS) - 1; r--) {
      const qa = Math.floor(x0 / 20 - r / 2) - 1, qb = Math.ceil(x1 / 20 - r / 2) + 1;
      for (let q = qa; q <= qb; q++) { const i = d.index(q, r); if (i >= 0) out.push(i); }
    }
    return out;
  }

  private hexPathScreen(ctx: CanvasRenderingContext2D, i: number, Rr = this.R) {
    const [cx, cy] = this.toScreen(this.d.x[i], this.d.y[i]);
    ctx.moveTo(cx + CORNERS[0][0] * Rr, cy + CORNERS[0][1] * Rr);
    for (let k = 1; k < 6; k++) ctx.lineTo(cx + CORNERS[k][0] * Rr, cy + CORNERS[k][1] * Rr);
    ctx.closePath();
  }

  private drawOverlays() {
    const ctx = this.ctx;
    this.hits = [];
    const R = this.R;
    const d = this.d;
    if (state.selectedCity >= 0 && state.spotlight > 0.01) this.drawSpotlight(state.selectedCity, state.spotlight);
    // highlighted district / hex set
    if (state.highlightDistrict >= 0) this.drawDistrictOutline(state.highlightDistrict, '#ffd66b');
    if (state.highlightHexes && state.highlightHexes.length) {
      ctx.beginPath();
      for (const i of state.highlightHexes) this.hexPathScreen(ctx, i);
      ctx.fillStyle = 'rgba(255,214,107,0.28)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,214,107,0.9)';
      ctx.lineWidth = Math.max(1, R * 0.08);
      ctx.stroke();
    }
    // yields, then city centres + districts on top
    if (state.showYields && R >= 56) this.drawYields();
    this.quarters = [];
    if (!this.ancient && !this.film) this.drawCityTiles();
    // selected / hover
    if (state.selectedHex >= 0) {
      ctx.beginPath(); this.hexPathScreen(ctx, state.selectedHex, R * 0.96);
      ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = Math.max(2, R * 0.1); ctx.stroke();
    }
    if (state.hover >= 0 && R >= 3) {
      ctx.beginPath(); this.hexPathScreen(ctx, state.hover, R * 0.97);
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(1.5, R * 0.07);
      ctx.shadowColor = 'rgba(255,255,255,0.8)'; ctx.shadowBlur = 6;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    // placement order: city banners, then wonder medallions, then map labels around both; drawing
    // order: labels, feature icons, wonders, banners on top
    this.nations = [];
    this.dots = [];
    const banners = this.ancient ? [] : this.layoutCities();
    const rects = banners.map((b) => b.rect);
    // wonders appear from regional zoom (at national zoom they would bury the country & city names)
    // (deep time: no feature icons, and only the wonder the scene is about: the others' names are of today, e.g. a
    // 16th-century fort next to a 48,000-year-old cave)
    const wonders = state.showWonders && this.cam.s >= 0.4 ? this.layoutWonders(rects) : [];
    const wrects = wonders.map((w) => w.rect);
    const lrects = this.showLabels ? this.labels.draw(ctx, [...rects, ...wrects, ...this.nations.map((n) => n.rect)], this.nations) : [];
    if (this.quarters.length) this.drawQuarters([...rects, ...wrects, ...lrects]);
    if (!this.ancient && !this.film) this.drawFeatures();
    if (wonders.length) this.drawWonders(wonders, [...rects, ...wrects, ...lrects]);
    this.drawBanners(banners);
    this.drawTouch();
  }

  private spotCache = new Map<number, { hexes: number[]; edges: Float32Array }>();
  /** a city's territory (hexes it owns, plus its centre) and the outer edges of that territory */
  private spotFor(id: number) {
    let v = this.spotCache.get(id);
    if (v) return v;
    const d = this.d;
    const inT = (i: number) => d.owner[i] === id || d.city[i] === id;
    const hexes: number[] = [];
    for (let i = 0; i < d.n; i++) if (inT(i)) hexes.push(i);
    const out: number[] = [];
    for (const i of hexes) {
      for (let k = 0; k < 6; k++) {
        const j = d.neighbors[i * 6 + k];
        if (j >= 0 && inT(j)) continue;
        const a = CORNERS[k], b = CORNERS[(k + 1) % 6];
        out.push(d.x[i] + a[0] * S, d.y[i] - a[1] * S, d.x[i] + b[0] * S, d.y[i] - b[1] * S);
      }
    }
    v = { hexes, edges: Float32Array.from(out) };
    this.spotCache.set(id, v);
    return v;
  }

  /** spotlight: everything outside the selected city's territory sinks into shadow; its border glows gold */
  private drawSpotlight(id: number, a: number) {
    const { hexes, edges } = this.spotFor(id);
    if (!hexes.length) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-1e5, -1e5, 2e5, 2e5);
    for (const i of hexes) this.hexPathScreen(ctx, i, this.R + 0.6);
    ctx.fillStyle = `rgba(3, 10, 16, ${(0.68 * a).toFixed(3)})`;
    ctx.fill('evenodd');
    ctx.beginPath();
    for (let t = 0; t < edges.length; t += 4) {
      const [ax, ay] = this.toScreen(edges[t], edges[t + 1]);
      const [bx, by] = this.toScreen(edges[t + 2], edges[t + 3]);
      ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowColor = `rgba(255, 210, 110, ${a.toFixed(3)})`; ctx.shadowBlur = 16;
    ctx.strokeStyle = `rgba(255, 220, 130, ${(0.95 * a).toFixed(3)})`;
    ctx.lineWidth = Math.max(2, Math.min(5, this.R * 0.16));
    ctx.stroke();
    ctx.restore();
  }

  private districtEdges(di: number): Float32Array {
    let e = this.districtEdgeCache.get(di);
    if (e) return e;
    const d = this.d;
    const hexes = d.districtHexes.get(di) || [];
    const out: number[] = [];
    for (const i of hexes) {
      for (let k = 0; k < 6; k++) {
        const j = d.neighbors[i * 6 + k];
        if (j >= 0 && d.district[j] === di) continue;
        const a = CORNERS[k], b = CORNERS[(k + 1) % 6];
        // world coords (screen y down -> world y up)
        out.push(d.x[i] + a[0] * S, d.y[i] - a[1] * S, d.x[i] + b[0] * S, d.y[i] - b[1] * S);
      }
    }
    e = Float32Array.from(out);
    this.districtEdgeCache.set(di, e);
    return e;
  }

  private drawDistrictOutline(di: number, color: string) {
    const ctx = this.ctx;
    const hexes = this.d.districtHexes.get(di) || [];
    if (!hexes.length) return;
    ctx.beginPath();
    for (const i of hexes) this.hexPathScreen(ctx, i, this.R + 0.5);
    ctx.fillStyle = 'rgba(255,214,107,0.22)';
    ctx.fill();
    const e = this.districtEdges(di);
    ctx.beginPath();
    for (let t = 0; t < e.length; t += 4) {
      const [ax, ay] = this.toScreen(e[t], e[t + 1]);
      const [bx, by] = this.toScreen(e[t + 2], e[t + 3]);
      ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    }
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(20,10,0,0.7)'; ctx.lineWidth = 5; ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.stroke();
  }

  /** district medallions (the buildings themselves are painted into the tiles) */
  private drawCityTiles() {
    const ctx = this.ctx;
    const d = this.d;
    const R = this.R;
    if (R < 20) return;
    const sz = clamp(R * 0.3, 15, 26);
    for (const i of this.visibleHexes()) {
      const dd = this.districtAt.get(i);
      if (!dd) continue;
      const [px, py0] = this.toScreen(d.x[i], d.y[i]);
      const st = districtStyle(dd.type);
      const spr = this.sign(signName(st.icon), st.color, sz);
      const py = py0 - R * 0.62;
      this.stamp(spr, px, py);
      if (R >= 64) this.quarters.push({ t: dd.type, x: px, y: py0 + R * 0.62 });
    }
  }

  private quarters: { t: string; x: number; y: number }[] = [];
  /** the words under the quarters of a city, where no name of a place stands in the way */
  private drawQuarters(taken: [number, number, number, number][]) {
    const ctx = this.ctx;
    ctx.font = `600 11px ${UI_FONT}`;
    ctx.textAlign = 'center';
    for (const { t, x, y } of this.quarters) {
      const w = ctx.measureText(t).width / 2 + 4;
      if (taken.some((r) => r[0] < x + w + 3 && r[2] > x - w - 3 && r[1] < y + 17 && r[3] > y - 2)) continue;
      ctx.fillStyle = 'rgba(10,20,30,0.75)';
      ctx.fillRect(x - w, y, w * 2, 15);
      ctx.fillStyle = '#fff4d6';
      ctx.fillText(t, x, y + 11);
    }
  }

  /** hex -> district placed on it (derive.ts) */
  districtAt = new Map<number, { type: string; city: number }>();
  cityCentres = new Map<number, City>();

  private drawYields() {
    const ctx = this.ctx;
    const d = this.d;
    const R = this.R;
    const ys = d.meta.yields || [];
    const cols = ys.map((y) => d.cols[y.key] as (number | null)[] | undefined);
    const pr = clamp(R * 0.09, 6.5, 10);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(pr * 1.15)}px ${UI_FONT}`;
    for (const i of this.visibleHexes()) {
      if (d.water[i] === 2 || !d.scope[i]) continue;
      if (this.districtAt.has(i) || this.cityCentres.has(i)) continue;
      const vals: [number, number][] = [];
      for (let k = 0; k < ys.length; k++) { const v = cols[k]?.[i]; if (v && v > 0) vals.push([k, v]); }
      if (!vals.length) continue;
      const [cx, cy] = this.toScreen(d.x[i], d.y[i]);
      const per = vals.length > 3 ? Math.ceil(vals.length / 2) : vals.length;
      vals.forEach(([k, v], n) => {
        const row = Math.floor(n / per), col = n % per;
        const cnt = Math.min(per, vals.length - row * per);
        const px = cx + (col - (cnt - 1) / 2) * pr * 2.15;
        const py = cy + R * 0.72 - pr + row * pr * 2.1 - (vals.length > per ? pr * 2.1 : 0);
        const c = parseColor(ys[k].color);
        ctx.beginPath(); ctx.arc(px, py, pr, 0, 6.283);
        ctx.fillStyle = rgb(scaleC(c, 0.55)); ctx.fill();
        ctx.beginPath(); ctx.arc(px, py, pr - 1.5, 0, 6.283);
        ctx.fillStyle = rgb(c); ctx.fill();
        ctx.fillStyle = (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) > 150 ? '#1b1b1b' : '#fff';
        ctx.fillText(String(v), px, py + 0.5);
      });
    }
    ctx.textBaseline = 'alphabetic';
  }

  private sprite(key: string, make: () => HTMLCanvasElement) {
    let s = this.spriteCache.get(key);
    if (!s) { s = make(); this.spriteCache.set(key, s); }
    return s;
  }

  /** a drawn sign at the size it is shown at, to the device pixel: never enlarged or shrunk, so its lines stay sharp */
  private sign(name: IconName, colour: string | null, sz: number) {
    const px = Math.round(sz * this.dpr);
    return this.sprite(`sign:${name}:${colour}:${px}`, () => (colour ? medallion(name, colour, px, this.dpr) : wonderSprite(name, px, this.dpr)));
  }

  /** put a sign down with its middle at a place, on whole device pixels */
  private stamp(spr: HTMLCanvasElement, x: number, y: number) {
    const k = this.dpr, w = spr.width / k;
    this.ctx.drawImage(spr, Math.round((x - w / 2) * k) / k, Math.round((y - w / 2) * k) / k, w, w);
  }

  clearSprites() { this.spriteCache.clear(); this.dirty = true; }

  private drawFeatures() {
    const ctx = this.ctx;
    const d = this.d;
    const [x0, y1] = this.toWorld(-20, -20);
    const [x1, y0] = this.toWorld(this.W + 20, this.H + 20);
    const cell = this.cam.s > 3 ? 26 : 34;
    for (const key of state.featureLayers) {
      const L: FeatureLayer | undefined = d.features[key];
      if (!L || !L.items) continue;
      const color = L.color || layerColor(key);
      const spr = this.sign(signName(L.icon), color, 22);
      const cells = new Map<string, { i: number; n: number; x: number; y: number }>();
      L.items.forEach((it, idx) => {
        if (it.x < x0 || it.x > x1 || it.y < y0 || it.y > y1) return;
        const [sx, sy] = this.toScreen(it.x, it.y);
        const ck = `${Math.floor(sx / cell)},${Math.floor(sy / cell)}`;
        const c = cells.get(ck);
        if (c) c.n++; else cells.set(ck, { i: idx, n: 1, x: sx, y: sy });
      });
      const sz = 22;
      for (const c of cells.values()) {
        this.stamp(spr, c.x, c.y);
        if (c.n > 1) {
          const t = c.n > 999 ? Math.round(c.n / 1000) + 'k' : String(c.n);
          ctx.font = `700 9px ${UI_FONT}`;
          const tw = ctx.measureText(t).width + 6;
          ctx.fillStyle = '#c9a64a';
          roundRect(ctx, c.x + 4, c.y - 13, tw, 12, 6); ctx.fill();
          ctx.fillStyle = '#10202c'; ctx.textAlign = 'center';
          ctx.fillText(t, c.x + 4 + tw / 2, c.y - 4);
        }
        this.hits.push({ x0: c.x - sz / 2, y0: c.y - sz / 2, x1: c.x + sz / 2, y1: c.y + sz / 2, kind: c.n > 1 ? 'cluster' : 'feature', id: key, extra: c.i });
      }
    }
  }

  /** wonder medallions on screen, decluttered: no two overlap, and below zoom 1.5 none sits under a
   *  city banner (they reappear as you zoom in) */
  private wondersByFame: Wonder[] | null = null;
  private layoutWonders(banners: [number, number, number, number][]) {
    const R = this.R;
    const out: { w: Wonder; sx: number; sy: number; sz: number; yOff: number; rect: [number, number, number, number] }[] = [];
    const sz = clamp(18 + R * 0.6, 22, 46);
    const yOff = R >= 20 ? -R * 0.15 : 0;
    const ov = (a: [number, number, number, number], b: [number, number, number, number]) => !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);
    // the most famous first (Taj Mahal before Agra Fort); a wonder whose spot is taken (two wonders in
    // one hex, or a city banner) steps to a free neighbouring position, as Civ wonders take their own tile
    if (!this.wondersByFame) this.wondersByFame = this.d.wonders.slice().sort((a, b) => wonderFame(b) - wonderFame(a));
    const ring = [[0, 0], [1, 0], [-1, 0], [0.5, 0.87], [-0.5, 0.87], [0.5, -0.87], [-0.5, -0.87]];
    const step = Math.max(sz * 1.08, Math.min(R * 1.6, sz * 2.2));
    const few = this.ancient || !!this.film;
    const f = few ? this.ancientFocus : null;
    for (const w of this.wondersByFame) {
      if (typeof w.x !== 'number' || typeof w.y !== 'number') continue;
      if (few && !(f && Math.hypot(w.x - f[0], w.y - f[1]) < 25)) continue;
      const [cx, cy] = this.toScreen(w.x, w.y);
      if (cx < -40 || cy < -40 || cx > this.W + 40 || cy > this.H + 40) continue;
      for (const [ox, oy] of this.cam.s >= 1 ? ring : ring.slice(0, 1)) {
        const sx = cx + ox * step, sy = cy + oy * step;
        const rect: [number, number, number, number] = [sx - sz / 2, sy - sz / 2 + yOff, sx + sz / 2, sy + sz / 2 + yOff];
        if (out.some((o) => ov(o.rect, rect))) continue;
        if (banners.some((b) => ov(b, rect))) continue;
        out.push({ w, sx, sy, sz, yOff, rect });
        break;
      }
    }
    return out;
  }

  private drawWonders(list: ReturnType<MapView['layoutWonders']>, placed: [number, number, number, number][]) {
    const ctx = this.ctx;
    const labels: [number, number, number, number][] = [...placed];
    for (const { w, sx, sy, sz, yOff } of list) {
      const spr = this.sign(wonderSign(w), null, sz);
      this.stamp(spr, sx, sy + yOff);
      this.hits.push({ x0: sx - sz / 2, y0: sy - sz / 2 + yOff, x1: sx + sz / 2, y1: sy + sz / 2 + yOff, kind: 'wonder', id: w });
      if (this.cam.s >= 0.9) {
        ctx.font = `italic 600 13px 'Cormorant Garamond', Georgia, serif`;
        const tw = ctx.measureText(w.name).width;
        const ly = sy + sz / 2 + yOff + 12;
        const rect: [number, number, number, number] = [sx - tw / 2 - 2, ly - 11, sx + tw / 2 + 2, ly + 3];
        // other wonders' medallions are in `placed`; skip only this wonder's own icon
        if (labels.some((p) => (p[0] !== sx - sz / 2 || p[1] !== sy - sz / 2 + yOff) && !(rect[2] < p[0] || rect[0] > p[2] || rect[3] < p[1] || rect[1] > p[3]))) continue;
        labels.push(rect);
        ctx.textAlign = 'center';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(15,20,25,0.85)';
        ctx.strokeText(w.name, sx, ly);
        ctx.fillStyle = '#ffe7a8';
        ctx.fillText(w.name, sx, ly);
      }
    }
  }

  /** banner level of detail: 0 name only, 1 + population, 2 + yields row & epithet ribbon */
  private bannerTier() {
    const s = this.cam.s;
    return s < 0.6 ? 0 : s < 2.2 || this.film ? 1 : 2; // (a film needs the name, not the city's figures)
  }

  private overview: Overview;
  /** cities whose dot, plate or buildings are on screen now: what a tap can open */
  dots: Dot[] = [];
  /** country names placed in the far view */
  nations: Nation[] = [];

  private freeAt = 0;
  private free: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private keep: Rect[] = [];
  /** px covered by the bars and panels now (measured a few times a second at most) */
  private insets(): Insets {
    const now = performance.now();
    if (!this.freeAt || now - this.freeAt > 250) {
      this.freeAt = now;
      this.free = measureInsets(this.canvas);
      const m = this.canvas.getBoundingClientRect();
      this.keep = ['#bottom-left > .legend.compact', '.osm-credit'].flatMap((q) => {
        const e = document.querySelector(q);
        if (!e || !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') return [];
        const r = e.getBoundingClientRect();
        return [[r.left - m.left - 3, r.top - m.top - 3, r.right - m.left + 3, r.bottom - m.top + 3] as Rect];
      });
    }
    return this.free;
  }

  /** where the picture is small points of light (the lights view, the land at night) names step back and leave it the
   *  stage: 2 in the lights view, 1 at night, where the capitals of the countries keep their plates */
  private quietAt(c: City) { return state.lens === 'lights' ? 2 : this.style.lens || c.capital === 'national' || !((this.painter.sky?.dark(c.x, c.y) ?? 0) > 0.5) ? 0 : 1; }

  private nameSprite(c: City, strong: boolean) {
    return this.sprite(`town:${c.id}:${strong ? 1 : 0}`, () => townName(c, this.dpr, strong));
  }

  private plateSprite(c: City, tier: number, sel: boolean) {
    const d = this.d;
    return this.sprite(`city:${c.id}:${tier}:${sel ? 1 : 0}`, () => (tier < 0
      ? namePlate(c, d.meta.countries[c.country]?.color || '#888', this.dpr, sel)
      : citySprite(c, d.meta.countries[c.country]?.color || '#888', tier, this.dpr, sel, d.meta.yields || [])));
  }

  private layoutCities() {
    const ctx = this.ctx;
    const d = this.d;
    const R = this.R;
    const out: { c: City; sx: number; sy: number; spr: HTMLCanvasElement; rect: Rect; bx: number; by: number; w: number; h: number; plain?: boolean }[] = [];
    const sel0 = state.selectedCity;
    const history = state.lens === 'history';
    if (this.cam.s < FAR && !history && !this.film) {
      // the whole land: every country named, plates that leave the other dots free (overview.ts)
      const small = this.cam.s < 0.17;
      const tier = small ? -1 : 0;
      const ins = this.insets();
      const o = this.overview.layout({
        toScreen: (x, y) => this.toScreen(x, y), toWorld: (x, y) => this.toWorld(x, y),
        free: [4, ins.top + 4, this.W - 4 - ins.right, this.H - ins.bottom - 4], avoid: this.keep,
        plate: (c) => { const s = this.quietAt(c) && c.id !== sel0 ? this.nameSprite(c, true) : this.plateSprite(c, tier, c.id === sel0); return { w: s.width / this.dpr, h: s.height / this.dpr }; },
        nameWidth: (t, size, sp) => this.labels.nameWidth(ctx, t, size, sp),
        selected: sel0, nations: this.showLabels, compact: small, maxPlates: small ? 18 : 26,
        mood: state.lens === 'lights' ? 'lights' : this.style.lens ? '' : String(this.painter.sky?.at ?? ''),
      });
      this.nations = o.nations;
      this.dots = o.dots;
      const named = new Set(o.plates.map((p) => p.c.id));
      ctx.strokeStyle = 'rgba(30,20,10,0.55)'; ctx.lineWidth = 1;
      const night = !!this.painter.sky && !this.style.lens;
      for (const t of o.dots) if (!named.has(t.c.id)) {
        const q = night && this.quietAt(t.c) > 0;
        ctx.fillStyle = q ? 'rgba(255,243,208,0.5)' : 'rgba(255,243,208,0.9)';
        ctx.beginPath(); ctx.arc(t.sx, t.sy, (1.8 + Math.min(1.2, t.c.size / 24)) * (q ? 0.62 : 1), 0, 6.283); ctx.fill(); if (!q) ctx.stroke();
      }
      for (const p of o.plates) { const plain = this.quietAt(p.c) > 0 && p.c.id !== sel0; out.push({ ...p, spr: plain ? this.nameSprite(p.c, true) : this.plateSprite(p.c, tier, p.c.id === sel0), plain }); }
      return out;
    }
    // history mode: today's city banners would bury the realm names, so they wait for regional zoom
    const none = history && this.cam.s < 0.9;
    const vis: { c: City; sx: number; sy: number; wt: number }[] = [];
    for (const c of d.cities) {
      if (this.film && c.id !== this.film.city) continue;
      let wt = none || this.film ? 3 : this.overview.weight(c, this.cam.s);
      const q = this.quietAt(c);
      if (q === 2 ? wt < 2 : q === 1 && wt === 0) wt++;
      if (c.id === sel0 || (this.film && !none)) wt = 0;
      if (wt > 2) continue;
      const [sx, sy] = this.toScreen(c.x, c.y);
      if (sx < -150 || sy < -40 || sx > this.W + 150 || sy > this.H + 60) continue;
      vis.push({ c, sx, sy, wt });
    }
    vis.sort((a, b) => (b.c.id === sel0 ? 1 : 0) - (a.c.id === sel0 ? 1 : 0) || a.wt - b.wt || (b.c.capital === 'national' ? 1 : 0) - (a.c.capital === 'national' ? 1 : 0) || b.c.size - a.c.size || (b.c.pop || 0) - (a.c.pop || 0));
    this.dots = vis;
    const tier = this.bannerTier();
    const dotR = (c: City) => 1.7 + Math.min(1.3, c.size / 20);
    for (const { c, sx, sy, wt } of vis) {
      if (wt) {
        // a town: its dot (closer in its buildings show) and, if there is room, its plain name beside it
        if (R < 26) { ctx.fillStyle = `rgba(255,243,208,${(this.quietAt(c) ? 0.5 : 0.9) * (sel0 >= 0 ? 1 - 0.55 * state.spotlight : 1)})`; ctx.beginPath(); ctx.arc(sx, sy, dotR(c), 0, 6.283); ctx.fill(); if (!this.quietAt(c)) { ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(30,20,10,0.6)'; ctx.stroke(); } }
        if (wt > 1) continue;
      }
      const sel = state.selectedCity === c.id;
      const spr = wt ? this.nameSprite(c, false) : this.plateSprite(c, tier, sel);
      const w = spr.width / this.dpr, h = spr.height / this.dpr;
      // above the city first; when a bigger city's banner is there, try below it, then nudged sideways
      // (from regional zoom: a size-14 city like Amritsar must not vanish next to Lahore)
      const above = R >= 9 ? sy - R * 0.55 - h : sy - h - 5;
      const below = R >= 9 ? sy + Math.max(R * 0.45, 9) : sy + 7;
      const gap = R < 26 ? 4 : R * 0.5;
      const cands: [number, number][] = wt ? [[sx + gap, sy - h / 2], [sx - w - gap, sy - h / 2], [sx - w / 2, sy + gap], [sx - w / 2, sy - h - gap]] : [[sx - w / 2, above], [sx - w / 2, below], [sx - w * 0.15, above], [sx - w * 0.85, above], [sx - w * 0.15, below], [sx - w * 0.85, below]];
      if (R < 20 && !wt) cands.push([sx + 8, sy - h / 2], [sx - w - 8, sy - h / 2]);
      // the first free place that hides no other city's dot, else the one that hides the fewest
      let best: Rect | null = null, hides = Infinity;
      for (const [bx, by] of cands) {
        const rect: Rect = [bx - 2, by - 2, bx + w + 2, by + h + 2];
        if (!sel && out.some((p) => !(rect[2] < p.rect[0] || rect[0] > p.rect[2] || rect[3] < p.rect[1] || rect[1] > p.rect[3]))) continue;
        let n = 0;
        for (const v of vis) if (v.c !== c && v.sx > rect[0] && v.sx < rect[2] && v.sy > rect[1] && v.sy < rect[3]) n++;
        if (n < hides) { hides = n; best = rect; if (!n) break; }
      }
      // a small place does not get a plate over a greater one's dot
      if (best && !sel && hides && vis.some((v) => v.c.size > c.size && v.sx > best![0] && v.sx < best![2] && v.sy > best![1] && v.sy < best![3])) best = null;
      if (best) out.push({ c, sx, sy, spr, rect: best, bx: best[0] + 2, by: best[1] + 2, w, h, plain: wt > 0 });
      else if (R < 26 && !wt) { ctx.fillStyle = 'rgba(255,243,208,0.85)'; ctx.beginPath(); ctx.arc(sx, sy, 1.6 + Math.min(1.4, c.size / 20), 0, 6.283); ctx.fill(); }
    }
    return out;
  }

  private drawBanners(list: ReturnType<MapView['layoutCities']>) {
    const ctx = this.ctx;
    const R = this.R;
    for (const { c, sx, sy, spr, bx, by, w, h, plain } of list) {
      if (plain && this.cam.s < FAR) {
        ctx.beginPath(); ctx.arc(sx, sy, 2, 0, 6.283); ctx.fillStyle = 'rgba(255,243,208,0.6)'; ctx.fill();
      } else if (R < 9 && !plain) {
        ctx.beginPath(); ctx.arc(sx, sy, 3, 0, 6.283);
        ctx.fillStyle = '#fff3d0'; ctx.fill();
        ctx.lineWidth = 1.2; ctx.strokeStyle = '#2a1d0c'; ctx.stroke();
        // a thread from the dot to its plate, wherever the plate found room
        const px = clamp(sx, bx + 3, bx + w - 3), py = clamp(sy, by + 3, by + h - 3), dd = Math.hypot(px - sx, py - sy) || 1;
        if (dd > 5) { ctx.beginPath(); ctx.moveTo(sx + (px - sx) / dd * 3, sy + (py - sy) / dd * 3); ctx.lineTo(px, py); ctx.lineWidth = dd > 14 ? 1.6 : 1.2; ctx.strokeStyle = dd > 14 ? 'rgba(255,236,190,0.8)' : 'rgba(30,20,10,0.6)'; ctx.stroke(); }
      }
      const dim = state.selectedCity >= 0 && state.spotlight > 0.01 && c.id !== state.selectedCity;
      if (dim) ctx.globalAlpha = 1 - 0.55 * state.spotlight;
      ctx.drawImage(spr, bx, by, w, h);
      if (dim) ctx.globalAlpha = 1;
      this.hits.push({ x0: bx, y0: by, x1: bx + w, y1: by + h, kind: 'city', id: c.id });
    }
  }

  // ------------------------------------------------------------------ input
  private dragging = false;
  private pointers = new Map<number, { x: number; y: number }>();
  private downAt: { x: number; y: number; t: number } | null = null;
  private pinch: { d: number; s: number; wx: number; wy: number } | null = null;
  private moves: { x: number; y: number; t: number }[] = [];

  hitTest(x: number, y: number, slop = 0): Hit | null {
    let best: Hit | null = null, bestD = Infinity;
    for (let k = this.hits.length - 1; k >= 0; k--) {
      const h = this.hits[k];
      if (x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1) return h;
      if (!slop) continue;
      // nearest target within `slop` px (distance to its box)
      const dx = Math.max(h.x0 - x, 0, x - h.x1), dy = Math.max(h.y0 - y, 0, y - h.y1);
      const d = Math.hypot(dx, dy);
      if (d <= slop && d < bestD) { best = h; bestD = d; }
    }
    return best;
  }

  private bindInput() {
    const el = this.canvas;
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      // the touch handler below keeps the browser from making a click of this, and with it from leaving a text field
      if (e.pointerType !== 'mouse') { const f = document.activeElement; if (f instanceof HTMLInputElement) f.blur(); }
      this.settleAt = 0;
      this.pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      this.cancelAnim();
      this.vel.x = this.vel.y = 0;
      if (this.pointers.size === 1) {
        this.touchDown = e.pointerType !== 'mouse';
        this.downAt = { x: e.offsetX, y: e.offsetY, t: performance.now() };
        this.moves = [{ x: e.offsetX, y: e.offsetY, t: performance.now() }];
      } else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const [wx, wy] = this.toWorld((a.x + b.x) / 2, (a.y + b.y) / 2);
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: this.cam.s, wx, wy };
        this.downAt = null;
        this.dragging = false;
      }
    });
    el.addEventListener('pointermove', (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) {
        const hit = this.hitTest(e.offsetX, e.offsetY);
        el.style.cursor = hit ? 'pointer' : 'default';
        const [wx, wy] = this.toWorld(e.offsetX, e.offsetY);
        const i = this.d.pick(wx, wy);
        if (i !== state.hover) { state.hover = i; this.dirty = true; }
        if (hit && hit.kind === 'city') { const c = this.d.cityById.get(hit.id as number); if (c) { this.onHoverCity(c, e); return; } }
        this.onHover(hit ? -1 : i, e);
        return;
      }
      const dx = e.offsetX - p.x, dy = e.offsetY - p.y;
      p.x = e.offsetX; p.y = e.offsetY;
      if (this.pinch && this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()];
        const dd = Math.hypot(a.x - b.x, a.y - b.y);
        const s = clamp(this.pinch.s * dd / this.pinch.d, Math.min(this.outS(), this.pinch.s), this.maxS);
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        this.cam.s = s;
        this.cam.x = this.pinch.wx - (mx - this.W / 2) / s;
        this.cam.y = this.pinch.wy + (my - this.H / 2) / s;
        this.clampCam();
        this.dirty = true; this.onView();
        return;
      }
      // a finger slips a few pixels during a normal tap: only a real movement turns a touch into a drag
      if (this.downAt && Math.hypot(e.offsetX - this.downAt.x, e.offsetY - this.downAt.y) > (this.touchDown ? 10 : 4)) this.dragging = true;
      if (this.dragging) {
        this.cam.x -= dx / this.cam.s;
        this.cam.y += dy / this.cam.s;
        this.clampCam();
        this.dirty = true;
        this.onHover(-1, null);
        const now = performance.now();
        this.moves.push({ x: e.offsetX, y: e.offsetY, t: now });
        while (this.moves.length > 2 && now - this.moves[0].t > 90) this.moves.shift();
        this.onView();
      }
    });
    const up = (e: PointerEvent) => {
      const wasDrag = this.dragging;
      this.pointers.delete(e.pointerId);
      if (this.pinch) {
        if (this.pointers.size >= 2) return;
        this.pinch = null;
        // one finger of a pinch lifted: the other goes on dragging the map
        const rest = [...this.pointers.values()][0];
        if (rest) { this.dragging = true; this.moves = [{ x: rest.x, y: rest.y, t: performance.now() }]; return; }
      }
      if (this.pointers.size) return;
      if (wasDrag && this.moves.length >= 2 && !reducedMotion()) {
        const a = this.moves[0], b = this.moves[this.moves.length - 1];
        const dt = Math.max(16, b.t - a.t);
        if (performance.now() - b.t < 60) { this.vel.x = (b.x - a.x) / dt; this.vel.y = (b.y - a.y) / dt; }
      }
      // a tap is judged where the finger went down (the release point can slip)
      if (!wasDrag && this.downAt && e.type === 'pointerup') this.click(this.downAt.x, this.downAt.y, this.touchDown, e.shiftKey);
      else if (wasDrag && !this.vel.x && !this.vel.y) this.settleAt = performance.now() + 60;
      this.dragging = false;
      this.downAt = null;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', () => { if (!this.pointers.size) { state.hover = -1; this.dirty = true; this.onHover(-1, null); } });
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.cancelAnim();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      const f = Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0016));
      this.zoomAt(e.offsetX, e.offsetY, f);
      this.settleAt = performance.now() + 260;
    }, { passive: false });
  }

  /** One touch, one thing. After a touch browsers also send a mouse click to whatever is under the finger by then:
   *  the panel that this very touch opened. Its Compare button or handle was pressed that way. */
  private bindTouch() {
    this.canvas.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    // the same, for browsers that send the click regardless
    window.addEventListener('click', (e) => {
      const t = this.lastTouch;
      if (!t || !e.isTrusted || e.target === this.canvas || performance.now() - t.t > 350) return;
      const r = this.canvas.getBoundingClientRect();
      if (Math.hypot(e.clientX - r.left - t.x, e.clientY - r.top - t.y) > 30) return;
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
  }
  private lastTouch: { x: number; y: number; t: number } | null = null;

  /** the farthest out a person can go: a little beyond the whole land */
  private outS() { return Math.max(this.minS, this.fitScale(0.62)); }

  zoomAt(sx: number, sy: number, f: number) {
    const [wx, wy] = this.toWorld(sx, sy);
    const s = clamp(this.cam.s * f, Math.min(this.outS(), this.cam.s), this.maxS);
    this.cam.s = s;
    this.cam.x = wx - (sx - this.W / 2) / s;
    this.cam.y = wy + (sy - this.H / 2) / s;
    this.clampCam();
    this.dirty = true;
    this.onView();
  }

  /** ignore taps on the map until `ms` from now (the touch that hands an intro over must not also open a city) */
  suppressTaps(ms: number) { this.tapsOffUntil = performance.now() + ms; }

  private settleAt = 0;
  /** the map came to rest after a drag, a fling or a zoom: if no land is left in sight, ease back to the nearest */
  private settled() {
    this.settleAt = 0;
    if (this.anim || this.pointers.size) return;
    const d = this.d, ins = this.insets();
    const x0 = ins.left + 24, x1 = this.W - ins.right - 24, y0 = ins.top + 24, y1 = this.H - ins.bottom - 24;
    if (x1 <= x0 || y1 <= y0) return;
    const [ax, ay] = this.toWorld(x0, y1), [bx, by] = this.toWorld(x1, y0);
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    let near = -1, nd = Infinity;
    for (let i = 0; i < d.n; i++) {
      if (d.water[i] || !d.scope[i]) continue;
      const x = d.x[i], y = d.y[i];
      if (x >= ax && x <= bx && y >= ay && y <= by) return;
      const q = (x - mx) ** 2 + (y - my) ** 2;
      if (q < nd) { nd = q; near = i; }
    }
    if (near < 0) return;
    // bring that shore a third of the way in, at the same zoom
    const inX = (bx - ax) * 0.3, inY = (by - ay) * 0.3;
    const x = d.x[near], y = d.y[near];
    const dx = x > bx - inX ? x - (bx - inX) : x < ax + inX ? x - (ax + inX) : 0;
    const dy = y > by - inY ? y - (by - inY) : y < ay + inY ? y - (ay + inY) : 0;
    void this.flyTo(this.cam.x + dx, this.cam.y + dy, this.cam.s, 420);
  }

  private ripple: { x: number; y: number; t: number } | null = null;
  /** a gold ring where open land or water was touched: the map felt it */
  private drawTouch() {
    const r = this.ripple;
    if (!r) return;
    const t = (performance.now() - r.t) / 450;
    if (t >= 1) { this.ripple = null; return; }
    const [sx, sy] = this.toScreen(r.x, r.y), e = 1 - (1 - t) ** 3;
    const ctx = this.ctx;
    ctx.beginPath(); ctx.arc(sx, sy, 12 + 18 * e, 0, 6.283);
    ctx.strokeStyle = `rgba(255,224,138,${(0.85 * (1 - t)).toFixed(3)})`; ctx.lineWidth = 2; ctx.stroke();
    this.dirty = true;
  }

  /** closer than this, a touch on open land asks about the place; farther out it brings the map closer */
  static readonly NEAR = 0.9;

  /** What a touch at (x, y) means. A plate or a dot is its city; near a dot is that city if no other is nearly as
   *  near; anything else is the land there. */
  private target(x: number, y: number, touch: boolean): { city: City } | { hit: Hit } | { land: number } | { crowd: City } {
    const exact = this.hitTest(x, y);
    const cityOf = (h: Hit) => (h.kind === 'city' ? this.d.cityById.get(h.id as number) : undefined);
    let a: Dot | null = null, d1 = Infinity, d2 = Infinity;
    for (const t of this.dots) {
      const q = Math.hypot(t.sx - x, t.sy - y);
      if (q < d1) { d2 = d1; d1 = q; a = t; } else if (q < d2) d2 = q;
    }
    if (exact) {
      const c = cityOf(exact);
      // a finger on the edge of one plate and just as well on the open dot of another city: look closer
      if (c && touch && a && a.c !== c && d1 <= 8 && !(a.sx >= exact.x0 && a.sx <= exact.x1 && a.sy >= exact.y0 && a.sy <= exact.y1)) return { crowd: a.c };
      return c ? { city: c } : { hit: exact };
    }
    const near = touch ? this.hitTest(x, y, 10) : null;
    if (a && d1 <= (touch ? 20 : 9)) {
      // two cities too close to tell apart: look closer rather than guess
      return d2 - d1 >= (touch ? 6 : 2) ? { city: a.c } : { crowd: a.c };
    } else if (near) { const c = cityOf(near); return c ? { city: c } : { hit: near }; }
    const [wx, wy] = this.toWorld(x, y);
    const i = this.d.pick(wx, wy);
    // the hex a city stands on is the city once it is big enough to aim at
    if (i >= 0 && this.R >= 14) { const c = this.d.cityRef(this.d.city[i]); if (c && this.d.pick(c.x, c.y) === i) return { city: c }; }
    return { land: i };
  }

  private landTimer = 0;
  private click(x: number, y: number, touch = false, shift = false) {
    const now = performance.now();
    if (now < this.tapsOffUntil) return;
    const last = this.lastLand;
    this.lastLand = null;
    window.clearTimeout(this.landTimer);
    if (touch) this.lastTouch = { x, y, t: now };
    // twice on open land: closer, around the finger
    if (last && now - last.t < TWICE && Math.hypot(x - last.x, y - last.y) < (touch ? 40 : 8)) {
      const [wx, wy] = this.toWorld(x, y), s = clamp(this.cam.s * (shift ? 0.5 : 2.2), this.outS(), this.maxS);
      void this.flyTo(wx - (x - this.W / 2) / s, wy + (y - this.H / 2) / s, s, 280);
      return;
    }
    this.onTouchMap();
    const t = this.target(x, y, touch);
    if ('city' in t) { this.onClickCity(t.city); return; }
    if ('hit' in t) {
      const h = t.hit;
      if (h.kind === 'wonder') this.onClickWonder(h.id as Wonder);
      else if (h.kind === 'cluster') { const it = this.d.features[h.id as string].items[h.extra as number]; void this.flyTo(it.x, it.y, this.cam.s * 2.5, 600); }
      else if (h.kind === 'feature') this.onClickFeature(h.id as string, h.extra as number, x, y);
      return;
    }
    if ('crowd' in t) { void this.frame({ point: this.toWorld(x, y) }, { maxZoom: Math.max(1.02, Math.min(this.maxS, this.cam.s * 2.2)), ms: 700 }); return; }
    const i = t.land;
    const [wx, wy] = this.toWorld(x, y);
    this.lastLand = { x, y, t: now };
    if (!reducedMotion()) { this.ripple = { x: wx, y: wy, t: now }; this.dirty = true; }
    if (i < 0 || this.d.water[i] || !this.d.scope[i]) return;
    const act = () => {
      if (this.cam.s >= MapView.NEAR || this.answersLand()) this.onClickHex(i);
      else void this.frame({ point: [wx, wy] }, { maxZoom: 1.02, ms: 900 });
    };
    // a finger may be about to tap again
    if (touch) this.landTimer = window.setTimeout(act, TWICE); else act();
  }
  private lastLand: { x: number; y: number; t: number } | null = null;
}

/** draw a square tile region snapped to whole device pixels: neighbouring tiles share their edges
 *  exactly (no gaps, and no overlap that would double translucent sea/fog pixels into seams) */
function blit(ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, sx: number, sy: number, ss: number, dx: number, dy: number, sz: number) {
  const x0 = Math.round(dx), y0 = Math.round(dy), x1 = Math.round(dx + sz), y1 = Math.round(dy + sz);
  if (x1 > x0 && y1 > y0) ctx.drawImage(c, sx, sy, ss, ss, x0, y0, x1 - x0, y1 - y0);
}

// ------------------------------------------------------------------ sprites
export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function layerColor(key: string): string {
  const h = Math.floor(hash01(key.length * 7, key.charCodeAt(0), key.charCodeAt(1) || 3) * 360);
  return `hsl(${h},55%,55%)`;
}

/** the icon in the middle of a disc: one line weight whatever its size, a shade behind it so that it reads on the disc */
function inkIcon(g: CanvasRenderingContext2D, name: IconName, m: number, size: number, dpr: number, ink: string) {
  const k = size / 24, path = iconPath(name);
  g.save();
  g.translate(m - size / 2, m - size / 2); g.scale(k, k);
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.lineWidth = Math.max(1.7, (1.15 * dpr) / k); g.strokeStyle = ink;
  g.stroke(path);
  g.restore();
}

/** a small sign: a dark disc in a ring of its own colour, `px` device pixels across */
export function medallion(name: IconName, color: string, px: number, dpr: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d')!;
  const m = px / 2, line = Math.max(1.4 * dpr, px * 0.065), r = m - dpr - line / 2;
  g.beginPath(); g.arc(m, m + 0.6 * dpr, r + line / 2, 0, 6.283); g.fillStyle = 'rgba(4,12,18,0.5)'; g.fill();
  g.beginPath(); g.arc(m, m, r, 0, 6.283); g.fillStyle = '#10222f'; g.fill();
  g.lineWidth = line; g.strokeStyle = color; g.stroke();
  inkIcon(g, name, m, r * 1.36, dpr, '#fbf3dc');
  return c;
}

/** a wonder's sign: the same disc in a gold band with a fine line inside it, and a little light around it */
function wonderSprite(name: IconName, px: number, dpr: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d')!;
  const m = px / 2, r = m * 0.88;
  g.shadowColor = 'rgba(255,210,120,0.75)'; g.shadowBlur = m * 0.16;
  g.beginPath(); g.arc(m, m, r, 0, 6.283);
  const band = g.createLinearGradient(0, 0, 0, px);
  band.addColorStop(0, '#f6e2a4'); band.addColorStop(0.5, '#c9a64a'); band.addColorStop(1, '#80601f');
  g.fillStyle = band; g.fill();
  g.shadowBlur = 0;
  const inner = r - Math.max(1.6 * dpr, r * 0.13);
  g.beginPath(); g.arc(m, m, inner, 0, 6.283); g.fillStyle = '#0e202d'; g.fill();
  if (px > 30 * dpr) { g.beginPath(); g.arc(m, m, inner - 1.8 * dpr, 0, 6.283); g.lineWidth = 0.7 * dpr; g.strokeStyle = 'rgba(236,210,140,0.45)'; g.stroke(); }
  inkIcon(g, name, m, inner * 1.36, dpr, '#f4dc9a');
  return c;
}

function fmtPopShort(v: number | null | undefined) {
  if (v == null || !Number.isFinite(v) || v <= 0) return '';
  if (v >= 1e7) return (v / 1e6).toFixed(0) + 'M';
  if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M';
  if (v >= 1e3) return Math.round(v / 1e3) + 'K';
  return String(Math.round(v));
}

/** Civ VI-style city banner: country-coloured size badge, name plate, optional population,
 *  yields row (tier 2) and an epithet ribbon (tier 2). Font grows with city size at low zoom. */
function citySprite(c: City, color: string, tier: number, dpr: number, selected: boolean, ys: { key: string; color: string }[]): HTMLCanvasElement {
  const big = c.size >= 30 ? 2 : c.size >= 18 ? 1 : 0;
  const fs = tier === 0 ? [11, 12, 13.5][big] : tier === 1 ? [12, 12.5, 14][big] : 14;
  const h = Math.round(fs * 1.8);
  const meas = document.createElement('canvas').getContext('2d')!;
  meas.font = `700 ${fs}px ${DISPLAY_FONT}`;
  const star = c.capital === 'national';
  const name = c.name.toUpperCase();
  const nameW = meas.measureText(name).width;
  const starW = star ? fs * 1.05 : 0;
  const badgeW = Math.round(h * (c.size >= 10 ? 1.25 : 1.05));
  const popTxt = tier >= 1 ? fmtPopShort(c.pop) : '';
  meas.font = `600 ${fs * 0.78}px ${UI_FONT}`;
  const popW = popTxt ? meas.measureText(popTxt).width + 12 : 0;
  // yields row
  const yv = tier >= 2 && c.yields ? ys.map((y) => [y.color, (c.yields as Record<string, number>)[y.key]] as [string, number]).filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v !== 0) : [];
  const yfs = 10.5;
  meas.font = `700 ${yfs}px ${UI_FONT}`;
  const yItems = yv.map(([col, v]) => ({ col, t: String(v), w: meas.measureText(String(v)).width + 13 }));
  const yRowW = yItems.reduce((a, b) => a + b.w, 0) + 10;
  const yRowH = yItems.length ? 15 : 0;
  const ep = tier >= 2 && c.epithet ? String(c.epithet).toUpperCase() : '';
  meas.font = `700 ${8.5}px ${UI_FONT}`;
  const epW = ep ? meas.measureText(ep).width + 22 : 0;
  const epH = ep ? 12 : 0;
  const plateW = Math.ceil(badgeW + 8 + starW + nameW + 10 + popW);
  const w = Math.max(plateW, yRowW, epW);
  const H = epH + h + yRowH;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil((w + 6) * dpr); cv.height = Math.ceil((H + 6) * dpr);
  const g = cv.getContext('2d')!;
  g.scale(dpr, dpr);
  g.translate(3, 3);
  const col = parseColor(color);
  const px0 = (w - plateW) / 2, py0 = epH;
  // ribbon (epithet) behind the plate top
  if (ep) {
    const ex = (w - epW) / 2;
    g.fillStyle = '#6e4f17';
    g.beginPath(); g.moveTo(ex, 0); g.lineTo(ex + epW, 0); g.lineTo(ex + epW - 6, epH / 2); g.lineTo(ex + epW, epH); g.lineTo(ex, epH); g.lineTo(ex + 6, epH / 2); g.closePath(); g.fill();
    const rg = g.createLinearGradient(0, 0, 0, epH);
    rg.addColorStop(0, '#f3d78e'); rg.addColorStop(1, '#b68b34');
    g.fillStyle = rg;
    g.fillRect(ex + 7, 1, epW - 14, epH - 1);
    g.fillStyle = '#2a1a05'; g.font = `700 8.5px ${UI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    (g as any).letterSpacing = '0.6px';
    g.fillText(ep, w / 2, epH / 2 + 0.5);
    (g as any).letterSpacing = '0px';
  }
  // yields row (under the plate)
  if (yItems.length) {
    const yx = (w - yRowW) / 2, yy = py0 + h - 3;
    roundRect(g, yx, yy, yRowW, yRowH + 2, 4);
    g.fillStyle = 'rgba(8,18,26,0.92)'; g.fill();
    g.lineWidth = 1; g.strokeStyle = 'rgba(201,166,74,0.55)'; g.stroke();
    let x = yx + 6;
    g.font = `700 ${yfs}px ${UI_FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left';
    for (const it of yItems) {
      g.beginPath(); g.arc(x + 4, yy + 3 + yRowH / 2, 3.6, 0, 6.283); g.fillStyle = it.col; g.fill();
      g.fillStyle = '#f3e9cf'; g.fillText(it.t, x + 10, yy + 3.5 + yRowH / 2);
      x += it.w;
    }
  }
  // plate
  g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 5; g.shadowOffsetY = 1.5;
  roundRect(g, px0, py0 + 1, plateW, h - 2, 4);
  const gr = g.createLinearGradient(0, py0, 0, py0 + h);
  gr.addColorStop(0, '#203f52'); gr.addColorStop(0.5, '#122b3a'); gr.addColorStop(1, '#0a1c27');
  g.fillStyle = gr; g.fill();
  g.shadowBlur = 0; g.shadowOffsetY = 0;
  // size badge in country colour
  g.save();
  roundRect(g, px0, py0 + 1, plateW, h - 2, 4); g.clip();
  const bg = g.createLinearGradient(0, py0, 0, py0 + h);
  bg.addColorStop(0, rgb(lighten(col, 0.18))); bg.addColorStop(1, rgb(scaleC(col, 0.62)));
  g.fillStyle = bg;
  g.beginPath(); g.moveTo(px0, py0); g.lineTo(px0 + badgeW, py0); g.lineTo(px0 + badgeW - 5, py0 + h); g.lineTo(px0, py0 + h); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(px0, py0 + 1, plateW, (h - 2) * 0.42);
  g.restore();
  g.lineWidth = selected ? 2 : 1.1; g.strokeStyle = selected ? '#fff2b8' : '#c9a64a';
  roundRect(g, px0, py0 + 1, plateW, h - 2, 4); g.stroke();
  // size number
  g.font = `800 ${fs * 0.95}px ${UI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillText(String(c.size), px0 + badgeW / 2 - 1.5, py0 + h / 2 + 1.3);
  g.fillStyle = '#fff'; g.fillText(String(c.size), px0 + badgeW / 2 - 2, py0 + h / 2 + 0.5);
  // name
  g.textAlign = 'left';
  let x = px0 + badgeW + 6;
  if (star) { g.fillStyle = '#ffd54a'; g.font = `${fs}px ${UI_FONT}`; g.fillText('★', x - 1, py0 + h / 2 + 0.5); x += starW; }
  g.font = `700 ${fs}px ${DISPLAY_FONT}`;
  g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillText(name, x + 0.8, py0 + h / 2 + 1.6);
  g.fillStyle = '#fbf3dc'; g.fillText(name, x, py0 + h / 2 + 0.7);
  if (popTxt) {
    g.font = `600 ${fs * 0.78}px ${UI_FONT}`; g.textAlign = 'right';
    g.fillStyle = '#e8c979'; g.fillText(popTxt, px0 + plateW - 7, py0 + h / 2 + 0.8);
  }
  return cv;
}

/** ms within which a second tap makes it a double tap; a single tap on land waits exactly this long */
const TWICE = 260;

/** a town's plain name: no plate, a dark edge so that it reads on any ground */
function townName(c: City, dpr: number, strong: boolean): HTMLCanvasElement {
  const fs = strong ? 12 : 11.5, font = `600 ${fs}px ${UI_FONT}`, h = Math.round(fs * 1.35);
  const cv = document.createElement('canvas'), g0 = cv.getContext('2d')!;
  g0.font = font;
  const w = Math.ceil(g0.measureText(c.name).width) + 4;
  cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
  const g = cv.getContext('2d')!;
  g.scale(dpr, dpr);
  g.font = font; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = 3; g.strokeStyle = 'rgba(10,20,30,0.72)'; g.strokeText(c.name, 2, h / 2 + 0.5);
  g.fillStyle = '#fff4d8'; g.fillText(c.name, 2, h / 2 + 0.5);
  return cv;
}

/** the far view on phones: a small plate with only the name, a stripe in the country's colour and a star for a capital */
function namePlate(c: City, color: string, dpr: number, selected: boolean): HTMLCanvasElement {
  const fs = c.size >= 30 || c.capital === 'national' ? 10.5 : 10, h = Math.round(fs * 1.6);
  const cv = document.createElement('canvas');
  const g0 = cv.getContext('2d')!;
  g0.font = `700 ${fs}px ${DISPLAY_FONT}`;
  const name = c.name.toUpperCase(), star = c.capital === 'national';
  const nw = g0.measureText(name).width, sw = star ? fs * 0.95 : 0;
  const w = Math.ceil(nw + sw + 14);
  cv.width = Math.ceil((w + 2) * dpr); cv.height = Math.ceil((h + 3) * dpr);
  const g = cv.getContext('2d')!;
  g.scale(dpr, dpr); g.translate(1, 1);
  g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 3; g.shadowOffsetY = 1;
  roundRect(g, 0, 0, w, h, 3);
  g.fillStyle = 'rgba(12,32,44,0.94)'; g.fill();
  g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.save(); roundRect(g, 0, 0, w, h, 3); g.clip(); g.fillStyle = rgb(lighten(parseColor(color), 0.12)); g.fillRect(0, 0, 4, h); g.restore();
  roundRect(g, 0.4, 0.4, w - 0.8, h - 0.8, 3); g.lineWidth = selected ? 1.6 : 0.8; g.strokeStyle = selected ? '#fff2b8' : 'rgba(201,166,74,0.85)'; g.stroke();
  g.textBaseline = 'middle'; g.textAlign = 'left';
  if (star) { g.fillStyle = '#ffd54a'; g.font = `${fs * 0.9}px ${UI_FONT}`; g.fillText('★', 7, h / 2 + 0.5); }
  g.font = `700 ${fs}px ${DISPLAY_FONT}`; g.fillStyle = '#fbf3dc'; g.fillText(name, 8 + sw, h / 2 + 0.8);
  return cv;
}

/** tileable fog texture: soft value-noise cloud banks in dark slate, alpha-blended over FOG_BG */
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
    // billowy clouds: bright crests, dark troughs
    const t = clamp((v - 0.36) / 0.4, 0, 1);
    const cl = t * t * (3 - 2 * t);
    const k = (y * N + x) * 4;
    if (cl > 0.5) { img.data[k] = 78; img.data[k + 1] = 106; img.data[k + 2] = 138; img.data[k + 3] = Math.round((cl - 0.5) * 2 * 60); }
    else { img.data[k] = 5; img.data[k + 1] = 9; img.data[k + 2] = 16; img.data[k + 3] = Math.round((0.5 - cl) * 2 * 105); }
  }
  g.putImageData(img, 0, 0);
  return c;
}
