// The slip: a small card above the bottom bar that answers a touch in the view that is on. In History it says who
// ruled that place in that year, over the rains when the rain reaches it, in a coloured view what that view knows
// about it. The place's full page is one more touch away. It follows the year and the month while it is open.
import type { App } from './app';
import { state } from '../state';
import { esc, fmt, hasValue } from '../format';
import { $ } from './dom';
import { disputeText } from './panels';
import { ANSWERS } from './names';
import './touch.css';

export interface SlipContent { title: string; text: string; buttons: { label: string; run: () => void }[]; key?: string }
type Asked = { hex: number; city?: number } | { make: () => SlipContent | null };

export class Slip {
  private el: HTMLElement;
  private asked: Asked | null = null;
  private run: (() => void)[] = [];

  constructor(private app: App) {
    const el = document.createElement('div');
    el.id = 'slip'; el.className = 'slip card'; el.hidden = true;
    el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'About this place');
    $('#lens-area').insertBefore(el, $('#lens-area').firstChild);
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('.slip-x')) { this.hide(); return; }
      const b = t.closest('[data-b]') as HTMLElement | null;
      if (b) { const f = this.run[+b.dataset.b!]; this.hide(); f?.(); }
    });
    this.el = el;
    // what stands at the bottom left on phones (the note on disputed borders, the map credit) keeps clear of all this
    const area = $('#lens-area');
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (area.offsetHeight) document.documentElement.style.setProperty('--bottom-ui', area.offsetHeight + 'px'); }).observe(area);
  }

  get isOpen() { return !this.el.hidden; }

  /** a view is on that has an answer of its own */
  get answers(): boolean {
    const a = this.app;
    return !a.automated && !a.onboarding.active && !a.tour.active && (a.eras.active || a.monsoon.active || !!a.view());
  }

  hex(i: number) { this.ask({ hex: i }); }
  city(id: number) { const c = this.app.d.cityById.get(id); if (c) this.ask({ hex: this.app.d.pick(c.x, c.y), city: id }); }
  show(make: () => SlipContent | null) { this.ask({ make }); }

  private ask(a: Asked) {
    this.asked = a;
    if (!this.draw(true)) { this.hide(); return; }
    if ('hex' in a) {
      state.selectedHex = a.hex;
      // the place itself must not lie under its own answer
      const m = this.app.map, r = this.el.getBoundingClientRect(), y = m.toScreen(m.d.x[a.hex], m.d.y[a.hex])[1];
      if (y > r.top - 24) void m.flyTo(m.cam.x, m.cam.y - (y - r.top + 90) / m.cam.s, m.cam.s, 420);
    }
    this.app.map.invalidate();
  }

  /** the year, the month or the view changed */
  refresh() {
    if (!this.asked) return;
    if (!this.answers || !this.draw(false)) this.hide();
  }

  hide() {
    if (!this.asked) return;
    const a = this.asked;
    this.asked = null;
    this.el.hidden = true;
    document.body.classList.remove('slip-on');
    if ('hex' in a && this.app.panel !== 'hex' && state.selectedHex === a.hex) state.selectedHex = -1;
    this.app.map.invalidate();
  }

  private draw(say: boolean): boolean {
    const a = this.asked!;
    const c = 'make' in a ? a.make() : this.about(a.hex, a.city);
    if (!c) return false;
    this.run = c.buttons.map((b) => b.run);
    this.el.innerHTML = `<button type="button" class="slip-x" aria-label="Close">✕</button><b class="slip-t">${esc(c.title)}</b><p>${c.text}</p>${c.buttons.length ? `<div class="slip-b">${c.buttons.map((b, k) => `<button type="button" class="ctl" data-b="${k}">${esc(b.label)}</button>`).join('')}</div>` : ''}`;
    if (this.el.hidden) { this.el.hidden = false; document.body.classList.add('slip-on'); }
    if (say) this.app.announce(`${c.title}. ${this.el.querySelector('p')!.textContent}`);
    return true;
  }

  private about(i: number, cityId?: number): SlipContent | null {
    const a = this.app, d = a.d;
    if (i < 0) return null;
    const c = cityId != null ? d.cityById.get(cityId) : d.cityRef(d.city[i]);
    const area = d.district[i] >= 0 ? d.districtName(d.district[i]) : '';
    const land = d.countryOf(i, state.worldview);
    const country = land ? d.countryName(land) : '';
    const title = c ? c.name : area || country || 'This place';
    const page = { label: c ? `Open ${c.name}` : 'More about this place', run: () => { if (c) { void a.spotlightCity(c); void a.openCity(c.id); } else void a.openHexPage(i); } };
    const b = (s: string) => `<b>${esc(s)}</b>`;

    if (a.eras.active) {
      const r = a.eras.rulerOf(i);
      if (!r) return null;
      const when = r.now ? 'Today' : `In ${r.year}`;
      // the newest map in the set is a few years old and knows no disputes: today is told from the site's own borders
      if (r.now) { const dz = disputeText(d, i); return { title, text: dz ? esc(dz) : `Today: part of ${b(country || 'no country on this map')}.`, buttons: [page] }; }
      if (!r.name) return { title, text: `${when}: no ruler is recorded here.`, buttons: [page] };
      return {
        title, key: r.name,
        text: r.culture ? `${when}: within the ${b(r.name)}.` : `${when}: ruled by ${esc(r.the)}${b(r.name)}.`,
        buttons: [{ label: r.short, run: () => a.eras.openPolity(r.index) }, page],
      };
    }
    if (a.monsoon.active) {
      const r = a.monsoon.rainAt(i);
      if (!r) return { title, text: 'Not recorded here.', buttons: [page] };
      const comes = r.arrives ? `The rains reach ${esc(c ? c.name : 'here')} in ${b(r.arrives)}.` : r.knowsArrival ? 'The rains never come in full here: no month from May on brings 100 mm.' : '';
      const falls = r.mm != null ? `${esc(r.month)} brings ${b(`${fmt(r.mm, 'int')} ${r.unit}`)} of rain.` : '';
      return { title, text: [comes, falls].filter(Boolean).join(' ') || 'Not recorded here.', buttons: [page] };
    }
    const sc = a.view();
    if (!sc) return null;
    if (sc.lens.column === 'admin') { const dz = disputeText(d, i); return { title, text: dz ? esc(dz) : `Part of ${b(country)}.`, buttons: [page] }; }
    const v = sc.valueOf(i);
    const info = (sc.table === 'district' ? d.columns.district[sc.lens.column] : d.columns.hex[sc.lens.column]) || {};
    const what = esc(ANSWERS[sc.lens.key] || sc.lens.name);
    const said = !hasValue(v) ? null : sc.kind === 'cat' ? sc.categories?.find((x) => x.key === String(v))?.label ?? String(v)
      : fmt(v, { ...info, ...(sc.lens.format ? { format: sc.lens.format } : {}), ...(sc.lens.unit ? { unit: sc.lens.unit } : {}) });
    return { title, key: sc.kind === 'cat' ? String(v) : undefined, text: said == null ? `${what}: not recorded here.` : `${what}: ${b(said)}${sc.table === 'district' && c ? '<span class="muted"> (across its district)</span>' : ''}`, buttons: [page] };
  }
}
