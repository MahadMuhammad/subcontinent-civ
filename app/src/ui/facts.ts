// "Did you know?" (facts.json): a small dismissible card with a random fact. The first card of a visit
// waits until the visitor has had the map to themselves for a while (≥ 5 s after the intro hands over or the
// returning visitor's "Today" card has gone,
// and only while nothing is being typed, opened or touched); then it cycles every ~12 s, paused while
// hovered, focused or touched, during the tour, while a panel covers it, while the search is in use, or
// while the tab is hidden. Only its "Show …" button moves the map. Screen readers hear a fact once when
// the card appears or when one is asked for (🎲), never on the automatic rotation.
// Timing runs on requestAnimationFrame timestamps.
import type { App } from './app';
import type { Ref } from '../types';
import type { Data } from '../data';
import { esc } from '../format';
import { $, tween } from './dom';
import { reducedMotion } from './prefs';
import { loadFacts, type Fact } from './v2data';

const CAT_ICON: Record<string, string> = {
  geography: '🗺️', land: '🏔️', faith: '🛕', history: '📜', people: '👥', culture: '🎭', nature: '🐅', economy: '💰', science: '🔭', religion: '🛕', language: '🗣️',
  food: '🍛', sport: '🏏', sports: '🏏', climate: '🌧️', cities: '🏙️', city: '🏙️', wonders: '✨', architecture: '🕌', records: '🏆',
};
export const factIcon = (cat?: string | null) => CAT_ICON[String(cat || '').toLowerCase()] || '💡';

/** a short human name for a source ("Census of India 2011", "WorldClim 2.1"), never its registry key */
export function shortSourceName(d: Data, id: string): string {
  const s = d.sourceById.get(id);
  if (!s?.name) return '';
  let n = String(s.name).split(/\s[-–—:]\s|\s\(|:\s|,\s/)[0].trim();
  n = n.replace(/^English Wikipedia$/i, 'Wikipedia');
  if (n.length > 42) n = n.slice(0, 40).replace(/\s+\S*$/, '') + '…';
  return n;
}

/** ms of quiet (no pointer, key or wheel input) before the first card may appear on its own */
const IDLE_MS = 3000;
/** the first automatic card waits at least this long after it was asked for (main.ts asks ~1 s after the intro) */
const FIRST_DELAY_MS = 4500;

export class Facts {
  facts: Fact[] = [];
  cur = -1;
  private deck: number[] = [];
  private el: HTMLElement | null = null;
  private hovered = false;
  private focused = false;
  private touchedAt = -Infinity;
  private paused = false;
  private dismissed = false;
  private elapsed = 0;
  private lastTs: number | null = null;
  private loop = false;
  /** an automatic first card is waiting for a quiet moment */
  private autoTimer = 0;
  private lastInput = performance.now();
  private watching = false;
  period = 12000;

  constructor(private app: App) {}

  async ensure(): Promise<Fact[]> {
    this.facts = await loadFacts();
    return this.facts;
  }

  get available() { return this.facts.length > 0; }

  /** show a fact (index, else the next card of a shuffled deck). `user`: asked for by the visitor (🎲) —
   *  shown at once and read out. A call without an index and without `user` before any card was shown
   *  is the automatic first card (main.ts): it waits for a quiet moment (see `autoShow`). */
  async show(i?: number, user = false): Promise<void> {
    if (i == null && !user && this.cur < 0 && !this.app.automated) { this.autoShow(); return; }
    return this.present(i, user);
  }

  private async present(i: number | undefined, user: boolean): Promise<void> {
    this.cancelAuto();
    if (!this.facts.length) await this.ensure();
    if (!this.facts.length) return;
    this.dismissed = false;
    if (i == null || !(i >= 0 && i < this.facts.length)) {
      if (!this.deck.length) {
        this.deck = this.facts.map((_, k) => k);
        // deterministic-enough shuffle (Math.random is fine for the UI; tests pick an index)
        for (let k = this.deck.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [this.deck[k], this.deck[j]] = [this.deck[j], this.deck[k]]; }
        if (this.deck[this.deck.length - 1] === this.cur && this.deck.length > 1) this.deck.unshift(this.deck.pop()!);
      }
      i = this.deck.pop()!;
    }
    this.cur = i;
    this.elapsed = 0;
    const el = this.build();
    const f = this.facts[i];
    const body = $('.fc-body', el) as HTMLElement;
    const appearing = el.hidden;
    const render = () => {
      ($('.fc-cat', el) as HTMLElement).innerHTML = `${factIcon(f.category)} ${esc(f.category || 'Fact')}`;
      body.innerHTML = `<p>${esc(f.text)}</p>${f.ref ? `<button type="button" class="fc-go">${refLabel(f.ref)} →</button>` : ''}${this.sourcesHTML(f.sources)}`;
    };
    if (appearing || user) this.app.announce(`Did you know? ${f.text}`);
    if (appearing) {
      render();
      el.hidden = false;
      el.style.opacity = '0';
      await tween(320, (t) => { el.style.opacity = String(t); el.style.transform = `translateY(${(1 - t) * 16}px)`; });
      el.style.transform = '';
    } else {
      await tween(160, (t) => { body.style.opacity = String(1 - t); });
      render();
      await tween(220, (t) => { body.style.opacity = String(t); body.style.transform = `translateY(${(1 - t) * 6}px)`; });
      body.style.transform = '';
    }
    this.startLoop();
  }

  /** "Source: Census of India 2011 · WorldClim 2.1" (each name opens the source in the Civilopedia) */
  private sourcesHTML(ids: string[] | null | undefined): string {
    const d = this.app.d;
    const seen = new Set<string>();
    const names: [string, string][] = [];
    for (const id of ids || []) {
      const n = shortSourceName(d, id);
      if (!n || seen.has(n.toLowerCase())) continue;
      seen.add(n.toLowerCase());
      names.push([id, n]);
    }
    if (!names.length) return '';
    const shown = names.slice(0, 2);
    return `<div class="fc-src">Source: ${shown.map(([id, n]) => `<button type="button" class="fc-srcl" data-src="${esc(id)}" title="${esc(d.sourceById.get(id)?.name || n)}">${esc(n)}</button>`).join(' · ')}${names.length > 2 ? ` <span class="muted">+${names.length - 2}</span>` : ''}</div>`;
  }

  hide(dismiss = true) {
    this.cancelAuto();
    if (dismiss) this.dismissed = true;
    if (this.el) this.el.hidden = true;
  }

  /** pause cycling (tour) */
  pause(p: boolean) {
    this.paused = p;
    if (this.el) this.el.classList.toggle('tour-hidden', p);
  }

  get visible() { return !!this.el && !this.el.hidden && !this.dismissed; }

  // ------------------------------------------------------------------ the automatic first card
  private watchInput() {
    if (this.watching) return;
    this.watching = true;
    const mark = () => { this.lastInput = performance.now(); };
    for (const t of ['pointerdown', 'keydown', 'wheel', 'touchstart']) window.addEventListener(t, mark, { capture: true, passive: true });
  }

  /** something the card would get in the way of (or an intro / tour that owns the screen) */
  private busy(): boolean {
    const b = document.body.classList;
    const a = document.activeElement as HTMLElement | null;
    const typing = !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
    const sr = document.getElementById('search-results');
    const menu = document.getElementById('menu');
    return this.app.automated || this.app.onboarding?.active || !!this.app.tour?.active || typing || (!!sr && !sr.hidden) || (!!menu && !menu.hidden)
      || b.contains('today-on') || b.contains('panel-open') || b.contains('pedia-open') || b.contains('cmp-open') || b.contains('cmp-picking') || b.contains('ob-on') || b.contains('tour-on') || document.hidden;
  }

  private autoShow() {
    if (this.autoTimer || this.dismissed) return;
    this.watchInput();
    const asked = performance.now();
    const check = () => {
      this.autoTimer = 0;
      if (this.dismissed || this.cur >= 0 || this.app.automated) return;
      const now = performance.now();
      if (now - asked >= FIRST_DELAY_MS && now - this.lastInput >= IDLE_MS && !this.busy()) { void this.present(undefined, false).catch(() => {}); return; }
      this.autoTimer = window.setTimeout(check, 700);
    };
    this.autoTimer = window.setTimeout(check, 700);
  }

  private cancelAuto() {
    if (this.autoTimer) { window.clearTimeout(this.autoTimer); this.autoTimer = 0; }
  }

  // ------------------------------------------------------------------ card
  private build(): HTMLElement {
    if (this.el) return this.el;
    const el = document.createElement('aside');
    el.id = 'fact-card';
    el.className = 'fact-card card ui';
    el.hidden = true;
    // no aria-live here: a rotating card would talk every 12 s (facts are announced once, via app.announce)
    el.setAttribute('aria-label', 'Did you know?');
    el.innerHTML = `<div class="fc-head"><span class="fc-t">Did you know?</span><span class="fc-cat"></span><span class="fc-sp"></span>
      <button class="fc-dice" type="button" title="Another fact" aria-label="Another fact">🎲</button><button class="fc-x" type="button" title="Dismiss" aria-label="Dismiss the fact">✕</button></div>
      <div class="fc-body"></div><div class="fc-timer"><i></i></div>`;
    $('#app').appendChild(el);
    this.el = el;
    el.addEventListener('mouseenter', () => { this.hovered = true; });
    el.addEventListener('mouseleave', () => { this.hovered = false; });
    // keyboard and touch readers get the same pause as a hovering mouse
    el.addEventListener('focusin', () => { this.focused = true; });
    el.addEventListener('focusout', (e) => { if (!el.contains(e.relatedTarget as Node | null)) this.focused = false; });
    el.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') this.touchedAt = performance.now(); });
    el.addEventListener('touchstart', () => { this.touchedAt = performance.now(); }, { passive: true });
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('.fc-x')) { this.hide(); return; }
      if (t.closest('.fc-dice')) { void this.show(undefined, true); return; }
      const src = t.closest('[data-src]') as HTMLElement | null;
      if (src) { this.app.go({ type: 'source', id: src.dataset.src! }); return; }
      // only the "Show …" button moves the map: tapping the text to read it must not fly away
      const f = this.facts[this.cur];
      if (f?.ref && t.closest('.fc-go')) this.goTo(f.ref);
    });
    return el;
  }

  goTo(ref: Ref) {
    this.elapsed = 0;
    this.app.go(ref, true);
  }

  private startLoop() {
    if (this.loop) return;
    this.loop = true;
    const tick = (ts: number) => {
      const el = this.el;
      if (!el || el.hidden || this.dismissed) { this.loop = false; this.lastTs = null; return; }
      const dt = this.lastTs == null ? 0 : Math.min(100, ts - this.lastTs);
      this.lastTs = ts;
      // the search is in use (typing, or its results are open): the card steps aside instead of covering them
      const a = document.activeElement as HTMLElement | null;
      const sr = document.getElementById('search-results');
      const yieldToSearch = (!!a && (a.id === 'search-input' || !!a.closest?.('.cmp-pick'))) || (!!sr && !sr.hidden);
      el.classList.toggle('fc-yield', yieldToSearch);
      const touched = performance.now() - this.touchedAt < 20000;
      el.classList.toggle('hold', this.hovered || this.focused || touched);
      // prefers-reduced-motion: no auto-cycling (🎲 still shows the next fact)
      const hold = this.hovered || this.focused || touched || yieldToSearch || this.paused || document.hidden || reducedMotion() || document.body.classList.contains('panel-open') || document.body.classList.contains('pedia-open') || document.body.classList.contains('ob-on') || document.body.classList.contains('cmp-open');
      if (!hold) this.elapsed += dt;
      ($('.fc-timer i', el) as HTMLElement).style.width = `${Math.min(100, this.elapsed / this.period * 100).toFixed(1)}%`;
      if (this.elapsed >= this.period) { this.elapsed = 0; void this.present(undefined, false); }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}

function refLabel(r: Ref): string {
  switch (r.type) {
    case 'city': return 'Visit the city';
    case 'district': return 'Show the district';
    case 'hex': return 'Show on the map';
    case 'wonder': return 'See the wonder';
    default: return 'Show me';
  }
}
