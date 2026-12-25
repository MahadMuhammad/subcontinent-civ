// "Today": what a returning visitor finds on the map instead of the intro film (main.ts decides who is returning),
// and the same card for a place a friend sent (?clue=17) or a door on a city page (ui/door.ts).
//
// Today's place: one line about somewhere in the seven countries, the same for everyone on a date (ui/places.ts).
// Touch the map to guess, or type a town; up to three touches, then it is shown. "Tell me" is there from the start.
// Nothing is counted against anybody: no score, streak, countdown or reminder. The map side is ui/place.ts.
//
// The card is not modal and never takes focus: it is a labelled region placed first in the tab order (index.html).
// While it asks, a tap on the map is a guess; drags, pinches, the wheel and the map keys still move the map. It goes
// away on ✕ / Esc, when anything else opens, or on its own if it is left alone.
import type { App } from './app';
import type { City } from '../types';
import type { Insets } from '../map/frame';
import { esc } from '../format';
import { coarsePointer, reducedMotion, storeJSON, storeSet } from './prefs';
import { PlaceMap, roundKm, windFrom, type Guess } from './place';
import { localDay, placeById, placeOfDay, type Place } from './places';
import { anniversaryFor } from './anniversaries';
import { startDoors } from './door';
import { sharePlace } from './place-share';
import './today.css';
import './place.css';

/** how long an untouched card stays up (time while hovered, focused or recently touched does not count) */
const AUTO_HIDE_MS = 45000;
/** keys that never count as leaving: Tab to reach the card, the keys that move the map, modifiers and media keys */
const PASSIVE_KEY = /^(Tab|Shift|Control|Alt|AltGraph|Meta|OS|CapsLock|NumLock|ScrollLock|ContextMenu|Dead|Unidentified|Process|m|M|Arrow\w+|\+|=|-|_|0|F\d{1,2}|Audio\w*|Media\w*|Volume\w*)$/;
/** today's round, so that a second visit on the same day finds it as it was left */
const DAY_KEY = 'scc.place.v1';
/** places already shown to this visitor, so that a door leads somewhere new (nothing on screen counts them) */
const SHOWN_KEY = 'scc.places.shown.v1';

type Mode = 'today' | 'friend' | 'door';
interface DayStore { day: number; id: number; km: number[]; found: boolean; done: boolean }

export class Today {
  private el: HTMLElement | null = null;
  private mode: Mode = 'today';
  private place: Place | null = null;
  readonly map: PlaceMap;
  private cam: { x: number; y: number; s: number } | null = null;
  private timer = 0;
  private shownFor = 0;
  private lastTick = 0;
  private hovered = false;
  private focused = false;
  private touchedAt = -Infinity;
  private armed = false;
  private wired = false;
  private kept: number[] = [];

  constructor(private app: App) { this.map = new PlaceMap(app); this.map.insets = () => this.insets(); startDoors(app); }

  get visible(): boolean { return !!this.el && !this.el.hidden; }
  /** ?clue= while a sent place is open (App.syncURL) */
  get param(): string | null { return this.visible && this.mode === 'friend' && this.place ? String(this.place.id) : null; }

  /** the card on a return visit; does nothing when the visitor is busy with something else */
  async show(): Promise<void> {
    if (this.busy()) return;
    this.ask(placeOfDay(), 'today');
  }

  /** asked for (☰, the end of the tour) */
  open() { this.clear(); this.ask(placeOfDay(), 'today'); }

  /** a place sent by a friend; false when there is no such place */
  openSent(id: number): boolean {
    const p = placeById(id);
    if (!p) return false;
    this.ask(p, p === placeOfDay() ? 'today' : 'friend');
    return true;
  }

  /** a door on a city page: a ring grows from the city to the place, which is then shown */
  openDoor(p: Place, from: City) {
    this.clear();
    this.ask(p, 'door', false);
    // the city and the whole ring round it
    const [x, y] = this.map.spot, r = Math.max(150, Math.hypot(x - from.x, y - from.y)) * 1.08;
    void this.app.map.frame({ box: [from.x - r, from.y - r, from.x + r, from.y + r] }, { insets: this.insets(), ms: 900 }).then(() => {
      if (this.place === p && this.visible) void this.map.ringFrom(from.x, from.y);
    });
  }

  wasShown(p: Place): boolean { return this.shownIds().includes(p.id); }

  private clear() {
    const a = this.app;
    a.closeCompare();
    if (a.pedia.isOpen) a.pedia.close();
    if (a.panel) a.closePanels();
  }

  private shownIds(): number[] {
    if (this.kept.length) return this.kept;
    const v = storeJSON<{ ids?: unknown }>(SHOWN_KEY, {}).ids;
    return (this.kept = Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number') : []);
  }

  private busy(): boolean {
    const a = this.app, b = document.body.classList;
    const ae = document.activeElement as HTMLElement | null;
    return a.automated || a.tour.active || a.onboarding.active || b.contains('panel-open') || b.contains('pedia-open') || b.contains('cmp-open')
      || (!!ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA'));
  }

  // ------------------------------------------------------------------ the question
  private ask(p: Place, mode: Mode, frame = true) {
    const a = this.app, el = document.getElementById('welcome');
    if (!el) return;
    this.map.stop();
    this.el = el; this.place = p; this.mode = mode;
    const day = localDay();
    const kept = mode === 'today' ? storeJSON<Partial<DayStore>>(DAY_KEY, {}) : {};
    const done = kept.day === day && kept.id === p.id && !!kept.done;
    el.className = `today card ui${mode === 'door' ? ' td-door' : ''}`;
    el.setAttribute('role', 'region');
    el.setAttribute('aria-labelledby', 'td-h');
    el.removeAttribute('aria-label');
    const date = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date());
    const title = mode === 'today' ? `Today’s place <span>· ${esc(date)}</span>` : mode === 'friend' ? 'Where is this?' : 'One more door';
    const prog = a.onboarding.progress, seen = prog.total > 0 && prog.seen >= prog.total;
    el.innerHTML = `<div class="td-head"><h2 class="td-k" id="td-h">${title}</h2>
        <button type="button" class="td-x" aria-label="Close">✕</button></div>
      <p class="td-line">${esc(p.line)}</p>
      <div class="td-body">
        <p class="td-hint">Where would you point? <b>${coarsePointer() ? 'Touch' : 'Click'} the map.</b></p>
        <div class="td-acts"><button type="button" class="td-tell">Tell me</button><button type="button" class="td-type" aria-expanded="false" aria-controls="td-guess">Type a town instead</button></div>
        <div class="td-guess" id="td-guess" hidden><input id="td-in" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="A town or city" aria-label="Your guess: a town or city" role="combobox" aria-expanded="false" aria-controls="td-list" aria-autocomplete="list"><ul id="td-list" role="listbox" aria-label="Towns" hidden></ul></div>
      </div>
      ${prog.total && mode === 'today' ? `<button type="button" class="td-film"><span class="td-play" aria-hidden="true">▶</span><span class="td-film-t"><b>${seen ? 'Watch the films again' : 'Watch a film you haven’t seen'}</b>
        <small>${seen ? `You have seen all ${prog.total}` : `${prog.seen} of ${prog.total} seen`}</small></span></button>` : ''}`;
    this.wire(el);
    this.hovered = false; this.focused = false;
    el.hidden = false;
    document.body.classList.add('today-on');
    document.body.style.setProperty('--td-h', `${el.offsetHeight}px`);
    if (!reducedMotion()) { void el.offsetWidth; el.classList.add('td-in'); }
    const pop = document.getElementById('popup');
    if (pop) pop.hidden = true;
    const c = a.map.cam;
    this.cam = { x: c.x, y: c.y, s: c.s };
    this.map.watch = mode === 'door';
    this.map.start(p, {
      touched: () => { this.cam = null; el.classList.add('td-small'); },
      ring: (g, n) => this.afterRing(g, n),
      shown: (found) => this.reveal(found),
    });
    if (done) {
      this.cam = null;
      this.map.settle();
      this.paintShown(!!kept.found, true);
    } else if (frame) {
      // all seven countries, Sri Lanka and the Maldives included, in the part of the map the card leaves free
      void a.map.frame({ box: this.lands() }, { insets: this.insets(), ms: 900 }).then(() => { const v = a.map.cam; this.framed = { x: v.x, y: v.y, s: v.s }; });
      a.announce(`${mode === 'today' ? 'Today’s place' : 'Where is this?'} ${p.line} Type a town to guess, or ask to be told.`);
    }
    this.arm();
  }

  private framed: { x: number; y: number; s: number } | null = null;
  /** the card is gone and the map still stands beside it: whatever opens next may put the whole land right again */
  leftAsFramed(): boolean {
    const f = this.framed, c = this.app.map.cam;
    return !!f && !document.body.classList.contains('today-on') && f.x === c.x && f.y === c.y && f.s === c.s;
  }

  /** the seven countries; a little inside their edges, because map.frame() leaves a margin of its own */
  private lands(): [number, number, number, number] {
    const [x0, x1, y0, y1] = this.app.scopeBox();
    const dx = (x1 - x0) * 0.05, dy = (y1 - y0) * 0.05;
    return [x0 + dx, y0 + dy, x1 - dx, y1 - dy];
  }

  /** px of the map the card covers: from below on phones, from the left on wide screens, from the right in landscape */
  private insets(): Partial<Insets> {
    const m = this.app.map.canvas.getBoundingClientRect(), r = this.el?.getBoundingClientRect();
    if (!r || !r.height) return {};
    // (offset* ignores the card's entrance animation)
    if (r.width > m.width * 0.6) {
      // the "Disputed" note stands on the card (place.css), and the Maldives stay above the note
      const note = document.getElementById('legend')?.getBoundingClientRect();
      return { bottom: Math.round(m.bottom - r.top) + 6 + (note?.height ? Math.round(note.height) + 6 : 0) };
    }
    if (r.left + r.width / 2 < m.left + m.width / 2) return { left: Math.round(r.right - m.left) };
    const s = document.getElementById('search')?.getBoundingClientRect();
    return { right: Math.round(m.right - r.left), ...(s?.height ? { top: Math.round(s.bottom - m.top) } : {}) };
  }

  private afterRing(g: Guess, n: number) {
    const km = roundKm(g.km).toLocaleString('en-GB'), from = g.from ? esc(g.from) : 'there';
    this.paintAsked(n === 1
      ? `<b>It is somewhere on this ring.</b> About ${km} km from ${g.from ? from : 'where you pointed'}. Try again.`
      : `<b>It is where the rings cross.</b> About ${km} km from ${from}.`);
    const [px, py] = this.map.spot;
    // the ring says this to the eye; a screen reader hears the direction instead
    this.app.announce(`About ${km} kilometres to the ${windFrom(g.x, g.y, px, py)}${g.from ? ` of ${g.from}` : ''}. Guess again, or ask to be told.`);
    this.keep(false, false);
  }

  private paintAsked(html: string) {
    const h = this.el?.querySelector('.td-hint');
    if (h) h.innerHTML = html;
  }

  // ------------------------------------------------------------------ the answer
  private reveal(found: boolean) {
    const p = this.place!;
    this.keep(found, true);
    if (!this.wasShown(p)) { this.kept = [...this.shownIds(), p.id]; storeSet(SHOWN_KEY, JSON.stringify({ ids: this.kept })); }
    this.paintShown(found, false);
    this.app.announce(`${p.name}, ${p.where}. ${p.told}`);
  }

  private paintShown(found: boolean, again: boolean) {
    const el = this.el, p = this.place;
    if (!el || !p) return;
    const a = this.app;
    const last = this.map.rings[this.map.rings.length - 1];
    const well = !found ? '' : last && last.km > 100 && !last.from ? 'It was right under your finger.' : last?.from ? 'Yes, there.' : 'You pointed right at it.';
    const c = p.open.type === 'city' ? a.d.cityById.get(p.open.id) : undefined;
    const [x, y] = this.map.spot;
    const off = c ? Math.hypot(c.x - x, c.y - y) : 0;
    const step = !c ? `Step into ${esc(a.d.wonders.find((w) => w.id === p.open.id)?.name || p.name)}` : off < 20 ? `Step into ${esc(off < 8 ? p.name : c.name)}` : `Open ${esc(c.name)}, ${roundKm(off).toLocaleString('en-GB')} km away`;
    const ann = this.mode === 'today' ? anniversaryFor() : null;
    el.classList.add('td-small', 'td-shown');
    (el.querySelector('.td-body') as HTMLElement).innerHTML = `<h3 class="td-name" tabindex="-1">${esc(p.name)}<small>${esc(p.where)}</small></h3>
      <p class="td-told">${well && !again ? `<b>${well}</b> ` : ''}${esc(p.told)} <a class="td-more" href="${esc(p.src)}" target="_blank" rel="noopener noreferrer">Read more<span aria-hidden="true"> ↗</span></a></p>
      <div class="td-acts"><button type="button" class="td-step">${step} <span aria-hidden="true">→</span></button><button type="button" class="td-send">Send to a friend</button></div>
      ${ann ? `<p class="td-ann">${esc(ann.text)} <button type="button" class="td-ann-go">See it →</button></p>` : ''}
      ${this.mode === 'today' ? '<p class="td-tmrw">Another place tomorrow.</p>' : ''}`;
    if (!again && !reducedMotion()) { el.classList.remove('td-turn'); void el.offsetWidth; el.classList.add('td-turn'); }
    const ae = document.activeElement;
    // the control that was used is gone: keep a keyboard visitor in the card
    if (this.focused || (ae === document.body && this.usedCard)) (el.querySelector('.td-name') as HTMLElement).focus({ preventScroll: true });
    this.usedCard = false;
    (el as HTMLElement & { _ann?: typeof ann })._ann = ann;
  }

  /** the round is being played from inside the card (keyboard, typed guess) */
  private usedCard = false;

  private keep(found: boolean, done: boolean) {
    if (this.mode !== 'today' || !this.place) return;
    const s: DayStore = { day: localDay(), id: this.place.id, km: this.map.rings.map((r) => roundKm(r.km)), found, done };
    storeSet(DAY_KEY, JSON.stringify(s));
  }

  private step() {
    const p = this.place;
    if (!p) return;
    this.cam = null;
    this.hide(false);
    this.app.go({ type: p.open.type, id: p.open.id }, true);
  }

  private send(btn: HTMLElement) {
    const p = this.place;
    if (!p) return;
    const day = storeJSON<Partial<DayStore>>(DAY_KEY, {});
    const here = this.map.rings.map((r) => ({ km: roundKm(r.km), found: r.found }));
    const kept = !here.length && this.mode === 'today' && day.id === p.id && day.day === localDay() ? (day.km || []).map((km, i, l) => ({ km, found: !!day.found && i === l.length - 1 })) : here;
    void sharePlace(this.app, p, this.mode === 'door' ? [] : kept, btn);
  }

  // ------------------------------------------------------------------ typed guesses
  private matches(): City[] {
    const v = (this.el?.querySelector('#td-in') as HTMLInputElement | null)?.value || '';
    return v.trim().length < 2 ? [] : this.app.cityMatches(v).slice(0, 5).map((m) => m.c);
  }

  private pick = -1;
  private list(show = true) {
    const inp = this.el?.querySelector('#td-in') as HTMLInputElement | null, ul = this.el?.querySelector('#td-list') as HTMLElement | null;
    if (!inp || !ul) return;
    const hits = show ? this.matches() : [];
    this.pick = Math.min(this.pick, hits.length - 1);
    ul.innerHTML = hits.map((c, i) => `<li id="td-o${i}" role="option" aria-selected="${i === this.pick}" data-c="${c.id}">${esc(c.name)} <small>${esc(this.app.d.countryName(c.country))}</small></li>`).join('')
      || (show && inp.value.trim().length > 2 ? '<li class="td-none">No such town on this map. Try one nearby.</li>' : '');
    ul.hidden = !ul.innerHTML;
    inp.setAttribute('aria-expanded', String(hits.length > 0));
    if (this.pick >= 0) inp.setAttribute('aria-activedescendant', `td-o${this.pick}`); else inp.removeAttribute('aria-activedescendant');
  }

  private typed(c: City | undefined) {
    if (!c || !this.map.asking) return;
    const inp = this.el?.querySelector('#td-in') as HTMLInputElement | null;
    if (inp) inp.value = '';
    this.pick = -1;
    this.list(false);
    this.usedCard = true;
    void this.map.guess(c.x, c.y, false, c.name);
  }

  // ------------------------------------------------------------------ wiring
  private wire(el: HTMLElement) {
    el.onclick = (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('.td-x')) { this.hide(); return; }
      if (t.closest('.td-film')) { this.cam = null; this.hide(false); void this.app.onboarding.playUnseen(); return; }
      if (t.closest('.td-tell')) { this.usedCard = true; this.cam = null; void this.map.reveal(); return; }
      if (t.closest('.td-type')) {
        const g = el.querySelector('.td-guess') as HTMLElement, b = t.closest('.td-type') as HTMLElement;
        g.hidden = !g.hidden;
        b.setAttribute('aria-expanded', String(!g.hidden));
        if (!g.hidden) (el.querySelector('#td-in') as HTMLElement).focus({ preventScroll: true });
        return;
      }
      if (t.closest('.td-step')) { this.step(); return; }
      if (t.closest('.td-send')) { this.send(t.closest('.td-send') as HTMLElement); return; }
      const ann = (el as HTMLElement & { _ann?: { open: { type: string; id: number } } | null })._ann;
      if (t.closest('.td-ann-go') && ann) { this.cam = null; this.hide(false); this.app.go(ann.open as Place['open'], true); return; }
      const o = t.closest('[data-c]') as HTMLElement | null;
      if (o) this.typed(this.app.d.cityById.get(+o.dataset.c!));
    };
    el.oninput = () => { this.pick = -1; this.list(); };
    el.onkeydown = (e) => {
      const inp = (e.target as HTMLElement).id === 'td-in';
      if (e.key === 'Escape') {
        e.stopPropagation();
        const ul = el.querySelector('#td-list') as HTMLElement | null;
        if (inp && ul && !ul.hidden) this.list(false); else this.hide();
        return;
      }
      if (!inp) return;
      const hits = this.matches();
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (hits.length) { this.pick = (this.pick + (e.key === 'ArrowDown' ? 1 : -1) + hits.length + (this.pick < 0 && e.key === 'ArrowUp' ? 1 : 0)) % hits.length; this.list(); }
      } else if (e.key === 'Enter') { e.preventDefault(); this.typed(hits[Math.max(0, this.pick)]); }
    };
    if (this.wired) return;
    this.wired = true;
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (el.offsetHeight) document.body.style.setProperty('--td-h', `${el.offsetHeight}px`); }).observe(el);
    el.addEventListener('mouseenter', () => { this.hovered = true; });
    el.addEventListener('mouseleave', () => { this.hovered = false; });
    el.addEventListener('focusin', () => { this.focused = true; });
    el.addEventListener('focusout', (e) => { if (!el.contains(e.relatedTarget as Node | null)) this.focused = false; });
    el.addEventListener('touchstart', () => { this.touchedAt = performance.now(); }, { passive: true });
  }

  /** take the card away. `byUser` (✕ / Esc): keyboard focus inside it moves on to the search box instead of
   *  being lost (only for keyboard focus: a tap must not bring up a phone's keyboard) */
  hide(byUser = true) {
    this.disarm();
    const el = this.el;
    if (!el || el.hidden) return;
    const ae = document.activeElement as HTMLElement | null;
    let hadFocus = false;
    try { hadFocus = !!ae && el.contains(ae) && ae.matches(':focus-visible'); } catch { /* old browser */ }
    document.body.classList.remove('today-on');
    this.map.stop();
    el.hidden = true;
    this.focused = this.hovered = false;
    // left without a guess: the map goes back to where it was
    if (this.cam && byUser) void this.app.map.flyTo(this.cam.x, this.cam.y, this.cam.s, 600);
    this.cam = null;
    if (this.mode === 'friend') this.app.syncURL(true);
    if (hadFocus && byUser) { const s = document.getElementById('search-input'); try { s?.focus({ preventScroll: true }); } catch { /* gone */ } }
  }

  // ------------------------------------------------------------------ going away on its own
  private onInput = (e: Event) => {
    const el = this.el, t = e.target as HTMLElement | null;
    if (!el || el.hidden) { this.disarm(); return; }
    if (t && (el.contains(t) || t === this.app.map.canvas || t.closest?.('.zoom-ctl, #place-send'))) return;
    if (e.type === 'keydown') {
      const k = e as KeyboardEvent;
      if (k.repeat || k.ctrlKey || k.metaKey || k.altKey || PASSIVE_KEY.test(k.key)) return;
    }
    this.hide(false);
  };

  private arm() {
    if (this.armed) this.disarm();
    this.armed = true;
    this.shownFor = 0;
    this.lastTick = performance.now();
    // after this event-loop turn, so the input that led here does not close it at once
    window.setTimeout(() => {
      if (!this.armed) return;
      for (const t of ['pointerdown', 'keydown'] as const) window.addEventListener(t, this.onInput, { capture: true, passive: true });
    }, 0);
    this.timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(1000, now - this.lastTick);
      this.lastTick = now;
      // once somebody has started, the card is theirs
      const held = this.hovered || this.focused || now - this.touchedAt < 8000 || document.hidden || this.map.rings.length > 0 || this.map.phase !== 'ask' || this.mode !== 'today';
      if (!held) this.shownFor += dt;
      if (this.shownFor >= AUTO_HIDE_MS) this.hide(false);
    }, 250);
  }

  private disarm() {
    if (!this.armed) return;
    this.armed = false;
    window.clearInterval(this.timer);
    this.timer = 0;
    for (const t of ['pointerdown', 'keydown'] as const) window.removeEventListener(t, this.onInput, true);
  }
}
