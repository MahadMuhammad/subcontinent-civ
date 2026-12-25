// "Did you know?" (facts.json): a small dismissible card with one fact. Only the facts named in DECK below are
// shown, in that order, one a day; the die (🎲) goes on to the next. facts.json itself holds many more (the
// Civilopedia lists them), but most are counts and records, and some would shame a place or rank a faith.
//
// By itself the card comes at most once a day, and only after the visitor has opened one place and closed it again,
// when nothing else is on screen and nothing has been touched for a while. It leaves on its own and does not
// rotate. Only its "Show …" button moves the map. Screen readers hear the fact once, when the card appears.
import type { App } from './app';
import type { Ref } from '../types';
import type { Data } from '../data';
import { esc } from '../format';
import { $, tween } from './dom';
import { storeGet, storeSet } from './prefs';
import { loadFacts, type Fact } from './v2data';
import { localDay } from './places';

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

/** The deck, by the opening words of each fact. The order keeps every subject (the word on the left) at least a week
 *  apart, also where the deck starts again. For the first sixty days (from PLACE_EPOCH) no card is about what a place
 *  asked within three days of it is about; chess and the cholera drink are left to ui/places.ts. */
const DECK: readonly (readonly [subject: string, starts: string])[] = [
  ['peak', 'Mount Everest is'],
  ['maths', 'Kerala school infinite series'],
  ['name', 'Dhaka is nicknamed'],
  ['animal', 'The Bengal tiger is an official'],
  ['food', 'Crystallised sugar'],
  ['metal', 'Zinc distillation'],
  ['ancient', 'Ornamental buttons'],
  ['prize', 'Abdus Salam'],
  ['script', 'District main languages here'],
  ['name', 'Delhi is nicknamed'],
  ['animal', 'The Markhor is an official'],
  ['listed', 'The region\'s first World Heritage'],
  ['heritage', '30 traditions from'],
  ['metal', 'Wootz crucible steel'],
  ['physics', 'Bose-Einstein statistics'],
  ['prize', 'Chandrasekhara Venkata Raman'],
];
/** Published facts the Civilopedia's "Did you know?" list leaves out, by their opening words: they shame a place, rank
 *  faiths, rest on people who died, or are out of date. The data itself is unchanged. To show them all again, empty
 *  this list; nothing else hides a fact there. */
const HIDDEN_FROM_CIVILOPEDIA: readonly string[] = [
  'The most literate district',
  'The least literate district',
  'In Pakistan, district literacy',
  'In Bangladesh, district literacy',
  'In Nepal, district literacy',
  'In Sri Lanka, district literacy',
  "The widest gap between men's and women's literacy",
  'Pyuthan (Lumbini Province, Nepal) has the highest sex ratio of any large district',
  'Daman (Dadra and Nagar Haveli and Daman and Diu, India) has the lowest',
  "In India's 2011 census, Arwal (Bihar, India) had the lowest share of h",
  'By the latest censuses (district totals), the region',
  'The district with the highest Christian share is Champhai (Mizoram, India):',
  'The district with the highest Sikh share',
  'The district with the highest Buddhist share outside Sri Lanka and Bhutan',
  'The district with the highest Jain share',
  'The district with the highest Muslim share in India',
  'The district with the highest Hindu share in Pakistan',
  'The district with the highest Hindu share in Bangladesh',
  'The district with the highest Muslim share in Sri Lanka',
  'The district with the highest Christian share in Pakistan',
  'The district with the highest Buddhist share in Bangladesh',
  'Largest faith by district',
  'The most widely documented Sikh site on the map',
  'The most widely documented Buddhist site on the map',
  'The most widely documented Islamic site on the map',
  'The most widely documented Hindu site on the map',
  'The most widely documented Bahai site on the map',
  'The most widely documented Christian site on the map',
  'The hex with the highest Faith yield (10)',
  'The largest hydroelectric plant on the map is Tarbela',
  'The deadliest disaster in our records',
  'The deadliest earthquake in our records',
  '17 cyclones in our records each killed 10,000 people or more; nearly a',
  'In the seven countries, the 2004 Indian Ocean earthquake and tsunami k',
  'Har Gobind Khorana (Nobel Prize in Physiology or Medicine, 1968) was born in Raipur.',
];
export const kindFacts = (facts: Fact[]): Fact[] => facts.filter((f) => !HIDDEN_FROM_CIVILOPEDIA.some((s) => f.text.startsWith(s)));

/** the deck in its order */
export function deckOf(facts: Fact[]): Fact[] {
  return DECK.map(([, s]) => facts.find((f) => f.text.startsWith(s))).filter((f): f is Fact => !!f);
}

/** ms of quiet (no pointer, key or wheel input) before the card may appear on its own */
const IDLE_MS = 6000;
/** how long a card that came by itself stays (not while hovered, focused or just touched) */
const STAY_MS = 20000;
const DAY_KEY = 'scc.fact.day.v1';

export class Facts {
  facts: Fact[] = [];
  cur = -1;
  private el: HTMLElement | null = null;
  private hovered = false;
  private focused = false;
  private touchedAt = -Infinity;
  private paused = false;
  private dismissed = false;
  private elapsed = 0;
  private lastTs: number | null = null;
  private loop = false;
  /** the card on screen came by itself, so it leaves by itself */
  private byItself = false;
  /** an automatic card is waiting for its moment */
  private autoTimer = 0;
  /** the visitor has opened a place in this visit */
  private opened = false;
  private lastInput = performance.now();
  private watching = false;

  constructor(private app: App) {}

  async ensure(): Promise<Fact[]> {
    this.facts = deckOf(await loadFacts());
    return this.facts;
  }

  get available() { return this.facts.length > 0; }

  /** show a fact (an index into the deck, else today's and then the next one). `user`: asked for by the visitor
   *  (🎲): shown at once and read out. A call without an index and without `user` is the automatic card (main.ts):
   *  it waits for its moment (see `autoShow`). */
  async show(i?: number, user = false): Promise<void> {
    if (i == null && !user && this.cur < 0 && !this.app.automated) { this.autoShow(); return; }
    this.byItself = false;
    return this.present(i, user);
  }

  private async present(i: number | undefined, user: boolean): Promise<void> {
    this.cancelAuto();
    if (!this.facts.length) await this.ensure();
    if (!this.facts.length) return;
    this.dismissed = false;
    if (i == null || !(i >= 0 && i < this.facts.length)) i = (this.cur < 0 ? localDay() : this.cur + 1) % this.facts.length;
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

  /** step aside (tour) */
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
    if (this.autoTimer || this.dismissed || storeGet(DAY_KEY) === String(localDay())) return;
    this.watchInput();
    const check = () => {
      this.autoTimer = 0;
      if (this.dismissed || this.cur >= 0 || this.app.automated) return;
      if (document.body.classList.contains('panel-open')) this.opened = true;
      if (this.opened && performance.now() - this.lastInput >= IDLE_MS && !this.busy()) {
        storeSet(DAY_KEY, String(localDay()));
        this.byItself = true;
        void this.present(undefined, false).catch(() => {});
        return;
      }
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
    // no aria-live here: a fact is announced once, via app.announce
    el.setAttribute('aria-label', 'Did you know?');
    el.innerHTML = `<div class="fc-head"><span class="fc-t">Did you know?</span><span class="fc-cat"></span><span class="fc-sp"></span>
      <button class="fc-dice" type="button" title="Another fact" aria-label="Another fact">🎲</button><button class="fc-x" type="button" title="Dismiss" aria-label="Dismiss the fact">✕</button></div>
      <div class="fc-body"></div>`;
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
      const hold = this.hovered || this.focused || touched || yieldToSearch || this.paused || document.hidden || document.body.classList.contains('panel-open') || document.body.classList.contains('pedia-open') || document.body.classList.contains('ob-on') || document.body.classList.contains('cmp-open');
      if (!hold) this.elapsed += dt;
      if (this.byItself && this.elapsed >= STAY_MS) { this.hide(false); this.loop = false; this.lastTs = null; return; }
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
