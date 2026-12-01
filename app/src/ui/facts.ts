// "Did you know?" (facts.json): a small dismissible card that shows a random fact on load, cycles
// every ~12 s (paused while hovered, during the tour, while a side panel covers it or the tab is
// hidden), and flies to the fact's place on click. The 🎲 button in the top bar deals another fact.
// Timing runs on requestAnimationFrame timestamps.
import type { App } from './app';
import type { Ref } from '../types';
import { esc } from '../format';
import { $, tween } from './dom';
import { reducedMotion } from './prefs';
import { cites } from './panels';
import { loadFacts, type Fact } from './v2data';

const CAT_ICON: Record<string, string> = {
  geography: '🗺️', land: '🏔️', faith: '🛕', history: '📜', people: '👥', culture: '🎭', nature: '🐅', economy: '💰', science: '🔭', religion: '🛕', language: '🗣️',
  food: '🍛', sport: '🏏', sports: '🏏', climate: '🌧️', cities: '🏙️', city: '🏙️', wonders: '✨', architecture: '🕌', records: '🏆',
};
export const factIcon = (cat?: string | null) => CAT_ICON[String(cat || '').toLowerCase()] || '💡';

export class Facts {
  facts: Fact[] = [];
  cur = -1;
  private deck: number[] = [];
  private el: HTMLElement | null = null;
  private hovered = false;
  private paused = false;
  private dismissed = false;
  private elapsed = 0;
  private lastTs: number | null = null;
  private loop = false;
  period = 12000;

  constructor(private app: App) {}

  async ensure(): Promise<Fact[]> {
    this.facts = await loadFacts();
    return this.facts;
  }

  get available() { return this.facts.length > 0; }

  /** show a fact (index, else the next card of a shuffled deck) */
  async show(i?: number): Promise<void> {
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
    const render = () => {
      ($('.fc-cat', el) as HTMLElement).innerHTML = `${factIcon(f.category)} ${esc(f.category || 'Fact')}`;
      body.innerHTML = `<p>${esc(f.text)}</p>${f.ref ? `<button class="fc-go" data-go="1">${refLabel(f.ref)} →</button>` : ''}${f.sources?.length ? cites(this.app.d, f.sources) : ''}`;
      body.classList.toggle('linked', !!f.ref);
    };
    if (el.hidden) {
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

  hide(dismiss = true) {
    if (dismiss) this.dismissed = true;
    if (this.el) this.el.hidden = true;
  }

  /** pause cycling (tour) */
  pause(p: boolean) {
    this.paused = p;
    if (this.el) this.el.classList.toggle('tour-hidden', p);
  }

  get visible() { return !!this.el && !this.el.hidden && !this.dismissed; }

  private build(): HTMLElement {
    if (this.el) return this.el;
    const el = document.createElement('aside');
    el.id = 'fact-card';
    el.className = 'fact-card card ui';
    el.hidden = true;
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = `<div class="fc-head"><span class="fc-t">Did you know?</span><span class="fc-cat"></span><span class="fc-sp"></span>
      <button class="fc-dice" type="button" title="Another fact" aria-label="Another fact">🎲</button><button class="fc-x" type="button" title="Dismiss" aria-label="Dismiss the fact">✕</button></div>
      <div class="fc-body"></div><div class="fc-timer"><i></i></div>`;
    $('#app').appendChild(el);
    this.el = el;
    el.addEventListener('mouseenter', () => { this.hovered = true; el.classList.add('hold'); });
    el.addEventListener('mouseleave', () => { this.hovered = false; el.classList.remove('hold'); });
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('.fc-x')) { this.hide(); return; }
      if (t.closest('.fc-dice')) { this.show(); return; }
      if (t.closest('a.cite, [data-go^="source:"]')) {
        const g = t.closest('[data-go]') as HTMLElement | null;
        if (g) { e.preventDefault(); const s = g.dataset.go!; this.app.go({ type: 'source', id: s.slice(s.indexOf(':') + 1) }); }
        return;
      }
      const f = this.facts[this.cur];
      if (f?.ref && t.closest('.fc-body')) this.goTo(f.ref);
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
      if (!this.el || this.el.hidden || this.dismissed) { this.loop = false; this.lastTs = null; return; }
      const dt = this.lastTs == null ? 0 : Math.min(100, ts - this.lastTs);
      this.lastTs = ts;
      // prefers-reduced-motion: no auto-cycling (🎲 still shows the next fact)
      const hold = this.hovered || this.paused || document.hidden || reducedMotion() || document.body.classList.contains('panel-open') || document.body.classList.contains('pedia-open') || document.body.classList.contains('ob-on');
      if (!hold) this.elapsed += dt;
      ($('.fc-timer i', this.el) as HTMLElement).style.width = `${Math.min(100, this.elapsed / this.period * 100).toFixed(1)}%`;
      if (this.elapsed >= this.period) { this.elapsed = 0; this.show(); }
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
