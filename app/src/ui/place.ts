// The map side of "Today's place" (ui/today.ts owns the card): the visitor touches the map, a gold ring grows from
// the finger to the true distance, a second ring crosses it, a third settles it. Then the land dims, the rings fall
// in on the place, one drum, its name, and the camera goes there.
//
// Everything is drawn on a canvas of its own over the map, redrawn after each map frame, so map.ts knows nothing of
// it. Taps are taken in the capture phase before the map sees them; drags, pinches and the wheel still move the map.
// prefers-reduced-motion: rings appear at full size, nothing dims and the camera stays where it is.
import type { App } from './app';
import { bus } from '../state';
import { reducedMotion } from './prefs';
import { placeXY, type Place } from './places';
import type { Insets } from '../map/frame';

/** guesses before the place is shown anyway */
export const MAX_TOUCHES = 3;
/** a guess this close (map km) counts as there; on a small map a finger covers more, so its own width counts too */
const NEAR_KM = 100;
const FINGER_PX = 24, MOUSE_PX = 8, FINGER_MAX_KM = 260;
const GOLD = '240,205,120';

export interface Guess { x: number; y: number; km: number; found: boolean; from?: string }
interface Ring extends Guess { /** share of the full radius drawn, 0..1 */ k: number; /** where on it the distance is written: the angle, and px in or out of the line */ label: number; off?: number }

export interface PlaceEvents {
  /** a ring has reached its full size and the round goes on */
  ring(g: Guess, n: number): void;
  /** the first touch, before its ring has grown */
  touched(): void;
  /** the name is up: `found` when the last guess was on it */
  shown(found: boolean): void;
}

/** "880", never 0: distances are said as "about", to the nearest 10 km */
export const roundKm = (km: number): number => Math.max(10, Math.round(km / 10) * 10);
const WINDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** the compass direction from one point to another (map km, y up) */
export const windFrom = (x0: number, y0: number, x1: number, y1: number): string =>
  WINDS[(Math.round(Math.atan2(x1 - x0, y1 - y0) / (Math.PI / 4)) + 8) % 8];

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeIn = (t: number) => t ** 3;

interface Box { x0: number; y0: number; x1: number; y1: number }
/** the space a distance takes on the map, "600 km" or "1,880 km", with a little air */
const pill = (x: number, y: number, km: number): Box => {
  const w = km >= 995 ? 42 : 36;
  return { x0: x - w, y0: y - 14, x1: x + w, y1: y + 14 };
};
const meet = (a: Box, b: Box): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

export class PlaceMap {
  phase: 'off' | 'ask' | 'reveal' | 'shown' = 'off';
  rings: Ring[] = [];
  private place: Place | null = null;
  private at: [number, number] = [0, 0];
  private ev: PlaceEvents | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private name: HTMLElement | null = null;
  private veil = 0;
  private fall = 0;
  private glow = 0;
  private bloom = 0;
  private token = 0;
  private skipping = false;
  private flying = false;
  private nameW = 0;
  private labelled = '';
  private labelTimer = 0;
  private font = '';
  /** nobody guesses this one (a door): a touch only hurries it along */
  watch = false;
  /** px of the map the card covers (today.ts) */
  insets: () => Partial<Insets> = () => ({});
  private down: { id: number; x: number; y: number; far: boolean } | null = null;
  private fingers = new Set<number>();
  private off: (() => void)[] = [];

  constructor(private app: App) {}

  get asking() { return this.phase === 'ask'; }
  /** map km of the place being asked */
  get spot(): [number, number] { return this.at; }

  start(p: Place, ev: PlaceEvents) {
    this.stop();
    this.place = p;
    this.at = placeXY(this.app.d, p);
    this.ev = ev;
    this.phase = 'ask';
    this.mount();
  }

  stop() {
    this.token++;
    this.phase = 'off';
    this.rings = [];
    this.veil = this.fall = this.glow = this.bloom = 0;
    this.skipping = this.flying = false;
    this.down = null;
    this.fingers.clear();
    for (const f of this.off) f();
    this.off = [];
    this.canvas?.remove();
    this.name?.remove();
    this.canvas = this.name = null;
    this.nameW = 0;
    document.body.classList.remove('place-ask', 'place-on');
  }

  /** a guess at a point of the map (km). `from`: the town it was typed as */
  async guess(x: number, y: number, touch: boolean, from?: string): Promise<void> {
    if (this.phase !== 'ask' || this.rings.length >= MAX_TOUCHES) return;
    const [px, py] = this.at;
    const raw = Math.hypot(px - x, py - y);
    const reach = from ? NEAR_KM / 2 : Math.max(NEAR_KM, Math.min(FINGER_MAX_KM, (touch ? FINGER_PX : MOUSE_PX) / this.app.map.cam.s));
    const found = raw <= reach;
    // a finger that comes down while the last ring still grows: that one is done
    for (const r of this.rings) r.k = 1;
    const g: Ring = { x, y, km: raw, found, from, k: 0, label: 0 };
    this.rings.push(g);
    g.label = this.labelAngle(g);
    const cam = this.app.map.cam;
    this.labelled = `${cam.x.toFixed(1)},${cam.y.toFixed(1)},${cam.s.toFixed(4)}`;
    const n = this.rings.length, last = found || n >= MAX_TOUCHES;
    if (n === 1) this.ev?.touched();
    const token = this.token;
    await this.run(last ? 480 : 700 + 900 * Math.min(1, raw / 2500), (t) => { g.k = Math.max(g.k, easeOut(t)); }, () => g.k >= 1);
    if (token !== this.token) return;
    if (last) return this.reveal(found);
    if (this.rings.length === n) this.ev?.ring(g, n);
  }

  /** show the place (the last touch, or somebody asked) */
  async reveal(found = false): Promise<void> {
    if (this.phase !== 'ask') return;
    this.phase = 'reveal';
    document.body.classList.remove('place-ask');
    const token = this.token, still = reducedMotion();
    const alive = () => token === this.token;
    if (!still) {
      await Promise.all([
        this.run(300, (t) => { this.veil = t; }),
        this.run(this.rings.length ? 560 : 260, (t) => { this.fall = this.rings.length ? easeIn(t) : 0; }),
      ]);
      if (!alive()) return;
    }
    this.fall = 1;
    this.glow = 1;
    (this.app.sound as unknown as { play?: (k: string) => void }).play?.('place');
    this.sayName();
    this.phase = 'shown';
    this.ev?.shown(found);
    this.paint();
    if (still) { document.body.classList.remove('place-on'); return; }
    void this.run(900, (t) => { this.bloom = t; });
    await this.run(500, () => {});
    if (!alive()) return;
    this.flying = true;
    await Promise.all([this.goThere(this.skipping ? 0 : 1800), this.run(1800, (t) => { this.veil = 1 - t; })]);
    if (!alive()) return;
    this.flying = false;
    document.body.classList.remove('place-on');
  }

  private sayName() {
    if (!this.name || !this.place) return;
    const s = document.createElement('span');
    s.textContent = this.place.name;
    this.name.replaceChildren(s);
    this.name.classList.add('on');
  }

  /** the round was played before: only the mark and the name, nothing moves */
  settle() {
    this.phase = 'shown';
    document.body.classList.remove('place-ask', 'place-on');
    this.glow = 1; this.fall = 1; this.bloom = 1;
    this.sayName();
    this.paint();
  }

  /** a ring that starts at a town and ends at the place (the door on a city page) */
  async ringFrom(x: number, y: number): Promise<void> {
    const token = this.token;
    // the camera has just stopped: let the town names settle, the distance keeps clear of them
    await new Promise((done) => setTimeout(done, 120));
    if (token !== this.token || this.phase !== 'ask') return;
    const g: Ring = { x, y, km: Math.hypot(this.at[0] - x, this.at[1] - y), found: false, k: 0, label: 0 };
    this.rings.push(g);
    g.label = this.labelAngle(g);
    await this.run(800, (t) => { g.k = easeOut(t); });
    if (token === this.token) await this.reveal();
  }

  private goThere(ms: number): Promise<void> {
    return this.app.map.frame({ point: this.at }, { ms, maxZoom: this.closeUp(), insets: this.insets() });
  }

  /** about 700 km across the smaller side of the free map: the place and the land it belongs to */
  private closeUp(): number {
    const m = this.app.map;
    return Math.max(m.cam.s, Math.min(1.1, Math.min(m.W, m.H) / 700));
  }

  // ------------------------------------------------------------------ time
  /** rAF-timed; at once under reduced motion or when a touch skips ahead */
  private run(ms: number, fn: (t: number) => void, done?: () => boolean): Promise<void> {
    const token = this.token;
    if (reducedMotion() || this.skipping) { fn(1); this.paint(); return Promise.resolve(); }
    return new Promise((resolve) => {
      let t0: number | null = null;
      const step = (ts: number) => {
        if (token !== this.token) { resolve(); return; }
        t0 ??= ts;
        const t = this.skipping || done?.() ? 1 : Math.min(1, (ts - t0) / ms);
        fn(t);
        this.paint();
        if (t < 1) requestAnimationFrame(step); else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  // ------------------------------------------------------------------ touch
  private mount() {
    const m = this.app.map, host = m.canvas.parentElement!;
    const c = document.createElement('canvas');
    c.className = 'place-rings';
    c.setAttribute('aria-hidden', 'true');
    const name = document.createElement('div');
    name.className = 'place-name';
    name.setAttribute('aria-hidden', 'true');
    host.append(c, name);
    this.canvas = c; this.name = name;
    document.body.classList.add('place-on');
    document.body.classList.toggle('place-ask', !this.watch);
    const on = <K extends keyof HTMLElementEventMap>(t: K, f: (e: HTMLElementEventMap[K]) => void) => {
      host.addEventListener(t, f, true);
      this.off.push(() => host.removeEventListener(t, f, true));
    };
    on('pointerdown', (e) => {
      if (e.target !== m.canvas) return;
      if (this.phase === 'reveal' || this.flying || (this.watch && this.phase === 'ask')) { this.skip(); this.down = null; m.suppressTaps(500); return; }
      if (this.phase !== 'ask') return;
      this.fingers.add(e.pointerId);
      this.down = this.fingers.size === 1 && e.button === 0 ? { id: e.pointerId, x: e.offsetX, y: e.offsetY, far: false } : null;
    });
    on('pointermove', (e) => {
      const d = this.down;
      if (d && d.id === e.pointerId && Math.hypot(e.offsetX - d.x, e.offsetY - d.y) > (e.pointerType === 'mouse' ? 4 : 10)) d.far = true;
    });
    on('pointerup', (e) => {
      const d = this.down;
      this.fingers.delete(e.pointerId);
      if (this.phase !== 'ask' || !d || d.id !== e.pointerId) return;
      this.down = null;
      if (d.far) return;
      // runs before the map's own handler: this tap is a guess, it opens nothing
      m.suppressTaps(80);
      // the second half of a double click is not another guess
      const now = performance.now(), l = this.lastGuess;
      if (l && now - l.t < 450 && Math.hypot(d.x - l.x, d.y - l.y) < 24) { l.t = now; return; }
      this.lastGuess = { x: d.x, y: d.y, t: now };
      const [x, y] = m.toWorld(d.x, d.y);
      void this.guess(x, y, e.pointerType !== 'mouse');
    });
    on('pointercancel', (e) => { this.fingers.delete(e.pointerId); this.down = null; });
    on('dblclick', (e) => { if (this.phase === 'ask') e.stopPropagation(); });
    this.off.push(bus.on('frame', () => this.paint()));
    this.paint();
  }

  private lastGuess: { x: number; y: number; t: number } | null = null;

  /** finish whatever is moving */
  private skip() {
    this.skipping = true;
    if (this.flying) void this.goThere(0);
  }

  // ------------------------------------------------------------------ drawing
  /** where the ring's distance is written: a part of the ring that is on screen and clear of the other distances,
   *  the names of towns and the card, reached (while the ring grows) without crossing another distance */
  private labelAngle(g: Ring): number {
    const m = this.app.map, [sx, sy] = m.toScreen(g.x, g.y), r = g.km * m.cam.s;
    const top = m.canvas.getBoundingClientRect().top;
    const covers = ['welcome', 'search', 'legend', 'topbar'].map((id) => document.getElementById(id)?.getBoundingClientRect())
      .filter((q): q is DOMRect => !!q && q.height > 0).map((q) => ({ x0: q.left, y0: q.top - top, x1: q.right, y1: q.bottom - top }));
    const taken = this.rings.filter((o) => o !== g && !o.found && o.km * m.cam.s >= 26).map((o) => { const [x, y] = this.labelAt(o, 1); return pill(x, y, o.km); });
    const towns = m.hits.filter((h) => h.kind === 'city');
    let best = -Math.PI / 2, off = 0, score = Infinity;
    // on the line itself where there is room, else a little inside or outside it
    for (const d of [0, 14, -14, 26, -26]) for (let k = 0; k < 96; k++) {
      if (r + d < 26) continue;
      const a = -Math.PI / 2 + (k * Math.PI) / 48;
      const x = sx + Math.cos(a) * (r + d), y = sy + Math.sin(a) * (r + d), p = pill(x, y, g.km);
      let s = Math.hypot(x - m.W / 2, y - m.H * 0.4) + Math.abs(d) * 60;
      if (p.x0 < 4 || p.x1 > m.W - 4 || p.y0 < 4 || p.y1 > m.H - 4) s += 20000;
      for (const q of covers) if (meet(p, q)) s += 10000;
      for (const q of taken) {
        if (meet(p, q)) s += 5000;
        else for (let j = 1; j < 12; j++) if (meet(pill(sx + (x - sx) * j / 12, sy + (y - sy) * j / 12, g.km), q)) { s += 600; break; }
      }
      for (const q of towns) if (meet(p, q)) s += 3000;
      if (s < score) { score = s; best = a; off = d; }
    }
    g.off = off;
    return best;
  }

  private labelAt(g: Ring, k = g.k): [number, number] {
    const m = this.app.map, [sx, sy] = m.toScreen(g.x, g.y), r = (g.km * m.cam.s + (g.off ?? 0)) * k;
    return [sx + Math.cos(g.label) * r, sy + Math.sin(g.label) * r];
  }

  /** after a pan or zoom the distances find new places, once the map is still */
  private relabel() {
    const c = this.app.map.cam, at = `${c.x.toFixed(1)},${c.y.toFixed(1)},${c.s.toFixed(4)}`;
    if (at === this.labelled || this.phase !== 'ask' || !this.rings.length) return;
    this.labelled = at;
    window.clearTimeout(this.labelTimer);
    this.labelTimer = window.setTimeout(() => {
      if (this.phase !== 'ask') return;
      for (const r of this.rings) if (r.k >= 1) r.label = this.labelAngle(r);
      this.paint();
    }, 180);
  }

  private paint() {
    const c = this.canvas, m = this.app.map;
    if (!c) return;
    this.relabel();
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(m.W * dpr), H = Math.round(m.H * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; c.style.width = m.W + 'px'; c.style.height = m.H + 'px'; }
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, m.W, m.H);
    const [px, py] = m.toScreen(this.at[0], this.at[1]);
    if (this.veil > 0) {
      const R = Math.max(110, Math.min(m.W, m.H) * 0.3);
      const v = g.createRadialGradient(px, py, 0, px, py, Math.max(m.W, m.H));
      const e = Math.min(1, R / Math.max(m.W, m.H));
      v.addColorStop(0, 'rgba(3,10,16,0)');
      v.addColorStop(e * 0.45, `rgba(3,10,16,${0.12 * this.veil})`);
      v.addColorStop(e, `rgba(3,10,16,${0.66 * this.veil})`);
      v.addColorStop(1, `rgba(3,10,16,${0.8 * this.veil})`);
      g.fillStyle = v;
      g.fillRect(0, 0, m.W, m.H);
    }
    if (this.fall < 1) {
      this.rings.forEach((r, i) => {
        const [sx, sy] = m.toScreen(r.x, r.y);
        const f = this.fall, rad = r.km * m.cam.s * r.k * (1 - f);
        const x = sx + (px - sx) * f, y = sy + (py - sy) * f;
        const a = i === this.rings.length - 1 ? 1 : 0.55;
        g.lineWidth = 4.5; g.strokeStyle = `rgba(0,0,0,${0.3 * a})`;
        g.beginPath(); g.arc(x, y, Math.max(0, rad), 0, 7); g.stroke();
        g.lineWidth = 1.75; g.strokeStyle = `rgba(${GOLD},${a})`;
        g.beginPath(); g.arc(x, y, Math.max(0, rad), 0, 7); g.stroke();
        if (f > 0) return;
        g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.arc(sx, sy, 5.5, 0, 7); g.fill();
        g.fillStyle = `rgba(${GOLD},${a})`; g.beginPath(); g.arc(sx, sy, 3.5, 0, 7); g.fill();
        if (r.found || rad < 26) return;
        const [lx, ly] = this.labelAt(r);
        const text = `${roundKm(r.km * r.k).toLocaleString('en-GB')} km`;
        g.font = `700 14px ${this.font ||= getComputedStyle(document.documentElement).getPropertyValue('--ui') || 'sans-serif'}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        const w = g.measureText(text).width + 16;
        g.fillStyle = `rgba(9,24,35,${0.9 * Math.max(a, 0.8)})`;
        g.beginPath(); g.roundRect ? g.roundRect(lx - w / 2, ly - 12, w, 24, 12) : g.rect(lx - w / 2, ly - 12, w, 24); g.fill();
        g.lineWidth = 1; g.strokeStyle = `rgba(${GOLD},${0.6 * a})`; g.stroke();
        g.fillStyle = `rgba(${GOLD},${Math.max(a, 0.8)})`; g.fillText(text, lx, ly + 0.5);
      });
    }
    if (this.glow > 0) {
      if (this.bloom > 0 && this.bloom < 1) {
        g.lineWidth = 2; g.strokeStyle = `rgba(${GOLD},${0.8 * (1 - this.bloom)})`;
        g.beginPath(); g.arc(px, py, 8 + 70 * easeOut(this.bloom), 0, 7); g.stroke();
      }
      const h = g.createRadialGradient(px, py, 0, px, py, 34);
      h.addColorStop(0, `rgba(${GOLD},0.75)`); h.addColorStop(0.3, `rgba(${GOLD},0.28)`); h.addColorStop(1, `rgba(${GOLD},0)`);
      g.fillStyle = h; g.fillRect(px - 34, py - 34, 68, 68);
      g.fillStyle = '#fff6dc'; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(px, py, 5, 0, 7); g.fill(); g.stroke();
    }
    if (this.name && this.glow > 0) {
      // under its dot (the map writes town names above theirs), and never off the edge of a phone
      const w = (this.nameW ||= (this.name.firstElementChild as HTMLElement | null)?.offsetWidth || 0) / 2 + 10;
      const x = Math.max(w, Math.min(m.W - w, px));
      this.name.style.transform = `translate(${x.toFixed(1)}px, ${py.toFixed(1)}px)`;
    }
  }
}
