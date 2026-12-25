// Explorer: any two district columns -> scatter + sortable table, linked to the map.
import { scaleLinear, scaleLog } from 'd3-scale';
import type { Data } from '../data';
import { esc, fmt } from '../format';
import type { ColumnInfo } from '../types';
import { $, $$ } from './dom';

export interface ExplorerHost {
  d: Data;
  goDistrict(di: number): void;
  hoverDistrict(di: number): void;
  setHighlightHexes(h: number[] | null): void;
  setExplorerLens(col: string | null, log: boolean): void;
}

interface Opt { key: string; label: string; group: string; info: ColumnInfo }

export class Explorer {
  x = ''; y = '';
  logX = false; logY = false;
  sizeByPop = true;
  countries = new Set<string>();
  brush: [number, number, number, number] | null = null; // data coords x0,x1,y0,y1
  sortKey = 'y'; sortDir = -1;
  hl = -1;
  private nFiltered = 0;
  root: HTMLElement | null = null;
  /** the panel element the Explorer is mounted into (root is a fresh wrapper inside it per mount, so
   *  listeners never pile up on the shared panel body) */
  private container: HTMLElement | null = null;
  private opts: Opt[] = [];
  private pts: { i: number; sx: number; sy: number; r: number }[] = [];
  private W = 680; private H = 360;
  private M = { l: 58, r: 14, t: 14, b: 40 };

  constructor(private host: ExplorerHost) { this.choices(); }

  /** what the axes can show. The districts arrive a little after the map: asked again until they are there. */
  private choices() {
    if (this.opts.length) return;
    const d = this.host.d;
    const cols = d.districts.cols;
    for (const k of Object.keys(cols)) {
      const a = cols[k];
      let num = 0, tot = 0;
      for (let i = 0; i < a.length && tot < 200; i++) if (a[i] != null) { tot++; if (typeof a[i] === 'number') num++; }
      if (!tot || num / tot < 0.9) continue;
      if (/^(x_lon|x_lat|census_code|state_code|census_year|rel_year)$/.test(k) || /^(x_)?(rel|religion)_/.test(k)) continue; // (faiths are not measured against anything)
      const info = d.columns.district[k] || {};
      this.opts.push({ key: k, label: info.label || k.replace(/^x_/, '').replace(/_/g, ' '), group: info.group || 'Other', info });
    }
    this.opts.sort((a, b) => a.group.localeCompare(b.group) || a.label.localeCompare(b.label));
    const has = (k: string) => this.opts.some((o) => o.key === k);
    this.x = ['literacy_rate', 'x_gdp_pc_usd', 'x_pop_density'].find(has) || this.opts[0]?.key || '';
    this.y = ['gdp_pc', 'x_gdp_pc_usd', 'hh_electricity', 'x_stunting', 'sex_ratio'].find((k) => has(k) && k !== this.x) || this.opts[1]?.key || this.x;
    if (has('x_pop_density') && this.x === 'x_pop_density') this.logX = true;
    if (this.y === 'x_gdp_pc_usd' || this.y === 'gdp_pc') this.logY = autoLog(d, this.y) || this.y === 'gdp_pc';
    const cs = new Set((cols.country || []) as string[]);
    for (const c of d.meta.scope || []) if (cs.has(c)) this.countries.add(c);
    for (const c of cs) if (c) this.countries.add(c);
  }

  setCols(x?: string | null, y?: string | null) {
    this.choices();
    const has = (k: string) => this.opts.some((o) => o.key === k);
    // older links / the automation API used pipeline names (x_gdp_pc_usd): fall back to the current column
    const resolve = (k?: string | null) => (!k ? null : has(k) ? k : [k.replace(/^x_/, ''), k.replace(/^x_/, '').replace(/_usd$/, ''), 'x_' + k].find(has) || null);
    x = resolve(x); y = resolve(y);
    if (x) { this.x = x; this.logX = autoLog(this.host.d, x); }
    if (y) { this.y = y; this.logY = autoLog(this.host.d, y); }
    this.brush = null;
  }

  label(k: string) { return this.opts.find((o) => o.key === k)?.label || k; }
  info(k: string): ColumnInfo { return this.opts.find((o) => o.key === k)?.info || {}; }

  mount(container: HTMLElement) {
    this.container = container;
    container.innerHTML = '<div class="ex-root"></div>';
    const el = container.firstElementChild as HTMLElement;
    this.root = el;
    const d = this.host.d;
    this.choices();
    if (!this.opts.length) {
      el.innerHTML = `<div class="ph"><h2>Explorer</h2><div class="sub">The districts are on their way…</div></div>`;
      const again = () => { if (this.root !== el || !el.isConnected) return; this.choices(); if (this.opts.length) this.mount(container); else window.setTimeout(again, 400); };
      window.setTimeout(again, 300);
      return;
    }
    const cs = [...new Set((d.districts.cols.country || []) as string[])].filter(Boolean);
    el.innerHTML = `<div class="ph"><div class="sub">${d.districts.n} districts · pick two things and see where they go together</div><h2>Explorer</h2></div>
      <div class="ex-controls"><div><label>From left to right</label><div class="combo" data-axis="x"></div></div><div><label>From bottom to top</label><div class="combo" data-axis="y"></div></div></div>
      <div class="ex-opts">
        <label><input type="checkbox" data-o="logX"${this.logX ? ' checked' : ''}> Spread out small numbers, left to right</label>
        <label><input type="checkbox" data-o="logY"${this.logY ? ' checked' : ''}> Spread out small numbers, bottom to top</label>
        <label><input type="checkbox" data-o="sizeByPop"${this.sizeByPop ? ' checked' : ''}> Bigger dots for more people</label>
        <button class="ctl" data-o="swap" title="Swap the two">⇄ Swap</button>
        <span class="muted small">Draw a box around some dots to pick them. The map shows the first choice.</span>
      </div>
      <div class="cfilter">${cs.map((c) => `<button type="button" aria-pressed="${this.countries.has(c)}" class="cbtn${this.countries.has(c) ? '' : ' off'}" data-c="${esc(c)}" style="border-color:${d.meta.countries[c]?.color || '#888'}"><i style="background:${d.meta.countries[c]?.color || '#888'}"></i>${esc(d.countryName(c))}</button>`).join('')}</div>
      <svg class="scatter" role="img" aria-label="One dot for each district. The table below has the same numbers." viewBox="0 0 ${this.W} ${this.H}" preserveAspectRatio="xMidYMid meet"></svg>
      <div class="ex-stats"></div>
      <div class="ex-table"><div class="ex-scroll"><table></table></div></div>`;
    for (const c of $$('.combo', el)) this.combo(c, c.dataset.axis as 'x' | 'y');
    el.addEventListener('change', (e) => {
      const t = e.target as HTMLInputElement;
      const o = t.dataset.o;
      if (o === 'logX' || o === 'logY' || o === 'sizeByPop') { (this as any)[o] = t.checked; this.brush = null; this.update(); }
    });
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const cb = t.closest('.cbtn') as HTMLElement | null;
      if (cb) {
        const c = cb.dataset.c!;
        if (this.countries.has(c)) this.countries.delete(c); else this.countries.add(c);
        cb.classList.toggle('off', !this.countries.has(c)); cb.setAttribute('aria-pressed', String(this.countries.has(c)));
        this.update();
        return;
      }
      if (t.closest('[data-o="swap"]')) { [this.x, this.y] = [this.y, this.x]; [this.logX, this.logY] = [this.logY, this.logX]; this.brush = null; this.mount(container); return; }
      const th = t.closest('th') as HTMLElement | null;
      if (th?.dataset.k) { if (this.sortKey === th.dataset.k) this.sortDir *= -1; else { this.sortKey = th.dataset.k; this.sortDir = th.dataset.k === 'name' ? 1 : -1; } this.table(); return; }
      const tr = t.closest('tr[data-i]') as HTMLElement | null;
      if (tr) this.host.goDistrict(+tr.dataset.i!);
    });
    el.addEventListener('mouseover', (e) => {
      const tr = (e.target as HTMLElement).closest('tr[data-i]') as HTMLElement | null;
      if (tr) this.setHl(+tr.dataset.i!);
    });
    el.querySelector('.ex-table')!.addEventListener('mouseleave', () => this.setHl(-1));
    this.bindSvg($('svg', el) as unknown as SVGSVGElement);
    this.update();
  }

  private combo(el: HTMLElement, axis: 'x' | 'y') {
    const cur = () => (axis === 'x' ? this.x : this.y);
    el.innerHTML = `<button type="button" class="combo-btn" aria-label="${axis === 'x' ? 'From left to right' : 'From bottom to top'}: ${esc(this.label(cur()))}. Change">${esc(this.label(cur()))}</button>`;
    const btn = $('.combo-btn', el);
    btn.onclick = (ev) => {
      ev.stopPropagation();
      if ($('.combo-pop', el)) { $('.combo-pop', el).remove(); return; }
      $$('.combo-pop').forEach((p) => p.remove());
      const pop = document.createElement('div');
      pop.className = 'combo-pop';
      pop.innerHTML = `<input aria-label="Search the things to show" placeholder="Search ${this.opts.length} things to show…"><div class="combo-list"></div>`;
      el.appendChild(pop);
      const inp = $('input', pop) as HTMLInputElement;
      const list = $('.combo-list', pop);
      const render = () => {
        const q = inp.value.toLowerCase();
        let g = '';
        list.innerHTML = this.opts.filter((o) => !q || (o.label + ' ' + o.key + ' ' + o.group).toLowerCase().includes(q)).map((o) => {
          const h = o.group !== g ? `<div class="g">${esc((g = o.group))}</div>` : '';
          return `${h}<div class="o${o.key === cur() ? ' on' : ''}" data-k="${esc(o.key)}">${esc(o.label)}${o.info.unit ? ` <small>(${esc(o.info.unit)})</small>` : ''}</div>`;
        }).join('') || '<div class="o muted">No match</div>';
      };
      render();
      inp.oninput = render;
      inp.focus();
      const close = (e3: MouseEvent) => { if (!el.contains(e3.target as Node)) { pop.remove(); document.removeEventListener('mousedown', close); } };
      document.addEventListener('mousedown', close);
      list.onclick = (e2) => {
        const k = ((e2.target as HTMLElement).closest('.o') as HTMLElement | null)?.dataset.k;
        if (!k) return;
        this.setCols(axis === 'x' ? k : null, axis === 'y' ? k : null);
        pop.remove();
        document.removeEventListener('mousedown', close);
        if (this.container) this.mount(this.container);
      };
      inp.onkeydown = (e4) => { e4.stopPropagation(); if (e4.key === 'Escape') { pop.remove(); document.removeEventListener('mousedown', close); } };
    };
  }

  private rows(): number[] {
    const d = this.host.d;
    const X = d.districts.cols[this.x] as (number | null)[], Y = d.districts.cols[this.y] as (number | null)[];
    const C = (d.districts.cols.country || []) as string[];
    const out: number[] = [];
    this.nFiltered = 0;
    for (let i = 0; i < d.districts.n; i++) {
      const x = X?.[i], y = Y?.[i];
      if (x == null || y == null || !Number.isFinite(x) || !Number.isFinite(y)) continue;
      if (this.logX && x <= 0) continue;
      if (this.logY && y <= 0) continue;
      if (C.length && !this.countries.has(C[i])) { this.nFiltered++; continue; }
      out.push(i);
    }
    return out;
  }

  private selected(rows: number[]): number[] {
    if (!this.brush) return rows;
    const d = this.host.d;
    const X = d.districts.cols[this.x] as number[], Y = d.districts.cols[this.y] as number[];
    const [x0, x1, y0, y1] = this.brush;
    return rows.filter((i) => X[i] >= x0 && X[i] <= x1 && Y[i] >= y0 && Y[i] <= y1);
  }

  update() {
    if (!this.root) return;
    this.host.setExplorerLens(this.x, this.logX);
    this.scatter();
    this.table();
  }

  private scales(rows: number[]) {
    const d = this.host.d;
    const X = d.districts.cols[this.x] as number[], Y = d.districts.cols[this.y] as number[];
    let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    for (const i of rows) { xmin = Math.min(xmin, X[i]); xmax = Math.max(xmax, X[i]); ymin = Math.min(ymin, Y[i]); ymax = Math.max(ymax, Y[i]); }
    if (!rows.length) { xmin = ymin = this.logX ? 1 : 0; xmax = ymax = 10; }
    const { l, r, t, b } = this.M;
    const sx = (this.logX ? scaleLog() : scaleLinear()).domain([xmin, xmax === xmin ? xmin + 1 : xmax]).range([l, this.W - r]).nice();
    const sy = (this.logY ? scaleLog() : scaleLinear()).domain([ymin, ymax === ymin ? ymin + 1 : ymax]).range([this.H - b, t]).nice();
    return { sx, sy, X, Y };
  }

  private scatter() {
    const svg = $('svg', this.root!) as unknown as SVGSVGElement;
    const d = this.host.d;
    const rows = this.rows();
    const sel = new Set(this.selected(rows));
    const { sx, sy, X, Y } = this.scales(rows);
    const P = d.districts.cols.pop_total as (number | null)[] | undefined;
    const C = (d.districts.cols.country || []) as string[];
    let pmax = 1;
    if (P) for (const i of rows) pmax = Math.max(pmax, P[i] || 0);
    const xi = this.info(this.x), yi = this.info(this.y);
    const tf = (v: number, info: ColumnInfo) => esc(fmt(v, info, { unit: false, short: true }));
    // axis unit: shares are drawn as %, so "(share of households 0-1)" would contradict the ticks
    const unitOf = (info: ColumnInfo) => { const f = String(info.format || ''); const u = String(info.unit || ''); return f === 'share' || f === 'pct' || /^share|0-1|^frac/i.test(u) ? '%' : u; };
    const xt = sx.ticks(7).filter((v, k, a) => !this.logX || a.length < 10 || [1, 2, 5].includes(+String(v).replace(/^0\.0*/, '')[0]));
    const yt = sy.ticks(6).filter((v, k, a) => !this.logY || a.length < 9 || [1, 2, 5].includes(+String(v).replace(/^0\.0*/, '')[0]));
    const { l, r, t, b } = this.M;
    this.pts = [];
    const circles: string[] = [];
    const order = [...rows].sort((a, b2) => (P ? (P[b2] || 0) - (P[a] || 0) : 0));
    for (const i of order) {
      const px = sx(X[i]), py = sy(Y[i]);
      const rad = this.sizeByPop && P ? 1.8 + Math.sqrt((P[i] || 0) / pmax) * 11 : 3;
      this.pts.push({ i, sx: px, sy: py, r: rad });
      const col = d.meta.countries[C[i]]?.color || '#c9a64a';
      circles.push(`<circle class="pt" data-i="${i}" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${rad.toFixed(1)}" fill="${col}" fill-opacity="${sel.has(i) ? 0.82 : 0.15}"/>`);
    }
    let brush = '';
    if (this.brush) {
      const [x0, x1, y0, y1] = this.brush;
      brush = `<rect class="brush" x="${sx(x0)}" y="${sy(y1)}" width="${sx(x1) - sx(x0)}" height="${sy(y0) - sy(y1)}"/>`;
    }
    svg.innerHTML = `<g class="axis">${xt.map((v) => `<line x1="${sx(v)}" x2="${sx(v)}" y1="${t}" y2="${this.H - b}"/><text x="${sx(v)}" y="${this.H - b + 14}" text-anchor="middle">${tf(+v, xi)}</text>`).join('')}
      ${yt.map((v) => `<line x1="${l}" x2="${this.W - r}" y1="${sy(v)}" y2="${sy(v)}"/><text x="${l - 6}" y="${sy(v) + 3}" text-anchor="end">${tf(+v, yi)}</text>`).join('')}</g>
      <text class="lab" x="${(l + this.W - r) / 2}" y="${this.H - 6}" text-anchor="middle">${esc(this.label(this.x))}${unitOf(xi) ? ` (${esc(unitOf(xi))})` : ''}${''}</text>
      <text class="lab" transform="translate(13,${(t + this.H - b) / 2}) rotate(-90)" text-anchor="middle">${esc(this.label(this.y))}${unitOf(yi) ? ` (${esc(unitOf(yi))})` : ''}${''}</text>
      <g class="pts">${circles.join('')}</g>${brush}<g class="hlg"></g>`;
    // stats
    const sl = [...sel];
    const tx = (v: number) => (this.logX ? Math.log10(v) : v), ty = (v: number) => (this.logY ? Math.log10(v) : v);
    let rr = NaN;
    if (sl.length > 2) {
      let mx = 0, my = 0;
      for (const i of sl) { mx += tx(X[i]); my += ty(Y[i]); }
      mx /= sl.length; my /= sl.length;
      let sxy = 0, sxx = 0, syy = 0;
      for (const i of sl) { const a = tx(X[i]) - mx, c = ty(Y[i]) - my; sxy += a * c; sxx += a * a; syy += c * c; }
      rr = sxy / Math.sqrt(sxx * syy);
    }
    $('.ex-stats', this.root!).innerHTML = `<span><b>${sl.length}</b> district${sl.length === 1 ? '' : 's'}${this.brush ? ' in your box' : ''}</span>${Number.isFinite(rr) ? `<span title="${rr.toFixed(2)}, where 0 is no link and 1 or −1 is a perfect one">${together(rr)}</span>` : ''}${this.nFiltered ? `<span>${this.nFiltered} hidden by the country filter</span>` : ''}`;
    this.host.setHighlightHexes(this.brush ? sl.flatMap((i) => d.districtHexes.get(i) || []) : null);
    this.drawHl();
  }

  private bindSvg(svg: SVGSVGElement) {
    let start: [number, number] | null = null;
    let rect: SVGRectElement | null = null;
    // the plot scales with the panel (viewBox): map client px back to plot units
    const pos = (e: MouseEvent): [number, number] => { const b = svg.getBoundingClientRect(); return [(e.clientX - b.left) * this.W / Math.max(1, b.width), (e.clientY - b.top) * this.H / Math.max(1, b.height)]; };
    const nearest = (x: number, y: number) => {
      let best = -1, bd = 1e9;
      for (const p of this.pts) { const dd = Math.hypot(p.sx - x, p.sy - y) - p.r; if (dd < bd) { bd = dd; best = p.i; } }
      return bd < 6 ? best : -1;
    };
    svg.addEventListener('mousedown', (e) => {
      start = pos(e);
      rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('class', 'brush');
      svg.appendChild(rect);
    });
    svg.addEventListener('mousemove', (e) => {
      const [x, y] = pos(e);
      if (start && rect) {
        rect.setAttribute('x', String(Math.min(x, start[0]))); rect.setAttribute('y', String(Math.min(y, start[1])));
        rect.setAttribute('width', String(Math.abs(x - start[0]))); rect.setAttribute('height', String(Math.abs(y - start[1])));
        return;
      }
      this.setHl(nearest(x, y));
    });
    const end = (e: MouseEvent) => {
      if (!start) return;
      const [x, y] = pos(e);
      const moved = Math.hypot(x - start[0], y - start[1]) > 5;
      const rows = this.rows();
      const { sx, sy } = this.scales(rows);
      if (moved) {
        const xa = [sx.invert(Math.min(x, start[0])), sx.invert(Math.max(x, start[0]))];
        const ya = [sy.invert(Math.max(y, start[1])), sy.invert(Math.min(y, start[1]))];
        this.brush = [xa[0], xa[1], ya[0], ya[1]];
      } else {
        const n = nearest(x, y);
        if (n >= 0) this.host.goDistrict(n);
        else this.brush = null;
      }
      start = null; rect?.remove(); rect = null;
      this.scatter(); this.table();
    };
    svg.addEventListener('mouseup', end);
    svg.addEventListener('mouseleave', (e) => { if (start) end(e); this.setHl(-1); });
  }

  setHl(i: number) {
    if (i === this.hl) return;
    this.hl = i;
    this.host.hoverDistrict(i);
    this.drawHl();
    if (this.root) for (const tr of $$('tr.hl', this.root)) tr.classList.remove('hl');
    if (i >= 0 && this.root) this.root.querySelector(`tr[data-i="${i}"]`)?.classList.add('hl');
  }

  private drawHl() {
    if (!this.root) return;
    const g = this.root.querySelector('.hlg');
    if (!g) return;
    const p = this.pts.find((q) => q.i === this.hl);
    if (!p) { g.innerHTML = ''; return; }
    const d = this.host.d;
    const name = d.districtName(p.i);
    const tx = Math.min(p.sx + 10, this.W - 170);
    // the label box sits above the point, or below it near the top edge (it was clipped there)
    const by = p.sy - 30 < 2 ? p.sy + 8 : p.sy - 30;
    g.innerHTML = `<circle cx="${p.sx}" cy="${p.sy}" r="${p.r + 3}" fill="none" stroke="#fff" stroke-width="2"/>
      <rect x="${tx - 4}" y="${by}" width="168" height="36" rx="3" fill="rgba(9,24,35,0.95)" stroke="#8a7234"/>
      <text x="${tx}" y="${by + 14}" fill="#f0d68a" font-size="11.5" font-family="Cinzel, serif">${esc(name.length > 24 ? name.slice(0, 23) + '…' : name)}</text>
      <text x="${tx}" y="${by + 27}" fill="#e9e2cc" font-size="10.5">${esc(fmt(d.districtValue(this.x, p.i), this.info(this.x), { short: true }))} · ${esc(fmt(d.districtValue(this.y, p.i), this.info(this.y), { short: true }))}</text>`;
  }

  private table() {
    if (!this.root) return;
    const d = this.host.d;
    const rows = this.selected(this.rows());
    const key = this.sortKey === 'x' ? this.x : this.sortKey === 'y' ? this.y : this.sortKey;
    const V = d.districts.cols[key] || [];
    rows.sort((a, b) => {
      const va = V[a], vb = V[b];
      if (va == null) return 1; if (vb == null) return -1;
      return (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb))) * this.sortDir;
    });
    const lim = rows.slice(0, 400);
    const C = (d.districts.cols.country || []) as string[];
    const arrow = (k: string) => (this.sortKey === k ? `<span aria-hidden="true"> ${this.sortDir > 0 ? '▲' : '▼'}</span>` : '');
    const by = (k: string) => (this.sortKey === k ? ` aria-sort="${this.sortDir > 0 ? 'ascending' : 'descending'}"` : '');
    $('table', $('.ex-table', this.root)).innerHTML = `<thead><tr><th tabindex="0" data-k="name"${by('name')}>District${arrow('name')}</th><th tabindex="0" data-k="admin1"${by('admin1')}>State / province${arrow('admin1')}</th><th tabindex="0" class="num" data-k="x"${by('x')}>${esc(this.label(this.x))}${arrow('x')}</th><th tabindex="0" class="num" data-k="y"${by('y')}>${esc(this.label(this.y))}${arrow('y')}</th></tr></thead><tbody>
      ${lim.map((i) => `<tr data-i="${i}"><td><span class="dot" style="background:${d.meta.countries[C[i]]?.color || '#888'}"></span><span data-tap role="link" tabindex="0">${esc(d.districtName(i))}</span></td><td class="muted">${esc(d.districtValue('admin1', i) ?? '')}</td><td class="num">${esc(fmt(d.districtValue(this.x, i), this.info(this.x)))}</td><td class="num">${esc(fmt(d.districtValue(this.y, i), this.info(this.y)))}</td></tr>`).join('')}
      ${rows.length > lim.length ? `<tr><td colspan="4" class="muted small">… ${rows.length - lim.length} more (sort them, or draw a box, to see fewer)</td></tr>` : ''}</tbody>`;
  }
}

/** how two things go together, in words */
function together(r: number): string {
  const a = Math.abs(r);
  if (a < 0.2) return 'They have <b>little to do with each other</b>';
  return `Where one is high, the other is ${a < 0.4 ? 'a little more often' : a < 0.7 ? 'often' : 'nearly always'} <b>${r > 0 ? 'high too' : 'low'}</b>`;
}

function autoLog(d: Data, k: string): boolean {
  const a = (d.districts.cols[k] || []).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (a.length < 5 || a.some((v) => v <= 0)) return false;
  a.sort((x, y) => x - y);
  return a[Math.floor(a.length * 0.95)] / Math.max(1e-9, a[Math.floor(a.length * 0.05)]) > 60;
}
