// The map key as people can use it. On phones it is one line above the bottom bar that scrolls sideways: every
// colour with its full name. On any screen, touching a colour lights up that group and lets the rest fall back;
// touching it again brings everything back.
import type { App } from './app';
import type { LensScale } from '../lens';
import type { RGB } from '../color';
import { mix } from '../color';
import { esc, fmt } from '../format';
import { $ } from './dom';

const REST: RGB = [34, 40, 46];

/** the same view with only one group in its own colours */
export function only(sc: LensScale, key: string): LensScale {
  return { ...sc, colorOf: (i: number) => { const c = sc.colorOf(i); return !c || String(sc.valueOf(i)) === key ? c : mix(c, REST, 0.76); } };
}

export interface KeyItem { key: string; label: string; color: string }

export class MapKey {
  private el: HTMLElement;
  /** the group that is lit, if any */
  lit: string | null = null;
  private seen = '';

  constructor(private app: App) {
    const el = document.createElement('div');
    el.id = 'key-strip'; el.className = 'key-strip card'; el.hidden = true;
    el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Map key');
    $('#lens-area').insertBefore(el, $('#lens-dock'));
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('.ks-x')) { this.app.leaveView(); return; }
      const k = t.closest('[data-k]') as HTMLElement | null;
      if (k) this.light(k.dataset.k!);
    });
    this.el = el;
    // the full key on larger screens answers in the same way
    $('#legend').addEventListener('click', (e) => { const k = (e.target as HTMLElement).closest('[data-k]') as HTMLElement | null; if (k) this.light(k.dataset.k!); });
    $('#legend').addEventListener('keydown', (e) => { const k = (e.target as HTMLElement).closest('[data-k]') as HTMLElement | null; if (k && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); this.light(k.dataset.k!); } });
  }

  /** light one group (again: all of them) */
  light(key: string | null) {
    this.lit = key === this.lit ? null : key;
    this.app.repaintView(260);
    this.mark();
    this.app.keyTouched(this.lit);
  }

  /** the view changed: another set of colours cannot keep the old group lit */
  reset() { this.lit = null; }

  mark() {
    for (const root of [this.el, $('#legend')]) for (const b of root.querySelectorAll<HTMLElement>('[data-k]')) {
      b.classList.toggle('on', b.dataset.k === this.lit);
      b.setAttribute('aria-pressed', String(b.dataset.k === this.lit));
    }
    this.el.classList.toggle('lit', this.lit != null);
    $('#legend').classList.toggle('lit', this.lit != null);
  }

  hide() { this.el.hidden = true; this.seen = ''; }

  /** colours with names */
  groups(title: string, items: KeyItem[], closes: boolean) {
    this.put(title, items.map((x) => `<button type="button" class="ks" data-k="${esc(x.key)}"><i style="background:${esc(x.color)}"></i>${esc(x.label)}</button>`).join(''), closes);
  }

  /** a measure: its two ends in figures */
  ramp(title: string, sc: LensScale, unit: string, closes: boolean) {
    const lo = sc.domain[0], hi = sc.domain[sc.domain.length - 1];
    const f = (v: number) => (sc.lens.format === 'year' || /year founded/.test(unit) ? String(Math.round(v)) : unit === 'share' ? `${Math.round(v * 100)}%` : fmt(Number(v.toPrecision(2)), 'int', { short: Math.abs(v) >= 1e4, unit: false }));
    const small = Math.abs(hi) < 10 && unit !== 'share';
    const g = (v: number) => (small ? String(Number(v.toPrecision(2))) : f(v));
    this.put(title, `<span class="ks-ramp"><span>${esc(g(lo))}</span><i style="background:linear-gradient(90deg,${Array.from({ length: 9 }, (_, k) => sc.interp!(k / 8)).join(',')})"></i><span>${esc(g(hi))}${unit && unit !== 'share' ? ' ' + esc(unit) : ''}</span></span>`, closes);
  }

  private put(title: string, body: string, closes: boolean) {
    const html = `<span class="ks-t">${esc(title)}${closes ? '<button type="button" class="ks-x" aria-label="Back to the plain map">✕</button>' : ''}</span><div class="ks-row">${body}</div>`;
    this.el.hidden = false;
    if (html !== this.seen) {
      const row = this.el.querySelector('.ks-row'), at = row && this.seen.slice(0, 60) === html.slice(0, 60) ? row.scrollLeft : 0;
      this.seen = html; this.el.innerHTML = html;
      this.el.querySelector('.ks-row')!.scrollLeft = at;
    }
    this.mark();
  }
}
