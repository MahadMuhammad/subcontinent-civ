// Compare: two cities (or two census districts) side by side. "⚖ Compare" in the City View / district
// panel starts a pick (search box, or click a city / hex on the map); the card shows key stats with
// tug-of-war bars and marks who leads. URL: ?compare=a,b (city id or name; "d:<district_id>" for a
// district). Closes with ✕, Esc or a click on the backdrop.
import type { App } from './app';
import type { City } from '../types';
import { esc, fmt, hasValue } from '../format';
import type { ColumnInfo } from '../types';
import { $, $$, trapFocus, tween } from './dom';
import { cityYields, gpList } from './panels';
import { cityInfoFor, loadCityInfo, ageText, fmtYear } from './v2data';

export type Side = { kind: 'city'; c: City } | { kind: 'district'; di: number };
interface Row { label: string; icon?: string; a: number | string | null; b: number | string | null; fa?: string; fb?: string; lead?: 'hi' | 'lo' | null; tip?: string }

const RELIGION: Record<string, string> = { hindu: 'Hindu', muslim: 'Muslim', christian: 'Christian', sikh: 'Sikh', buddhist: 'Buddhist', jain: 'Jain', other: 'Other' };
const relName = (k: string) => RELIGION[k.toLowerCase()] || k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

export class Compare {
  a: Side | null = null;
  b: Side | null = null;
  picking: Side | null = null;
  private el: HTMLElement | null = null;
  private pickEl: HTMLElement | null = null;
  private release: (() => void) | null = null;
  /** bumped by every open() and close(): a slow cityinfo.json load must not reopen a closed card */
  private token = 0;
  /** the control that started the pick (the panel's ⚖ Compare): focus goes back there when the card closes */
  private opener: HTMLElement | null = null;

  constructor(private app: App) {}

  get isOpen() { return !!this.el; }

  // ------------------------------------------------------------------ refs
  key(s: Side): string {
    if (s.kind === 'city') return String(s.c.id);
    const id = this.app.d.districtValue('district_id', s.di);
    return 'd:' + (id != null ? String(id) : String(s.di));
  }

  parse(q: string | number | null | undefined): Side | null {
    if (q == null || q === '') return null;
    const s = String(q).trim();
    const dm = /^(d|district):(.+)$/i.exec(s);
    if (dm) {
      const D = this.app.d;
      const ids = (D.districts.cols.district_id || []) as unknown[];
      let k = ids.findIndex((x) => String(x) === dm[2]);
      if (k < 0 && /^\d+$/.test(dm[2])) k = +dm[2];
      if (k < 0) { const nm = (D.districts.cols.name || []) as unknown[]; k = nm.findIndex((x) => String(x).toLowerCase() === dm[2].toLowerCase()); }
      return k >= 0 && k < D.districts.n ? { kind: 'district', di: k } : null;
    }
    // ?compare= names a city exactly (or by an old / alternate name): "a" or "IND" must not pick the
    // first city that happens to start with those letters
    const c = this.app.findCity(s.replace(/^city:/i, ''), false);
    return c ? { kind: 'city', c } : null;
  }

  /** two different places of the same kind (a city against itself, or a city against a district, has nothing to compare) */
  comparable(a: Side, b: Side): boolean {
    return a.kind === b.kind && this.key(a) !== this.key(b);
  }

  name(s: Side) { return s.kind === 'city' ? s.c.name : this.app.d.districtName(s.di); }

  // ------------------------------------------------------------------ pick
  startPick(first: Side) {
    const opener = document.activeElement as HTMLElement | null;
    this.close();
    this.opener = opener && opener !== document.body && !opener.closest('.cmp-wrap') ? opener : null;
    this.picking = first;
    const el = this.pickEl || document.createElement('div');
    el.className = 'cmp-pick card ui';
    const what = first.kind === 'city' ? 'city' : 'district';
    el.innerHTML = `<span class="cp-ic">⚖</span><div class="cp-main"><div class="cp-t">Compare <b>${esc(this.name(first))}</b> with…</div>
      <div class="cp-row"><input type="search" placeholder="Type a ${what} name…" autocomplete="off" spellcheck="false" aria-label="Second ${what}" /><span class="cp-or">or click a ${what === 'city' ? 'city banner' : 'hex'} on the map</span></div>
      <div class="cp-res" id="cp-res" role="listbox" aria-label="Matching ${what === 'city' ? 'cities' : 'districts'}" hidden></div></div><button class="cp-x" title="Cancel (Esc)" aria-label="Cancel">✕</button>`;
    if (!this.pickEl) { $('#app').appendChild(el); this.pickEl = el; }
    document.body.classList.add('cmp-picking');
    const inp = $('input', el) as HTMLInputElement;
    const res = $('.cp-res', el);
    inp.setAttribute('role', 'combobox');
    inp.setAttribute('aria-autocomplete', 'list');
    inp.setAttribute('aria-controls', 'cp-res');
    inp.setAttribute('aria-expanded', 'false');
    inp.setAttribute('enterkeyhint', 'go');
    let shown: Side[] = [];
    let active = 0;
    const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const mark = () => {
      $$('.sr', res).forEach((x, k) => { x.classList.toggle('active', k === active); x.setAttribute('aria-selected', String(k === active)); });
      if (shown.length && !res.hidden) inp.setAttribute('aria-activedescendant', `cp-opt-${active}`); else inp.removeAttribute('aria-activedescendant');
    };
    const render = () => {
      const q = norm(inp.value.trim());
      if (!q) { res.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); return; }
      const D = this.app.d;
      const cand: { s: Side; n: string; sub: string; r: number }[] = [];
      // the same names as the map search: Bangalore, Bombay, Gurgaon… and "did you mean" for typos
      if (first.kind === 'city') for (const m of this.app.cityMatches(inp.value)) { if (m.c.id === first.c.id || cand.some((x) => x.s.kind === 'city' && x.s.c.id === m.c.id)) continue; cand.push({ s: { kind: 'city', c: m.c }, n: m.label, sub: m.sub, r: m.score }); }
      else for (let i = 0; i < D.districts.n; i++) { if (i === first.di) continue; const nm = String(D.districtValue('name', i) ?? ''); const n = norm(nm); const p = n === q ? 4 : n.startsWith(q) ? 3 : n.includes(q) ? 1 : 0; if (p) cand.push({ s: { kind: 'district', di: i }, n: nm, sub: `${D.districtValue('admin1', i) ?? ''}, ${D.countryName(String(D.districtValue('country', i) ?? ''))}`, r: p * 100 }); }
      cand.sort((x, y) => y.r - x.r);
      const top = cand.slice(0, 8);
      shown = top.map((x) => x.s);
      active = 0;
      res.hidden = false;
      res.innerHTML = top.length ? top.map((x, k) => `<div class="sr${k === 0 ? ' active' : ''}" id="cp-opt-${k}" role="option" aria-selected="${k === 0}" data-k="${k}"><div>${esc(x.n)}<br><small>${esc(x.sub)}</small></div></div>`).join('') : `<div class="sr muted" role="option" aria-disabled="true">No ${what} called “${esc(inp.value.trim())}” — check the spelling, or click one on the map</div>`;
      inp.setAttribute('aria-expanded', 'true');
      mark();
    };
    inp.oninput = render;
    inp.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { this.cancelPick(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, Math.min(shown.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1))); mark(); }
      // Enter picks: its default action must not also press the card's ✕, which takes focus in this same keystroke
      if (e.key === 'Enter') { e.preventDefault(); if (shown[active]) this.choose(shown[active]); }
    };
    res.onmousedown = (e) => { const r = (e.target as HTMLElement).closest('[data-k]') as HTMLElement | null; if (r) { e.preventDefault(); this.choose(shown[+r.dataset.k!]); } };
    ($('.cp-x', el) as HTMLElement).onclick = () => this.cancelPick();
    el.hidden = false;
    el.style.opacity = '0';
    tween(200, (t) => { el.style.opacity = String(t); el.style.transform = `translate(-50%, ${(1 - t) * -10}px)`; }).then(() => { el.style.transform = 'translate(-50%, 0)'; });
    // phones keep the on-screen keyboard down (a banner tap is the easier pick), unless the pick was
    // started from a keyboard
    if (window.innerWidth > 820 || this.opener?.matches(':focus-visible')) setTimeout(() => inp.focus(), 50);
  }

  cancelPick() {
    const wasPicking = !!this.picking;
    this.picking = null;
    document.body.classList.remove('cmp-picking');
    if (this.pickEl) {
      const hadFocus = this.pickEl.contains(document.activeElement);
      this.pickEl.hidden = true;
      // cancelled from the keyboard: back to the ⚖ Compare button
      if (wasPicking && hadFocus && this.opener?.isConnected) this.opener.focus({ preventScroll: true });
    }
  }

  private choose(s: Side) {
    const a = this.picking;
    // the card's focus trap returns focus to whatever is focused now: make that the ⚖ Compare button,
    // not the picker's input, which is about to be hidden
    if (this.opener?.isConnected) this.opener.focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur?.();
    this.picking = null;
    this.cancelPick();
    // open on the next frame: nothing of this keystroke or click can reach the new card
    if (a) requestAnimationFrame(() => { void this.open(a, s); });
  }

  /** map clicks while picking: true when consumed */
  onMapCity(c: City): boolean {
    if (!this.picking) return false;
    if (this.picking.kind === 'city') { if (c.id !== this.picking.c.id) this.choose({ kind: 'city', c }); return true; }
    return false;
  }

  onMapHex(i: number): boolean {
    if (!this.picking) return false;
    const D = this.app.d;
    if (this.picking.kind === 'district') { const di = D.district[i]; if (di >= 0 && di !== this.picking.di) this.choose({ kind: 'district', di }); return true; }
    const c = D.cityRef(D.city[i]) || D.cityRef(D.owner[i]);
    if (c && c.id !== this.picking.c.id) this.choose({ kind: 'city', c });
    return true;
  }

  // ------------------------------------------------------------------ card
  async open(a: Side, b: Side): Promise<void> {
    this.cancelPick();
    if (!this.comparable(a, b)) return;
    const tok = ++this.token;
    this.a = a; this.b = b;
    // founding dates come from cityinfo.json (large): show the card at once and fill them in when it arrives
    const pending = a.kind === 'city' && b.kind === 'city' && (cityInfoFor(a.c) === undefined || cityInfoFor(b.c) === undefined);
    if (pending) loadCityInfo().catch(() => null).then(() => {
      if (tok !== this.token || !this.el) return;
      const cardEl = $('.cmp-card', this.el) as HTMLElement;
      const hadFocus = cardEl.contains(document.activeElement);
      cardEl.innerHTML = this.html(a, b);
      if (hadFocus) ($('.cmp-x', cardEl) as HTMLElement | null)?.focus({ preventScroll: true });
    });
    const fresh = !this.el;
    if (!this.el) {
      const el = document.createElement('div');
      el.className = 'cmp-wrap ui';
      el.innerHTML = `<div class="cmp-card card" role="dialog" aria-modal="true" aria-label="Comparison"></div>`;
      $('#app').appendChild(el);
      this.el = el;
      el.addEventListener('mousedown', (e) => { if (e.target === el) this.close(); });
      el.addEventListener('click', (e) => this.onClick(e));
    }
    const cardEl = $('.cmp-card', this.el) as HTMLElement;
    const hadFocus = cardEl.contains(document.activeElement);
    cardEl.innerHTML = this.html(a, b, pending);
    if (fresh) { this.release?.(); this.release = trapFocus(cardEl, $('.cmp-x', cardEl)); }
    else if (hadFocus) ($('.cmp-x', cardEl) as HTMLElement | null)?.focus({ preventScroll: true });
    document.body.classList.add('cmp-open');
    this.app.syncURL();
    if (fresh) {
      const el = this.el!, card = $('.cmp-card', el) as HTMLElement;
      el.style.opacity = '0';
      await tween(240, (t) => { el.style.opacity = String(t); card.style.transform = `translateY(${(1 - t) * 18}px) scale(${0.97 + 0.03 * t})`; });
      card.style.transform = '';
    }
    if (tok !== this.token || !this.el) return;
    // bars grow in
    const bars = $$('.cb i', this.el);
    for (const b of bars) b.style.transform = 'scaleX(0)';
    await tween(520, (t) => { for (const b of bars) b.style.transform = `scaleX(${t})`; });
    for (const b of bars) b.style.transform = '';
  }

  close() {
    this.token++;
    if (this.pickEl && !this.pickEl.hidden) this.cancelPick();
    if (!this.el) return;
    this.el.remove();
    this.el = null;
    const r = this.release;
    this.release = null;
    r?.();
    this.a = this.b = null;
    document.body.classList.remove('cmp-open');
    this.app.syncURL();
  }

  private onClick(e: MouseEvent) {
    const t = e.target as HTMLElement;
    if (t.closest('.cmp-x')) { this.close(); return; }
    if (t.closest('.cmp-swap') && this.a && this.b) { this.open(this.b, this.a); return; }
    const ch = t.closest('[data-change]') as HTMLElement | null;
    if (ch && this.a && this.b) { const keep = ch.dataset.change === 'a' ? this.b : this.a; this.close(); this.startPick(keep); return; }
    const g = t.closest('[data-cgo]') as HTMLElement | null;
    if (g && this.a && this.b) {
      const s = g.dataset.cgo === 'a' ? this.a : this.b;
      this.close();
      if (s.kind === 'city') { this.app.focusCity(s.c, Math.max(this.app.map.cam.s, 2.6), undefined, true); this.app.openCity(s.c.id); }
      else this.app.flyToDistrict(s.di);
    }
  }

  // ------------------------------------------------------------------ stats
  private cityStats(c: City) {
    const D = this.app.d;
    const info = cityInfoFor(c);
    const cd = (c.census_districts || []) as { id: number; w: number }[];
    const wmean = (col: string) => {
      let s = 0, w = 0;
      for (const x of cd) { const v = D.districtValue(col, x.id); if (typeof v === 'number' && Number.isFinite(v)) { s += v * (x.w || 0); w += x.w || 0; } }
      return w > 0 ? s / w : null;
    };
    let rel: string | null = null, relShare = 0;
    const relCols = Object.keys(D.districts.cols).filter((k) => /^rel_(hindu|muslim|christian|sikh|buddhist|jain)$/.test(k));
    for (const k of relCols) { const v = wmean(k); if (v != null && v > relShare) { relShare = v; rel = k.slice(4); } }
    const gpc = c.great_people_counts as Record<string, number> | undefined;
    const gp = gpc && typeof gpc === 'object' ? Object.values(gpc).reduce((a, b) => a + (+b || 0), 0) : gpList(c).length;
    const gdp = typeof c.gdp_usd_bn === 'number' ? c.gdp_usd_bn as number : typeof c.gdp === 'number' ? (c.gdp as number) / 1e9 : null;
    const pt = typeof c.pop_territory === 'number' ? c.pop_territory as number : c.pop;
    const founded = info && typeof info.founded_year === 'number' ? info.founded_year : typeof c.founded_year === 'number' ? c.founded_year as number : null;
    // approximate dates (estimates, archaeology, first mentions) read "c. …" rather than a precise year
    const approx = !!info && !['documented founding', 'modern planned city', 'municipal status'].includes(String((info as any).confidence || ''));
    return {
      pop: c.pop && c.pop > 0 ? c.pop : null, size: c.size, gdp: gdp && gdp > 0 ? gdp : null, gpc: gdp && pt ? gdp * 1e9 / pt : null,
      lit: wmean('literacy_rate'), rel, relShare, gp: gp || null, wonders: ((c.wonders || []) as unknown[]).filter(hasValue).length || null,
      founded, approx, age: info ? ageText(info) : founded != null ? ageText({ founded_year: founded }) : '', yields: cityYields(D, c),
    };
  }

  private rows(a: Side, b: Side): Row[] {
    const D = this.app.d;
    const ys = D.meta.yields || [];
    const out: Row[] = [];
    if (a.kind === 'city' && b.kind === 'city') {
      const A = this.cityStats(a.c), B = this.cityStats(b.c);
      out.push({ label: 'Population', icon: '👥', a: A.pop, b: B.pop, fa: fmt(A.pop, 'compact'), fb: fmt(B.pop, 'compact'), lead: 'hi', tip: 'Urban-centre population (GHSL 2025)' });
      out.push({ label: 'City size', icon: '⬢', a: A.size, b: B.size, lead: 'hi' });
      out.push({ label: 'GDP (PPP)', icon: '💰', a: A.gdp, b: B.gdp, fa: A.gdp != null ? `$${fmt(A.gdp, A.gdp < 10 ? 'float1' : 'int')} bn` : '', fb: B.gdp != null ? `$${fmt(B.gdp, B.gdp < 10 ? 'float1' : 'int')} bn` : '', lead: 'hi' });
      out.push({ label: 'GDP per person', icon: '💵', a: A.gpc, b: B.gpc, fa: A.gpc != null ? `$${fmt(A.gpc, 'compact')}` : '', fb: B.gpc != null ? `$${fmt(B.gpc, 'compact')}` : '', lead: 'hi' });
      out.push({ label: 'Literacy', icon: '📖', a: A.lit, b: B.lit, fa: A.lit != null ? `${A.lit.toFixed(1)}%` : '', fb: B.lit != null ? `${B.lit.toFixed(1)}%` : '', lead: 'hi', tip: 'Census districts of the city, weighted' });
      for (const y of ys) { const va = A.yields[y.key] || null, vb = B.yields[y.key] || null; out.push({ label: y.name, icon: y.icon, a: va, b: vb, lead: 'hi' }); }
      out.push({ label: 'Wonders', icon: '🏛️', a: A.wonders, b: B.wonders, lead: 'hi' });
      out.push({ label: 'Great People', icon: '⭐', a: A.gp, b: B.gp, lead: 'hi', tip: 'Notable people born here (Wikidata)' });
      out.push({ label: 'Founded', icon: '⌛', a: A.founded, b: B.founded, fa: A.founded != null ? `${(A as any).approx ? 'c. ' : ''}${fmtYear(A.founded)}${A.age ? ` · ${A.age}` : ''}` : '', fb: B.founded != null ? `${(B as any).approx ? 'c. ' : ''}${fmtYear(B.founded)}${B.age ? ` · ${B.age}` : ''}` : '', lead: 'lo', tip: 'Older leads' });
      out.push({ label: 'Largest religion', icon: '🛕', a: A.rel, b: B.rel, fa: A.rel ? `${relName(A.rel)} ${Math.round(A.relShare * 100)}%` : '', fb: B.rel ? `${relName(B.rel)} ${Math.round(B.relShare * 100)}%` : '', lead: null });
    } else if (a.kind === 'district' && b.kind === 'district') {
      const v = (s: number, k: string) => { const x = D.districtValue(k, s); return typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'string' && x ? x : null; };
      const col = (k: string, icon: string, lead: 'hi' | 'lo' | null = 'hi', label?: string) => {
        if (!(k in D.districts.cols)) return;
        const raw: ColumnInfo = D.columns.district[k] || {};
        // unit words that only add noise next to a number ("32 yield", "370 count")
        const info: ColumnInfo = /^(yield|count|persons?|index|people)$/i.test(String(raw.unit || '')) ? { ...raw, unit: '' } : raw;
        const va = v(a.di, k), vb = v(b.di, k);
        out.push({ label: label || info.label || k, icon, a: va, b: vb, fa: va == null ? '' : fmt(va, info), fb: vb == null ? '' : fmt(vb, info), lead: typeof va === 'string' || typeof vb === 'string' ? null : lead, tip: info.desc });
      };
      col('pop_total', '👥'); col('area_km2', '📐', 'hi', 'Area'); col('density', '🏘️'); col('urban_share', '🏙️'); col('literacy_rate', '📖'); col('literacy_gap', '⚖️', 'lo', 'Literacy gap (men − women)');
      col('gdp', '💰'); col('gdp_pc', '💵'); col('shdi', '🎓');
      for (const y of ys) col(y.key, y.icon, 'hi', y.name);
      col('n_whs', '🏛️'); col('great_people', '⭐');
      const rel = (s: number) => { const r = v(s, 'religion_major'), sh = v(s, 'religion_major_share'); return r ? `${relName(String(r))}${typeof sh === 'number' ? ` ${Math.round(sh * 100)}%` : ''}` : ''; };
      out.push({ label: 'Largest religion', icon: '🛕', a: rel(a.di) || null, b: rel(b.di) || null, fa: rel(a.di), fb: rel(b.di), lead: null });
      col('lang_main', '🗣️', null);
    }
    return out.filter((r) => hasValue(r.a) || hasValue(r.b));
  }

  private head(s: Side, side: 'a' | 'b'): string {
    const D = this.app.d;
    if (s.kind === 'city') {
      const c = s.c;
      const col = D.meta.countries[c.country]?.color || '#888';
      return `<div class="ch ${side}" style="--cc:${esc(col)}"><div class="size-hex" style="--cc:${esc(col)}"><span>${esc(c.size)}</span></div>
        <div class="cn"><div class="kicker">${esc(D.countryName(c.country))}${c.admin1 ? ' · ' + esc(c.admin1) : ''}</div><h3 data-cgo="${side}" title="Fly to ${esc(c.name)}">${c.capital === 'national' ? '★ ' : ''}${esc(c.name)}</h3>
        ${c.epithet ? `<div class="epithet-pill" title="${esc(c.epithet_why || '')}">${esc(c.epithet)}</div>` : ''}<button class="cmp-chg" data-change="${side}">change</button></div></div>`;
    }
    const cc = String(D.districtValue('country', s.di) ?? '');
    const col = D.meta.countries[cc]?.color || '#888';
    return `<div class="ch ${side}" style="--cc:${esc(col)}"><div class="size-hex district" style="--cc:${esc(col)}"><span>🗺</span></div>
      <div class="cn"><div class="kicker">${esc(D.countryName(cc))}${D.districtValue('admin1', s.di) ? ' · ' + esc(D.districtValue('admin1', s.di)) : ''}</div><h3 data-cgo="${side}" title="Fly to ${esc(this.name(s))}">${esc(this.name(s))}</h3><button class="cmp-chg" data-change="${side}">change</button></div></div>`;
  }

  private html(a: Side, b: Side, loading = false): string {
    const rows = this.rows(a, b);
    let wa = 0, wb = 0;
    const body = rows.map((r) => {
      const na = typeof r.a === 'number' && Number.isFinite(r.a) ? r.a : null, nb = typeof r.b === 'number' && Number.isFinite(r.b) ? r.b : null;
      const fa = r.fa ?? (r.a == null ? '' : typeof r.a === 'number' ? fmt(r.a, Number.isInteger(r.a) ? 'int' : 'float1') : String(r.a));
      const fb = r.fb ?? (r.b == null ? '' : typeof r.b === 'number' ? fmt(r.b, Number.isInteger(r.b) ? 'int' : 'float1') : String(r.b));
      let la = false, lb = false;
      if (r.lead && na != null && nb != null && na !== nb) { const aHi = na > nb; la = r.lead === 'hi' ? aHi : !aHi; lb = !la; }
      if (la) wa++; if (lb) wb++;
      // bars: proportional to the larger value ("older" rows have no bars)
      const bars = r.lead === 'hi' && (na != null || nb != null);
      const mx = Math.max(Math.abs(na ?? 0), Math.abs(nb ?? 0)) || 1;
      const pa = bars && na != null ? Math.max(2, Math.abs(na) / mx * 100) : 0, pb = bars && nb != null ? Math.max(2, Math.abs(nb) / mx * 100) : 0;
      return `<div class="cr${bars ? '' : ' nobar'}"${r.tip ? ` title="${esc(r.tip)}"` : ''}>
        <div class="cv a${la ? ' lead' : ''}">${esc(fa) || '<span class="muted">—</span>'}</div>
        <div class="cb a">${bars ? `<i style="width:${pa.toFixed(1)}%"></i>` : ''}</div>
        <div class="cl"><span class="ic">${esc(r.icon || '')}</span>${esc(r.label)}</div>
        <div class="cb b">${bars ? `<i style="width:${pb.toFixed(1)}%"></i>` : ''}</div>
        <div class="cv b${lb ? ' lead' : ''}">${esc(fb) || '<span class="muted">—</span>'}</div></div>`;
    }).join('');
    const tally = `<div class="cmp-tally"><span class="${wa > wb ? 'win' : ''}">${wa}</span><small>categories led</small><span class="${wb > wa ? 'win' : ''}">${wb}</span></div>`;
    return `<button class="cmp-x" title="Close (Esc)" aria-label="Close">✕</button>
      <div class="cmp-kicker">⚖ Head to head</div>
      <div class="cmp-head">${this.head(a, 'a')}<button class="cmp-swap" title="Swap sides">⇄</button>${this.head(b, 'b')}</div>
      ${tally}
      <div class="cmp-rows">${body || '<div class="muted" style="text-align:center;padding:20px">No comparable statistics</div>'}</div>
      <div class="cmp-foot small muted">${loading ? 'Loading founding dates… · ' : ''}Bars scale to the larger value · gold marks the leader · click a name to fly there</div>`;
  }
}
