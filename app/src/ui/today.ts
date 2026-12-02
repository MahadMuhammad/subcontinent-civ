// "Today": the card a returning visitor sees instead of the intro film (main.ts decides who is returning).
// It holds one fact of the day from facts.json (the same one for everyone on a given local date, cycling
// through the deck without repeats), a "this year" anniversary from the eras.json timeline when one falls on a
// round number this year (the data has years only, so nothing claims a day or month), and the opt-in "Watch a
// film you haven't seen" (Onboarding.playUnseen: an unseen film, no gate, no drift prologue).
//
// Nothing here is new content: every line is a verified fact or timeline entry already shipped in
// app/public/data, shown with its source. The card is not modal and never takes focus: it is a labelled region
// placed first in the tab order (index.html), so one Tab or a landmark jump reaches it. It goes away on the
// first touch, click, scroll or map key outside it, when anything opens, on ✕ / Esc, or after AUTO_HIDE_MS of
// being on screen while not hovered, focused or touched. No motion under prefers-reduced-motion.
import type { App } from './app';
import type { Fact, TimelineEvent } from './v2data';
import { esc } from '../format';
import { $ } from './dom';
import { factIcon, shortSourceName } from './facts';
import { reducedMotion } from './prefs';
import { loadEras } from './v2data';
import './today.css';

/** how long the card stays up on its own (time while hovered, focused or recently touched does not count) */
const AUTO_HIDE_MS = 20000;
/** keys that never count as using the map: Tab to reach the card, modifiers, function and media keys */
const PASSIVE_KEY = /^(Tab|Shift|Control|Alt|AltGraph|Meta|OS|CapsLock|NumLock|ScrollLock|ContextMenu|Dead|Unidentified|Process|m|M|F\d{1,2}|Audio\w*|Media\w*|Volume\w*)$/;
/** anniversaries the card does not frame as "N years ago this year" (losses of life are not occasions) */
const SOLEMN = /famine|massacre|genocide|riot|killed|\bkill|cyclone|earthquake|tsunami|flood|epidemic|plague|pandemic|partition|assassinat/i;

/** days since 1970-01-01 for the visitor's local date (the fact of the day changes at local midnight) */
export function localDay(d = new Date()): number {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** the fact for a day: a fixed stride through the deck, so consecutive days never repeat until all are shown.
 *  Prefers short facts (they fit a phone) that point at a place, avoid map jargon ("hex", "our data") and are
 *  not about loss of life (a greeting card is the wrong frame for those); falls back to every fact. */
export function factOfDay(facts: Fact[], day: number): Fact | null {
  const good = facts.filter((f) => f.ref && !/\bhex(es)?\b|\bour data\b|\bin the data\b/i.test(f.text) && !SOLEMN.test(f.text) && f.text.length <= 130);
  const deck = good.length >= 14 ? good : facts;
  const n = deck.length;
  if (!n) return null;
  const stride = [37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83].find((p) => gcd(p, n) === 1) ?? 1;
  return deck[(((day * stride) % n) + n) % n];
}

/** a timeline event whose age this year is a round number (50, 75, 100 … 200 years, then whole centuries) */
export function anniversaryOf(timeline: TimelineEvent[], year: number, day: number): (TimelineEvent & { age: number }) | null {
  const hits = timeline.filter((e) => {
    if (!(e.year > 0) || (e.end_year != null && e.end_year !== e.year)) return false;
    const age = year - e.year;
    if (age < 50 || age % 25 !== 0 || (age > 200 && age % 100 !== 0)) return false;
    if (e.kind === 'disaster' || SOLEMN.test(`${e.title} ${e.text || ''}`)) return false;
    return typeof e.x === 'number' || typeof e.lon === 'number';
  });
  if (!hits.length) return null;
  const e = hits[((day % hits.length) + hits.length) % hits.length];
  return { ...e, age: year - e.year };
}

export class Today {
  private el: HTMLElement | null = null;
  private timer = 0;
  private shownFor = 0;
  private lastTick = 0;
  private hovered = false;
  private focused = false;
  private touchedAt = -Infinity;
  private armed = false;
  private wired = false;

  constructor(private app: App) {}

  get visible(): boolean { return !!this.el && !this.el.hidden; }

  /** build and show the card (resolves once it is on screen; does nothing when there is nothing to show) */
  async show(): Promise<void> {
    const a = this.app;
    const facts = await a.facts.ensure().catch(() => [] as Fact[]);
    const now = new Date();
    const day = localDay(now);
    const fact = factOfDay(facts, day);
    // the anniversary only when the timeline is already at hand (it is loaded after the first frame anyway)
    const eras = await Promise.race([loadEras().catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
    const ann = eras ? anniversaryOf(eras.timeline || [], now.getFullYear(), day) : null;
    // the visitor got busy meanwhile (opened something, started typing, an intro or the tour took over)
    const b = document.body.classList;
    const ae = document.activeElement as HTMLElement | null;
    if (a.automated || a.tour.active || a.onboarding.active || b.contains('panel-open') || b.contains('pedia-open') || b.contains('cmp-open')
      || (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA'))) return;
    const el = document.getElementById('welcome');
    if (!el) return;
    this.el = el;
    const date = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(now);
    const prog = a.onboarding.progress;
    const allSeen = prog.total > 0 && prog.seen >= prog.total;
    const src = fact ? this.sourcesHTML(fact.sources) : '';
    el.className = 'today card ui';
    el.setAttribute('role', 'region');
    el.setAttribute('aria-labelledby', 'td-h');
    el.removeAttribute('aria-label');
    el.innerHTML = `<div class="td-head"><h2 class="td-k" id="td-h">Today <span>· ${esc(date)}</span></h2>
        <button type="button" class="td-x" aria-label="Close the Today card">✕</button></div>
      ${fact ? `<p class="td-fact"><span class="td-ic" aria-hidden="true">${factIcon(fact.category)}</span>${esc(fact.text)}</p>
      <div class="td-meta">${fact.ref ? `<button type="button" class="td-go">Show me →</button>` : ''}${src}</div>` : ''}
      ${ann ? `<p class="td-ann"><b>${ann.age} years ago</b> · ${ann.year} · ${esc(ann.title)} <button type="button" class="td-ann-go" aria-label="See ${esc(ann.title)} on the History map">See it →</button></p>` : ''}
      ${prog.total ? `<button type="button" class="td-film"><span class="td-play" aria-hidden="true">▶</span><span class="td-film-t"><b>${allSeen ? 'Watch the films again' : 'Watch a film you haven’t seen'}</b>
        <small>${allSeen ? `You have seen all ${prog.total}` : `${prog.seen} of ${prog.total} seen`}</small></span></button>` : ''}`;
    el.onclick = (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('.td-x')) { this.hide(); return; }
      if (t.closest('.td-film')) { this.hide(false); void a.onboarding.playUnseen(); return; }
      if (t.closest('.td-go') && fact?.ref) { this.hide(false); a.go(fact.ref, true); return; }
      if (t.closest('.td-ann-go') && ann) { this.hide(false); void a.eras.showEvent(ann.year, ann.title); return; }
      const s = t.closest('[data-src]') as HTMLElement | null;
      if (s) { this.hide(false); a.go({ type: 'source', id: s.dataset.src! }); }
    };
    el.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.hide(); } };
    if (!this.wired) {
      this.wired = true;
      el.addEventListener('mouseenter', () => { this.hovered = true; });
      el.addEventListener('mouseleave', () => { this.hovered = false; });
      el.addEventListener('focusin', () => { this.focused = true; });
      el.addEventListener('focusout', (e) => { if (!el.contains(e.relatedTarget as Node | null)) this.focused = false; });
      el.addEventListener('touchstart', () => { this.touchedAt = performance.now(); }, { passive: true });
    }
    this.hovered = false; this.focused = false;
    el.hidden = false;
    document.body.classList.add('today-on');
    if (!reducedMotion()) { el.classList.remove('td-in'); void el.offsetWidth; el.classList.add('td-in'); }
    if (fact) a.announce(`Today: ${fact.text}`);
    this.arm();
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
    el.hidden = true;
    el.classList.remove('td-in');
    if (hadFocus && byUser) { const s = document.getElementById('search-input'); try { s?.focus({ preventScroll: true }); } catch { /* gone */ } }
  }

  // ------------------------------------------------------------------ going away on its own
  private onInput = (e: Event) => {
    const el = this.el;
    if (!el || el.hidden) { this.disarm(); return; }
    if (el.contains(e.target as Node | null)) return;
    if (e.type === 'keydown') {
      const k = e as KeyboardEvent;
      if (k.repeat || k.ctrlKey || k.metaKey || k.altKey || PASSIVE_KEY.test(k.key)) return;
    }
    this.hide(false);
  };

  private arm() {
    if (this.armed) return;
    this.armed = true;
    this.shownFor = 0;
    this.lastTick = performance.now();
    // after this event-loop turn, so the input that led here does not close it at once
    window.setTimeout(() => {
      if (!this.armed) return;
      for (const t of ['pointerdown', 'wheel', 'keydown'] as const) window.addEventListener(t, this.onInput, { capture: true, passive: true });
    }, 0);
    this.timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(1000, now - this.lastTick);
      this.lastTick = now;
      const held = this.hovered || this.focused || now - this.touchedAt < 8000 || document.hidden;
      if (!held) this.shownFor += dt;
      if (this.shownFor >= AUTO_HIDE_MS) this.hide(false);
    }, 250);
  }

  private disarm() {
    if (!this.armed) return;
    this.armed = false;
    window.clearInterval(this.timer);
    this.timer = 0;
    for (const t of ['pointerdown', 'wheel', 'keydown'] as const) window.removeEventListener(t, this.onInput, true);
  }

  /** "Source: Census of India 2011" (each name opens the source in the Civilopedia) */
  private sourcesHTML(ids: string[] | null | undefined): string {
    const d = this.app.d;
    const names: [string, string][] = [];
    for (const id of ids || []) {
      const n = shortSourceName(d, id);
      if (n && !names.some(([, m]) => m.toLowerCase() === n.toLowerCase())) names.push([id, n]);
    }
    if (!names.length) return '';
    // one name keeps the card small; the Civilopedia's source page lists the rest
    return `<span class="td-src">Source: ${names.slice(0, 1).map(([id, n]) => `<button type="button" class="td-srcl" data-src="${esc(id)}">${esc(n)}</button>`).join(' · ')}</span>`;
  }
}
