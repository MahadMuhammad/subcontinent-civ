// Civilopedia: a full-screen encyclopedia over encyclopedia.json topics plus topics generated from
// the app's own data (empires from eras.json, every city + cityinfo, great people, wonders, sources,
// about/rules/borders/shortcuts). Left nav grouped by topic.group, markdown + item cards on the right,
// search across everything, deep links via ?pedia=topic[/item].
import { loadMarkdown, md } from './md';
import type { App } from './app';
import { analyticsControl } from '../analytics';
import type { City, Ref } from '../types';
import { esc, fmt, safeUrl, wikidataUrl } from '../format';
import { clamp } from '../map/geom';
import { $, $$, trapFocus, tween } from './dom';
import { musicCreditsHTML } from './sound';
import { greatPersonIcon } from './icons';
import { activateOnEnter, cites, featurePopup, helpBody, keyboardReachable } from './panels';
import {
  loadPedia, loadEras, loadCityInfo, loadFacts, cityInfoFor, v2Failed, fmtRange, fmtYear, ageText, lonLatToXY, slug, normName,
  type PediaTopic, type PediaItem, type PediaSection, type ErasData,
} from './v2data';
import './pedia.css';
import { factIcon, kindFacts } from './facts';

const yr = (v: unknown) => (typeof v === 'number' && v < 0 ? fmtYear(v) : String(v));
const GROUP_ORDER = ['The Story', 'History', 'The Land', 'Places', 'Nature', 'The People', 'Culture', 'Society', 'Economy', 'This map'];
const DEFAULT_GROUP: Record<string, string> = {
  history: 'The Story', timeline: 'The Story', empires: 'The Story', impact: 'The Story', world_impact: 'The Story',
  cities: 'The Land', mountains: 'The Land', rivers: 'The Land', wildlife: 'The Land', nature: 'The Land',
  languages: 'The People', architecture: 'The People', cuisine: 'The People', arts: 'The People', crafts: 'The People', sports: 'The People',
  famous: 'The People', gi: 'The People', great_people: 'The People', festivals: 'The People',
  wonders: 'Places', sources: 'This map', about: 'This map', rules: 'This map', borders: 'This map', keys: 'This map',
};
const DEFAULT_ICON: Record<string, string> = {
  history: '📜', empires: '👑', impact: '🌍', cities: '🏙️', mountains: '🏔️', wildlife: '🐅', languages: '🗣️', cuisine: '🍛', arts: '🎭', crafts: '🧵',
  sports: '🏏', famous: '🏷️', architecture: '🕌', wonders: '✨', great_people: '⭐', sources: '📚', about: 'ℹ️', rules: '⚖️', borders: '🧭', keys: '⌨️',
};
/** preferred order of topic keys in the nav (others keep file order after these) */
const KEY_ORDER = ['didyouknow', 'history', 'empires', 'impact', 'cities', 'mountains', 'wildlife', 'languages', 'architecture', 'cuisine', 'arts', 'crafts', 'sports', 'famous', 'great_people', 'wonders', 'about', 'sources', 'rules', 'borders', 'keys'];

interface Hit { key: string; anchor?: string; name: string; sub: string; text: string; icon: string; topic: string; ref?: Ref | null; score?: number }

export class Civilopedia {
  isOpen = false;
  private el: HTMLElement | null = null;
  private topics: PediaTopic[] | null = null;
  private building: Promise<PediaTopic[]> | null = null;
  private cur = '';
  private index: Hit[] | null = null;
  private eras: ErasData | null = null;
  /** sources that failed to load (offline…) when the topics were assembled: a notice offers a retry */
  private missing: string[] = [];
  /** the chapter asked for when it was missing because a source failed (shown again after a retry) */
  private want: string | null = null;

  private release: (() => void) | null = null;
  /** the ?pedia= value of what is shown (topic or topic/item); app.syncURL writes it */
  param: string | null = null;

  constructor(private app: App) {}

  // ------------------------------------------------------------------ open / close
  async open(topic?: string | null, item?: string | null): Promise<void> {
    this.build();
    // reopening after a failed load tries the missing sources again
    if (!this.isOpen) this.resetIfIncomplete();
    const el = this.el!;
    const was = this.isOpen;
    this.isOpen = true;
    if (topic) this.param = item ? `${topic}/${item}` : topic;
    else if (!was) this.param = this.cur || null;
    document.body.classList.add('pedia-open');
    for (const b of $$('.adv-btn')) b.classList.toggle('active', b.dataset.adv === '__pedia');
    el.hidden = false;
    this.app.closeMenu();
    if (!was) {
      this.app.sound.fx('click');
      this.release?.();
      const narrow = window.innerWidth <= 820;
      this.release = trapFocus($('.pedia-frame', el), narrow ? $('.pedia-close', el) : $('.pedia-search input', el));
    }
    const fade = was ? Promise.resolve() : tween(200, (t) => { el.style.opacity = String(t); ($('.pedia-frame', el) as HTMLElement).style.transform = `translateY(${(1 - t) * 14}px) scale(${0.985 + 0.015 * t})`; });
    if (!this.topics) $('.pedia-main', el).innerHTML = `<div class="pedia-loading"><div class="loading-hex"></div><span>Opening the archives…</span></div>`;
    const topics = await this.allTopics();
    if (!this.isOpen) return;
    this.renderNav();
    // a programmatic / deep-link open shows a topic, so leave any earlier search
    if (topic) ($('.pedia-search input', el) as HTMLInputElement).value = '';
    let key = topic || this.cur || 'about';
    let anchor = item || null;
    if (key.includes('/') && !item) [key, anchor] = key.split('/', 2);
    const f = this.find(key);
    this.want = !(f && f.sections.length) && this.missing.length ? (anchor ? `${key}/${anchor}` : key) : null;
    // a link to a chapter that does not exist (?pedia=nonsense) says so instead of silently showing another
    if (topic && !(f && f.sections.length) && !this.missing.length) this.app.toast(`There is no “${key}” chapter in the Civilopedia — showing ${topics.find((x) => x.key === 'history' && x.sections.length) ? 'History' : 'the first chapter'}`, 4000);
    const t = (f && f.sections.length ? f : null) || topics.find((x) => x.key === 'history' && x.sections.length) || topics.find((x) => x.sections.length) || topics[0];
    if (t) this.show(t.key, anchor);
    await fade;
  }

  close() {
    if (!this.isOpen || !this.el) return;
    this.isOpen = false;
    this.el.hidden = true;
    const r = this.release;
    this.release = null;
    r?.();
    document.body.classList.remove('pedia-open');
    for (const b of $$('.adv-btn')) if (b.dataset.adv === '__pedia') b.classList.remove('active');
    this.setParam(null);
  }

  /** the address bar follows the open chapter (app.syncURL writes it, and adds a history entry for
   *  each chapter opened, so Back returns to the previous one) */
  private setParam(v: string | null) {
    this.param = v;
    // at once (not on the camera's debounce): a reload or a Back right after closing must not reopen it
    this.app.syncURL(true);
  }

  /** open the Civilopedia on a search (the map search's "Search the Civilopedia for …" row) */
  async openSearch(q: string): Promise<void> {
    await this.open(null);
    if (!this.isOpen || !this.el) return;
    const inp = $('.pedia-search input', this.el) as HTMLInputElement;
    inp.value = q;
    this.search(q);
    inp.focus({ preventScroll: true });
  }

  private build() {
    if (this.el) return;
    const el = document.createElement('div');
    el.id = 'pedia';
    el.className = 'pedia ui';
    el.hidden = true;
    el.innerHTML = `<div class="pedia-frame" role="dialog" aria-modal="true" aria-label="Civilopedia">
      <header class="pedia-head"><div class="pedia-brand"><span class="scroll">📜</span><h1>Civilopedia</h1><span class="kicker">The subcontinent — history, land and people</span></div>
        <div class="pedia-search"><input type="search" placeholder="Search the Civilopedia…" autocomplete="off" spellcheck="false" aria-label="Search the Civilopedia" /></div>
        <button class="pedia-close" type="button" title="Close (Esc)" aria-label="Close the Civilopedia">✕</button></header>
      <div class="pedia-body"><nav class="pedia-nav"></nav><main class="pedia-main"></main></div></div>`;
    $('#app').appendChild(el);
    this.el = el;
    activateOnEnter(el);
    el.addEventListener('click', (e) => this.onClick(e));
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !(e.target instanceof HTMLInputElement) || e.target.type !== 'checkbox') return;
      e.preventDefault();
      e.stopPropagation();
      this.close();
    });
    window.addEventListener('online', () => { if (this.isOpen && this.topics && this.missing.length) this.retry(); });
    el.addEventListener('mousedown', (e) => { if (e.target === el) this.close(); });
    const inp = $('.pedia-search input', el) as HTMLInputElement;
    let timer = 0;
    inp.addEventListener('input', () => { window.clearTimeout(timer); timer = window.setTimeout(() => this.search(inp.value), 120); });
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { if (inp.value) { inp.value = ''; this.search(''); } else this.close(); }
      if (e.key === 'Enter') { const f = $('.pedia-main [data-hit]', el) as HTMLElement | null; f?.click(); }
    });
    el.addEventListener('input', (e) => {
      const f = e.target as HTMLInputElement;
      if (!f.classList.contains('pedia-filter')) return;
      const q = normName(f.value);
      const box = f.closest('section');
      if (!box) return;
      for (const it of $$('[data-f]', box)) it.hidden = !!q && !it.dataset.f!.includes(q);
      for (const g of $$('.cdir-group', box)) g.hidden = !$$('[data-f]', g).some((x) => !x.hidden);
    });
  }

  private onClick(e: MouseEvent) {
    const t = e.target as HTMLElement;
    if (t.closest('.pedia-close')) { this.close(); return; }
    if (t.closest('[data-pedia-retry]')) { this.retry(); return; }
    if (t.closest('[data-intro]')) { this.app.closeAll(); this.app.onboarding.start(); return; }
    const nav = t.closest('[data-topic]') as HTMLElement | null;
    if (nav) { e.preventDefault(); ($('.pedia-search input', this.el!) as HTMLInputElement).value = ''; this.show(nav.dataset.topic!, nav.dataset.anchor || null); return; }
    const a = t.closest('a[href]') as HTMLAnchorElement | null;
    if (a) {
      const h = a.getAttribute('href') || '';
      const m = /[?&#]pedia=([^&]+)/.exec(h);
      if (m) {
        e.preventDefault();
        let v = m[1];
        try { v = decodeURIComponent(v); } catch { /* malformed %-escape: use it as written */ }
        const [k, an] = v.split('/');
        this.show(k, an || null);
        return;
      }
      if (!a.classList.contains('cite')) return; // external link
    }
    const hit = t.closest('[data-hit]') as HTMLElement | null;
    if (hit && !t.closest('[data-go]')) { const h = this.index?.[+hit.dataset.hit!]; if (h) { if (h.key === '__city' && h.ref) this.go(h.ref); else this.show(h.key, h.anchor || null); } return; }
    const g = t.closest('[data-go]') as HTMLElement | null;
    if (g) {
      e.preventDefault();
      const s = g.dataset.go!, k = s.indexOf(':');
      this.go({ type: s.slice(0, k), id: s.slice(k + 1) });
    }
  }

  private go(ref: Ref) {
    if (ref.type === 'source') { this.show('sources', null, String(ref.id)); return; }
    if (ref.type === 'pedia' || ref.type === 'topic') { const [k, an] = String(ref.id).split('/'); this.show(k, an || null); return; }
    this.close();
    if (ref.type === 'city') { const c = this.app.findCity(ref.id); if (c) { this.app.focusCity(c, 2.6); this.app.openCity(c.id); } return; }
    this.app.go(ref, true);
  }

  // ------------------------------------------------------------------ topics
  private find(key: string): PediaTopic | undefined {
    const k = key.toLowerCase();
    return this.topics?.find((t) => t.key.toLowerCase() === k) || this.topics?.find((t) => slug(t.title) === slug(k));
  }

  /** forget topics assembled while a source was failing, so the next open rebuilds them */
  private resetIfIncomplete(): boolean {
    if (!this.topics || !this.missing.length) return false; // complete, or a build is still running
    this.topics = null; this.building = null; this.index = null; this.missing = [];
    return true;
  }

  private retry() {
    const want = this.want || this.cur || null;
    if (this.resetIfIncomplete()) void this.open(want);
  }

  private allTopics(): Promise<PediaTopic[]> {
    if (this.topics) return Promise.resolve(this.topics);
    if (!this.building) this.building = this.assemble().then((t) => (this.topics = t));
    return this.building;
  }

  private async assemble(): Promise<PediaTopic[]> {
    const [file, eras, , allFacts, marked] = await Promise.all([loadPedia(), loadEras(), loadCityInfo(), loadFacts(), loadMarkdown().catch(() => null)]);
    this.missing = [...v2Failed('encyclopedia.json', 'eras.json', 'cityinfo.json', 'facts.json'), ...(marked ? [] : ['markdown'])];
    this.eras = eras;
    const facts = kindFacts(allFacts);
    const d = this.app.d;
    // a great person's "Show on map" opens their birth city (encyclopedia.json points at a bare hex)
    const topics: PediaTopic[] = file.map((t) => ({ ...t, sections: t.key === 'great_people' ? t.sections.map((s) => ({ ...s, items: s.items?.map((it) => ({ ...it, ref: this.personRef(it) })) })) : [...t.sections] }));
    const get = (key: string, title: string) => {
      let t = topics.find((x) => x.key === key);
      if (!t) { t = { key, title, sections: [] }; topics.push(t); }
      return t;
    };
    // --- empires (from eras.json polities)
    if (eras.polities.length) {
      const has = topics.find((x) => x.key === 'empires');
      const t = get('empires', 'Empires & rulers');
      if (!t.intro) t.intro = 'Every realm drawn on the history map, from the first kingdoms of the Ganges plain to the seven modern states.';
      t.sections.push({ title: has ? 'Realms on the history map' : 'Realms, oldest first', html: this.politiesHTML(eras) });
    }
    // --- cities (every city + chronicles)
    {
      const t = get('cities', 'Cities');
      if (!t.intro) t.intro = 'Every city on the map. The oldest have been lived in for thousands of years; click any name to fly there and open its City View.';
      const old = this.oldestCities();
      if (old.length) t.sections.push({ title: 'The oldest cities', items: old });
      t.sections.push({ title: `Every city (${d.cities.length})`, html: this.directoryHTML() });
    }
    // --- great people (from cities.json)
    {
      const gp = this.greatPeople();
      if (gp.html && !(topics.find((x) => x.key === 'great_people')?.sections.length)) { const t = get('great_people', 'Great People'); t.intro = t.intro || 'People born in the cities of the map, by calling. Click one to visit their birthplace.'; t.sections.push(...gp.sections); }
    }
    // --- wonders (only if the encyclopedia has none)
    if (!topics.find((x) => x.key === 'wonders') && d.wonders.length) {
      const groups = new Map<string, PediaItem[]>();
      for (const w of d.wonders) { const g = w.category || 'Wonders'; if (!groups.has(g)) groups.set(g, []); groups.get(g)!.push({ name: w.name, sub: w.metric != null ? String(w.metric) : '', text: w.desc || w.rule || '', ref: { type: 'wonder', id: w.id } }); }
      get('wonders', 'Wonders').sections.push(...[...groups].map(([title, items]) => ({ title, items })));
    }
    // --- Did you know? (facts.json)
    if (facts.length) {
      const t = get('didyouknow', 'Did you know?');
      t.group = t.group || 'The Story'; t.icon = t.icon || '💡';
      t.intro = t.intro || `${facts.length} surprising facts drawn from the map's data. Click one to fly there.`;
      const cats = new Map<string, typeof facts>();
      for (const f of facts) { const c = f.category || 'More'; if (!cats.has(c)) cats.set(c, []); cats.get(c)!.push(f); }
      for (const [c, fs] of [...cats].sort((a, b) => b[1].length - a[1].length)) {
        t.sections.push({ title: `${factIcon(c)} ${c}`, html: `<div class="pi-grid">${fs.map((f) => {
          const r = f.ref && f.ref.type != null && f.ref.id != null ? f.ref : null;
          return `<article class="pi-card fact"${r ? ` data-go="${esc(r.type)}:${esc(r.id)}"` : ''}><div class="pi-text">${esc(f.text)}</div>${r || f.sources?.length ? `<div class="pi-act">${r ? `<button class="pi-btn" data-go="${esc(r.type)}:${esc(r.id)}">${r.type === 'city' ? '🏙 Visit' : '📍 Show on map'}</button>` : ''}${cites(d, f.sources || undefined)}</div>` : ''}</article>`;
        }).join('')}</div>` });
      }
    }
    // --- this map
    const meta = (key: string, title: string, tab: string, intro: string) => { const t = get(key, title); t.intro = t.intro || intro; t.sections.push({ html: helpBody(d, tab) }); };
    meta('about', 'About this map', 'about', '');
    get('about', 'About this map').sections.push({ title: 'Music & intro', html: `<div class="md pedia-credits"><p>${musicCreditsHTML()}</p>
      <p>Sound effects are synthesized in the browser. Press <kbd>M</kbd> to mute, or use the 🔊 menu in the top bar for music, effects, narration and volume.</p>
      <p><button type="button" class="pi-btn" data-intro>↺ Replay the intro</button> <span class="small muted">(key <kbd>I</kbd>)</span></p></div>` });
    meta('sources', `Sources (${d.sources.length})`, 'sources', 'Every dataset behind the map, with licences. Citations like [id] anywhere link here.');
    meta('rules', 'Civ rules', 'rules', 'How real data becomes yields, terrain and districts.');
    meta('borders', 'Borders', 'borders', '');
    meta('keys', 'Shortcuts & API', 'keys', '');
    for (const t of topics) {
      t.group = t.group || DEFAULT_GROUP[t.key] || 'More';
      t.icon = t.icon || DEFAULT_ICON[t.key] || '📖';
    }
    const gi = (g: string) => { const k = GROUP_ORDER.indexOf(g); return k < 0 ? GROUP_ORDER.length - 1.5 : k; };
    const ki = (k: string) => { const i = KEY_ORDER.indexOf(k); return i < 0 ? 50 : i; };
    const pos = new Map(topics.map((t, i) => [t, i]));
    topics.sort((a, b) => gi(a.group!) - gi(b.group!) || ki(a.key) - ki(b.key) || pos.get(a)! - pos.get(b)!);
    return topics;
  }

  /** birth city of a person item ("b. 1921 · Kolkata", else the city whose area holds the birth hex) */
  private personRef(it: PediaItem): Ref | null | undefined {
    const d = this.app.d;
    const place = /·\s*([^·]+)$/.exec(String(it.sub || ''))?.[1]?.trim();
    const c = place ? this.app.findCity(place, false) : undefined;
    if (c) return { type: 'city', id: c.id };
    if (it.ref?.type === 'hex') {
      const i = d.indexById(String(it.ref.id));
      const cc = i >= 0 ? d.cityRef(d.city[i]) || d.cityRef(d.owner[i]) : undefined;
      if (cc) return { type: 'city', id: cc.id };
    }
    return it.ref;
  }

  private politiesHTML(eras: ErasData): string {
    const ps = eras.polities.map((p, k) => ({ p, k })).sort((a, b) => (a.p.start ?? 9999) - (b.p.start ?? 9999));
    return `<div class="pi-grid polities">${ps.map(({ p, k }) => {
      const rulers = Array.isArray(p.rulers) ? p.rulers : [];
      return `<article class="pi-card polity" id="pi-${esc(slug(p.name))}" style="--pc:${esc(p.color || '#888')}">
        <div class="pi-name">${esc(p.name)}</div><div class="pi-sub">${esc(fmtRange(p.start ?? null, p.end ?? null))}${p.type ? ' · ' + esc(String(p.type)[0].toUpperCase() + String(p.type).slice(1)) : ''}${p.capital ? ' · capital ' + esc(p.capital) : ''}</div>
        ${p.summary ? `<div class="pi-text">${esc(p.summary)}</div>` : ''}
        ${rulers.length ? `<div class="pi-rulers">${rulers.slice(0, 6).map((r) => `<span><b>${esc(r.name)}</b>${r.reign ? ` <i>${esc(r.reign)}</i>` : ''}</span>`).join('')}${rulers.length > 6 ? `<span class="muted">+${rulers.length - 6} more</span>` : ''}</div>` : ''}
        ${p.impact ? `<div class="pi-impact">🌍 ${esc(p.impact)}</div>` : ''}
        <div class="pi-act"><button class="pi-btn" data-go="polity:${k}">⏳ Show on the history map</button>${wikidataUrl(p.wikidata) ? `<a class="pi-btn ghost" href="${esc(wikidataUrl(p.wikidata))}" target="_blank" rel="noopener noreferrer">Wikidata ↗</a>` : ''}${cites(this.app.d, p.sources || undefined)}</div></article>`;
    }).join('')}</div>`;
  }

  private oldestCities(): PediaItem[] {
    const rows: { c: City; y: number; it: PediaItem }[] = [];
    for (const c of this.app.d.cities) {
      const ci = cityInfoFor(c);
      if (!ci || typeof ci.founded_year !== 'number') continue;
      const age = ageText(ci);
      const sub = [ci.founded_text ? `Founded ${ci.founded_text}` : `Founded ${fmtYear(ci.founded_year)}`, age, this.app.d.countryName(c.country)].filter(Boolean).join(' · ');
      const txt = ci.summary || ci.history || '';
      rows.push({ c, y: ci.founded_year, it: { name: c.name, sub, text: txt.length > 260 ? txt.slice(0, 255).replace(/\s+\S*$/, '') + '…' : txt, ref: { type: 'city', id: c.id }, url: ci.wiki_url || null } });
    }
    rows.sort((a, b) => a.y - b.y);
    return rows.slice(0, 40).map((r) => r.it);
  }

  private directoryHTML(): string {
    const d = this.app.d;
    const by = new Map<string, City[]>();
    for (const c of d.cities) { if (!by.has(c.country)) by.set(c.country, []); by.get(c.country)!.push(c); }
    const order = [...by.keys()].sort((a, b) => by.get(b)!.length - by.get(a)!.length);
    return `<input class="filter pedia-filter" placeholder="Filter ${d.cities.length} cities…" />
      <div class="cdir">${order.map((cc) => {
        const cs = by.get(cc)!.slice().sort((a, b) => a.name.localeCompare(b.name));
        return `<div class="cdir-group"><h4><i style="background:${esc(d.meta.countries[cc]?.color || '#888')}"></i>${esc(d.countryName(cc))} <span class="muted">${cs.length}</span></h4><div class="cdir-list">${cs.map((c) => {
          const ci = cityInfoFor(c);
          const age = ci ? ageText(ci) : '';
          return `<span class="cdir-item${c.capital === 'national' ? ' cap' : ''}" data-go="city:${c.id}" data-f="${esc(normName(c.name + ' ' + (c.admin1 || '')))}" title="${esc(c.name)}${c.admin1 ? ', ' + esc(c.admin1) : ''} · ${c.pop ? esc(fmt(c.pop, 'int')) + ' people' : ''}${age ? ' · ' + esc(age) : ''}">${c.capital === 'national' ? '★ ' : ''}${esc(c.name)}${ci?.founded_year != null ? '<b class="aged">⌛</b>' : ''}</span>`;
        }).join('')}</div></div>`;
      }).join('')}</div>`;
  }

  private greatPeople(): { html: boolean; sections: PediaSection[] } {
    const d = this.app.d;
    type G = { name: string; cat: string; born?: unknown; died?: unknown; desc?: string; pinned?: boolean; city: City; source?: string };
    const all: G[] = [];
    for (const c of d.cities) {
      const raw = c.great_people;
      const list: Record<string, unknown>[] = [];
      if (Array.isArray(raw)) for (const g of raw) list.push((typeof g === 'object' && g ? g : { name: g }) as Record<string, unknown>);
      else if (raw && typeof raw === 'object') for (const [cat, v] of Object.entries(raw as Record<string, unknown>)) for (const g of (Array.isArray(v) ? v : [v])) list.push(typeof g === 'object' && g ? { category: cat, ...(g as object) } : { name: g, category: cat });
      for (const g of list) if (g.name) all.push({ name: String(g.name), cat: String(g.category ?? g.type ?? 'Great Person'), born: g.born, died: g.died, desc: g.desc ? String(g.desc) : '', pinned: !!g.pinned, city: c, source: g.source ? String(g.source) : undefined });
    }
    if (!all.length) return { html: false, sections: [] };
    const sections: PediaSection[] = [];
    const pinned = all.filter((g) => g.pinned);
    if (pinned.length) sections.push({ title: 'Featured', html: `<div class="pi-grid">${pinned.map((g) => gpPinnedCard(g.name, g.cat, g.born, g.died, g.desc, g.source, g.city)).join('')}</div>` });
    const cats = new Map<string, G[]>();
    for (const g of all) if (!g.pinned) { if (!cats.has(g.cat)) cats.set(g.cat, []); cats.get(g.cat)!.push(g); }
    for (const [cat, gs] of [...cats].sort((a, b) => b[1].length - a[1].length)) {
      gs.sort((a, b) => (Number(a.born) || 9999) - (Number(b.born) || 9999));
      sections.push({
        title: `${greatPersonIcon(cat)} ${cat} (${gs.length})`,
        items: gs.map((g) => ({ name: g.name, sub: [g.born ? `b. ${yr(g.born)}${g.died ? ' – d. ' + yr(g.died) : ''}` : '', g.city.name].filter(Boolean).join(' · '), text: g.desc || '', ref: { type: 'city', id: g.city.id } })),
      });
    }
    return { html: true, sections };
  }

  // ------------------------------------------------------------------ render
  private renderNav() {
    const nav = $('.pedia-nav', this.el!);
    const groups = new Map<string, PediaTopic[]>();
    // chapters without content are not listed (no "coming soon" placeholders)
    for (const t of this.topics || []) { if (!t.sections.length) continue; if (!groups.has(t.group!)) groups.set(t.group!, []); groups.get(t.group!)!.push(t); }
    nav.innerHTML = [...groups].map(([g, ts]) => `<div class="pn-group"><h5>${esc(g)}</h5>${ts.map((t) => `<a class="pn-item" data-topic="${esc(t.key)}" href="?pedia=${encodeURIComponent(t.key)}"><span class="ic">${esc(t.icon || '📖')}</span><span>${esc(t.title)}</span></a>`).join('')}</div>`).join('');
  }

  show(key: string, anchor?: string | null, flashSource?: string) {
    const t = this.find(key);
    if (!t || !this.el) return;
    this.cur = t.key;
    for (const a of $$('.pn-item', this.el)) {
      a.classList.toggle('on', a.dataset.topic === t.key);
      if (a.dataset.topic === t.key) a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    const main = $('.pedia-main', this.el);
    const story = ['history', 'empires', 'impact'].includes(t.key) && (this.eras?.years.length || 0) > 0;
    const tocs = t.sections.filter((s) => s.title).length > 3;
    const warn = this.missing.length ? `<p class="pt-src pedia-warn" role="status">⚠ Some chapters could not be loaded — <button type="button" class="pi-btn" data-pedia-retry>Retry</button></p>` : '';
    main.innerHTML = `${warn}<div class="pt-head"><div class="pt-icon"><span>${esc(t.icon || '📖')}</span></div><div><div class="kicker">${esc(t.group || '')}</div><h2>${esc(t.title)}</h2>
        ${t.intro ? `<p class="pt-intro">${esc(t.intro)}</p>` : ''}
        ${story ? `<button class="pi-btn era-cta" data-go="era:${this.app.eras.year ?? 1600}">⏳ Open the history map</button>` : ''}</div></div>
      ${t.key === 'about' ? analyticsControl() : ''}
      ${tocs ? (() => {
        const ts = t.sections.filter((s) => s.title);
        const links = ts.map((s) => `<a data-topic="${esc(t.key)}" data-anchor="s-${esc(slug(s.title!))}" href="?pedia=${esc(t.key)}/s-${esc(slug(s.title!))}">${esc(s.title)}</a>`).join('');
        // long chapters (one section per realm…) fold their table of contents away
        return ts.length > 24 ? `<details class="pt-toc-fold"><summary>Contents · ${ts.length} sections</summary><div class="pt-toc">${links}</div></details>` : `<div class="pt-toc">${links}</div>`;
      })() : ''}
      ${t.sections.map((s) => this.sectionHTML(t, s)).join('')}`;
    // external links open in a new tab
    for (const a of $$('a[href^="http"]', main)) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); }
    main.scrollTop = 0;
    this.setParam(anchor ? `${t.key}/${anchor}` : t.key);
    if (flashSource) {
      const tr = main.querySelector(`tr[data-src="${CSS.escape(flashSource)}"]`) as HTMLElement | null;
      if (tr) { tr.classList.add('flash'); tr.scrollIntoView({ block: 'center' }); }
    }
    const f = $('#src-filter', main) as HTMLInputElement | null;
    if (f) f.oninput = () => { const q = f.value.toLowerCase(); for (const tr of $$('#src-table tbody tr', main)) tr.hidden = !!q && !tr.dataset.text!.includes(q); };
    if (anchor) {
      // an item of a long list (a great person among 7,000) gets its own card at the top of the chapter
      const focus = anchor.startsWith('s-') ? null : this.itemCard(t, anchor);
      if (focus) {
        $('.pt-head', main).insertAdjacentHTML('afterend', `<section class="pt-sec pi-focus" aria-label="${esc(focus.name)}">${focus.html}</section>`);
        main.scrollTop = 0;
      } else {
        const el = main.querySelector(`#${CSS.escape(anchor.startsWith('s-') ? anchor : 'pi-' + anchor)}`) || main.querySelector(`#pi-${CSS.escape(slug(anchor))}`);
        if (el) { (el as HTMLElement).scrollIntoView({ block: 'start' }); main.scrollTop -= 12; el.classList.add('flash'); }
        else if (!anchor.startsWith('s-') && /[a-z]{3}/i.test(anchor)) {
          // not listed under that name: search for it rather than leave the reader at the top of a long chapter
          const inp = $('.pedia-search input', this.el) as HTMLInputElement;
          inp.value = anchor.replace(/-/g, ' ');
          this.search(inp.value);
          return;
        }
      }
    }
    keyboardReachable(main);
  }

  /** a full card for the item `anchor` (name or slug) when it sits in a compact list */
  private itemCard(t: PediaTopic, anchor: string): { name: string; html: string } | null {
    const want = slug(anchor);
    for (const s of t.sections) {
      const items = s.items || [];
      if (items.length <= 36) continue;
      const it = items.find((x) => slug(x.name) === want);
      if (!it) continue;
      const ref = it.ref && it.ref.type != null && it.ref.id != null ? it.ref : null;
      const city = ref?.type === 'city' ? this.app.findCity(ref.id) : undefined;
      const url = safeUrl(it.url);
      const acts = [
        ref ? `<button class="pi-btn" data-go="${esc(ref.type)}:${esc(ref.id)}">${city ? `🏙 ${t.key === 'great_people' ? 'Birthplace: ' : ''}${esc(city.name)}` : '📍 Show on map'}</button>` : '',
        url ? `<a class="pi-btn ghost" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${/wikidata\.org/.test(url) ? 'Wikidata' : /wikipedia\.org/.test(url) ? 'Wikipedia' : 'Read more'} ↗</a>` : '',
      ].join('');
      return { name: it.name, html: `<div class="pi-grid"><article class="pi-card flash"><div class="kicker">${esc(s.title || t.title)}</div><div class="pi-name">${esc(it.name)}</div>${it.sub ? `<div class="pi-sub">${esc(it.sub)}</div>` : ''}${it.text ? `<div class="pi-text">${esc(it.text)}</div>` : ''}${acts ? `<div class="pi-act">${acts}</div>` : ''}</article></div>` };
    }
    return null;
  }

  private sectionHTML(t: PediaTopic, s: PediaSection): string {
    const d = this.app.d;
    const items = s.items || [];
    const compactList = items.length > 36;
    const polNames = new Map((this.eras?.polities || []).map((p, k) => [normName(p.name), k]));
    const body = s.body ? `<div class="md">${md(s.body)}</div>` : '';
    const cards = items.length ? `<div class="pi-grid${compactList ? ' compact' : ''}">${items.map((it) => {
      const ref = it.ref && it.ref.type != null && it.ref.id != null ? it.ref : null;
      const pk = t.key === 'empires' || t.key === 'history' ? polNames.get(normName(it.name)) : undefined;
      const acts = [
        ref ? `<button class="pi-btn" data-go="${esc(ref.type)}:${esc(ref.id)}">${ref.type === 'city' ? '🏙 Visit' : '📍 Show on map'}</button>` : '',
        pk != null ? `<button class="pi-btn" data-go="polity:${pk}">⏳ History map</button>` : '',
        safeUrl(it.url) ? `<a class="pi-btn ghost" href="${esc(safeUrl(it.url))}" target="_blank" rel="noopener noreferrer">Read more ↗</a>` : '',
      ].join('');
      if (compactList) return `<div class="pi-row" id="pi-${esc(slug(it.name))}"${ref ? ` data-go="${esc(ref.type)}:${esc(ref.id)}"` : ''} title="${esc(it.text || '')}"><b>${esc(it.name)}</b>${it.sub ? `<span>${esc(it.sub)}</span>` : ''}</div>`;
      return `<article class="pi-card" id="pi-${esc(slug(it.name))}"><div class="pi-name">${esc(it.name)}</div>${it.sub ? `<div class="pi-sub">${esc(it.sub)}</div>` : ''}${it.text ? `<div class="pi-text">${esc(it.text)}</div>` : ''}${acts ? `<div class="pi-act">${acts}</div>` : ''}</article>`;
    }).join('')}</div>` : '';
    return `<section class="pt-sec" ${s.title ? `id="s-${esc(slug(s.title))}"` : ''}>${s.title ? `<h3>${esc(s.title)}</h3>` : ''}${body}${s.html || ''}${cards}${s.sources?.length ? `<div class="pt-src">Sources: ${cites(d, s.sources)}</div>` : ''}</section>`;
  }

  // ------------------------------------------------------------------ search
  private buildIndex(): Hit[] {
    if (this.index) return this.index;
    const out: Hit[] = [];
    for (const t of this.topics || []) {
      out.push({ key: t.key, name: t.title, sub: 'Chapter', text: t.intro || '', icon: t.icon || '📖', topic: t.group || '' });
      for (const s of t.sections) {
        if (s.title) out.push({ key: t.key, anchor: 's-' + slug(s.title), name: s.title, sub: t.title, text: (s.body || '').slice(0, 400), icon: t.icon || '📖', topic: t.title });
        for (const it of s.items || []) out.push({ key: t.key, anchor: slug(it.name), name: it.name, sub: [it.sub, t.title].filter(Boolean).join(' · '), text: it.text || '', icon: t.icon || '📖', topic: t.title });
      }
    }
    for (const p of this.eras?.polities || []) out.push({ key: 'empires', anchor: slug(p.name), name: p.name, sub: `${fmtRange(p.start ?? null, p.end ?? null)} · Empires & rulers`, text: [p.summary, p.capital, ...(Array.isArray(p.rulers) ? p.rulers.map((r) => r.name) : [])].filter(Boolean).join(' '), icon: '👑', topic: 'Empires & rulers' });
    for (const c of this.app.d.cities) {
      const ci = cityInfoFor(c);
      out.push({ key: '__city', name: c.name, sub: `City · ${c.admin1 ? c.admin1 + ', ' : ''}${this.app.d.countryName(c.country)}${ci ? ' · ' + ageText(ci) : ''}`, text: [ci?.summary, ...(ci?.nicknames || []), ...(ci?.known_for || [])].filter(Boolean).join(' '), icon: '🏙️', topic: 'Cities', ref: { type: 'city', id: c.id }, score: c.size / 100 });
    }
    return (this.index = out);
  }

  private search(q0: string) {
    const main = $('.pedia-main', this.el!);
    const q = normName(q0);
    if (q.length < 2) { if (this.cur) this.show(this.cur); return; }
    const idx = this.buildIndex();
    const res: { h: Hit; k: number; s: number }[] = [];
    idx.forEach((h, k) => {
      const n = normName(h.name);
      let s = n === q ? 6 : n.startsWith(q) ? 4 : n.includes(' ' + q) ? 3 : n.includes(q) ? 2 : 0;
      if (!s && normName(h.text + ' ' + h.sub).includes(q)) s = 1;
      if (s) res.push({ h, k, s: s + (h.score || 0) });
    });
    res.sort((a, b) => b.s - a.s);
    const hl = new RegExp(`(${q0.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig');
    const snip = (t: string) => {
      const n = t.toLowerCase(), i = n.indexOf(q0.trim().toLowerCase());
      const a = clamp(i - 60, 0, t.length), part = (a > 0 ? '…' : '') + t.slice(a, a + 180) + (t.length > a + 180 ? '…' : '');
      // split the raw text and escape each piece, so a query like "amp" never cuts into an &amp; entity
      return part.split(hl).map((x, k) => (k % 2 ? `<mark>${esc(x)}</mark>` : esc(x))).join('');
    };
    main.innerHTML = `<div class="pt-head"><div class="pt-icon"><span>🔎</span></div><div><div class="kicker">Search</div><h2>“${esc(q0.trim())}”</h2><p class="pt-intro">${res.length ? `${res.length} result${res.length > 1 ? 's' : ''}` : 'Nothing found — try another spelling.'}</p></div></div>
      <div class="hits">${res.slice(0, 80).map(({ h, k }) => `<div class="hit" data-hit="${k}" tabindex="0" role="link"><span class="ic">${esc(h.icon)}</span><div><b>${esc(h.name)}</b><div class="pi-sub">${esc(h.sub)}</div>${h.text ? `<div class="hit-snip">${snip(h.text)}</div>` : ''}</div></div>`).join('')}</div>`;
    main.scrollTop = 0;
    keyboardReachable(main);
  }
}

/** special card for a pinned great person ("Creator of this map") */
export function gpPinnedCard(name: string, cat: string, born: unknown, died: unknown, desc: string | undefined, source: string | undefined, city?: City): string {
  const creator = /creator|made this map|built this map|this map/i.test(desc || '');
  return `<article class="pi-card gp-pinned${creator ? ' creator' : ''}"${city ? ` data-go="city:${city.id}"` : ''}>
    <div class="gp-badge">${creator ? '🗺️ Creator of this map' : '★ Featured'}</div>
    <div class="gp-row"><div class="medal">${greatPersonIcon(cat)}</div><div><div class="pi-name">${esc(name)}</div>
    <div class="pi-sub">${esc(cat)}${born ? ` · b. ${esc(born)}` : ''}${died ? ` – d. ${esc(died)}` : ''}${city ? ` · ${esc(city.name)}` : ''}</div>
    ${desc ? `<div class="pi-text">${esc(desc)}</div>` : ''}${source ? `<div class="small muted">${esc(source)}</div>` : ''}</div></div></article>`;
}

/** extra ref types: polity, era, xy, lonlat, feature, pedia */
export function goV2(app: App, ref: Ref, fromUser: boolean) {
  const id = String(ref.id);
  const m = app.map;
  switch (ref.type) {
    case 'polity': app.eras.openPolityByRef(id, fromUser); break;
    case 'era': app.eras.setYear(parseFloat(id), fromUser); break;
    case 'xy': case 'lonlat': {
      const [a, b] = id.split(',').map(Number);
      if (!Number.isFinite(a) || !Number.isFinite(b)) break;
      const [x, y] = ref.type === 'lonlat' ? lonLatToXY(app.d, a, b) : [a, b];
      m.flyTo(x, y, Math.max(m.cam.s, 1.6));
      break;
    }
    case 'feature': {
      const k = id.indexOf(':');
      const layer = k < 0 ? id : id.slice(0, k), key = k < 0 ? '' : id.slice(k + 1);
      const L = app.d.features[layer];
      if (!L) break;
      let idx = /^\d+$/.test(key) ? +key : L.items.findIndex((it) => normName(it.name) === normName(key));
      if (idx < 0 || !L.items[idx]) idx = 0;
      const it = L.items[idx];
      if (!it) break;
      app.setLayer(layer, true);
      m.flyTo(it.x, it.y, Math.max(m.cam.s, 2.2)).then(() => app.popupAt(featurePopup(app.d, layer, idx), it.x, it.y));
      break;
    }
    case 'pedia': case 'topic': app.pedia.open(id); break;
  }
}
