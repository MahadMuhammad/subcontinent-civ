// First-run onboarding: a short, skippable coach-mark sequence shown once after the title reveal
// (welcome → pan & zoom → city banners → lenses → History & Monsoon → search & Civilopedia, ending with a
// sound tip). A spotlight cut-out marks each target; the map stays usable underneath (the overlay
// ignores the pointer). Esc / Skip end it anywhere; ← → step. Phones get a bottom (or top) sheet.
// Seen-flag: localStorage 'scc.onboarded.v1' (falls back to sessionStorage, then to this page load).
// "Replay intro": Civilopedia → About, key I, civ.startOnboarding().
import type { App } from './app';
import type { City } from '../types';
import { esc } from '../format';
import { $ } from './dom';
import { coarsePointer, reducedMotion, storeGet, storeSet } from './prefs';

const KEY = 'scc.onboarded.v1';
let sessionSeen = false;

type Rect = { x: number; y: number; w: number; h: number };
interface Step {
  id: string;
  title: string;
  html: () => string;
  target?: () => Rect | null;
  /** round spotlight (pan & zoom hint) */
  round?: boolean;
  pointer?: boolean;
  enter?: () => void;
  final?: boolean;
}

export class Onboarding {
  active = false;
  private i = 0;
  private steps: Step[] = [];
  private root: HTMLElement | null = null;
  private done: (() => void) | null = null;
  private raf = 0;
  private lastKey = '';
  private onKey = (e: KeyboardEvent) => this.key(e);
  private onResize = () => { this.lastKey = ''; };

  constructor(private app: App) {}

  /** this browser has finished (or skipped) the intro */
  get seen(): boolean {
    if (sessionSeen || storeGet(KEY) === '1') return true;
    try { return window.sessionStorage.getItem(KEY) === '1'; } catch { return false; }
  }

  private markSeen() {
    sessionSeen = true;
    if (!storeSet(KEY, '1')) { try { window.sessionStorage.setItem(KEY, '1'); } catch { /* page-load only */ } }
  }

  reset() {
    sessionSeen = false;
    storeSet(KEY, null);
    try { window.sessionStorage.removeItem(KEY); } catch { /* ignore */ }
  }

  /** run the intro; resolves when it is finished or skipped */
  start(): Promise<void> {
    if (this.active) return Promise.resolve();
    this.app.hideWelcome();
    this.app.facts.hide(false);
    if (this.app.tour.active) return Promise.resolve();
    this.active = true;
    this.steps = this.build();
    this.i = 0;
    document.body.classList.add('ob-on');
    const root = document.createElement('div');
    root.className = 'ob ui';
    root.innerHTML = `<div class="ob-hole" aria-hidden="true"><span class="ob-hand"></span></div>
      <div class="ob-card card" role="dialog" aria-modal="false" aria-labelledby="ob-title" aria-describedby="ob-body">
        <div class="ob-top"><span class="ob-n"></span><button class="ob-skip" data-ob="skip" type="button">Skip intro</button></div>
        <h3 id="ob-title"></h3><div id="ob-body" class="ob-body"></div><div class="ob-btns"></div><span class="ob-arrow" aria-hidden="true"></span></div>`;
    $('#app').appendChild(root);
    this.root = root;
    root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-ob]') as HTMLElement | null;
      if (!b) return;
      const k = b.dataset.ob;
      if (k === 'skip') this.finish(true);
      else if (k === 'next') this.go(this.i + 1);
      else if (k === 'back') this.go(this.i - 1);
      else if (k === 'tour') { this.finish(true); this.app.tour.start(); }
    });
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('resize', this.onResize);
    const p = new Promise<void>((r) => { this.done = r; });
    this.show();
    const loop = () => { if (!this.active) return; this.place(); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
    return p;
  }

  /** end the intro; `remember` = do not show it again */
  finish(remember = true) {
    if (!this.active) return;
    this.active = false;
    if (remember) this.markSeen();
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('resize', this.onResize);
    document.body.classList.remove('ob-on');
    this.root?.remove();
    this.root = null;
    const d = this.done;
    this.done = null;
    d?.();
  }

  private go(i: number) {
    if (i >= this.steps.length) { this.finish(true); return; }
    this.i = Math.max(0, i);
    this.app.sound.fx('click');
    this.show();
  }

  private key(e: KeyboardEvent) {
    if (!this.active) return;
    const inField = (e.target as HTMLElement | null)?.closest?.('input, select, textarea');
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.finish(true); return; }
    if (inField) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); this.go(this.i + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); if (this.i > 0) this.go(this.i - 1); }
  }

  // ------------------------------------------------------------------ steps
  private build(): Step[] {
    const a = this.app;
    const touch = coarsePointer();
    const el = (sel: string) => document.querySelector(sel) as HTMLElement | null;
    const rectOf = (...els: (HTMLElement | null)[]): Rect | null => {
      const rs = els.filter((x): x is HTMLElement => !!x && !x.hidden && x.getClientRects().length > 0).map((x) => x.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
      if (!rs.length) return null;
      const x0 = Math.min(...rs.map((r) => r.left)), y0 = Math.min(...rs.map((r) => r.top));
      const x1 = Math.max(...rs.map((r) => r.right)), y1 = Math.max(...rs.map((r) => r.bottom));
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    };
    const city = (): City | null => {
      const m = a.map;
      const onScreen = (c: City) => { const [x, y] = m.toScreen(c.x, c.y); return x > 40 && y > 90 && x < m.W - 40 && y < m.H - 120; };
      const lahore = a.findCity('Lahore');
      if (lahore && onScreen(lahore)) return lahore;
      return a.d.cities.filter(onScreen).sort((p, q) => (q.size || 0) - (p.size || 0))[0] || null;
    };
    const bannerRect = (): Rect | null => {
      const c = city();
      if (!c) return null;
      const h = a.map.hits.find((x) => x.kind === 'city' && x.id === c.id);
      if (h) return { x: h.x0, y: h.y0, w: h.x1 - h.x0, h: h.y1 - h.y0 };
      const [x, y] = a.map.toScreen(c.x, c.y);
      return { x: x - 40, y: y - 30, w: 80, h: 40 };
    };
    const cityName = () => city()?.name || 'Lahore';
    const sound = a.sound;
    const steps: Step[] = [
      {
        id: 'welcome', title: 'Welcome to Subcontinent Civ',
        html: () => `<p>Seven nations and two billion people on one Civilization-style hex map — terrain, cities, yields, wonders, history and the monsoon.</p><p class="ob-em">Every number is real, drawn from public data and cited in the Civilopedia.</p>`,
      },
      {
        id: 'pan', title: 'Move around the map', round: true, pointer: true,
        html: () => touch
          ? '<p><b>Drag</b> with one finger to pan and <b>pinch</b> to zoom. <b>Double-tap</b> to dive in.</p>'
          : '<p><b>Drag</b> to pan, <b>scroll</b> (or pinch on a trackpad) to zoom, <b>double-click</b> to dive in. Arrow keys and <kbd>+</kbd> <kbd>−</kbd> work too.</p>',
        target: () => {
          const m = a.map;
          const r = Math.min(90, m.W * 0.2);
          return { x: m.W / 2 - r, y: m.H * 0.46 - r, w: 2 * r, h: 2 * r };
        },
      },
      {
        id: 'city', title: 'Open a city',
        html: () => `<p>Every banner is a real city. ${touch ? 'Tap' : 'Click'} one — like <b>${esc(cityName())}</b> — for its City View: population, yields, districts, wonders, great people and history.</p>`,
        target: bannerRect,
      },
      {
        id: 'lenses', title: 'Lenses',
        html: () => '<p>Recolour every hex by one real measure — religion, rainfall, wealth, literacy, population and 40 more. <b>All lenses</b> opens the full list; <kbd>L</kbd> works too.</p>',
        target: () => rectOf(el('#lens-dock')),
        enter: () => { if (a.map.W < 820 && a.panel) a.closePanels(); },
      },
      {
        id: 'time', title: 'History & Monsoon',
        html: () => {
          const h = !!el('[data-lens="history"]'), mo = !!el('[data-lens="monsoon_months"]');
          return `<p>${h ? `<b>⏳ History</b> shows who ruled each hex ${esc(a.historySpan)}, with a time slider. ` : ''}${mo ? '<b>🌧️ Monsoon</b> plays a year of rain, month by month.' : ''}</p>`;
        },
        target: () => rectOf(el('[data-lens="history"]'), el('[data-lens="monsoon_months"]')),
      },
      {
        id: 'pedia', title: 'Search & the Civilopedia', final: true,
        html: () => `<p><b>Search</b> any city, district, wonder or person (<kbd>/</kbd>). The <b>📜 Civilopedia</b> holds empires, food, festivals and the sources behind every number.</p>
          <p class="ob-tip">${sound.enabled ? '🔊 Sound is on — press <kbd>M</kbd> to mute.' : '🔇 Sound is off — press <kbd>M</kbd> to turn it on.'}</p>`,
        target: () => rectOf(el('#search'), el('[data-adv="__pedia"]')),
      },
    ];
    // steps whose targets do not exist (no History / Monsoon data) are left out
    return steps.filter((s) => !s.target || s.id === 'city' || s.target());
  }

  private show() {
    const root = this.root;
    if (!root) return;
    const s = this.steps[this.i];
    s.enter?.();
    const n = this.steps.length;
    ($('.ob-n', root) as HTMLElement).textContent = `${this.i + 1} / ${n}`;
    ($('#ob-title', root) as HTMLElement).textContent = s.title;
    ($('#ob-body', root) as HTMLElement).innerHTML = s.html();
    const btns: string[] = [];
    if (s.id === 'welcome') {
      if (this.app.tour.available) btns.push('<button type="button" class="ob-pri" data-ob="tour">▶ Take the 2-minute tour</button>');
      btns.push(`<button type="button" class="${this.app.tour.available ? '' : 'ob-pri'}" data-ob="next">Explore on my own ›</button>`);
    } else {
      btns.push('<button type="button" data-ob="back">‹ Back</button>');
      btns.push(`<button type="button" class="ob-pri" data-ob="next">${s.final ? 'Start exploring ✓' : 'Next ›'}</button>`);
    }
    ($('.ob-btns', root) as HTMLElement).innerHTML = btns.join('');
    ($('.ob-skip', root) as HTMLElement).hidden = !!s.final;
    root.classList.toggle('ob-center', !s.target);
    root.classList.toggle('ob-round', !!s.round);
    root.classList.toggle('ob-pointer', !!s.pointer && !reducedMotion());
    this.lastKey = '';
    this.place();
    ($('.ob-pri', root) as HTMLElement | null)?.focus({ preventScroll: true });
  }

  /** place the spotlight and the card (every frame; cheap when nothing moved) */
  private place() {
    const root = this.root;
    if (!root) return;
    const s = this.steps[this.i];
    const r = s.target?.() || null;
    const W = window.innerWidth, H = window.innerHeight;
    const key = r ? `${r.x | 0},${r.y | 0},${r.w | 0},${r.h | 0},${W},${H},${this.i}` : `c,${W},${H},${this.i}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const hole = $('.ob-hole', root) as HTMLElement, card = $('.ob-card', root) as HTMLElement, arrow = $('.ob-arrow', root) as HTMLElement;
    const pad = s.round ? 0 : 8;
    if (r) {
      Object.assign(hole.style, { left: `${r.x - pad}px`, top: `${r.y - pad}px`, width: `${r.w + 2 * pad}px`, height: `${r.h + 2 * pad}px` });
    } else Object.assign(hole.style, { left: `${W / 2}px`, top: `${H / 2}px`, width: '0px', height: '0px' });
    const sheet = W <= 600;
    root.classList.toggle('ob-sheet', sheet && !!r);
    card.style.left = card.style.top = card.style.bottom = '';
    arrow.hidden = true;
    if (!r) return; // centred card (CSS)
    const cy = r.y + r.h / 2;
    if (sheet) {
      // bottom sheet, or a top sheet when the target sits low on the screen
      const top = cy > H * 0.55;
      root.classList.toggle('ob-sheet-top', top);
      return;
    }
    const cw = card.offsetWidth || 360, ch = card.offsetHeight || 180;
    const below = r.y + r.h + pad + 14 + ch < H - 8 || r.y - pad - 14 - ch < 8;
    const y = below ? r.y + r.h + pad + 14 : r.y - pad - 14 - ch;
    const x = Math.max(12, Math.min(W - cw - 12, r.x + r.w / 2 - cw / 2));
    card.style.left = `${x}px`;
    card.style.top = `${Math.max(8, Math.min(H - ch - 8, y))}px`;
    arrow.hidden = false;
    arrow.className = `ob-arrow ${below ? 'up' : 'down'}`;
    arrow.style.left = `${Math.max(16, Math.min(cw - 16, r.x + r.w / 2 - x))}px`;
  }
}
