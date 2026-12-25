// The homecoming: a visitor names their city (or opens a link to it) and the map takes them there. The camera
// flies in, a gold border draws itself around the land, the name rises, and the years roll over that ground:
// the first realm, the longest and today's country by name, the others as passing colour. It ends on one line
// that stays with them. Where the drawn maps do not know the people's own realm (OWN in reigns.ts) no years roll:
// the land fills with light instead, and the place's own line comes up with it.
//
// Played in full once per visit; after that a place is reached in under two seconds, without the film. Any
// touch, scroll or key goes straight to the end. Reduced motion: no flight and no years, only the place, its
// name and its line. Tapping a label on the map never plays it.
import { CORNERS, S } from '../map/geom';
import { bus, state } from '../state';
import { esc } from '../format';
import { parseColor } from '../color';
import type { App } from './app';
import { cityGround, hexGround, longestReign, ownLine, pastLine, yearsShown, type Ground, type Reign } from './ground';
import { filmAnswer, proudLine, warmLine } from './lines';
import { filmFor } from './opening';
import { reducedMotion } from './prefs';
import { peekOf } from './sheet';
import { todayName, type Spot } from './spot';
import { fmtYear, loadCityInfo, cityInfoFor } from './v2data';
import './homecoming.css';

const OUTLINE = 700, NAME_AT = 280, YEARS_AT = 950, NAMED = 1000, PASSING = 450, TODAY = 950, PEEK_AT = 2800, HOLD = 2300;
/** the height of the words on a low screen (homecoming.css) */
const SHORT = 138;
/** where the maps show no years: light fills the land and the line comes with it */
const LIGHT = 2400, LINE_AT = 420;
/** the longest it may last, whatever is late, missing or broken */
const LIMIT = 20000;
/** how long the name stands alone while the years are on their way (a slow line) */
const PATIENCE = 8000;

interface Step { from: number; to: number; year: number | null; label: string; realm: string | null; rgb: [number, number, number] | null }

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const easeOut = (t: number) => 1 - (1 - clamp01(t)) ** 3;
const wait = (ms: number) => new Promise<void>((r) => { window.setTimeout(r, ms); });


export class Homecoming {
  private full = true;
  private seen = new Set<string>();
  private run = 0;
  private finish: (() => void) | null = null;
  private el: HTMLElement | null = null;
  private view = { shade: 0, line: 0, tint: null as [number, number, number] | null, tintA: 0, was: null as [number, number, number] | null, glow: 0 };
  private loops: Float32Array[] = [];
  private spot: Spot | null = null;
  /** "Place names" as the visitor has it */
  private names = true;

  constructor(private app: App) { bus.on('frame', () => this.draw()); }

  /** a town has no plate on the map: while its page is open its ground stays lit, under its own name */
  private kept: { s: Spot; loops: Float32Array[] } | null = null;
  keep(s: Spot | null) { this.kept = s ? { s, loops: outline(this.app, s.hexes) } : null; this.app.map.invalidate(); }

  /** a place is being brought in: the map's own spotlight waits */
  get active(): boolean { return this.spot !== null; }

  private key(s: Spot) { return s.city ? `c${s.city.id}` : `${s.name}@${s.hex}`; }

  /** "Roll back time here": the full version again, for a place already open */
  replay(s: Spot, open: (line: string | null) => void) { this.full = true; this.seen.delete(this.key(s)); void this.start(s, open); }

  /** go to a place the visitor named. `open` shows its panel. Resolves when the place is theirs to explore. */
  async start(s: Spot, open: (line: string | null) => void): Promise<void> {
    this.stop();
    const a = this.app, m = a.map;
    const token = ++this.run;
    const again = this.seen.has(this.key(s));
    const busy = a.eras.active || a.monsoon.active || !!state.lens;
    const film0 = this.full && !busy && !again;
    this.seen.add(this.key(s));
    const known = Promise.all([
      (s.city ? cityGround(a.d, s.city) : hexGround(a.d, s.hex, s)).catch(() => null),
      loadCityInfo().catch(() => null),
    ]).then(([g]) => g);
    if (a.automated || !s.hexes.length) { open(null); return; }
    if (film0) this.full = false;
    if (film0 && a.panel) void a.closePanels();
    a.closeMenu();
    this.spot = s;
    this.names = m.showLabels;
    this.loops = outline(a, s.hexes);
    this.view = { shade: 0, line: 0, tint: null, tintA: 0, was: null, glow: 0 };
    let shown = false;
    let line: string | null = null;
    const show = () => { if (!shown) { shown = true; open(line); } };
    // any touch, scroll or key: straight to the end
    const skip = new Promise<'skip'>((done) => { this.finish = () => done('skip'); });
    const off = this.listen(() => shown);
    const until = <T>(p: Promise<T>) => Promise.race([p, skip]);
    const live = () => token === this.run;
    const limit = window.setTimeout(() => { if (live()) this.finish?.(); }, LIMIT);
    try {
      if (!film0) await this.short(s, until, show, live);
      else await this.long(s, known, until, show, live, (l) => { line = l; });
    } catch (e) {
      console.warn('[arrival]', e); // the place opens all the same
    } finally {
      window.clearTimeout(limit);
      off();
      if (live()) {
        m.cancelAnim();
        show();
        // the words go first, then the map's own names come back in their place
        if (this.el && !reducedMotion()) { this.el.classList.add('hush'); await wait(260); }
        if (live()) { this.keepPicture(); this.leave(); }
      }
    }
  }

  /** end it now, without opening anything more (something else takes the screen) */
  stop() {
    if (!this.spot) return;
    this.run++;
    const f = this.finish;
    this.leave();
    f?.();
  }

  /** the picture as it stands, laid over the map and faded: the names and signs of the map dissolve in, all together */
  private veil: { c: HTMLCanvasElement; x: number; y: number; s: number; at: number } | null = null;
  private keepPicture() {
    const m = this.app.map;
    if (!this.el || m.anim || reducedMotion() || !m.canvas.width) return;
    const c = document.createElement('canvas');
    c.width = m.canvas.width; c.height = m.canvas.height;
    c.getContext('2d')!.drawImage(m.canvas, 0, 0);
    this.veil = { c, x: m.cam.x, y: m.cam.y, s: m.cam.s, at: performance.now() };
  }
  private drawVeil() {
    const v = this.veil, m = this.app.map;
    if (!v) return;
    const t = (performance.now() - v.at) / 360;
    if (t >= 1 || m.cam.x !== v.x || m.cam.y !== v.y || m.cam.s !== v.s || m.canvas.width !== v.c.width) { this.veil = null; return; }
    m.ctx.save();
    m.ctx.setTransform(1, 0, 0, 1, 0, 0);
    m.ctx.globalAlpha = 1 - easeOut(t);
    m.ctx.drawImage(v.c, 0, 0);
    m.ctx.restore();
    m.invalidate();
  }

  private leave() {
    const s = this.spot;
    this.spot = null;
    this.finish = null;
    const m = this.app.map;
    m.ancient = false;
    m.showLabels = this.names;
    document.body.classList.remove('home-untold');
    if (document.body.classList.contains('home-on')) {
      document.body.classList.remove('home-on');
      document.body.classList.add('home-back');
      window.setTimeout(() => document.body.classList.remove('home-back'), 500);
    }
    const el = this.el;
    this.el = null;
    if (el) { el.classList.add('out'); window.setTimeout(() => el.remove(), 420); }
    if (s?.city && state.selectedCity === s.city.id) state.spotlight = 1;
    m.invalidate();
  }

  private listen(panelUp: () => boolean): () => void {
    const m = this.app.map;
    const onDown = (e: Event) => {
      // the panel has arrived and is theirs to use: the words above it leave, the touch goes through
      if (!(panelUp() && (e.target as HTMLElement).closest?.('#panel'))) m.suppressTaps(500);
      this.finish?.();
    };
    const onKey = (e: KeyboardEvent) => {
      if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
      const inPanel = panelUp() && (e.target as HTMLElement).closest?.('#panel');
      if (!inPanel) { e.preventDefault(); e.stopPropagation(); }
      this.finish?.();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('wheel', onDown, { capture: true, passive: true });
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('wheel', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }

  private target(s: Spot) { return { hexes: s.hexes }; }

  /** from the second place on: a short flight, the border, the page */
  private async short(s: Spot, until: <T>(p: Promise<T>) => Promise<T | 'skip'>, show: () => void, live: () => boolean) {
    const m = this.app.map;
    const calm = reducedMotion();
    const fly = m.frame(this.target(s), { panel: true, ms: calm ? 0 : 900, maxZoom: s.town ? 3 : 5 });
    if (calm) { show(); return; }
    this.track([[500, 520, (t) => { this.view.shade = t; }], [560, 480, (t) => { this.view.line = easeOut(t); }]], live);
    if (await until(fly) === 'skip') { this.land(s, true); return; }
    this.sound();
    show();
    await until(wait(260));
  }

  private land(s: Spot, panel: boolean) { void this.app.map.frame(this.target(s), panel ? { panel: true, ms: 0, maxZoom: s.town ? 3 : 5 } : { insets: this.insets(), ms: 0, maxZoom: s.town ? 3 : 5 }); }

  private sound() { (this.app.sound as unknown as { play?: (n: string) => void }).play?.('arrive'); }

  /** the part of the map the film uses: above the words, which stand above the sheet (or beside the panel) */
  private insets() {
    const { W, H } = this.app.map;
    const sheet = W <= 820 && H > 500;
    if (H <= 500) return { top: 50, left: 0, right: Math.min(440, W * 0.5), bottom: SHORT + 8 }; // a phone on its side
    return sheet ? { top: 64, right: 0, left: 0, bottom: peekOf(H) + 176 } : { top: 60, left: 0, right: Math.min(440, W * 0.5), bottom: Math.min(250, H * 0.42) };
  }

  private async long(s: Spot, known: Promise<Ground | null>, until: <T>(p: Promise<T>) => Promise<T | 'skip'>, show: () => void, live: () => boolean, setLine: (l: string | null) => void) {
    const a = this.app, m = a.map, calm = reducedMotion();
    const film1 = filmFor(s);
    document.body.classList.add('home-on');
    const ins = this.insets();
    const el = document.createElement('div');
    el.className = 'home-film';
    el.setAttribute('role', 'status');
    el.style.cssText = `right:${ins.right}px;bottom:${m.H <= 500 ? 4 : ins.bottom - (ins.right ? 220 : 176)}px`;
    const len = s.name.length;
    el.innerHTML = `<div class="hf-name${len > 20 ? ' xs' : len > 13 ? ' sm' : ''}">${esc(s.name)}</div>${s.native ? `<div class="hf-native">${esc(s.native)}</div>` : ''}
      <div class="hf-years" aria-hidden="true"><div class="hf-year"></div><div class="hf-realm"></div></div><div class="hf-line"></div><div class="hf-note">approximate borders</div>`;
    document.body.appendChild(el);
    this.el = el;
    const q = (c: string) => el.querySelector(c) as HTMLElement;

    const last = (g: Ground | null) => {
      const past = pastLine(g) || ownLine(s.city ?? s); // (a place's own line needs no history file)
      const info = s.city ? cityInfoFor(s.city) : null;
      const rain = s.hex >= 0 ? a.d.cols.monsoon_onset?.[s.hex] : null;
      return (film1 && s.city ? filmAnswer(film1, s.city, info, typeof rain === 'string' && rain !== 'none' ? rain : null, past) : null) || past || (s.city ? proudLine(s.city, info, a.d.cities) : null) || warmLine(info);
    };

    if (calm) {
      // no motion: the place, its name and its line, held long enough to read
      m.ancient = true; m.showLabels = false;
      this.land(s, false);
      this.view.shade = 1; this.view.line = 1;
      m.invalidate();
      const g = await until(Promise.race([known, wait(2500).then(() => null)]));
      if (g === 'skip' || !live()) return;
      const l = last(g);
      setLine(l);
      q('.hf-line').textContent = l;
      el.classList.add('still', 'named', 'said');
      show();
      a.sheet.peek();
      await until(wait(4500));
      return;
    }

    // ---- the flight
    const fly = m.frame(this.target(s), { insets: ins, maxZoom: s.town ? 3 : 5 });
    if (m.anim) m.anim.dur = Math.max(900, Math.min(2600, m.anim.dur));
    const dur = m.anim?.dur ?? 900;
    this.track([[dur * 0.6, dur * 0.4 + 120, (t) => { this.view.shade = t; if (t > 0 && !m.ancient) { m.ancient = true; m.showLabels = false; } }]], live);
    if (await until(fly) === 'skip' || !live()) { if (live()) this.land(s, false); return; }
    const t0 = performance.now();
    this.sound();
    this.track([[0, OUTLINE, (t) => { this.view.line = easeOut(t); }]], live);
    if (await until(wait(NAME_AT)) === 'skip') return;
    el.classList.add('named');
    // ---- the years
    const g = await until(Promise.race([known, wait(yearsShown(s.city ?? s) ? PATIENCE : 300).then(() => null)]));
    if (g === 'skip' || !live()) return;
    const l = last(g);
    setLine(l);
    const steps = plan(g?.reigns ?? [], todayName(a.d, s));
    if (await until(wait(Math.max(0, YEARS_AT - (performance.now() - t0)))) === 'skip' || !live()) return;
    const end = steps.length ? steps[steps.length - 1].to : 0;
    const year = q('.hf-year'), realm = q('.hf-realm');
    let at = -1;
    // (the page may come up before the years are over: it keeps the last line to itself until it has been said)
    if (steps.length) { el.classList.add('rolling'); document.body.classList.add('home-untold'); }
    const roll = !steps.length ? until(wait(LINE_AT)) : this.animate([[0, end, (t) => {
      const now = t * end;
      let k = steps.findIndex((x) => now < x.to);
      if (k < 0) k = steps.length - 1;
      const x = steps[k];
      if (k !== at) {
        at = k;
        this.view.was = this.view.tint; this.view.tint = x.rgb;
        year.textContent = x.label;
        realm.textContent = x.realm ?? '';
        realm.classList.toggle('on', !!x.realm);
      }
      this.view.tintA = clamp01((now - x.from) / Math.min(180, (x.to - x.from) * 0.8));
      this.view.glow = x.year == null ? clamp01((now - x.from) / 300) * (1 - clamp01((now - x.from - 300) / 800)) : 0;
    }]], live);
    if (!steps.length) this.track([[0, LIGHT, (t) => { this.view.glow = 1.9 * easeOut(t * 3.2) * (1 - clamp01((t - 0.42) / 0.58) ** 2); }]], live);
    const peek = wait(Math.max(0, PEEK_AT - (performance.now() - t0))).then(() => { if (live() && this.spot === s) { show(); a.sheet.peek(); } });
    if (await until(roll) === 'skip' || !live()) return;
    // ---- the line that stays
    this.view.was = null; this.view.tint = null;
    if (steps.length) this.view.glow = 0;
    q('.hf-line').textContent = l;
    el.classList.add('said');
    document.body.classList.remove('home-untold');
    if (await until(peek) === 'skip' || !live()) return;
    await until(wait(HOLD));
  }

  /** the same, beside the film: nothing waits for it */
  private track(tracks: [number, number, (t: number) => void][], live: () => boolean) { this.animate(tracks, live).catch(() => {}); }

  /** run timed values on frames: [delay, duration, f(0…1)] */
  private animate(tracks: [number, number, (t: number) => void][], live: () => boolean): Promise<void> {
    const spot = this.spot;
    const t0 = performance.now();
    return new Promise((done, fail) => {
      const step = () => {
        if (!live() || this.spot !== spot) { done(); return; }
        const now = performance.now() - t0;
        let left = false;
        try { for (const [at, ms, f] of tracks) { if (now >= at) f(clamp01((now - at) / Math.max(1, ms))); if (now < at + ms) left = true; } } catch (e) { fail(e); return; }
        this.app.map.invalidate();
        if (left) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
  }

  /** drawn over the finished map frame: the shadow, the realm's colour on the land, the border */
  private draw() {
    const kept = !this.spot && this.app.panel === 'town' && !document.body.classList.contains('intro-on') ? this.kept : null;
    const s = this.spot ?? kept?.s;
    if (!s) { this.drawVeil(); return; }
    const loops = kept?.loops ?? this.loops;
    const m = this.app.map, v = kept ? { shade: 0.72, line: 1, tint: null, tintA: 0, was: null, glow: 0 } : this.view, ctx = m.ctx, d = m.d;
    if (!v.shade && !v.line) return;
    const R = m.R + 0.6;
    const path = () => {
      for (const i of s.hexes) {
        const [x, y] = m.toScreen(d.x[i], d.y[i]);
        ctx.moveTo(x + CORNERS[0][0] * R, y + CORNERS[0][1] * R);
        for (let k = 1; k < 6; k++) ctx.lineTo(x + CORNERS[k][0] * R, y + CORNERS[k][1] * R);
        ctx.closePath();
      }
    };
    ctx.save();
    ctx.setTransform(m.dpr, 0, 0, m.dpr, 0, 0);
    ctx.beginPath();
    ctx.rect(-10, -10, m.W + 20, m.H + 20);
    path();
    ctx.fillStyle = `rgba(3, 10, 16, ${(0.68 * v.shade).toFixed(3)})`;
    ctx.fill('evenodd');
    const wash = (c: [number, number, number] | null, a: number) => {
      if (!c || a <= 0) return;
      ctx.beginPath(); path();
      ctx.fillStyle = `rgb(${c.join(',')})`;
      // the colour takes the land, its hills and rivers stay visible through it
      ctx.globalCompositeOperation = 'color'; ctx.globalAlpha = a; ctx.fill();
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a * 0.26; ctx.fill();
      ctx.globalAlpha = 1;
    };
    wash(v.was, 1 - v.tintA);
    wash(v.tint, v.tintA);
    if (v.glow > 0) { ctx.beginPath(); path(); ctx.fillStyle = `rgba(255, 244, 214, ${(0.16 * v.glow).toFixed(3)})`; ctx.fill(); }
    if (v.line > 0) {
      ctx.beginPath();
      for (const p of loops) {
        const n = p.length / 2 - 1, upto = n * v.line;
        for (let k = 0; k <= Math.min(n, Math.ceil(upto)); k++) {
          let wx = p[k * 2], wy = p[k * 2 + 1];
          if (k > upto) { const f = upto - (k - 1); wx = p[k * 2 - 2] + (wx - p[k * 2 - 2]) * f; wy = p[k * 2 - 1] + (wy - p[k * 2 - 1]) * f; }
          const [x, y] = m.toScreen(wx, wy);
          if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
      }
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(255, 210, 110, 1)'; ctx.shadowBlur = 16;
      ctx.strokeStyle = 'rgba(255, 220, 130, 0.95)';
      ctx.lineWidth = Math.max(2, Math.min(5, m.R * 0.16));
      ctx.stroke();
    }
    if (kept) {
      const [x, y] = m.toScreen(s.x, d.y[s.hex]);
      ctx.font = '700 17px Cinzel, Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(4, 13, 21, 0.85)'; ctx.fillStyle = '#f3d58a';
      const ty = y - m.R - 10;
      ctx.strokeText(s.name, x, ty); ctx.fillText(s.name, x, ty);
    }
    ctx.restore();
  }
}

/** first, longest and today by name for about a second each; the rest pass as colour */
function plan(reigns: Reign[], today: string): Step[] {
  if (!reigns.length) return [];
  const named = new Set<Reign>([reigns[0]]);
  if (reigns.length <= 3) reigns.forEach((r) => named.add(r));
  else { const l = longestReign({ hex: 0, reigns, held: 0, sameSince: null }); if (l) named.add(l); }
  const passing = reigns.length - named.size;
  const each = passing ? Math.max(70, Math.min(170, (PASSING * 2) / passing)) : 0;
  const out: Step[] = [];
  let t = 0;
  for (const r of reigns) {
    const ms = named.has(r) ? NAMED : each;
    out.push({ from: t, to: t + ms, year: r.year, label: fmtYear(r.year), realm: named.has(r) ? r.name : null, rgb: parseColor(r.color) as [number, number, number] });
    t += ms;
  }
  out.push({ from: t, to: t + TODAY, year: null, label: 'Today', realm: today, rgb: null });
  return out;
}

/** the border of a set of squares as closed lines (map km), each starting at its northernmost point */
export function outline(app: { d: App['d'] }, hexes: number[]): Float32Array[] {
  const d = app.d, own = new Set(hexes);
  const next = new Map<string, [number, number, string][]>();
  const id = (x: number, y: number) => `${Math.round(x * 4)},${Math.round(y * 4)}`;
  for (const i of hexes) for (let k = 0; k < 6; k++) {
    if (own.has(d.neighbors[i * 6 + k])) continue;
    const a = CORNERS[k], b = CORNERS[(k + 1) % 6];
    const ax = d.x[i] + a[0] * S, ay = d.y[i] - a[1] * S, bx = d.x[i] + b[0] * S, by = d.y[i] - b[1] * S;
    const ka = id(ax, ay);
    if (!next.has(ka)) next.set(ka, []);
    next.get(ka)!.push([bx, by, id(bx, by)]);
  }
  const out: Float32Array[] = [];
  for (const [from, left] of next) while (left.length) {
    const pts: number[] = [];
    let at = from;
    for (;;) {
      const e = next.get(at)?.pop();
      if (!e) break;
      pts.push(e[0], e[1]);
      at = e[2];
    }
    let top = 0;
    for (let k = 0; k < pts.length; k += 2) if (pts[k + 1] > pts[top + 1]) top = k;
    const loop = [...pts.slice(top), ...pts.slice(0, top)];
    loop.push(loop[0], loop[1]);
    out.push(Float32Array.from(loop));
  }
  return out;
}
