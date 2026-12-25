// HTML builders for the side panel: City View, Hex inspector, Advisor, Wonders, Help.
import { doorHTML, tourAskHTML } from './door';
import { md } from './md';
import type { Data } from '../data';
import { esc, fmt, hasValue, safeUrl } from '../format';
import type { Advisor, City, ColumnInfo, Ref, Scalar, Wonder } from '../types';
import { districtStyle, greatPersonIcon, hazardIcon, icon, wonderSign } from './icons';
import { ageText, cityInfoFor, fmtYear, normName, type CityInfo } from './v2data';
import { founding } from './lines';
import { rainSparkHTML } from './monsoon';
import { contested, whereCity } from './spot';
import { wonderFame } from '../map/fame';
import { countedSaid, plainLabel } from './names';

const go = (r: Ref | null | undefined) => (r && r.type && r.id !== undefined && r.id !== null ? ` data-go="${esc(r.type)}:${esc(r.id)}"` : '');

// ------------------------------------------------------------------ keyboard reachability
/** clickable things that are not native controls (span[data-go] links, table rows, cards…) */
const CLICKABLE = '[data-go], [data-compare], [data-close], [data-tab], [data-gp-all], [data-hit], .link, a.cite:not([href])';
const NATIVE = 'a[href], button, input, select, textarea, summary';

/** give every clickable non-control inside `root` a tab stop (and a link / button role where that does
 *  not break table or list semantics), so keyboard users can reach people, districts, landmarks… */
export function keyboardReachable(root: ParentNode): void {
  for (const el of root.querySelectorAll<HTMLElement>(CLICKABLE)) {
    if (el.matches(NATIVE) || el.hasAttribute('tabindex') || el.closest(NATIVE)) continue;
    // a card that already holds a real button or link for the same action needs no extra tab stop
    if (el.querySelector(NATIVE)) continue;
    // a whole row that can be clicked: its name is the link, so that the table stays a table and the link has a name
    if (/^(TR|LI)$/.test(el.tagName)) { nameLink(el); continue; }
    el.tabIndex = 0;
    if (el.tagName !== 'TD' && !el.hasAttribute('role')) el.setAttribute('role', el.matches('[data-close], [data-gp-all], [data-compare]') ? 'button' : 'link');
    if (el.matches('[data-close]') && !el.hasAttribute('aria-label')) el.setAttribute('aria-label', 'Close');
  }
}

/** the name in a clickable row becomes the row's link */
export function nameLink(row: HTMLElement): void {
  let n = row.querySelector<HTMLElement>('[data-tap], .cr-name');
  if (!n) {
    const cell = (row.tagName === 'TR' ? row.querySelector('td:not(.n)') : row) as HTMLElement | null;
    if (!cell) return;
    n = document.createElement('span');
    n.append(...cell.childNodes);
    cell.append(n);
  }
  n.dataset.tap = ''; n.tabIndex = 0; n.setAttribute('role', 'link');
}

/** Enter (and Space) on one of those tab stops clicks it; installed once per container */
export function activateOnEnter(root: HTMLElement): void {
  if (root.dataset.kbd === '1') return;
  root.dataset.kbd = '1';
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = e.target as HTMLElement;
    if (t === root || t.matches(NATIVE) || t.tabIndex !== 0 || !t.matches(CLICKABLE + ', [data-tap], th[data-k]')) return;
    e.preventDefault();
    t.click();
  });
}

/** country a source belongs to, from its id (national statistics offices, country boundary files) */
const SRC_COUNTRY: [RegExp, string][] = [
  [/census2011|pigshell|datameet|danofer|nfhs|_ind$/, 'IND'], [/^pbs_|_pak$|^ajk_|^gb_glance/, 'PAK'], [/^bbs_|_bgd$/, 'BGD'],
  [/nso_nepal|_npl$/, 'NPL'], [/^dcs_|_lka$/, 'LKA'], [/^nsb_|_btn$/, 'BTN'], [/^mbs_|_mdv$|maldives/, 'MDV'],
];
export function sourceCountry(id: string): string | null {
  for (const [re, c] of SRC_COUNTRY) if (re.test(id)) return c;
  return null;
}

/** citation links; with `country`, sources specific to another country are left out. At most `max`
 *  links are shown, the rest are listed in the tooltip of a "+n" link */
export function cites(d: Data, ids: string[] | undefined, country?: string | null, max = 3): string {
  if (!ids || !ids.length) return '';
  let list = [...new Set(ids)];
  if (country) list = list.filter((id) => { const c = sourceCountry(id); return !c || c === country; });
  const said = (id: string) => { const s = d.sourceById.get(id); return s ? `${s.name}${s.publisher ? ' — ' + s.publisher : ''}${s.year ? ' (' + s.year + ')' : ''}` : id; };
  const mark = (id: string, text: string, title: string) => `<a class="cite" data-go="source:${esc(id)}" title="${esc(title)}" aria-label="Where this comes from: ${esc(title)}">${text}</a>`;
  const more = list.slice(max);
  return list.slice(0, max).map((id, k) => mark(id, String(k + 1), said(id))).join('') + (more.length ? mark(more[0], `+${more.length}`, more.map(said).join('\n')) : '');
}

/** yield chips for the yields that are present (a zero yield on a city or hex means "nothing recorded");
 *  '' when there is none, so the caller can drop the whole section */
function yieldChips(d: Data, y: Record<string, number | null | undefined> | undefined, opt: { small?: boolean } = {}): string {
  const ys = (d.meta.yields || []).filter((t) => { const v = y?.[t.key]; return typeof v === 'number' && Number.isFinite(v) && v !== 0; });
  if (!ys.length) return '';
  return `<div class="yields">${ys.map((t) => `<span class="ychip" title="${esc(t.name)}"><i style="background:${t.color}">${t.icon}</i>${esc(fmt(y![t.key] as number, 'compact'))}${opt.small ? '' : ` <small>${esc(t.name)}</small>`}</span>`).join('')}</div>`;
}

export function hexYields(d: Data, i: number): Record<string, number | null> {
  const o: Record<string, number | null> = {};
  for (const y of d.meta.yields || []) o[y.key] = (d.cols[y.key]?.[i] as number | null) ?? null;
  return o;
}

export function cityYields(d: Data, c: City): Record<string, number> {
  if (c.yields && Object.keys(c.yields).length) return c.yields as Record<string, number>;
  const o: Record<string, number> = {};
  for (const y of d.meta.yields || []) o[y.key] = 0;
  for (let i = 0; i < d.n; i++) if (d.owner[i] === c.id) for (const y of d.meta.yields || []) o[y.key] += (d.cols[y.key]?.[i] as number) || 0;
  return o;
}

/** Render unknown list items generically (string, or object with name/label/title + extras). */
function genericItem(x: unknown): string {
  if (x == null) return '';
  if (typeof x !== 'object') return esc(x);
  const o = x as Record<string, unknown>;
  const title = o.name ?? o.label ?? o.title ?? o.text ?? o.type ?? '';
  const extras = Object.entries(o).filter(([k, v]) => !['name', 'label', 'title', 'text', 'type', 'id', 'wikidata', 'ref', 'x', 'y', 'hex', 'sources'].includes(k) && v != null && v !== '' && typeof v !== 'object');
  return `<b>${esc(title)}</b>${extras.length ? ` <span class="muted small">${extras.map(([k, v]) => `${esc(k.replace(/_/g, ' '))}: ${esc(typeof v === 'number' ? fmt(v) : v)}`).join(' · ')}</span>` : ''}`;
}

function countryName(d: Data, code: string | null | undefined) { return esc(d.countryName(code)); }

// ------------------------------------------------------------------ City View
const rankCache = new WeakMap<Data, Map<string, Map<number, number>>>();
/** rank (1 = highest) of every city by a numeric getter, cached per key */
function cityRank(d: Data, key: string, get: (c: City) => number | null | undefined): Map<number, number> {
  let m = rankCache.get(d);
  if (!m) rankCache.set(d, (m = new Map()));
  let r = m.get(key);
  if (r) return r;
  r = new Map();
  // 0 means "not measured" for every ranked quantity (population, GDP, yields)
  const arr = d.cities.map((c) => [c.id, get(c)] as [number, number | null | undefined]).filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v > 0) as [number, number][];
  arr.sort((a, b) => b[1] - a[1]);
  arr.forEach(([id], k) => r!.set(id, k + 1));
  m.set(key, r);
  return r;
}

function medal(rank: number | undefined, n: number, label: string, tip: string) {
  if (!rank || !n) return '';
  if (rank > 50) return '';
  const tier = rank <= 10 ? 'gold' : 'silver';
  return `<div class="rk ${tier}" title="${esc(tip)}: #${rank} of ${n} cities"><span>#${rank}</span><small>${esc(label)}</small></div>`;
}

// ------------------------------------------------------------------ City View: Chronicle (cityinfo.json)
let landmarkIndex: Map<string, string> | null = null;
/** data-go target for a landmark that matches a wonder or a feature item (by Wikidata id or name) */
function landmarkRef(d: Data, name: string, qid?: string | null): string | null {
  if (!landmarkIndex) {
    landmarkIndex = new Map();
    for (const [k, L] of Object.entries(d.features)) L.items.forEach((it, i) => {
      const q = (it.props?.wikidata ?? it.props?.qid) as string | undefined;
      if (q) landmarkIndex!.set('q:' + q, `feature:${k}:${i}`);
      const n = normName(it.name);
      if (n && !landmarkIndex!.has('n:' + n)) landmarkIndex!.set('n:' + n, `feature:${k}:${i}`);
    });
    for (const w of d.wonders) { // wonders win over feature items
      if (w.wikidata) landmarkIndex.set('q:' + w.wikidata, `wonder:${w.id}`);
      landmarkIndex.set('n:' + normName(w.name), `wonder:${w.id}`);
    }
  }
  return (qid && landmarkIndex.get('q:' + qid)) || landmarkIndex.get('n:' + normName(name)) || null;
}

const strList = (v: unknown): string[] => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]).map((x) => (x && typeof x === 'object' ? String((x as Record<string, unknown>).name ?? (x as Record<string, unknown>).label ?? '') : String(x))).filter(Boolean);

/** "wikipedia_infobox:Established" -> "Wikipedia (infobox)", "wikidata:P571" -> "public records" */
function prettySource(s: unknown): string {
  if (!hasValue(s)) return '';
  const t = String(s);
  const m = /^(wikipedia|wikidata)(?:_(infobox|text))?:?(.*)$/i.exec(t);
  if (!m) return /^https?:/i.test(t) ? '' : t;
  if (m[1].toLowerCase() === 'wikidata') return 'public records';
  const src = 'Wikipedia';
  const where = m[2] === 'infobox' ? 'infobox' : m[2] === 'text' ? (m[3] && !/^lead$/i.test(m[3]) ? `“${m[3].split('>').pop()!.trim()}” section` : 'article') : '';
  return where ? `${src} (${where})` : src;
}

/** great people of a city as a flat list (cities.json has a list, or {category: [..]}) */
export function gpList(c: City): Record<string, unknown>[] {
  const gpRaw = c.great_people;
  const gp: Record<string, unknown>[] = [];
  if (Array.isArray(gpRaw)) for (const g of gpRaw) { if (hasValue(g)) gp.push((typeof g === 'object' && g ? g : { name: g }) as Record<string, unknown>); }
  else if (gpRaw && typeof gpRaw === 'object') for (const [cat, v] of Object.entries(gpRaw as Record<string, unknown>)) for (const g of (Array.isArray(v) ? v : [v])) gp.push(typeof g === 'object' && g ? { category: cat, ...(g as object) } : { name: g, category: cat });
  return gp.filter((g) => hasValue(g.name));
}

/** Chronicle section. info: undefined = cityinfo.json still loading, null = no entry */
export function chronicleHTML(d: Data, c: City, info: CityInfo | null | undefined): string {
  if (info === undefined) return `<div id="city-chronicle" class="sec chronicle loading"><h3>Chronicle</h3><div class="shimmer"></div><div class="shimmer short"></div></div>`;
  if (!info) return '<div id="city-chronicle"></div>';
  const age = ageText(info);
  const nick = strList(info.nicknames);
  const kf = strList(info.known_for);
  const food = strList(info.famous_food);
  const langs = strList(info.languages);
  const lms = (Array.isArray(info.landmarks) ? info.landmarks : []).map((l) => (typeof l === 'string' ? { name: l, qid: null } : l)).filter((l) => l && l.name);
  const from = founding(info), founded = from?.text ?? '';
  const para = (t: unknown) => String(t).split(/\n\s*\n/).map((x) => `<p>${esc(x.trim())}</p>`).join('');
  const out: string[] = [];
  out.push(`<div class="chron-top">${founded || age ? `<div class="founded"><div class="hourglass">⌛</div><div>${founded ? `<div class="kicker">${from!.label}</div><div class="f-when">${esc(founded)}</div>` : ''}${age ? `<div class="f-age">${esc(age)}</div>` : ''}</div></div>` : ''}
    ${nick.length ? `<div class="nicks">${nick.map((n) => `<span class="nick">“${esc(n)}”</span>`).join('')}</div>` : ''}</div>`);
  if (info.summary) out.push(`<div class="lede">${para(info.summary)}</div>`);
  if (kf.length) out.push(`<h4>Known for</h4><ul class="known">${kf.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>`);
  if (lms.length) out.push(`<h4>Landmarks</h4><div class="lms">${lms.slice(0, 14).map((l) => { const g = landmarkRef(d, l.name, l.qid); return `<span class="pill lm${g ? ' link-pill' : ''}"${g ? ` data-go="${esc(g)}" title="Show on the map"` : ''}><span class="ic">${g ? '📍' : '🏛'}</span>${esc(l.name)}</span>`; }).join('')}</div>`);
  // history_long: [{era, text}] chapters (or a string); history: a paragraph
  const hl = info.history_long as unknown;
  if (Array.isArray(hl) && hl.length) {
    const ch = hl.map((x): Record<string, unknown> => (x && typeof x === 'object' ? x as Record<string, unknown> : { text: x })).filter((x) => hasValue(x.text));
    if (ch.length) out.push(`<h4>History</h4><div class="hist">${ch.map((x) => `${hasValue(x.era) ? `<div class="era-h">${esc(x.era)}</div>` : ''}${para(x.text)}`).join('')}</div>`);
  } else {
    const hist = typeof hl === 'string' && hl.trim() ? hl : info.history;
    if (hasValue(hist)) out.push(`<h4>History</h4><div class="hist">${para(hist)}</div>`);
  }
  if (info.culture_text) out.push(`<h4>Culture</h4><div class="hist">${para(info.culture_text)}</div>`);
  if (food.length || langs.length) out.push(`<div class="chron-pills">${food.length ? `<div><h4>Famous food</h4>${food.map((f) => `<span class="pill"><span class="ic">🍛</span>${esc(f)}</span>`).join('')}</div>` : ''}${langs.length ? `<div><h4>Languages</h4>${langs.map((f) => `<span class="pill"><span class="ic">🗣</span>${esc(f)}</span>`).join('')}</div>` : ''}</div>`);
  const ff = strList(info.fun_facts);
  if (ff.length) out.push(`<h4>Did you know?</h4><ul class="known">${ff.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>`);
  // people already listed under Great People are not repeated
  const gpNames = new Set(gpList(c).map((g) => normName(String(g.name))));
  const extra = strList(info.notable_people_extra).filter((n) => !gpNames.has(normName(n)));
  if (extra.length) out.push(`<h4>Also from here</h4><div class="small">${extra.slice(0, 20).map(esc).join(' · ')}</div>`);
  const fs = prettySource(info.founded_source);
  out.push(`<div class="attrib">${safeUrl(info.wiki_url) ? `<a href="${esc(safeUrl(info.wiki_url))}" target="_blank" rel="noopener noreferrer">Read on Wikipedia ↗</a> · ` : ''}Text: Wikipedia, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>${fs ? ` · founding date: ${esc(fs)}` : ''}</div>`);
  return `<div id="city-chronicle" class="sec chronicle"><h3>Chronicle</h3>${out.join('')}</div>`;
}

/** a city's page: `head` is what it says first (ui/opening.ts); the figures are folded at the end */
export function cityView(d: Data, c: City, info: CityInfo | null | undefined, head: string): string {
  const out: string[] = [];
  /** figures, under "All the numbers" */
  const num: string[] = [];
  const gdpOf = (x: City) => (typeof x.gdp_usd_bn === 'number' ? x.gdp_usd_bn as number : typeof x.gdp === 'number' ? (x.gdp as number) / 1e9 : null);
  const ptOf = (x: City) => (typeof x.pop_territory === 'number' ? x.pop_territory as number : x.pop);
  const gpc = (x: City) => { const g = gdpOf(x), p = ptOf(x); return g != null && p ? g * 1e9 / p : null; };
  const ys = d.meta.yields || [];
  const sciKey = ys.find((y) => /sci/.test(y.key))?.key;
  const rk = (key: string, get: (x: City) => number | null | undefined, label: string, tip: string) => { const m = cityRank(d, key, get); return medal(m.get(c.id), m.size, label, tip); };
  const ranks = [
    rk('pop', (x) => x.pop, 'Population', 'Urban-centre population'),
    rk('gdp', gdpOf, 'Economy', 'Everything made and earned in the city and around it'),
    rk('gpc', gpc, 'Income / person', 'The same, shared out among the people who live there'),
    sciKey ? rk('y_' + sciKey, (x) => (x.yields as Record<string, number> | undefined)?.[sciKey], 'Science', 'Learning: research done here') : '',
  ].join('');
  out.push(head);
  out.push(doorHTML(c));
  out.push(chronicleHTML(d, c, info));
  const hasPop = typeof c.pop === 'number' && c.pop > 0;
  const popSrc = [c.pop_year ? `${c.pop_year}` : '', c.pop_source && !/no (population )?data|unknown/i.test(String(c.pop_source)) ? countedSaid(String(c.pop_source)) : ''].filter(Boolean).join(', ');
  const gdpBn = typeof c.gdp_usd_bn === 'number' && c.gdp_usd_bn > 0 ? c.gdp_usd_bn as number : null;
  if (hasPop || gdpBn != null) {
    num.push(`<div class="sec"><h3>Population</h3>${hasPop ? `<div class="big-stat"><span class="num">${esc(fmt(c.pop, 'int'))}</span>
      <span class="lbl">people${popSrc ? ` · ${esc(popSrc)}` : ''}${cites(d, c.pop_sources as string[] | undefined, c.country)}</span></div>` : ''}
      ${gdpBn != null ? `<div class="small muted" style="margin-top:4px">The city’s economy ≈ <b style="color:var(--parch)">$${esc(fmt(gdpBn, gdpBn < 1 ? 'float2' : 'float1'))} bn</b></div>` : ''}
    </div>`);
  }
  const yc = yieldChips(d, Object.fromEntries(Object.entries(cityYields(d, c)).filter(([k]) => !/faith/i.test(k))));
  if (yc) num.push(`<div class="sec"><h3>What the city gives</h3>${yc}</div>`);
  const dl = (c.districts || []).filter((x) => x && x.type);
  if (dl.length) out.push(`<div class="sec"><h3>Districts</h3><div class="dlist">${dl.map((x) => {
    const st = districtStyle(x.type);
    return `<div class="ditem"><div class="medal" style="border-color:${st.color}">${st.icon}</div><div><b>${esc(x.type)}</b>${x.name && x.name !== x.type ? ` <span class="muted small">${esc(x.name)}</span>` : ''}${x.reason ? `<div class="why">${esc(plainLabel(x.reason))}</div>` : ''}</div></div>`;
  }).join('')}</div></div>`);
  const cz = (c.citizens || []).filter((z) => z && z.label && typeof z.share === 'number' && Number.isFinite(z.share));
  if (cz.length) {
    const max = Math.max(0.0001, ...cz.map((z) => Math.max(z.share || 0, z.nat_share || 0)));
    num.push(`<div class="sec"><h3>Citizens</h3>
      <div class="legend-mini"><span><i style="background:linear-gradient(90deg,#a47a26,#f0d68a)"></i>${esc(c.name)}</span><span><i style="background:#6f8794"></i>${contested(d, d.indexById(c.hex || '')) ? 'Country' : countryName(d, c.country)} average</span></div>
      <div class="bars">${cz.map((z) => {
        const a = (z.share || 0) / max * 100, b = (z.nat_share || 0) / max * 100;
        const lq = z.share != null && z.nat_share ? z.share / z.nat_share : null;
        return `<div class="bl" title="${esc(z.label)}">${esc(z.label)}</div><div class="bar2" title="${esc(z.label)}: ${fmt(z.share, 'share')}${hasValue(z.nat_share) ? ` vs ${fmt(z.nat_share ?? null, 'share')} nationally` : ''}${lq ? ` (×${lq.toFixed(1)})` : ''}${z.workers ? ` · ${fmt(z.workers, 'int')} workers` : ''}">
          <div class="b1" style="width:${a.toFixed(1)}%"></div><div class="b2" style="width:${b.toFixed(1)}%"></div>
          ${a > 78 ? `<span style="right:${(100 - a + 1).toFixed(1)}%;color:#2a1a05;font-weight:700">${esc(fmt(z.share, 'share'))}</span>` : `<span style="left:calc(${a.toFixed(1)}% + 4px)">${esc(fmt(z.share, 'share'))}</span>`}</div>`;
      }).join('')}</div></div>`);
  }
  const ws = ((c.wonders || []) as unknown[]).filter(hasValue);
  if (ws.length) {
    out.push(`<div class="sec"><h3>Wonders</h3>${ws.map((w) => {
      const o = (typeof w === 'object' && w ? w : { name: w }) as Record<string, unknown>;
      const full = d.wonders.find((x) => x.id === o.id || x.name === o.name);
      const why = [o.category || full?.category, full?.metric].filter(hasValue).map((v) => esc(v)).join(' · ');
      return `<div class="ditem" style="margin-bottom:6px"><div class="medal" style="border-color:#e0b955">${esc(full?.icon || '★')}</div><div><span class="${full ? 'link' : ''}"${full ? go({ type: 'wonder', id: full.id }) : ''}>${esc(o.name)}</span>${why ? `<div class="why">${why}</div>` : ''}</div></div>`;
    }).join('')}</div>`);
  }
  let gp = gpList(c);
  if (gp.length) {
    gp = [...gp.filter((g) => g.pinned), ...gp.filter((g) => !g.pinned)];
    out.push(`<div class="sec"><h3>Great People born here</h3><div class="dlist">${gp.map((g, k) => {
      const cat = hasValue(g.category ?? g.type) ? String(g.category ?? g.type) : '';
      const yrs = hasValue(g.born) ? `${fmtYear(Number(g.born)) || g.born}${hasValue(g.died) ? '–' + (fmtYear(Number(g.died)) || g.died) : ''}` : '';
      const why = [cat && cat !== 'Other' ? cat : '', yrs, hasValue(g.desc) ? String(g.desc) : ''].filter(Boolean).map(esc).join(' · ');
      if (g.pinned) {
        const creator = /creator|this map/i.test(String(g.desc ?? ''));
        return `<div class="ditem gp-pin${creator ? ' creator' : ''}"><div class="medal">${creator ? '🗺️' : greatPersonIcon(cat)}</div><div><div class="gp-badge">${creator ? 'Creator of this map' : '★ Featured'}</div><b>${esc(g.name)}</b>${why ? `<div class="why">${why}</div>` : ''}${hasValue(g.source) ? `<div class="why small">${esc(g.source)}</div>` : ''}</div></div>`;
      }
      // the name opens the person's Civilopedia card (birthplace, years, Wikidata link)
      return `<div class="ditem${k >= 24 ? ' gp-extra' : ''}"${k >= 24 ? ' hidden' : ''}><div class="medal">${greatPersonIcon(cat)}</div><div><button type="button" class="gp-name link" data-go="pedia:great_people/${esc(String(g.name))}" title="${esc(String(g.name))} in the Civilopedia">${esc(g.name)}</button>${why ? `<div class="why">${why}</div>` : ''}</div></div>`;
    }).join('')}</div>${gp.length > 24 ? `<button type="button" class="gp-all link" data-gp-all aria-expanded="false">Show all ${gp.length} great people</button>` : ''}</div>`);
  }
  const comp = ((c.companies || []) as unknown[]).filter(hasValue);
  if (comp.length) {
    out.push(`<div class="sec"><h3>Top companies</h3><table class="kv">${comp.slice(0, 12).map((x) => {
      const o = (typeof x === 'object' && x ? x : { name: x }) as Record<string, unknown>;
      const v = o.revenue_usd_bn ?? o.revenue ?? o.market_cap_usd_bn ?? o.employees ?? null;
      const vl = o.revenue_usd_bn != null ? `$${fmt(o.revenue_usd_bn as number, 'float1')} bn rev.` : o.market_cap_usd_bn != null ? `$${fmt(o.market_cap_usd_bn as number, 'float1')} bn cap.` : o.employees != null ? `${fmt(o.employees as number, 'int')} staff` : v != null ? esc(v) : '';
      const sec = o.sector ?? o.industry;
      return `<tr><td><b style="color:var(--parch)">${esc(o.name)}</b>${hasValue(sec) ? `<br><span class="small">${esc(sec)}</span>` : ''}</td><td class="v" style="text-align:right">${vl}</td></tr>`;
    }).join('')}</table></div>`);
  }
  const facts = (c.facts || []) as unknown[];
  const isKv = (f: unknown) => !!f && typeof f === 'object' && 'label' in (f as object) && 'value' in (f as object);
  const kvFacts = (facts.filter(isKv) as { label: string; value: unknown; source?: string; sources?: string[] }[]).filter((f) => hasValue(f.value) && !/^\$?0(\.0+)?\s*[BMK]?$/.test(String(f.value).trim()));
  const txtFacts = facts.filter((f) => !isKv(f) && hasValue(f));
  if (kvFacts.length) num.push(`<div class="sec"><h3>At a glance</h3><table class="kv">${kvFacts.map((f) => `<tr><td>${esc(plainLabel(f.label))}</td><td class="v">${esc(typeof f.value === 'number' ? fmt(f.value) : f.value)}${cites(d, f.sources || (f.source ? [f.source] : undefined), c.country)}</td></tr>`).join('')}</table></div>`);
  if (txtFacts.length) out.push(`<div class="sec"><h3>${info ? 'Notes' : 'Chronicle'}</h3><ul class="facts">${txtFacts.map((f) => `<li>${genericItem(f)}</li>`).join('')}</ul></div>`);
  const hz = ((c.hazards || []) as unknown[]).filter(hasValue);
  if (hz.length) {
    num.push(`<div class="sec"><h3>Hazards</h3>${hz.map((h) => {
      const o = (typeof h === 'object' && h ? h : { type: h }) as Record<string, unknown>;
      const t = String(o.type ?? o.name ?? '');
      const lvl = String(o.level ?? '').toLowerCase();
      return `<span class="pill lvl-${esc(lvl.replace(/[^a-z]/g, ''))}" title="${esc(plainLabel(String(o.desc ?? '')))}"><span class="ic">${hazardIcon(t)}</span>${esc(t)}${lvl ? ' · ' + esc(lvl) : ''}${hasValue(o.value) && String(o.value) !== String(o.level) ? ' · ' + esc(o.value) : ''}</span>`;
    }).join('')}</div>`);
  }
  // territory
  const hi = d.indexById(c.hex);
  let owned = 0;
  for (let i = 0; i < d.n; i++) if (d.owner[i] === c.id) owned++;
  const di = hi >= 0 ? d.district[hi] : -1;
  num.push(`<div class="sec"><h3>Territory</h3><table class="kv">
    ${owned ? `<tr><td>Land around it on this map</td><td class="v">${fmt(owned * (d.meta.hex?.area_km2 || 346.4), 'int')} km²</td></tr>` : ''}
    ${di >= 0 ? `<tr><td>District</td><td class="v"><span class="link"${go({ type: 'district', id: di })}>${esc(d.districtName(di))}</span></td></tr>` : ''}
  </table></div>`);
  const extra = Object.entries(c).filter(([k, v]) => !CITY_KNOWN.has(k) && (typeof v === 'number' || typeof v === 'string') && hasValue(v) && !(typeof v === 'number' && v === 0 && !d.columns.city[k]));
  if (extra.length) {
    num.push(`<div class="sec"><h3>Records</h3><table class="kv">${extra.map(([k, v]) => {
      const info = { ...(CITY_LABELS[k] || {}), ...(d.columns.city[k] || {}) };
      return `<tr><td>${esc(info.label || k.replace(/_/g, ' '))}</td><td class="v">${esc(fmt(v as Scalar, info))}${cites(d, info.sources, c.country)}</td></tr>`;
    }).join('')}</table></div>`);
  }
  if (ranks) num.unshift(`<div class="sec"><h3>Where it leads</h3><div class="ranks">${ranks}</div></div>`);
  // the invitation to set it beside another place comes after its story, before its figures
  out.splice(2, 0, `<div class="beside"><button class="cmp-btn" data-compare="city:${esc(c.id)}">See it beside another city</button></div>`);
  if (num.length) out.push(`<details class="numbers"><summary>All the numbers</summary>${num.join('')}</details>`);
  out.push(tourAskHTML());
  return out.join('');
}
const CITY_KNOWN = new Set(['id', 'name', 'country', 'admin1', 'x', 'y', 'hex', 'pop', 'pop_year', 'pop_source', 'size', 'capital', 'districts', 'citizens', 'yields', 'wonders', 'great_people', 'companies', 'epithet', 'epithet_why', 'facts', 'hazards', 'gdp_usd_bn', 'lon', 'lat', 'wikidata', 'pop_sources', 'key', 'ghsl_id', 'gdp', 'pop_territory', 'n_hexes', 'census_districts', 'districts_more', 'great_people_counts', 'includes', 'pop_official', 'pop_official_year', 'pop_official_type', 'stadiums',
  'founded_year', 'founded_text', 'neighbour', 'summary', 'company_counts', 'key']);
/** labels for city fields that columns.json does not describe */
const CITY_LABELS: Record<string, ColumnInfo> = {
  pop_urban_region: { label: 'People in the wider city', format: 'int' },
};

// ------------------------------------------------------------------ Hex inspector
const HEX_SKIP = new Set(['id', 'q', 'r', 'x', 'y', 'admin', 'scope', 'water', 'terrain', 'feature', 'relief', 'river', 'dispute', 'district', 'city', 'owner', 'pov_ind', 'pov_pak', 'pov_chn', 'pov_npl', 'pov_bgd', 'gdp_admin']);

export function hexTitle(d: Data, i: number): string {
  const t = d.meta.terrain[d.terrainKeys[d.terrain[i]]]?.name || d.terrainKeys[d.terrain[i]] || '';
  const rel = d.relief[i] === 1 ? ' Hills' : d.relief[i] === 2 ? ' Mountains' : '';
  const fk = d.featureKeys[d.feature[i]];
  const f = fk && fk !== 'none' ? ', ' + (d.meta.features[fk]?.name || fk) : '';
  return `${t}${d.water[i] ? '' : rel}${f}`;
}

export function disputeText(d: Data, i: number): string | null {
  const k = d.dispute[i];
  if (k < 0) return null;
  const z = d.meta.disputes[k];
  const adm = z.administered_by ? `administered by ${z.administered_by}` : 'no single administrator';
  const cl = (z.claimed_by || []).filter(Boolean);
  return `Disputed: ${z.name} — ${adm}${cl.length ? `; claimed by ${cl.join(' and ')}` : ''}`;
}

export function hexInspector(d: Data, i: number, worldview: string): string {
  const out: string[] = [];
  const cc = d.countryOf(i, worldview);
  const col = cc ? d.meta.countries[cc]?.color || '#888' : '#556';
  const id = d.ids[i];
  out.push(`<div class="ph"><div class="stripe" style="background:${col}"></div>
    <div class="sub">One piece of the land</div>
    <h2>${esc(hexTitle(d, i))}</h2>
    ${d.river[i] ? '<div class="sub">〰 River</div>' : ''}
  </div>`);
  const rows: string[] = [];
  if (cc) rows.push(`<tr><td>${worldview === 'defacto' ? 'Run by' : 'Country, on these borders'}</td><td class="v">${countryName(d, cc)}</td></tr>`);
  if (worldview !== 'defacto' && d.countryOf(i) && d.countryOf(i) !== cc) rows.push(`<tr><td>Run by</td><td class="v">${countryName(d, d.countryOf(i))}</td></tr>`);
  const dz = disputeText(d, i);
  if (dz) {
    const z = d.meta.disputes[d.dispute[i]];
    const cl = (z.claimed_by || []).filter(Boolean).join(', ');
    const sub = [z.administered_by ? `Administered by ${esc(z.administered_by)}` : '', cl ? `claimed by ${esc(cl)}` : ''].filter(Boolean).join('; ');
    rows.push(`<tr><td>Disputed area</td><td class="v" style="color:#ffb3a8">${esc(z.name)}${sub || z.note ? `<br><span class="small">${sub}${z.note ? `${sub ? '<br>' : ''}${esc(z.note)}` : ''}</span>` : ''}</td></tr>`);
    const wvs = (d.meta.worldviews || []).filter((w) => w.key !== 'defacto').map((w) => `${esc(w.name.replace(/^As claimed by /, ''))}: ${countryName(d, d.countryOf(i, w.key))}`);
    if (wvs.length) rows.push(`<tr><td>As each government draws it</td><td class="v small">${wvs.join('<br>')}</td></tr>`);
  }
  const di = d.district[i];
  if (di >= 0) rows.push(`<tr><td>District</td><td class="v"><span class="link"${go({ type: 'district', id: di })}>${esc(d.districtName(di))}</span>${d.districtValue('admin1', di) ? `<br><span class="small">${esc(d.districtValue('admin1', di))}</span>` : ''}</td></tr>`);
  const own = d.owner[i];
  if (own >= 0) { const c = d.cityRef(own); if (c) rows.push(`<tr><td>Worked by city</td><td class="v"><span class="link"${go({ type: 'city', id: c.id })}>${esc(c.name)}</span></td></tr>`); }
  const ci = d.city[i];
  if (ci >= 0 && ci !== own) { const c = d.cityRef(ci); if (c) rows.push(`<tr><td>City centre</td><td class="v"><span class="link"${go({ type: 'city', id: c.id })}>${esc(c.name)}</span></td></tr>`); }
  rows.push(`<tr><td>Area</td><td class="v">${esc(fmt(d.meta.hex?.area_km2 ?? 346.4, 'float1'))} km²</td></tr>`);
  const lon = d.hexValue('lon', i), lat = d.hexValue('lat', i);
  if (typeof lon === 'number' && typeof lat === 'number') rows.push(`<tr><td>Where it is</td><td class="v">${Math.abs(lat).toFixed(2)}° ${lat < 0 ? 'south' : 'north'}, ${lon.toFixed(2)}° east</td></tr>`);
  out.push(`<div class="sec"><h3>Overview</h3><table class="kv">${rows.join('')}</table></div>`);
  const yc = yieldChips(d, hexYields(d, i));
  const ap = d.hexValue('appeal', i);
  if (yc || hasValue(ap)) out.push(`<div class="sec"><h3>What the land gives</h3>${yc}${hasValue(ap) ? `<div class="small muted" style="margin-top:6px">Beauty: <b style="color:var(--parch)">${esc(fmt(ap))}</b></div>` : ''}</div>`);
  // all hex columns grouped
  const yieldKeys = new Set((d.meta.yields || []).map((y) => y.key).concat(['appeal']));
  const groups = new Map<string, string[]>();
  const keys = Object.keys(d.cols).filter((k) => !HEX_SKIP.has(k) && !yieldKeys.has(k) && k !== 'lon' && k !== 'lat' && !k.startsWith('monsoon_'));
  // monthly rainfall (monsoon.json, loaded with the Monsoon lens): a 12-bar chart instead of 12 rows
  if (d.cols.monsoon_m1 && !d.water[i]) {
    const v = Array.from({ length: 12 }, (_, k) => { const x = d.cols[`monsoon_m${k + 1}`]?.[i]; return typeof x === 'number' ? x : NaN; });
    if (v.some(Number.isFinite)) {
      const on = d.cols.monsoon_onset?.[i];
      const mi = typeof on === 'string' ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].indexOf(on) + 1 : 0;
      out.push(`<div class="sec"><h3>Rainfall by month</h3>${rainSparkHTML(v, 0, d.columns.hex.monsoon_m1?.unit || 'mm', mi)}<div class="rain-months">${'JFMAMJJASOND'.split('').map((m) => `<span>${m}</span>`).join('')}</div>${cites(d, d.columns.hex.monsoon_m1?.sources)}</div>`);
    }
  }
  for (const k of keys) {
    const info = d.columns.hex[k] || {};
    const row = rowFor(d, k, d.hexValue(k, i), info, d.countryOf(i));
    if (!row) continue;
    const g = info.group || 'Other';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(row);
  }
  if (groups.size) out.push(`<div class="sec"><h3>More about this land</h3><table class="kv">${[...groups.entries()].map(([g, r]) => `<tr class="grp"><td colspan="2">${esc(g)}</td></tr>${r.join('')}`).join('')}</table></div>`);
  if (di >= 0) out.push(districtTable(d, di));
  return out.join('');
}

/** one table row, or '' when the value is missing (rows without data are left out entirely) */
function rowFor(d: Data, k: string, v: Scalar, info: ColumnInfo, country?: string | null): string {
  if (!hasValue(v)) return '';
  // a zero count ("0 scholarly works", "0 World Heritage Sites") says nothing; zero is kept only for
  // measurements where it is a real reading (temperatures, elevation, shares, indices, rainfall)
  if (v === 0 && !/°|^m$|elev|index|score|share|%|pp|year|mm|0-100|ratio/i.test(`${info.unit || ''} ${info.format === 'share' || info.format === 'pct' ? 'share' : ''}`)) return '';
  const lbl = info.label || k.replace(/^x_/, '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  const tip = [info.desc, info.year ? `Year: ${info.year}` : ''].filter(Boolean).join(' · ');
  let val: string;
  if (k === 'country' || k === 'admin') val = d.countryName(String(v));
  else if (info.unit === 'bool' || info.format === 'bool') val = Number(v) ? 'Yes' : 'No';
  else val = fmt(v, info);
  if (!hasValue(val)) return '';
  return `<tr><td title="${esc(tip)}">${esc(lbl)}${info.year ? ` <span class="small">(${esc(info.year)})</span>` : ''}</td><td class="v">${esc(val)}${cites(d, info.sources, country)}</td></tr>`;
}

const D_SKIP = new Set(['name', 'district_id', 'id', 'x_lon', 'x_lat', 'x_name_map', 'census_code', 'state_code']);

export function districtTable(d: Data, di: number): string {
  const groups = new Map<string, string[]>();
  const country = String(d.districtValue('country', di) ?? '') || null;
  const seen = new Set<string>();
  for (const k of Object.keys(d.districts.cols)) {
    if (D_SKIP.has(k)) continue;
    const info = d.columns.district[k] || {};
    const row = rowFor(d, k, d.districtValue(k, di), info, country);
    if (!row) continue;
    // two columns with the same label (e.g. official area from two tables): keep the first with data
    const lk = (info.label || k).toLowerCase();
    if (seen.has(lk)) continue;
    seen.add(lk);
    const g = info.group || (k.startsWith('rel_') ? 'Religion' : k.startsWith('w_') ? 'Work' : k.startsWith('hh_') || k.startsWith('x_hh_') ? 'Households' : k.startsWith('lit') ? 'Education' : k.startsWith('pop') ? 'People' : 'Other');
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(row);
  }
  if (!groups.size) return '';
  return `<div class="sec"><h3>District: <span class="link" style="text-transform:none"${go({ type: 'district', id: di })}>${esc(d.districtName(di))}</span></h3>
    <table class="kv">${[...groups.entries()].map(([g, r]) => `<tr class="grp"><td colspan="2">${esc(g)}</td></tr>${r.join('')}`).join('')}</table></div>`;
}

export function districtView(d: Data, di: number): string {
  const c = String(d.districtValue('country', di) ?? '');
  const col = d.meta.countries[c]?.color || '#888';
  const nh = d.districtHexes.get(di)?.length || 0;
  return `<div class="ph"><div class="stripe" style="background:${col}"></div>
    <div class="sub">${c ? countryName(d, c) + ' · ' : ''}${d.districtValue('admin1', di) ? esc(d.districtValue('admin1', di)) + ' · ' : ''}District</div>
    <h2>${esc(d.districtName(di))}</h2><button class="cmp-btn" data-compare="district:${di}" title="Compare with another district">⚖ Compare</button><div class="sub">${nh ? `${nh} tile${nh === 1 ? '' : 's'} on the map` : ''}</div></div>
    ${districtTable(d, di)}`;
}

// ------------------------------------------------------------------ Advisors
function firstSentence(t: string | undefined) {
  if (!t) return '';
  const m = /^(.{20,170}?[.!?])(\s|$)/.exec(t);
  return m ? m[1] : t.length > 170 ? t.slice(0, 168) + '…' : t;
}

export function councilView(d: Data): string {
  if (!d.advisors.length) return `<div class="ph"><h2>Your Council</h2></div>`;
  return `<div class="ph"><div class="kicker">Your council</div><h2>Advisors</h2><div class="sub">Each advisor reads one part of the record and points to the places that stand out. Click a name; keys 1–9 work too.</div></div>
    <div class="council">${d.advisors.map((a, k) => `<div class="cmember" data-go="advisor:${esc(a.key)}"><div class="portrait sm">${esc(a.icon || a.name[0])}</div><div><div class="kicker">${esc(a.title || '')}${k < 9 ? ` <kbd>${k + 1}</kbd>` : ''}</div><b>${esc(a.name)}</b><div class="why">${esc(firstSentence(a.intro))}</div></div></div>`).join('')}</div>`;
}

export function advisorView(d: Data, a: Advisor): string {
  const out: string[] = [];
  out.push(`<div class="adv-strip">${d.advisors.map((x) => `<button class="adv-mini${x.key === a.key ? ' on' : ''}" data-go="advisor:${esc(x.key)}" title="${esc(x.name)} — ${esc(x.title || '')}">${esc(x.icon || x.name[0])}</button>`).join('')}<button class="adv-mini all" data-go="council:all" title="All advisors">☰</button></div>`);
  out.push(`<div class="adv-head"><div class="portrait">${esc(a.icon || a.name?.[0] || '?')}</div><div><div class="small muted" style="letter-spacing:.12em;text-transform:uppercase">Advisor</div><h2>${esc(a.name)}</h2>${a.title ? `<div class="sub">${esc(a.title)}</div>` : ''}</div></div>`);
  if (a.intro) out.push(`<div class="quote">“${esc(a.intro)}”</div>`);
  if (a.insights?.length) {
    out.push(`<div class="sec"><h3>Counsel</h3>${a.insights.map((s) => {
      const clickable = s.ref && s.ref.type;
      return `<div class="insight${clickable ? ' clickable' : ''}"${go(s.ref)}><span>${esc(s.text)}</span>${clickable ? `<span class="go">${s.ref!.type === 'city' ? '🏙' : s.ref!.type === 'district' ? '🗺' : '⬡'} Show</span>` : ''}</div>`;
    }).join('')}</div>`);
  }
  for (const rk of a.rankings || []) {
    const info: ColumnInfo = { ...(rk.column ? d.colInfo(rk.column, rk.table === 'district' ? 'district' : rk.table === 'city' ? 'city' : 'hex') : {}), ...(rk.format ? { format: rk.format } : {}), ...(rk.unit ? { unit: plainLabel(rk.unit) } : {}) };
    const rows = (rk.rows || []).filter((r) => r && hasValue(r.name) && hasValue(r.value));
    if (!rows.length) continue;
    out.push(`<div class="sec"><div class="rank-title">${esc(plainLabel(rk.title))}</div><table class="rank">${rows.map((r, k) =>
      `<tr class="${r.ref ? 'clickable' : ''}"${go(r.ref)}${r.ref?.type === 'district' ? ` data-hl-district="${esc(r.ref.id)}"` : ''}><td class="n">${k + 1}</td><td>${esc(r.name)}</td><td class="v">${esc(fmt(r.value, info))}</td></tr>`).join('')}</table></div>`);
  }
  return out.join('');
}

// ------------------------------------------------------------------ Wonders
export type CitySort = 'pop' | 'old' | 'name';
/** which places count as cities on the map (pipeline rule; also the 🏙️ chip's tooltip) */
export const CITY_RULE = 'Every city of 100,000 people or more, every capital, and the main towns of Bhutan and the Maldives';
/** "All cities" directory (opened from the 🏙️ counter): every city on the map, filtered by the country selector */
export function citiesView(d: Data, country: string | null, sort: CitySort): string {
  const cs = d.cities.filter((c) => !country || c.country === country);
  // the year of a town council says nothing about how old the place is
  const founded = (c: City) => { const i = cityInfoFor(c), k = i && founding(i)?.kind; return i && (!k || k === 'status') ? null : (c as City & { founded_year?: number | null }).founded_year; };
  const rows = [...cs].sort((a, b) =>
    sort === 'name' ? a.name.localeCompare(b.name)
      : sort === 'old' ? (founded(a) ?? 1e9) - (founded(b) ?? 1e9) || (b.pop || 0) - (a.pop || 0)
        : (b.pop || 0) - (a.pop || 0));
  const where = country ? d.countryName(country) : 'the subcontinent';
  const tab = (k: CitySort, label: string) => `<button type="button" class="ctl${sort === k ? ' on' : ''}" data-csort="${k}" aria-pressed="${sort === k}">${label}</button>`;
  return `<div class="ph"><div class="sub">${esc(CITY_RULE)}</div>
    <h2>Cities of ${esc(where)}</h2></div>
    <div class="cities-tools"><input class="filter" id="city-filter" type="search" placeholder="Find a city…" aria-label="Filter cities" autocomplete="off" />
      <div class="cities-sort" role="group" aria-label="Sort cities">${tab('pop', 'Biggest')}${tab('old', 'Oldest')}${tab('name', 'A–Z')}</div></div>
    <ol class="city-list">${rows.map((c, k) => {
      const fy = founded(c);
      const meta = country ? c.admin1 || '' : whereCity(d, c, ' · ');
      return `<li class="city-row" data-name="${esc(normName(c.name))}"${go({ type: 'city', id: c.id })}>
        <span class="cr-rank">${k + 1}</span><span class="cr-size" title="City size">${c.size}</span>
        <span class="cr-name"><b>${esc(c.name)}${c.capital === 'national' ? ' <span class="cr-cap" title="National capital">★</span>' : ''}</b><span class="small muted">${esc(meta)}</span></span>
        <span class="cr-val">${sort === 'old' ? (fy != null ? esc(fmtYear(fy)) : '<span class="muted" title="No early date known">—</span>') : c.pop ? fmt(c.pop, 'compact') : ''}</span></li>`;
    }).join('')}</ol>
    <div class="small muted" style="margin-top:8px">Populations: the last official count, carried forward to 2025, for the city and its suburbs. The years under Oldest are when a place was founded or first written about, and approximate for ancient cities.</div>`;
}

export function wondersView(d: Data): string {
  if (!d.wonders.length) return `<div class="ph"><h2>Wonders of the Subcontinent</h2></div>`;
  const groups = new Map<string, Wonder[]>();
  for (const w of d.wonders) { const g = w.category || 'Wonders'; if (!groups.has(g)) groups.set(g, []); groups.get(g)!.push(w); }
  // most famous first (Wikipedia language editions), World Heritage Sites lead
  for (const ws of groups.values()) ws.sort((a, b) => wonderFame(b) - wonderFame(a));
  const top = (ws: Wonder[]) => Math.max(0, ...ws.map(wonderFame));
  const order = [...groups.entries()].sort((a, b) => (b[0] === 'World Heritage Site' ? 1 : 0) - (a[0] === 'World Heritage Site' ? 1 : 0) || top(b[1]) - top(a[1]));
  const mode = <T,>(xs: T[]) => { const m = new Map<T, number>(); let best: T | undefined, n = 0; for (const x of xs) { const c = (m.get(x) || 0) + 1; m.set(x, c); if (c > n) { n = c; best = x; } } return best; };
  const generic = (t: string) => /^UNESCO World Heritage Site\.?$/i.test(t.trim());
  return `<div class="ph"><div class="sub">${d.wonders.length} wonders, the most famous first</div><h2>Wonders of the Subcontinent</h2></div>` +
    order.map(([g, ws]) => {
      const rule = mode(ws.map((w) => w.rule || ''));
      const srcKey = mode(ws.map((w) => (w.sources || []).join('|')));
      const srcs = srcKey ? srcKey.split('|').filter(Boolean) : [];
      return `<div class="sec"><h3>${esc(g)} <span class="small muted" style="text-transform:none;letter-spacing:0">· ${ws.length}</span></h3>
        ${rule ? `<div class="rule w-rule">${esc(rule)}${srcs.length ? ' ' + cites(d, srcs) : ''}</div>` : ''}
        ${ws.map((w) => {
          const yr = /(\d{4})/.exec(String(w.metric ?? ''));
          const metric = hasValue(w.metric) ? String(w.metric) : '';
          const chip = /inscribed/i.test(metric) && yr ? `<span class="w-chip" title="${esc(metric)}">${yr[1]}</span>` : metric ? `<div class="metric">${esc(metric)}</div>` : '';
          const ownSrc = (w.sources || []).join('|') !== srcKey;
          return `<div class="wonder"${go({ type: 'wonder', id: w.id })}>
          <div class="medal">${icon(wonderSign(w))}</div><div><b>${esc(w.name)}</b>${w.country ? ` <span class="small muted">${countryName(d, w.country)}</span>` : ''}${/inscribed/i.test(metric) ? chip : ''}
          ${/inscribed/i.test(metric) ? '' : chip}
          ${w.rule && w.rule !== rule ? `<div class="rule">${esc(w.rule)}</div>` : ''}${w.desc && !generic(w.desc) ? `<div class="w-desc">${esc(w.desc)}</div>` : ''}${ownSrc ? cites(d, w.sources) : ''}</div></div>`;
        }).join('')}</div>`;
    }).join('');
}
export function wonderPopup(d: Data, w: Wonder): string {
  const city = w.city != null ? d.cityById.get(w.city) : null;
  return `<span class="x" data-close>✕</span><h4>${icon(wonderSign(w))} ${esc(w.name)}</h4>
    <div class="small muted">${esc(w.category || 'Wonder')}${w.country ? ` · ${countryName(d, w.country)}` : ''}${city ? ` · near <span class="link"${go({ type: 'city', id: city.id })}>${esc(city.name)}</span>` : ''}</div>
    ${hasValue(w.metric) ? `<div style="color:var(--gold2);font-weight:700;margin-top:4px">${esc(w.metric)}</div>` : ''}
    ${w.rule ? `<div class="small" style="margin-top:4px;font-style:italic">${esc(w.rule)}</div>` : ''}
    ${w.desc ? `<div class="small" style="margin-top:4px">${esc(w.desc)}</div>` : ''}${cites(d, w.sources)}`;
}

export function featurePopup(d: Data, key: string, idx: number): string {
  const L = d.features[key];
  const it = L.items[idx];
  const props = Object.entries(it.props || {}).filter(([, v]) => v != null && v !== '' && typeof v !== 'object');
  return `<span class="x" data-close>✕</span><h4>${esc(L.icon || '')} ${esc(it.name || L.name)}</h4>
    <div class="small muted">${esc(L.name)}${it.hex ? ` · <span class="link"${go({ type: 'hex', id: it.hex })}>the land here</span>` : ''}</div>
    ${props.length ? `<table class="kv" style="margin-top:6px">${props.map(([k, v]) => `<tr><td>${esc(k.replace(/_/g, ' '))}</td><td class="v">${esc(typeof v === 'number' ? fmt(v) : v)}</td></tr>`).join('')}</table>` : ''}
    ${cites(d, L.sources)}`;
}

// ------------------------------------------------------------------ Help
export function helpView(d: Data, tab: string): string {
  const tabs = [['about', 'About'], ['sources', `Sources (${d.sources.length})`], ['rules', 'The rules'], ['borders', 'Borders'], ['keys', 'Shortcuts']];
  return `<div class="ph"><h2>Civilopedia</h2><div class="sub">${esc(d.meta.title || 'Subcontinent Civ')} — where it all comes from, and how it is worked out</div></div>
    <div class="tabs">${tabs.map(([k, l]) => `<button class="tab${k === tab ? ' on' : ''}" data-tab="${k}">${esc(l)}</button>`).join('')}</div>${helpBody(d, tab)}`;
}

/** body of a help tab (also rendered inside the Civilopedia) */
export function helpBody(d: Data, tab: string): string {
  let body = '';
  if (tab === 'about') {
    body = d.about ? `<div class="md">${md(d.about)}</div>` : '';
  } else if (tab === 'sources') {
    body = `<div class="sec"><input class="filter" id="src-filter" aria-label="Find a source" placeholder="Find a source…" />
      <table class="src" id="src-table"><thead><tr><th>Source</th><th>Year</th><th>License</th><th>Used for</th></tr></thead><tbody>
      ${d.sources.map((s) => `<tr data-src="${esc(s.id)}" data-text="${esc([s.id, s.name, s.publisher, s.used_for, s.license, s.notes].join(' ').toLowerCase())}">
        <td><b style="color:var(--parch)">${safeUrl(s.url) ? `<a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a>` : esc(s.name)}</b><br><span class="small muted">${esc(s.publisher || '')}</span>${s.notes ? `<br><span class="small muted">${esc(s.notes)}</span>` : ''}</td>
        <td>${esc(s.year ?? '')}</td><td class="small">${esc(s.license || '')}</td><td class="small">${esc(s.used_for || '')}</td></tr>`).join('')}
      </tbody></table></div>`;
  } else if (tab === 'rules') {
    const ys = d.meta.yields || [];
    const lensRules = d.lenses.filter((l) => l.rule);
    body = `<div class="sec"><h3>What the land gives</h3><table class="kv">${ys.map((y) => {
      const info = d.columns.hex[y.key] || {};
      const rule = (d.meta.rules as Record<string, string> | undefined)?.[y.key];
      return `<tr><td><span class="ychip" style="display:inline-flex"><i style="background:${y.color}">${y.icon}</i>${esc(y.name)}</span></td><td class="v">${rule ? `<div style="font-family:var(--serif);font-size:14.5px;line-height:1.35">${esc(rule)}</div>` : ''}${info.desc && info.desc !== rule ? `<div class="small muted">${esc(info.desc)}</div>` : ''}${cites(d, info.sources)}</td></tr>`;
    }).join('')}</table></div>
    <div class="sec"><h3>Terrain</h3><div>${Object.entries(d.meta.terrain).map(([, t]) => `<span class="pill"><span class="sw" style="width:12px;height:12px;border-radius:2px;background:${t.color};display:inline-block"></span>${esc(t.name)}</span>`).join('')}</div>
    <div style="margin-top:4px">${Object.entries(d.meta.features).filter(([k]) => k !== 'none').map(([, t]) => `<span class="pill">${esc(t.name)}</span>`).join('')}</div></div>
    ${lensRules.length ? `<div class="sec"><h3>How each view is worked out</h3><table class="kv">${lensRules.map((l) => `<tr><td>${esc(l.icon || '')} ${esc(l.name)}</td><td class="v">${esc(l.rule)}${cites(d, l.sources)}</td></tr>`).join('')}</table></div>` : ''}
    <div class="sec"><h3>Districts</h3><div class="dlist">${['Campus', 'Industrial Zone', 'Commercial Hub', 'Harbor', 'Holy Site', 'Theater Square', 'Encampment', 'Aerodrome', 'Entertainment Complex', 'Dam', 'Spaceport'].map((t) => { const s = districtStyle(t); return `<div class="ditem"><div class="medal" style="border-color:${s.color}">${s.icon}</div><div><b>${t}</b><div class="why">Assigned from the city's real specialisation — see each City View for the reason.</div></div></div>`; }).join('')}</div></div>`;
  } else if (tab === 'borders') {
    body = `<div class="md"><p>The map is <b>neutral by default</b>: every piece of land is coloured by the country that <i>runs</i> it today (borders as Natural Earth draws them). Every disputed area is <b>striped</b> and has a dashed line around it; point at the stripes, or touch them, to see who runs it and who claims it.</p>
      <p>Use <b>Show → Whose borders</b> to redraw the borders the way each government's own maps show them. Nothing else changes: the land and its numbers stay the same.</p></div>
      <div class="sec"><h3>Disputed areas</h3><table class="kv">${(d.meta.disputes || []).map((z) => `<tr><td><b style="color:var(--parch)">${esc(z.name)}</b>${z.area_km2 ? `<br><span class="small">${esc(fmt(z.area_km2, 'int'))} km²</span>` : ''}</td><td class="v small">${z.administered_by ? `Administered by ${esc(z.administered_by)}` : ''}${(z.claimed_by || []).length ? `${z.administered_by ? '<br>' : ''}Claimed by ${esc(z.claimed_by.join(', '))}` : ''}</td></tr>`).join('')}</table></div>`;
  } else {
    const k = (a: string, b: string) => `<tr><td>${a.split(' ').map((x) => `<kbd>${esc(x)}</kbd>`).join(' ')}</td><td class="v">${esc(b)}</td></tr>`;
    body = `<div class="sec"><table class="kv">${[
      ['Drag', 'Pan the map'], ['Wheel', 'Zoom at cursor'], ['+ −', 'Zoom in / out'], ['← → ↑ ↓', 'Pan'], ['0', 'Whole map'],
      ['L', 'More ways to see the land'], ['Y', 'What the land gives, on or off'], ['/', 'Search'], ['E', 'Explorer'], ['W', 'Wonders'], ['1 … 9', 'Advisors'], ['?', 'Civilopedia'], ['[ ]', 'History: previous / next era'], ['Space', 'History: play / pause'], ['Esc', 'Close panels'], ['U', 'Hide / show interface'], ['T', 'Guided tour'], ['M', 'Sound on / off'], ['I', 'Replay the intro'],
    ].map(([a, b]) => k(a, b)).join('')}</table>
    </div>`;
  }
  return body;
}
