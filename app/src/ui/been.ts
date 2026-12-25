// "Places I've been": the visitor marks places on their pages, in a view of its own by tapping them, or through
// search; marked land lights up in gold over the dark map, and the whole can be sent as a picture.
//
// Everything stays in this browser (localStorage, one list of places). Nothing about it goes into an address, a
// link or the statistics; the link that goes with the picture, /been, only invites somebody to make their own.
import { bus, state } from '../state';
import { esc } from '../format';
import type { City } from '../types';
import type { App } from './app';
import { $, leave, tween } from './dom';
import { outline } from './homecoming';
import { mapPicture } from './mapcard';
import { coarsePointer, reducedMotion, storeGet, storeSet } from './prefs';
import { deliver, making, siteRoot, type Made } from './share';
import { citySpot, contested, type Spot } from './spot';
import { parseTown, townKey } from './towns';
import './been.css';

const KEY = 'scc.been.v1';

/** a city is remembered by the square it stands on (names and numbers may change with the data), a town by name
 *  and position */
const keyOf = (app: App, s: Spot) => (s.city ? app.d.ids[s.hex] : townKey(s.town!));

function read(): string[] | null {
  const raw = storeGet(KEY);
  if (raw == null) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length < 80))].slice(0, 5000) : [];
  } catch { return []; }
}

/** "14 places in 3 countries". On disputed ground no country can be counted without taking a side, so there the
 *  countries are only given when every party to the dispute is among them anyway. */
export function countOf(app: App, all: Spot[]): { places: string; countries: string } {
  const d = app.d, land = new Set<string>();
  const parties = new Set<string>();
  for (const s of all) {
    if (!contested(d, s.hex)) { land.add(d.countryName(s.country)); continue; }
    const z = d.meta.disputes[d.dispute[s.hex]];
    for (const p of [z.administered_by, ...(z.claimed_by || [])]) if (p) parties.add(p);
  }
  const known = land.size > 0 && [...parties].every((p) => land.has(p));
  const one = [...land][0] || '';
  return {
    places: `${all.length.toLocaleString('en-US')} ${all.length === 1 ? 'place' : 'places'}`,
    countries: !known ? '' : land.size > 1 ? `${land.size} countries` : one === 'Maldives' ? 'the Maldives' : one,
  };
}

/** the two places farthest apart, north or west first: "From Leh to Kandy" */
export function reach(all: Spot[]): [Spot, Spot] | null {
  let best: [Spot, Spot] | null = null, far = 0;
  for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) {
    const k = (all[a].x - all[b].x) ** 2 + (all[a].y - all[b].y) ** 2;
    if (k > far) { far = k; best = [all[a], all[b]]; }
  }
  if (!best) return null;
  const [p, q] = best;
  const first = Math.abs(p.y - q.y) >= Math.abs(p.x - q.x) ? p.y > q.y : p.x < q.x;
  return first ? [p, q] : [q, p];
}

interface Dot { spot: Spot; x: number; y: number; on: boolean; label?: [number, number, number, number] }

export class Been {
  on = false;
  private keys: string[];
  /** false: the browser does not let the site remember */
  private kept = true;
  private spots = new Map<string, Spot | null>();
  private land: Path2D | null = null;
  private around: Path2D | null = null;
  private all: Spot[] | null = null;
  private dots: Dot[] = [];
  private widths = new Map<string, number>();
  private card: HTMLElement | null = null;
  private last: { spot: Spot; added: boolean } | null = null;
  private ring: { x: number; y: number; t: number } | null = null;
  private down: [number, number] = [0, 0];
  private made: Made | null = null;
  private timer = 0;
  private labels = true;

  constructor(private app: App) {
    this.keys = read() ?? [];
    bus.on('frame', () => this.frame());
    app.map.canvas.addEventListener('pointerdown', (e) => { const r = app.map.canvas.getBoundingClientRect(); this.down = [e.clientX - r.left, e.clientY - r.top]; }, { capture: true, passive: true });
    // the same map open in another tab
    window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) { this.keys = read() ?? []; this.changed(); } });
  }

  // ---------------------------------------------------------------- the list
  private spotOf(k: string): Spot | null {
    let s = this.spots.get(k);
    if (s === undefined) {
      const d = this.app.d, i = d.indexById(k), c = i >= 0 ? d.cityRef(d.city[i]) : undefined;
      s = c ? citySpot(d, c) : parseTown(this.app, k);
      this.spots.set(k, s);
    }
    return s;
  }
  /** every marked place the map knows */
  get places(): Spot[] { return (this.all ??= this.keys.map((k) => this.spotOf(k)).filter((s): s is Spot => !!s)); }
  has(s: Spot): boolean { return this.keys.includes(keyOf(this.app, s)); }

  /** mark (true) or unmark a place; returns whether that changed anything */
  set(s: Spot, on: boolean): boolean {
    // another tab may have added places since
    if (this.kept) this.keys = read() ?? this.keys;
    const k = keyOf(this.app, s), had = this.keys.includes(k);
    if (had !== on) {
      this.keys = on ? [...this.keys, k] : this.keys.filter((x) => x !== k);
      this.spots.set(k, s);
      this.kept = storeSet(KEY, this.keys.length ? JSON.stringify(this.keys) : null);
    }
    this.changed();
    return had !== on;
  }

  private changed() {
    this.land = this.around = this.all = null;
    if (!this.on) return;
    this.renderCard();
    this.app.map.invalidate();
    this.prepareSoon();
  }

  // ---------------------------------------------------------------- on a place's page
  /** the toggle beside Send */
  button(s: Spot): string {
    const on = this.has(s);
    return `<button type="button" class="been-btn" data-been aria-pressed="${on}">${CHECK}<span>I’ve been here</span></button>`;
  }
  row(s: Spot): string { return `<button type="button" class="been-row" data-been-map${this.has(s) ? '' : ' hidden'}>See your map →</button>`; }

  toggleOnPage(s: Spot) {
    const on = !this.has(s);
    this.set(s, on);
    $('#panel [data-been]')?.setAttribute('aria-pressed', String(on));
    const row = document.querySelector('#panel [data-been-map]') as HTMLElement | null;
    if (row) row.hidden = !on;
  }

  // ---------------------------------------------------------------- the view
  /** `invited`: somebody sent their map, and this is the visitor's turn */
  open(invited = false) {
    if (this.on) return;
    const a = this.app, m = a.map;
    void a.closePanels();
    if (state.lens || a.eras.active || a.monsoon.active) void a.setLens(null);
    this.labels = m.showLabels;
    this.on = true;
    this.last = null;
    m.ancient = true; m.showLabels = false;
    state.hover = -1;
    $('#tooltip').hidden = true;
    a.hideWelcome();
    a.facts.hide(false);
    document.body.classList.add('been-on');
    document.body.classList.remove('been-off');
    const el = document.createElement('section');
    el.className = 'been-card card';
    el.setAttribute('aria-label', 'Places you’ve been');
    el.innerHTML = `<div class="bn-top"><h2 tabindex="-1"></h2><button type="button" class="bn-x" aria-label="Close your map">✕</button></div>
      <p class="bn-said" role="status" aria-live="polite"></p>
      <div class="bn-do"><button type="button" class="send-btn" data-bn-send>Send my map</button><small></small></div>`;
    $('#app').appendChild(el);
    this.card = el;
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('.bn-x')) this.close();
      else if (t.closest('[data-bn-undo]') && this.last) { const { spot, added } = this.last; this.mark(spot, !added, true); }
      else if (t.closest('[data-bn-send]')) void this.send();
    });
    this.renderCard(invited);
    const inp = $('#search-input') as HTMLInputElement;
    inp.value = '';
    inp.placeholder = 'Add a place…';
    if (!a.automated) ($('h2', el) as HTMLElement).focus({ preventScroll: true });
    this.frameAll();
    a.syncURL();
    this.prepareSoon();
  }

  close() {
    if (!this.on) return;
    const m = this.app.map;
    this.on = false;
    window.clearTimeout(this.timer);
    m.ancient = false; m.showLabels = this.labels;
    if (this.card) leave(this.card);
    this.card = null;
    this.dots = [];
    document.body.classList.remove('been-on');
    document.body.classList.add('been-off');
    window.setTimeout(() => document.body.classList.remove('been-off'), 400);
    ($('#search-input') as HTMLInputElement).placeholder = 'Find your city or town…';
    this.app.syncURL();
    m.invalidate();
  }

  /** the whole land above the card */
  private frameAll() {
    const a = this.app, m = a.map, narrow = m.W <= 820;
    const [x0, x1, y0, y1] = a.scopeBox(!this.places.some((s) => s.country === 'MDV'));
    const top = narrow ? 118 : 66, r = this.card?.getBoundingClientRect();
    const bottom = (narrow ? Math.max(120, m.H - (r?.top ?? m.H - 170)) : 24) + 8, side = narrow ? 8 : 40;
    const s = Math.min((m.W - side * 2) / (x1 - x0 + 20), Math.max(120, m.H - top - bottom) / (y1 - y0 + 20));
    void m.flyTo((x0 + x1) / 2, (y0 + y1) / 2 + (top - bottom) / 2 / s, s, 900);
  }

  private renderCard(invited = false) {
    const el = this.card;
    if (!el) return;
    const all = this.places, n = all.length;
    const { places, countries } = countOf(this.app, all);
    ($('h2', el) as HTMLElement).textContent = !n ? (invited ? 'Now light up yours' : 'Where have you been?')
      : n === 1 ? `You’ve been to ${all[0].name}` : `You’ve been to ${places}${countries ? ` in ${countries}` : ''}`.replace(/(\d) (?=\p{L})/gu, '$1\u00a0');
    const said = $('.bn-said', el), l = this.last;
    said.innerHTML = l ? `<b>${esc(l.spot.name)}</b> ${l.added ? 'is on your map.' : 'is off your map.'} <button type="button" data-bn-undo>Undo</button>`
      : `${coarsePointer() ? 'Tap' : 'Click'} the places you know, or search for them.`;
    ($('[data-bn-send]', el) as HTMLElement).hidden = !n;
    ($('small', el) as HTMLElement).textContent = this.kept ? 'Kept in this browser only. Nobody else can see it.'
      : 'This browser doesn’t let the site remember, so your map lasts until you close the page.';
  }

  /** mark or unmark in the view, and show where */
  mark(s: Spot, on: boolean, undo = false) {
    const did = this.set(s, on);
    if (undo) this.last = null; else if (did || on) this.last = { spot: s, added: on };
    this.ring = on ? { x: s.x, y: s.y, t: performance.now() } : null;
    if (on && !reducedMotion()) void tween(650, () => this.app.map.invalidate());
    this.renderCard();
    const [x, y] = this.app.map.toScreen(s.x, s.y), m = this.app.map;
    if (on && (x < 0 || y < 50 || x > m.W || y > m.H)) this.frameAll();
  }

  /** a tap on the map while the view is on: true when it was taken */
  tap(): boolean {
    if (!this.on) return false;
    const [x, y] = this.down, m = this.app.map;
    const named = this.dots.find((o) => o.label && x >= o.label[0] - 5 && x <= o.label[2] + 5 && y >= o.label[1] - 7 && y <= o.label[3] + 7);
    if (named) { this.mark(named.spot, !named.on); return true; }
    const near = this.dots.map((o) => ({ o, k: Math.hypot(o.x - x, o.y - y) })).filter((v) => v.k < 26).sort((a, b) => a.k - b.k);
    // on its own land, zoomed in, a tap need not be near the centre
    if (!near.length) {
      const [wx, wy] = m.toWorld(x, y), i = this.app.d.pick(wx, wy);
      const c = i >= 0 && m.R >= 9 ? this.app.d.cityRef(this.app.d.owner[i]) : undefined;
      if (c) { const s = citySpot(this.app.d, c); this.mark(s, !this.has(s)); }
      return true;
    }
    // several places under one finger: come closer instead of guessing
    if (near.length > 1 && near[1].k - near[0].k < 10 && m.cam.s < 3) {
      const [wx, wy] = m.toWorld(x, y);
      void m.flyTo(wx, wy, m.cam.s * 2.6, 450);
      return true;
    }
    this.mark(near[0].o.spot, !near[0].o.on);
    return true;
  }

  // ---------------------------------------------------------------- drawing
  private paths() {
    if (this.land) return;
    const hexes = new Set<number>();
    for (const s of this.places) for (const i of s.hexes) hexes.add(i);
    const land = new Path2D();
    for (const p of outline(this.app, [...hexes])) { for (let k = 0; k < p.length; k += 2) if (k) land.lineTo(p[k], p[k + 1]); else land.moveTo(p[k], p[k + 1]); land.closePath(); }
    const around = new Path2D();
    around.rect(-20000, -20000, 40000, 40000);
    around.addPath(land);
    this.land = land; this.around = around;
  }

  private frame() {
    if (!this.on) return;
    const a = this.app, m = a.map, ctx = m.ctx, s = m.cam.s;
    // something else took the map (a lens, the tour, a film)
    if (state.lens || a.eras.active || a.monsoon.active || a.tour.active || a.onboarding.active) { queueMicrotask(() => this.close()); return; }
    this.paths();
    const marked = this.places;
    ctx.save();
    // in map kilometres: the outlines are made once, not per frame
    const [tx, ty] = m.toScreen(0, 0);
    ctx.setTransform(m.dpr * s, 0, 0, -m.dpr * s, m.dpr * tx, m.dpr * ty);
    ctx.fillStyle = 'rgba(4, 12, 20, 0.7)';
    ctx.fill(this.around!, 'evenodd');
    if (marked.length) {
      ctx.fillStyle = 'rgba(255, 205, 96, 0.2)'; ctx.fill(this.land!, 'evenodd');
      ctx.lineJoin = 'round';
      const w = Math.max(1, Math.min(4.5, m.R * 0.15));
      for (const [k, c] of ([[6, 'rgba(255, 196, 84, 0.14)'], [3, 'rgba(255, 206, 104, 0.26)'], [1, '#ffe08c']] as [number, string][]).slice(marked.length > 150 ? 1 : 0)) { ctx.lineWidth = w * k / s; ctx.strokeStyle = c; ctx.stroke(this.land!); }
    }
    ctx.setTransform(m.dpr, 0, 0, m.dpr, 0, 0);
    this.stars(ctx, marked);
    const r = this.ring;
    if (r && !reducedMotion()) {
      const t = (performance.now() - r.t) / 650;
      if (t < 1) {
        const [x, y] = m.toScreen(r.x, r.y);
        ctx.beginPath(); ctx.arc(x, y, 6 + 40 * (1 - (1 - t) ** 3), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 224, 140, ${(1 - t).toFixed(2)})`; ctx.lineWidth = 2.5; ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** a point for every city (a tap marks it), a light for every marked place, and as many names as fit */
  private stars(ctx: CanvasRenderingContext2D, marked: Spot[]) {
    const m = this.app.map, dots: Dot[] = [];
    const lit = new Set<number>();
    const seen = (x: number, y: number) => x > -40 && y > -40 && x < m.W + 40 && y < m.H + 40;
    const byPop = (a: Spot, b: Spot) => (b.city?.pop || 0) - (a.city?.pop || 0);
    for (const s of [...marked].sort(byPop)) { if (s.city) lit.add(s.city.id); const [x, y] = m.toScreen(s.x, s.y); if (seen(x, y)) dots.push({ spot: s, x, y, on: true }); }
    for (const c of this.cities()) { if (lit.has(c.id)) continue; const [x, y] = m.toScreen(c.x, c.y); if (seen(x, y)) dots.push({ spot: this.spotFor(c), x, y, on: false }); }
    ctx.fillStyle = 'rgba(243, 232, 205, 0.5)';
    ctx.beginPath();
    for (const o of dots) if (!o.on) { const r = Math.min(3, 0.9 + m.cam.s * 1.6); ctx.moveTo(o.x + r, o.y); ctx.arc(o.x, o.y, r, 0, Math.PI * 2); }
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    const R = Math.max(7, Math.min(26, m.R * 1.6));
    for (const o of dots) if (o.on) ctx.drawImage(light(), o.x - R, o.y - R, R * 2, R * 2);
    ctx.globalCompositeOperation = 'source-over';
    // names: marked places first, then the best known
    const size = m.W <= 820 ? 12.5 : 13.5;
    ctx.font = `700 ${size}px Cinzel, Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    const taken: [number, number, number, number][] = [];
    const cells = new Map<string, number[]>();
    const over = (b: [number, number, number, number]) => {
      for (let gx = Math.floor(b[0] / 120); gx <= Math.floor(b[2] / 120); gx++) for (let gy = Math.floor(b[1] / 40); gy <= Math.floor(b[3] / 40); gy++)
        for (const k of cells.get(`${gx},${gy}`) ?? []) { const t = taken[k]; if (b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]) return true; }
      return false;
    };
    const put = (b: [number, number, number, number]) => {
      const k = taken.push(b) - 1;
      for (let gx = Math.floor(b[0] / 120); gx <= Math.floor(b[2] / 120); gx++) for (let gy = Math.floor(b[1] / 40); gy <= Math.floor(b[3] / 40); gy++) { const q = `${gx},${gy}`; if (cells.has(q)) cells.get(q)!.push(k); else cells.set(q, [k]); }
    };
    for (const o of dots) {
      const name = o.spot.name;
      let w = this.widths.get(name + size);
      if (w == null) this.widths.set(name + size, w = ctx.measureText(name).width);
      const gap = o.on ? 9 : 6;
      const box: [number, number, number, number] = [o.x - w / 2, o.y - gap - size, o.x + w / 2, o.y - gap + 3];
      const air = o.on ? 3 : 9;
      if (box[1] < 0 || over([box[0] - air, box[1] - air, box[2] + air, box[3] + air])) continue;
      put(box);
      o.label = box;
      ctx.strokeStyle = 'rgba(4, 13, 21, 0.85)'; ctx.lineWidth = 4;
      ctx.strokeText(name, o.x, o.y - gap);
      ctx.fillStyle = o.on ? '#ffdf8f' : 'rgba(243, 232, 205, 0.72)';
      ctx.fillText(name, o.x, o.y - gap);
    }
    this.dots = dots;
  }

  private sorted: City[] | null = null;
  private cities() { return (this.sorted ??= [...this.app.d.cities].sort((a, b) => Number(b.capital === 'national') - Number(a.capital === 'national') || (b.pop || 0) - (a.pop || 0))); }
  private spotsOf = new Map<number, Spot>();
  private spotFor(c: City) { let s = this.spotsOf.get(c.id); if (!s) this.spotsOf.set(c.id, s = citySpot(this.app.d, c)); return s; }

  // ---------------------------------------------------------------- sending
  private words() {
    const all = this.places, { places, countries } = countOf(this.app, all), ends = reach(all);
    const n = all.length;
    return {
      big: n === 1 ? all[0].name : places,
      small: n > 1 ? countries && `in ${countries}` : '',
      line: n === 1 ? 'Where my map begins.' : n === 2 ? `${ends![0].name} and ${ends![1].name}.` : `From ${ends![0].name} to ${ends![1].name}.`,
      text: n === 1 ? `I’ve been to ${all[0].name}. Where have you been?` : `I’ve been to ${places}${countries ? ` in ${countries}` : ''}. Where have you been?`,
    };
  }
  /** the picture is made while nobody waits */
  private prepareSoon() {
    window.clearTimeout(this.timer);
    if (this.places.length) this.timer = window.setTimeout(() => { if (this.on) this.picture(); }, 900);
  }
  private picture(): Made {
    const key = this.keys.join('|');
    if (this.made?.key !== key) this.made = making(key, mapPicture(this.app, this.places, this.words()));
    return this.made!;
  }
  private send() {
    if (!this.places.length) return;
    return deliver({ name: 'My map', heading: 'Send my map', text: this.words().text, url: `${siteRoot()}been`, made: this.picture() });
  }
}

const CHECK = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="10" cy="10" r="8.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path class="bn-tick" d="m6 10.3 2.8 2.8L14.2 7.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

let glow: HTMLCanvasElement | null = null;
/** the light of one marked place */
export function light(): HTMLCanvasElement {
  if (glow) return glow;
  glow = document.createElement('canvas');
  glow.width = glow.height = 64;
  const c = glow.getContext('2d')!, g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255, 246, 214, 1)'); g.addColorStop(0.16, 'rgba(255, 222, 140, 0.75)'); g.addColorStop(0.45, 'rgba(255, 190, 80, 0.2)'); g.addColorStop(1, 'rgba(255, 180, 60, 0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  return glow;
}
