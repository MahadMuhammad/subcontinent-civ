import type { Data } from '../data';
import { esc, fmt, compact, hasValue } from '../format';
import { makeLensScale, type LensScale } from '../lens';
import { MapView, layerColor } from '../map/map';
import { lineStyle, FOG_BG } from '../map/painter';
import { bus, state } from '../state';
import type { City, Lens, Ref, Wonder } from '../types';
import { $, $$, leave, tween } from './dom';
import { icon, iconFor, type IconName } from './icons';
import { Explorer } from './explorer';
import {
  advisorView, councilView, cityView, disputeText, districtView, featurePopup, helpView, hexYields, wonderPopup, wondersView, citiesView, type CitySort,
  keyboardReachable, activateOnEnter, CITY_RULE,
} from './panels';
import { landPage, landTitle } from './land';
import { clamp } from '../map/geom';
import { coarsePointer, reducedMotion } from './prefs';
import { rgb } from '../color';
// v2: history mode + Civilopedia (ui/eras.ts, ui/civilopedia.ts)
import { Eras } from './eras';
import { Civilopedia, goV2 } from './civilopedia';
import { cityInfoFor, fmtYear, fmtRange, loadCityInfo, loadEras, loadPedia, slug, v2Failed, normName } from './v2data';
import { params } from '../data';
import { chronicleHTML } from './panels';
import { mapKeyHTML } from '../map/legend';
// wow features: monsoon lens, guided tour, "Did you know?", compare
import { Monsoon, MONSOON_LENS_KEY } from './monsoon';
import { Tour } from './tour';
import { Facts } from './facts';
import { Compare } from './compare';
import './wow.css';
import './prod.css';
import './ux.css';
import { Sound } from './sound';
import { opening } from './early';
import { Onboarding } from './onboarding';
import { Today } from './today';
import { installSheet, type Sheet } from './sheet';
import { Back } from './back';
import { Slip } from './slip';
import { MapKey, only } from './key';
import { installWayHome } from './wayhome';
import { DOCK_NAMES, plainLabel, plainNames } from './names';
import { Homecoming } from './homecoming';
import { Been } from './been';
import { waitToAsk } from './ask';
import { citySpot, townSpot, whereCity, whereOf, type Spot } from './spot';
import { cityGround, hexGround } from './ground';
import { linesHTML, openingHTML, openingOf } from './opening';
import { goodName, parseTown, spotAt, townKey, townView } from './towns';
import { closeSend, prepare, send } from './share';
import { otherRegionNames } from '../search/regions';
import { farAway, fits, LANDS, splitter, type Within } from '../search/where';
import { isNative, latin, loadNames, native, sameSpelling } from '../search/names';
import './city.css';
import { trackEvent, trackLens } from '../analytics';
import './look.css'; // last: the shared look settles over every other sheet

type PanelKind = 'city' | 'hex' | 'district' | 'advisor' | 'council' | 'wonders' | 'cities' | 'help' | 'explorer' | 'polity' | 'town' | null;
type SearchItem = { kind: string; name: string; sub: string; icon: string; ref: Ref; rank: number; n?: string; alt?: string[]; nat?: string[]; spot?: Spot };

/** what each side panel is called (its accessible name: "Delhi — City View") */
const PANEL_NAMES: Record<string, string> = {
  city: 'City View', hex: 'This piece of land', district: 'District', advisor: 'Advisor', council: 'Advisors', wonders: 'Wonders', cities: 'All cities',
  help: 'Help', explorer: 'Explorer', polity: 'Realm', town: 'Town',
};
/** URL parameters that name something opened (a panel, a Civilopedia chapter, a comparison, a History
 *  year): a change of any of them adds a browser-history entry, everything else (camera, lens…) replaces it */
const NAV_KEYS = ['city', 'place', 'advisor', 'explorer', 'panel', 'district', 'hex', 'polity', 'compare', 'pedia', 'era', 'been'];

/** main.ts, which must stay small, gets these with the app */
export { citySpot, parseTown, waitToAsk };

export class App {
  map: MapView;
  panel: PanelKind = null;
  panelKey: string | number | null = null;
  helpTab = 'about';
  explorer: Explorer;
  lensScale: LensScale | null = null;
  /** Identifies the active request while History or Monsoon loads. */
  private lensTransition = 0;
  private explorerLensScale: LensScale | null = null;
  private miniBase: HTMLCanvasElement | null = null;
  private menuKind: 'lens' | 'layers' | null = null;
  private viewTimer: number | null = null;
  /** v2: history mode (era slider) and Civilopedia */
  eras!: Eras;
  pedia!: Civilopedia;
  eraLens: LensScale | null = null;
  /** the short answer to a touch while a view is on (ui/slip.ts) and the touchable key (ui/key.ts) */
  slip: Slip;
  mapKey: MapKey;
  monsoon!: Monsoon;
  tour!: Tour;
  facts!: Facts;
  compare!: Compare;
  /** music, UI effects, narration (ui/sound.ts) */
  sound = opening?.sound ?? new Sound();
  onboarding!: Onboarding;
  /** returning visitors: the "Today" card (fact of the day, an unseen film) */
  today!: Today;
  /** resolves once the History and Monsoon dock buttons are settled (eras.json / monsoon.json checked) */
  dockReady: Promise<void>;

  constructor(public d: Data) {
    this.map = new MapView($('#map'), d);
    this.onboarding = opening ? opening.onboarding.adopt(this) : new Onboarding(this); // (a first visit's is already on: ui/early.ts)
    plainNames(d.lenses);
    this.slip = new Slip(this);
    this.mapKey = new MapKey(this);
    this.eras = new Eras(this);
    this.pedia = new Civilopedia(this);
    this.monsoon = new Monsoon(this);
    this.tour = new Tour(this);
    this.facts = new Facts(this);
    this.compare = new Compare(this);
    this.today = new Today(this);
    this.explorer = new Explorer({
      d,
      goDistrict: (di) => this.flyToDistrict(di),
      hoverDistrict: (di) => { state.highlightDistrict = di; this.map.invalidate(); },
      setHighlightHexes: (h) => { state.highlightHexes = h; this.map.invalidate(); },
      setExplorerLens: (col, log) => this.setExplorerLens(col, log),
    });
    // default layers: anything marked default:true
    for (const [k, L] of Object.entries(d.features)) if (L.default) state.featureLayers.add(k);
    for (const k of Object.keys(d.lines)) if (/(^|_)(loc|line_of_control)/i.test(k) || k === 'rail' || k === 'roads') state.lineLayers.add(k);
    this.map.setStyle({ lineLayers: [...state.lineLayers] });
    this.wire();
    this.buildTopbar();
    this.buildMinimap();
    this.updateLegend();
    this.renderDock();
    $('#lens-quick').onclick = (e) => { const b = (e.target as HTMLElement).closest('[data-lens]') as HTMLElement | null; if (b) { this.closeMenu(); this.sound.play('place'); void this.selectLens(b.dataset.lens || null); } };
    if (d.fixtures) $('#fixture-ribbon').hidden = false;
    // phones: the side panel is a bottom sheet that can be dragged between snap points (ui/sheet.ts)
    this.sheet = installSheet($('#panel'), $('#panel-body'), () => this.closePanels());
    this.homecoming = new Homecoming(this);
    this.been = new Been(this);
    // the History button only appears once eras.json is known to hold snapshots (loaded after first paint)
    // a transient failure (offline, 5xx) is retried when the connection returns or after a pause
    const tryHistory = (): Promise<void> => loadEras().then((e) => {
      this.historyAvailable = e.years.length > 0 && e.polities.length > 0;
      this.historyFrom = e.years[0] ?? null;
      this.renderDock();
      if (!this.historyAvailable && v2Failed('eras.json').length) {
        const again = () => { window.removeEventListener('online', again); window.clearTimeout(t); void tryHistory(); };
        const t = window.setTimeout(again, 20000);
        window.addEventListener('online', again);
      }
    }).catch(() => { this.historyAvailable = false; });
    const eras = this.map.idle().then(tryHistory);
    // wow files are optional: their buttons appear once each file is known to exist
    this.tour.ensure().then(() => this.renderWowButtons()).catch(() => {});
    this.facts.ensure().then(() => this.renderWowButtons()).catch(() => {});
    const mon = this.map.idle().then(() => this.monsoon.ensure()).then(() => { this.renderDock(); if (this.menuKind === 'lens') this.renderMenu(); }).catch(() => {});
    this.dockReady = Promise.all([eras, mon]).then(() => {});
    this.sound.render();
    this.setupA11y();
    // Back / Forward re-open what was open (pushState entries are added by syncURL)
    this.back = new Back({
      sync: () => this.syncURL(true),
      closeOver: () => { $('#popup').hidden = true; $('#share-pop').hidden = true; this.closeMenu(); this.slip.hide(); this.closeSearch(); closeSend(); },
      apply: (p) => { void this.applyNav(p); },
    });
    // menus and small cards count as open too: whoever opens them, Back closes them first
    const over = new MutationObserver(() => { if (this.overOpen() !== this.wasOver) { this.wasOver = !this.wasOver; this.syncURL(this.wasOver); } }); // opening is written at once: a quick Back must find it; closing waits, for what the menu opened
    for (const id of ['#popup', '#share-pop', '#menu', '#slip', '#search-results']) over.observe($(id), { attributes: true, attributeFilter: ['hidden'] });
    over.observe($('#app'), { childList: true });
    over.observe(document.body, { childList: true }); // (the Send card)
    installWayHome(this);
    // the boot (main.ts applies the deep link) never adds history entries; after it, opened things do
    this.map.idle().then(() => {
      this.noPushUntil = performance.now() + 1500;
      // (what a hand opens in that time is its own, and Back closes it)
      const boot = this.noPushUntil, own = () => { if (this.noPushUntil === boot) this.noPushUntil = 0; };
      for (const t of ['pointerdown', 'keydown', 'input'] as const) window.addEventListener(t, own, { capture: true, once: true });
      this.bootExtras();
      const whenShown = () => { if (document.getElementById('loading')) window.setTimeout(whenShown, 250); else window.setTimeout(() => this.checkDeepLink(), 400); };
      whenShown();
    });
  }

  // ------------------------------------------------------------------ accessibility
  private statusEl: HTMLElement | null = null;
  private announceTimer = 0;

  private setupA11y() {
    // one polite status region for lens / year / month / city changes
    const st = document.createElement('div');
    st.id = 'a11y-status';
    st.className = 'ux-sr';
    st.setAttribute('role', 'status');
    st.setAttribute('aria-live', 'polite');
    st.setAttribute('aria-atomic', 'true');
    $('#app').appendChild(st);
    this.statusEl = st;
    const toast = $('#toast');
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.setAttribute('aria-atomic', 'true');
    const p = $('#panel');
    p.setAttribute('aria-label', 'Details');
    p.tabIndex = -1;
    activateOnEnter($('#panel-body'));
    activateOnEnter($('#popup'));
  }

  /** say something to screen-reader users (politely; quick successions only announce the last) */
  announce(msg: string) {
    if (!this.statusEl || this.automated || this.onboarding?.active || this.tour?.active) return;
    window.clearTimeout(this.announceTimer);
    this.announceTimer = window.setTimeout(() => {
      const el = this.statusEl!;
      el.textContent = '';
      window.setTimeout(() => { el.textContent = msg; }, 60);
    }, 300);
  }

  /** music follows the mode: tour > History > exploration */
  syncSoundMode() {
    this.sound.setMode(this.tour?.active ? 'tour' : this.eras?.active ? 'history' : 'explore');
  }

  /** top-bar Tour + 🎲 buttons (only when tour.json / facts.json exist) */
  renderWowButtons() {
    const t = document.querySelector('[data-adv="__tour"]') as HTMLElement | null;
    if (t) t.hidden = !this.tour.available;
    const f = document.querySelector('[data-adv="__fact"]') as HTMLElement | null;
    if (f) f.hidden = !this.facts.available;
  }

  /** the returning visitor's "Today" card (#welcome) goes away: something else takes the screen */
  hideWelcome() {
    this.today?.hide(false);
  }

  closeCompare() { this.compare.close(); }

  // ------------------------------------------------------------------ deep links and history
  /** timestamp before which syncURL only replaces the current entry (boot, Back / Forward) */
  private noPushUntil = Infinity;
  private navToken = 0;

  private back!: Back;
  private wasOver = false;
  /** the search box's list goes (its words stay) */
  private closeSearch = () => { /* no search yet */ };
  private overOpen() { return ['#popup', '#share-pop', '#menu', '#slip', '#adv-menu', '#totals', '#search-results', '#send-card'].some((q) => { const e = document.querySelector(q) as HTMLElement | null; return !!e && !e.hidden; }); }

  /** what is open now, as Back sees it: History, the rains or a coloured view count once, whatever year or view */
  private openNow(p: URLSearchParams): string[] {
    const out = NAV_KEYS.filter((k) => k !== 'era' && p.get(k)).map((k) => (k === 'explorer' ? k : `${k}=${p.get(k)}`));
    if (p.get('lens') || p.get('era')) out.push('look');
    if (this.overOpen()) out.push('over');
    return out;
  }

  /** a shared link that names something that does not exist says so (instead of a silent plain map) */
  private checkDeepLink() {
    const p = params;
    const q = (v: string) => (v.length > 40 ? v.slice(0, 38) + '…' : v);
    const bad: string[] = [];
    const city = p.get('city');
    if (city != null && !this.findCity(city)) bad.push(`there is no city called “${q(city)}” on the map`);
    const place = p.get('place');
    if (place != null && !parseTown(this, place)) bad.push('there is no such place on the map');
    const lens = p.get('lens');
    if (lens != null && !['history', 'eras', MONSOON_LENS_KEY].includes(lens) && !this.d.lenses.some((l) => l.key === lens)) bad.push(`there is no way to see the land called “${q(lens)}”`);
    const era = p.get('era');
    if (era != null && !(era.trim() && Number.isFinite(Number(era)))) bad.push(`“${q(era)}” is not a year`);
    const adv = p.get('advisor');
    if (adv != null && !(this.d.advisors.find((a) => a.key === adv) || this.d.advisors[+adv])) bad.push(`there is no advisor “${q(adv)}”`);
    const cmp = p.get('compare');
    if (cmp != null && (this.d.districts.n > 0 || !/(^|,)\s*(d|district):/i.test(cmp))) { const [a, b] = cmp.split(','); if (!this.compare.parse(a) || !this.compare.parse(b)) bad.push(`“${q(cmp)}” does not name two places to compare`); }
    const panel = p.get('panel');
    if (panel != null && !['wonders', 'cities', 'help', 'council'].includes(panel)) bad.push(`there is no “${q(panel)}” panel`);
    const di = p.get('district');
    if (di != null && this.d.districts.n > 0 && !this.compare.parse('d:' + di)) bad.push(`there is no district “${q(di)}”`);
    const hx = p.get('hex');
    if (hx != null && this.d.indexById(hx) < 0) bad.push(`there is no piece of land called “${q(hx)}”`);
    if (!bad.length) return;
    const msg = `This link could not be opened in full: ${bad.join('; ')}.`;
    this.toast(msg[0].toUpperCase() + msg.slice(1), 6500);
  }

  /** panels a link can name that main.ts does not open (district, hex, realm, council) */
  private bootExtras() {
    const p = params;
    if (this.panel || p.has('sent') || !['district', 'hex', 'polity', 'place'].some((k) => p.has(k)) && p.get('panel') !== 'council') return;
    // district names arrive after the first map (data.ts loads them late)
    const all = (this.d as unknown as { ensureAll?: () => Promise<unknown> }).ensureAll;
    if (p.has('district') && !this.d.districts.n && all) { void all.call(this.d).then(() => { if (!this.panel) void this.openPanelFrom(p); }); return; }
    void this.openPanelFrom(p);
  }

  /** open the side panel a URL names (or close it); nothing happens when it is already open */
  private openPanelFrom(p: URLSearchParams): Promise<unknown> | void {
    const city = p.get('city');
    if (city) { const c = this.findCity(city); if (c) { if (this.panel === 'city' && this.panelKey === c.id) return; return this.openCity(c.id); } }
    const town = parseTown(this, p.get('place'));
    if (town) { if (this.panel === 'town' && this.panelKey === townKey(town.town!)) return; return this.openTown(town); }
    const adv = p.get('advisor');
    if (adv) { const a = this.d.advisors.find((x) => x.key === adv) || this.d.advisors[+adv]; if (a) { if (this.panel === 'advisor' && this.panelKey === a.key) return; return this.openAdvisor(a.key); } }
    const ex = p.get('explorer');
    if (ex) { const [x, y] = ex.split(','); if (this.panel === 'explorer' && `${this.explorer.x},${this.explorer.y}` === ex) return; return this.openExplorer(x, y); }
    const pn = p.get('panel');
    if (pn === 'wonders') return this.panel === 'wonders' ? undefined : this.openWonders();
    if (pn === 'cities') return this.panel === 'cities' ? undefined : this.openCities();
    if (pn === 'council') return this.panel === 'council' ? undefined : this.openCouncil();
    const di = p.get('district');
    if (di) { const s = this.compare.parse('d:' + di); if (s && s.kind === 'district') { if (this.panel === 'district' && this.panelKey === s.di) return; state.highlightDistrict = s.di; this.pinnedDistrict = s.di; this.map.invalidate(); return this.openDistrict(s.di); } }
    const hx = p.get('hex');
    if (hx) { const i = this.d.indexById(hx); if (i >= 0) { if (this.panel === 'hex' && this.panelKey === i) return; return this.openHex(i); } }
    const pol = p.get('polity');
    if (pol && /^\d+$/.test(pol)) { if (this.panel === 'polity' && String(this.panelKey).split('@')[0] === pol) return; return this.eras.openPolityByRef(pol); }
    if (this.panel) return this.closePanels();
  }

  /** Back / Forward: re-apply the state an entry's URL describes (the deep-link logic, without adding entries) */
  private async applyNav(p: URLSearchParams) {
    // the intro owns the screen and writes no entries: Back during it is the browser's own
    if (this.onboarding.active) return;
    const token = ++this.navToken;
    this.noPushUntil = Infinity;
    try {
      if (this.tour.active) await this.tour.stop();
      $('#popup').hidden = true; $('#share-pop').hidden = true; this.closeMenu(); this.slip.hide();
      const wv = p.get('worldview') || 'defacto';
      if (wv !== state.worldview && this.d.wvCountry[wv]) this.setWorldview(wv);
      const lens = p.get('lens'), era = p.get('era');
      const y = era ? Number(era) : NaN;
      if (lens === 'history' || Number.isFinite(y)) {
        if (Number.isFinite(y)) await this.eras.setYear(y); else if (!this.eras.active) await this.setLens('history');
      } else if (lens === MONSOON_LENS_KEY) {
        const m = Number(p.get('month'));
        const mode = p.get('onset') === '1' ? 'onset' : 'rain';
        if (!this.monsoon.active) await this.monsoon.enter(m >= 1 && m <= 12 ? m : null, mode);
        else if (m >= 1 && m <= 12 && m !== this.monsoon.month) { this.monsoon.stop(); this.monsoon.setMonth(m); }
      } else if ((lens || null) !== this.selectedLens) await this.setLens(lens);
      if (token !== this.navToken) return;
      const cmp = p.get('compare');
      if (cmp) {
        const [a, b] = cmp.split(',');
        const A = this.compare.parse(a), B = this.compare.parse(b);
        const cur = this.compare.a && this.compare.b ? `${this.compare.key(this.compare.a)},${this.compare.key(this.compare.b)}` : '';
        if (A && B && (!this.compare.isOpen || cur !== `${this.compare.key(A)},${this.compare.key(B)}`)) void this.compare.open(A, B);
      } else if (this.compare.isOpen || this.compare.picking) this.compare.close();
      const pd = p.get('pedia');
      if (pd) { if (!this.pedia.isOpen || this.pedia.param !== pd) await this.pedia.open(pd); } else if (this.pedia.isOpen) this.pedia.close();
      if (token !== this.navToken) return;
      await this.openPanelFrom(p);
      if (p.has('been')) this.been.open(); else this.been.close();
      const v = (p.get('view') || '').split(',').map(Number);
      if (v.length === 3 && v.every(Number.isFinite)) void this.map.flyTo(v[0], v[1], v[2], 450);
    } catch (e) {
      console.warn('[history]', e);
    } finally {
      if (token === this.navToken) { this.syncURL(true); this.noPushUntil = performance.now() + 600; }
    }
  }

  /** automation (window.civ) took over: no first-visit cards over captured frames */
  automated = false;
  /** the phone's bottom sheet */
  sheet!: Sheet;
  /** a place the visitor named is brought in like an arrival (ui/homecoming.ts) */
  homecoming!: Homecoming;
  /** the visitor's own map: the places they have marked (ui/been.ts) */
  been!: Been;
  markAutomated() {
    if (this.automated) return;
    this.automated = true;
    this.homecoming.stop();
    this.today.hide(false);
    this.facts.hide(false);
    this.onboarding.finish(false);
    this.sound.suppress();
  }

  /** null until eras.json has been checked */
  historyAvailable: boolean | null = null;
  /** first year in eras.json (null until it is loaded) */
  historyFrom: number | null = null;
  /** "from 2200 BCE to today" (derived from eras.json, so the copy cannot drift from the data) */
  get historySpan(): string {
    return this.historyFrom != null ? `from ${fmtYear(this.historyFrom, { era: true })} to today` : 'through the ages';
  }

  // ------------------------------------------------------------------ wiring
  private wire() {
    const m = this.map;
    m.onTouchMap = () => { $('#popup').hidden = true; $('#tooltip').hidden = true; };
    m.answersLand = () => this.slip.answers || !!this.compare.picking || this.been.on || !!this.spotAsk;
    m.onHover = (i, ev) => { if (this.been.on) { state.hover = -1; return; } this.tooltip(i, ev); };
    m.onHoverCity = (c, ev) => this.cityTooltip(c, ev);
    m.onClickHex = (i) => { if (this.compare.onMapHex(i) || this.placeName(i) || this.been.tap()) return; if (this.slip.answers) this.slip.hex(i); else this.openHex(i); };
    m.onClickCity = (c) => { if (this.compare.onMapCity(c)) return; if (this.been.on) { if (!this.placeName(this.d.pick(c.x, c.y))) this.been.tap(); return; } if (this.slip.answers && this.panel !== 'city') { this.slip.city(c.id); return; } this.askSpot(null); void this.spotlightCity(c); this.openCity(c.id); };
    m.onClickWonder = (w) => this.showWonder(w);
    m.onClickFeature = (k, idx) => { const it = this.d.features[k]?.items[idx]; if (it) this.popupAt(featurePopup(this.d, k, idx), it.x, it.y); };
    m.onView = () => {
      this.scheduleViewSync();
      // the hover tooltip belongs to a point on the map: hide it when the camera moves under the cursor
      // (it returns on the next pointer move)
      if (!$('#tooltip').hidden && performance.now() - this.lastPointer > 120) { $('#tooltip').hidden = true; if (state.hover >= 0) { state.hover = -1; m.invalidate(); } }
    };
    window.addEventListener('pointermove', () => { this.lastPointer = performance.now(); }, { passive: true });
    // menus and the share card close when the map (or anything outside them) is pressed
    window.addEventListener('pointerdown', (e) => {
      const t = e.target as HTMLElement;
      if (!$('#share-pop').hidden && !t.closest('#share-pop, [data-adv="__share"]')) $('#share-pop').hidden = true;
      if (this.menuKind && !t.closest('#menu, #btn-lens, #btn-layers, #worldview-badge')) this.closeMenu();
    }, true);
    bus.on('frame', () => { this.drawMinimapAndScale(); this.placePopup(); });
    $('#panel-close').onclick = () => this.closePanels();
    const body = $('#panel-body');
    body.addEventListener('click', (e) => this.onRefClick(e));
    body.addEventListener('mouseover', (e) => {
      const el = (e.target as HTMLElement).closest('[data-hl-district],[data-go^="district:"]') as HTMLElement | null;
      const v = el ? +(el.dataset.hlDistrict ?? el.dataset.go!.split(':')[1]) : this.pinnedDistrict;
      if (this.panel !== 'explorer' && v !== state.highlightDistrict && (el || state.highlightDistrict >= 0) && this.panel !== 'district') { state.highlightDistrict = v; this.map.invalidate(); }
    });
    // leaving the panel straight onto the map must not leave a hover-highlighted district behind
    body.addEventListener('mouseleave', () => {
      if (this.panel !== 'explorer' && this.panel !== 'district' && state.highlightDistrict !== this.pinnedDistrict) { state.highlightDistrict = this.pinnedDistrict; this.map.invalidate(); }
    });
    $('#popup').addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-close]')) { $('#popup').hidden = true; return; }
      this.onRefClick(e);
    });
    $('#popup').setAttribute('role', 'dialog');
    $('#popup').setAttribute('aria-label', 'Details');
    $('#btn-lens').onclick = () => this.toggleMenu('lens');
    $('#btn-layers').onclick = () => this.toggleMenu('layers');
    $('#btn-yields').onclick = () => this.setYields(!state.showYields);
    $('#zoom-in').onclick = () => this.map.flyTo(this.map.cam.x, this.map.cam.y, this.map.cam.s * 1.8, 350);
    $('#zoom-out').onclick = () => this.map.flyTo(this.map.cam.x, this.map.cam.y, this.map.cam.s / 1.8, 350);
    $('#zoom-home').onclick = () => this.home();
    $('#worldview-badge').onclick = () => this.toggleMenu('layers');
    ($('#worldview-badge') as HTMLElement).style.cursor = 'pointer';
    this.buildSearch();
    window.addEventListener('keydown', (e) => this.key(e));
  }

  private onRefClick(e: Event) {
    const t = e.target as HTMLElement;
    const tab = t.closest('[data-tab]') as HTMLElement | null;
    if (tab) { this.openHelp(tab.dataset.tab); return; }
    if (t.closest('[data-send]') && this.spot) { void send(this, this.spot, openingOf(this, this.spot, this.spotGround)); return; }
    if (t.closest('[data-been]') && this.spot) { this.been.toggleOnPage(this.spot); return; }
    if (t.closest('[data-been-map]')) { this.been.open(); return; }
    if (t.closest('[data-roll]') && this.spot) { this.rollBack(this.spot); return; }
    if (t.closest('[data-beside]') && this.spot?.city && this.sentCity) { void this.compare.open({ kind: 'city', c: this.sentCity }, { kind: 'city', c: this.spot.city }); return; }
    const cmp = t.closest('[data-compare]') as HTMLElement | null;
    if (cmp) { const s = this.compare.parse(cmp.dataset.compare!.replace(/^district:/, 'd:')); if (s) this.compare.startPick(s); return; }
    const all = t.closest('[data-gp-all]') as HTMLElement | null;
    if (all) {
      const sec = all.closest('.sec');
      const open = all.getAttribute('aria-expanded') !== 'true';
      for (const r of sec ? $$('.gp-extra', sec) : []) r.hidden = !open;
      all.setAttribute('aria-expanded', String(open));
      all.textContent = open ? 'Show fewer' : `Show all ${sec ? $$('.ditem', sec).length : ''} great people`;
      if (open) (sec?.querySelector('.gp-extra .gp-name') as HTMLElement | null)?.focus({ preventScroll: true });
      return;
    }
    const el = t.closest('[data-go]') as HTMLElement | null;
    if (!el) return;
    if (t.closest('a[href]') && !t.closest('a.cite')) return;
    e.preventDefault();
    const s = el.dataset.go!;
    const k = s.indexOf(':');
    this.go({ type: s.slice(0, k), id: s.slice(k + 1) }, true);
  }

  /** Navigate to a reference (city/district/hex/wonder/source). */
  go(ref: Ref | null | undefined, fromUser = false) {
    if (!ref) return;
    this.homecoming.stop();
    const id = ref.id;
    switch (ref.type) {
      case 'city': { const c = this.findCity(id); if (c) { if (this.panel !== 'advisor') { void this.spotlightCity(c); this.openCity(c.id); } else this.focusCity(c, undefined, undefined, true); } break; }
      case 'district': this.flyToDistrict(+id); break;
      case 'hex': { const i = typeof id === 'number' ? id : this.d.indexById(String(id)); if (i >= 0) { void this.map.frame({ point: [this.d.x[i], this.d.y[i]] }, { panel: true, maxZoom: Math.max(this.map.cam.s, 3) }); state.selectedHex = i; this.map.invalidate(); if (this.panel !== 'advisor') this.openHex(i); } break; }
      case 'wonder': { const w = this.d.wonders.find((x) => String(x.id) === String(id)); if (w) this.showWonder(w); break; }
      case 'source': this.openHelp('sources', String(id)); break;
      case 'advisor': this.openAdvisor(String(id)); break;
      case 'council': this.openCouncil(); break;
      default: goV2(this, ref, fromUser);
    }
  }

  /** a city by id, name, old / alternate name (Bombay, Gurgaon…), and — with `prefix` (default) — the
   *  start of a name of 3+ letters. URL parameters such as ?compare= pass prefix = false. */
  findCity(q: string | number, prefix = true): City | undefined {
    if (typeof q === 'number' || /^\d+$/.test(String(q).trim())) { const c = this.d.cityById.get(+q); if (c) return c; }
    const s = String(q).trim().toLowerCase();
    if (!s) return undefined;
    const exact = this.d.cities.find((c) => c.name.toLowerCase() === s);
    if (exact) return exact;
    const n = normName(s);
    const al = this.cityAliases().get(n);
    if (al) return al.c;
    return prefix && n.length >= 3 ? this.d.cities.find((c) => normName(c.name).startsWith(n)) : undefined;
  }

  private aliasIndex: Map<string, { c: City; alias: string }> | null = null;
  /** normalised name -> city, for every city name, old / colonial name and merged town */
  cityAliases(): Map<string, { c: City; alias: string }> {
    if (this.aliasIndex) return this.aliasIndex;
    const d = this.d, m = new Map<string, { c: City; alias: string }>();
    const named = (t: string) => d.cities.find((x) => normName(x.name) === normName(t));
    for (const c of d.cities) { const k = normName(c.name); if (k && !m.has(k)) m.set(k, { c, alias: c.name }); }
    for (const [a, t] of Object.entries(CITY_ALIASES)) { const c = named(t); const k = normName(a); if (c && k && !m.has(k)) m.set(k, { c, alias: a }); }
    for (const c of d.cities) {
      for (const n of [...(Array.isArray(c.includes) ? c.includes as string[] : []), ...(Array.isArray(c.alt_names) ? c.alt_names as string[] : [])]) {
        const k = normName(String(n || ''));
        if (k && !m.has(k)) m.set(k, { c, alias: String(n) });
      }
    }
    return (this.aliasIndex = m);
  }

  /** cities for a typed name, best first: names and aliases by prefix / word, then near misses (typos) */
  cityMatches(q0: string): { c: City; label: string; sub: string; score: number }[] {
    const q = normName(q0);
    if (!q) return [];
    const d = this.d;
    const best = new Map<number, { c: City; label: string; sub: string; score: number }>();
    const put = (c: City, label: string, sub: string, score: number) => { const o = best.get(c.id); if (!o || o.score < score) best.set(c.id, { c, label, sub, score }); };
    for (const [k, { c, alias }] of this.cityAliases()) {
      const own = k === normName(c.name);
      const p = k === q ? 4 : k.startsWith(q) ? 3 : k.includes(' ' + q) ? 2 : k.includes(q) && q.length >= 3 ? 1 : 0;
      if (p) put(c, c.name, own ? whereCity(d, c) : `“${alias}” · ${whereCity(d, c)}`, p * 100 + (own ? 1 : 0) + c.size / 100);
    }
    if (!best.size && q.length >= 4) {
      const max = q.length <= 6 ? 1 : 2;
      for (const [k, { c }] of this.cityAliases()) {
        const dd = nearMiss(q, k, max);
        if (dd <= max) put(c, c.name, `Did you mean ${c.name}? · ${whereCity(d, c)}`, 50 - dd * 10 + c.size / 100);
      }
    }
    return [...best.values()].sort((a, b) => b.score - a.score);
  }

  /** world-x offset that centres a target in the part of the map the side panel leaves visible
   *  (UI navigation only: the automation API keeps exact centring for the trailer) */
  panelShift(s: number, willOpen = false): number {
    if (this.map.W < 820 || (!willOpen && $('#panel').hidden)) return 0;
    const w = $('#panel').hidden ? 430 : $('#panel').getBoundingClientRect().width + 10;
    return (w / 2) / s;
  }

  /** fly so the city's whole territory fills the space the page about to open leaves free */
  spotlightCity(c: City, ms = 900) {
    return this.map.frame({ city: c.id }, { panel: true, ms });
  }

  focusCity(c: City, s?: number, ms?: number, besidePanel = false) {
    const z = s ?? Math.max(this.map.cam.s, 2.6);
    if (besidePanel) return this.map.frame({ point: [c.x, c.y] }, { panel: true, maxZoom: z, ms });
    return this.map.flyTo(c.x, c.y - 4, z, ms);
  }

  /** district highlighted because the user navigated to it (hover highlights fall back to it) */
  private pinnedDistrict = -1;

  flyToDistrict(di: number, ms?: number) {
    const hs = this.d.districtHexes.get(di);
    state.highlightDistrict = di;
    this.pinnedDistrict = di;
    this.map.invalidate();
    if (this.panel !== 'explorer' && this.panel !== 'advisor') this.openDistrict(di);
    if (!hs || !hs.length) return Promise.resolve();
    return this.map.frame({ district: di }, { panel: true, ms });
  }

  /** fly to a state / province (admin1 name) or a disputed area (meta.disputes index) and outline it */
  flyToArea(kind: string, id: string | number) {
    const d = this.d;
    const hs: number[] = [];
    if (kind === 'dispute') { for (let i = 0; i < d.n; i++) if (d.dispute[i] === +id) hs.push(i); }
    else {
      const ds = new Set<number>();
      const [name, cc] = String(id).split('|');
      for (let k = 0; k < d.districts.n; k++) if (String(d.districtValue('admin1', k)) === name && (!cc || String(d.districtValue('country', k)) === cc)) ds.add(k);
      for (let i = 0; i < d.n; i++) if (ds.has(d.district[i])) hs.push(i);
    }
    if (!hs.length) return Promise.resolve();
    state.highlightHexes = hs;
    this.map.invalidate();
    return this.map.frame({ hexes: hs }, { maxZoom: 4 });
  }

  /** bbox of in-scope land (x0,x1,y0,y1) */
  scopeBox(excludeMDV = false): [number, number, number, number] {
    const d = this.d;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < d.n; i++) if (d.scope[i] && !d.water[i] && !(excludeMDV && d.countryOf(i) === 'MDV')) { x0 = Math.min(x0, d.x[i]); x1 = Math.max(x1, d.x[i]); y0 = Math.min(y0, d.y[i]); y1 = Math.max(y1, d.y[i]); }
    return Number.isFinite(x0) ? [x0, x1, y0, y1] : [this.d.meta.bounds.minx, this.d.meta.bounds.maxx, this.d.meta.bounds.miny, this.d.meta.bounds.maxy];
  }

  /** px at the bottom of the map hidden by the History / Monsoon bar (and the dock under it), 0 without a bar */
  private barInset(): number {
    const b = document.body.classList;
    if (!b.contains('era-on') && !b.contains('monsoon-on')) return 0;
    // the lens area holds the bar (and the dock under it); hidden (a phone's open panel): nothing to clear
    const bar = document.querySelector('#era-bar, #monsoon-bar') as HTMLElement | null;
    const r = bar && bar.getClientRects().length ? bar.getBoundingClientRect() : null;
    // not drawn (an intro film hides the controls with visibility: hidden): the map keeps its usual frame
    if (!r || !r.height || getComputedStyle(bar!).visibility === 'hidden') return 0;
    const top = r.top;
    const mr = this.map.canvas.getBoundingClientRect();
    return Math.max(0, Math.round(mr.bottom - top));
  }

  /** the overview: mainland + Sri Lanka (the Maldives stay reachable by panning), framed in the part of the map
   *  the top bar, search and the bottom controls leave free; with the History or Monsoon bar open, above it */
  homeView(): { x: number; y: number; s: number } {
    const W = this.map.W, H = this.map.H;
    const narrow = W < 820;
    const topPad = narrow ? 118 : 70;
    // phones: the note on disputed borders and the map credit stand above the bottom buttons
    let botPad = narrow ? (H > 500 ? 138 : 70) : 64;
    // the bar's top edge plus a little air; never squeeze the map below 45 % of the screen height
    const bar = this.barInset();
    if (bar) botPad = Math.max(botPad, Math.min(bar + 10, H * 0.55 - topPad));
    let left = narrow ? 8 : 40, right = left;
    // the Explorer covers half a wide window: the land stands in the other half
    if (this.panel === 'explorer' && W > 1000) right = document.getElementById('panel')!.offsetWidth + 24;
    // a low window: beside the key, not under it
    if (H <= 560 && W >= 560) {
      const r = document.querySelector<HTMLElement>('#bottom-left > .legend:not(.compact):not([hidden])')?.getBoundingClientRect();
      if (r?.width && r.right < W * 0.5) left = Math.max(left, r.right + 8);
    }
    return this.landIn(left, topPad, W - right, H - (this.panel === 'explorer' && W > 1000 ? 168 : botPad));
  }

  /** the camera that puts all seven countries, the southernmost atoll included, into a part of the map (CSS px) */
  landIn(l: number, t: number, r: number, b: number): { x: number; y: number; s: number } {
    const [x0, x1, y0, y1] = this.scopeBox();
    const s = Math.max(0.02, Math.min((r - l) / (x1 - x0 + 20), (b - t) / (y1 - y0 + 20)));
    return { x: (x0 + x1) / 2 - ((l + r) / 2 - this.map.W / 2) / s, y: (y0 + y1) / 2 + ((t + b) / 2 - this.map.H / 2) / s, s };
  }

  /** the camera is (about) at the overview */
  atHome(): boolean {
    const v = this.homeView(), c = this.map.cam;
    return Math.abs(c.s / v.s - 1) < 0.04 && Math.hypot(c.x - v.x, c.y - v.y) * c.s < 24;
  }

  home(ms?: number) {
    const v = this.homeView();
    return this.map.flyTo(v.x, v.y, v.s, ms ?? 700);
  }

  // ------------------------------------------------------------------ panels
  /** the control focused when the side panel opened (focus returns there when it closes) */
  private panelOpener: HTMLElement | null = null;
  /** what a panel that opens after a flight goes back to */
  private nextOpener: HTMLElement | null = null;
  /** a search pick asked for the next panel to take focus (until this time) */
  private focusPanelUntil = 0;

  async showPanel(kind: PanelKind, key: string | number | null, html: string, wide = false) {
    const p = $('#panel');
    const was = !p.hidden;
    const ae = document.activeElement as HTMLElement | null;
    // keyboard and screen-reader users land in what they opened: on a fresh open, when focus was inside the
    // panel (a link in it replaced the content) or after a search pick; never during the intro or tour,
    // and never on a refresh (the History year changing under an open realm card)
    const takeFocus = !this.onboarding.active && !this.tour.active && !this.automated
      && (!was || (!!ae && p.contains(ae) && ae !== p) || performance.now() < this.focusPanelUntil);
    this.focusPanelUntil = 0;
    if (!was && ae && ae !== document.body && !p.contains(ae)) this.panelOpener = ae;
    else if (!was && this.nextOpener) this.panelOpener = this.nextOpener;
    this.nextOpener = null;
    this.been.close();
    this.hideWelcome(); // the returning-visitor card never sits on top of what the visitor opened
    this.panel = kind; this.panelKey = key;
    this.slip.hide(); // the page takes over from its short answer
    this.sheet.opened();
    p.classList.toggle('wide', wide);
    const body = $('#panel-body');
    body.innerHTML = html;
    body.scrollTop = 0;
    keyboardReachable(body);
    const h = (body.querySelector('h2, h1') || body.querySelector('h3')) as HTMLElement | null;
    const what = PANEL_NAMES[kind || ''] || 'Details';
    const title = h?.textContent?.replace(/\s+/g, ' ').trim();
    p.setAttribute('aria-label', title && title !== what ? `${title} — ${what}` : what);
    if (h) h.tabIndex = -1;
    for (const b of $$('.adv-btn')) b.classList.toggle('active', ((kind === 'advisor' || kind === 'council') && b.dataset.adv === '__council') || (kind === 'explorer' && b.dataset.adv === '__explorer') || (kind === 'wonders' && b.dataset.adv === '__wonders') || (kind === 'help' && b.dataset.adv === '__help'));
    document.body.classList.add('panel-open');
    document.body.classList.toggle('panel-wide', wide);
    this.syncURL();
    if (!was) {
      if (kind !== 'city') this.sound.play('open');
      p.hidden = false;
      // a display:none scroller ignores scrollTop: reset once it is shown, or the panel opens where the last one was left
      body.scrollTop = 0;
      if (takeFocus) (h || $('#panel-close')).focus({ preventScroll: true });
      await tween(160, () => {}); // look.css moves it in
      p.style.transform = '';
    } else if (takeFocus) (h || $('#panel-close')).focus({ preventScroll: true });
  }

  closePanels() {
    this.homecoming.stop();
    const p = $('#panel'), backHome = this.panel === 'explorer' && !this.automated && this.atHome();
    if (this.panel === 'explorer') { this.setExplorerLens(null, false); state.highlightHexes = null; }
    const ae = document.activeElement as HTMLElement | null;
    const hadFocus = !p.hidden && (!ae || ae === document.body || p.contains(ae));
    const opener = this.panelOpener;
    this.panelOpener = null;
    this.panel = null; this.panelKey = null;
    p.hidden = true;
    // focus goes back to whatever opened the panel (a top-bar button, the search box, the Cities chip…)
    // (but never into the search box on a phone: its keyboard would come up over the map)
    if (hadFocus && opener && !(coarsePointer() && opener.id === 'search-input') && opener.isConnected && opener.getClientRects().length) { try { opener.focus({ preventScroll: true }); } catch { /* gone */ } }
    document.body.classList.remove('panel-open', 'panel-wide');
    $('#share-pop').hidden = true;
    this.syncURL();
    $('#popup').hidden = true;
    state.selectedCity = -1; state.selectedHex = -1; state.highlightDistrict = -1; state.highlightHexes = null;
    state.spotlight = 0;
    this.pinnedDistrict = -1;
    for (const b of $$('.adv-btn')) b.classList.remove('active');
    this.closeMenu();
    this.map.clearSprites();
    if (backHome) void this.home(600);
    return Promise.resolve();
  }

  /** close everything the visitor opened: side panel, Civilopedia, Compare (card or pick), menus and popups
   *  (automation, and before an intro replays) */
  closeAll() {
    this.been.close();
    this.compare.close();
    this.compare.cancelPick();
    this.pedia.close();
    this.closeMenu();
    $('#share-pop').hidden = true;
    $('#popup').hidden = true;
    return this.closePanels();
  }

  private leaveExplorer() {
    if (this.panel === 'explorer') { this.setExplorerLens(null, false); state.highlightHexes = null; }
  }

  /** the place whose page is open, and its past (a town's is read when it opens) */
  spot: Spot | null = null;
  private spotGround: Awaited<ReturnType<typeof hexGround>> = null;
  /** the city a friend's link brought the visitor to: the next one they open can be set beside it */
  sentCity: City | null = null;
  /** the spelling a place was searched by, for its page */
  private typed: string | undefined;

  openCity(id: number | string) {
    const c = this.findCity(id);
    if (!c) return Promise.resolve();
    this.leaveExplorer();
    this.lightUp(c);
    if ((this.panel !== 'city' || this.panelKey !== c.id) && !this.homecoming.active) this.sound.play('arrive');
    if (this.panel !== 'city' || this.panelKey !== c.id) this.announce(`${c.name}, City View`);
    const s = citySpot(this.d, c, this.typed);
    this.spot = s; this.spotGround = null;
    const info = cityInfoFor(c);
    const here = () => this.panel === 'city' && this.panelKey === c.id;
    if (info === undefined) loadCityInfo().then(() => {
      const el = document.getElementById('city-chronicle');
      if (el && here()) { el.outerHTML = chronicleHTML(this.d, c, cityInfoFor(c)); keyboardReachable($('#panel-body')); }
    });
    const lines = openingOf(this, s);
    const known = info !== undefined && !!lines.past;
    this.fillOpening(s, Promise.all([cityGround(this.d, c), loadCityInfo().catch(() => null)]).then(([g]) => g), here, known);
    const beside = this.sentCity && this.sentCity.id !== c.id ? `<button type="button" class="beside-row" data-beside>See it beside ${esc(this.sentCity.name)} →</button>` : '';
    return this.showPanel('city', c.id, cityView(this.d, c, info, openingHTML(this, s, lines, known, beside)));
  }

  /** a town without a page of its own */
  openTown(s: Spot) {
    this.leaveExplorer();
    state.selectedCity = -1; state.selectedHex = s.hex; state.highlightDistrict = -1; this.pinnedDistrict = -1;
    this.map.invalidate();
    const key = townKey(s.town!);
    if (this.panel !== 'town' || this.panelKey !== key) this.announce(s.name);
    this.spot = s; this.spotGround = null;
    this.homecoming.keep(s);
    this.fillOpening(s, hexGround(this.d, s.hex, s), () => this.panel === 'town' && this.panelKey === key, false);
    return this.showPanel('town', key, townView(this, s, null, false));
  }

  /** the first lines of a page wait for the history file; then the picture to send is made while nobody waits */
  private fillOpening(s: Spot, ground: Promise<Awaited<ReturnType<typeof hexGround>>>, here: () => boolean, known: boolean) {
    void ground.catch(() => null).then((g) => {
      if (!here() || this.spot !== s) return;
      this.spotGround = g;
      const o = openingOf(this, s, g);
      const el = document.getElementById('opening-lines');
      if (el && !known) { el.innerHTML = linesHTML(o); el.classList.remove('waiting'); }
      if (this.automated) return;
      const make = () => { if (here() && this.spot === s && !this.homecoming.active) void prepare(this, s, o); };
      window.setTimeout(() => { if ('requestIdleCallback' in window) window.requestIdleCallback(make, { timeout: 4000 }); else make(); }, 1800);
    });
  }

  /** the city steps into a spotlight: the rest of the map dims over half a second */
  private lightUp(c: City) {
    const fresh = state.selectedCity !== c.id;
    state.selectedCity = c.id; state.selectedHex = -1; state.highlightDistrict = -1; this.pinnedDistrict = -1;
    this.map.clearSprites();
    // (an arrival draws its own light, and hands over when it ends)
    if (this.homecoming.active) { state.spotlight = 0; this.map.invalidate(); return; }
    if (!fresh && state.spotlight >= 1) return;
    if (reducedMotion()) { state.spotlight = 1; this.map.invalidate(); return; }
    const from = fresh ? 0 : state.spotlight;
    void tween(520, (t) => { if (state.selectedCity === c.id && !this.homecoming.active) { state.spotlight = from + (1 - from) * t; this.map.invalidate(); } });
  }

  /** bring the visitor to a place they named (search, or a link somebody sent them) */
  arrive(s: Spot): Promise<void> {
    this.typed = s.native;
    this.askSpot(null);
    return this.homecoming.start(s, () => { void (s.city ? this.openCity(s.city.id) : this.openTown(s)); this.typed = undefined; });
  }

  /** a friend sent them here: when their friend's city has had its moment, the search box asks for theirs */
  askYours(from: City | null) {
    this.sentCity = from;
    const box = $('#search'), inp = $('#search-input') as HTMLInputElement;
    inp.placeholder = 'Now find yours…';
    box.classList.add('ask-yours');
    window.setTimeout(() => box.classList.remove('ask-yours'), 1500);
    // the names are fetched now, so the first letters already find their town
    void loadNames(this.d).catch(() => null);
  }

  private rollBack(s: Spot) { this.homecoming.replay(s, () => { void (s.city ? this.openCity(s.city.id) : this.openTown(s)); }); }

  /** a name we do not have: the visitor shows us where it is, and the next tap opens that ground under it */
  private spotAsk: { name: string; el: HTMLElement } | null = null;
  private askSpot(name: string | null) {
    this.spotAsk?.el.remove();
    this.spotAsk = null;
    if (!name) return;
    void this.closePanels();
    const el = document.createElement('div');
    el.className = 'spot-ask card ui';
    el.setAttribute('role', 'status');
    el.innerHTML = `<span>${coarsePointer() ? 'Tap' : 'Click'} where <b>${esc(name)}</b> is.</span><button type="button" aria-label="Cancel">✕</button>`;
    ($('button', el) as HTMLElement).onclick = () => this.askSpot(null);
    $('#app').appendChild(el);
    this.spotAsk = { name, el };
  }

  private placeName(i: number): boolean {
    if (!this.spotAsk) return false;
    const s = spotAt(this, this.spotAsk.name, this.d.x[i], this.d.y[i]);
    this.askSpot(null);
    if (!s) return false;
    if (this.been.on) { this.been.mark(s, true); return true; }
    void this.arrive(s);
    return true;
  }

  openHex(i: number) {
    if (this.eras.openHex(i)) { this.leaveExplorer(); state.selectedHex = i; state.selectedCity = -1; this.map.invalidate(); return Promise.resolve(); }
    return this.openHexPage(i);
  }

  /** the page of a piece of land, whatever view is on */
  openHexPage(i: number) {
    this.leaveExplorer();
    state.selectedHex = i; state.selectedCity = -1; state.highlightDistrict = -1; this.pinnedDistrict = -1;
    this.map.invalidate();
    return this.showPanel('hex', i, landPage(this.d, i, state.worldview));
  }

  openDistrict(di: number) {
    this.leaveExplorer();
    state.highlightDistrict = di;
    return this.showPanel('district', di, districtView(this.d, di));
  }

  openAdvisor(key: string) {
    const a = this.d.advisors.find((x) => x.key === key) || this.d.advisors[+key];
    if (!a) return Promise.resolve();
    this.leaveExplorer();
    return this.showPanel('advisor', a.key, advisorView(this.d, a));
  }

  openWonders() { this.leaveExplorer(); return this.showPanel('wonders', null, wondersView(this.d)); }

  /** all cities (🏙️ counter): sortable, filterable, each row flies to its city */
  async openCities(sort: CitySort = 'pop') {
    this.leaveExplorer();
    const keep = this.panel === 'cities' ? (($('#city-filter') as HTMLInputElement | null)?.value || '') : '';
    await this.showPanel('cities', sort, citiesView(this.d, state.country, sort));
    const body = $('#panel-body');
    const input = $('#city-filter') as HTMLInputElement | null;
    if (!input) return;
    const filter = () => {
      const q = normName(input.value.trim());
      let k = 0;
      for (const li of $$('.city-row', body)) {
        const show = !q || (' ' + (li.dataset.name || '')).includes(' ' + q); // matches the start of any word
        li.hidden = !show;
        if (show) ($('.cr-rank', li) as HTMLElement).textContent = String(++k);
      }
    };
    input.value = keep;
    if (keep) filter();
    input.oninput = filter;
    for (const b of $$('[data-csort]', body)) b.onclick = () => { void this.openCities(b.dataset.csort as CitySort); };
  }

  openCouncil() { this.leaveExplorer(); return this.showPanel('council', null, councilView(this.d)); }

  private toggleShare(anchor: HTMLElement) {
    const el = $('#share-pop');
    if (!el.hidden) { el.hidden = true; return; }
    this.closeMenu();
    this.syncURL(true);
    el.innerHTML = `<h4>Share this view</h4><div class="small muted">The link reopens this exact view: the same place, the same colours, the same borders, the same open city.</div>
      <input class="filter" readonly aria-label="The link to this view" value="${esc(this.shareLink())}" />
      <div style="display:flex;gap:6px"><button class="ctl" data-act="copy">⧉ Copy link</button><button class="ctl" data-act="png">⬇ Download image</button></div>`;
    const r = anchor.getBoundingClientRect();
    el.style.top = r.bottom + 8 + 'px';
    el.style.right = Math.max(8, window.innerWidth - r.right) + 'px';
    el.hidden = false;
    el.onclick = async (e) => {
      const a = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      if (!a) return;
      if (a.dataset.act === 'copy') {
        try {
          if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
          await navigator.clipboard.writeText(this.shareLink());
          this.toast('Link copied');
        } catch { try { ($('input', el) as HTMLInputElement).select(); } catch { /* ignore */ } this.toast('Press Ctrl+C to copy'); }
      } else {
        // toBlob keeps the encode off the main thread where supported; a blob: URL avoids a multi-MB data URL
        const save = (href: string, revoke: boolean) => {
          const lnk = document.createElement('a');
          lnk.href = href; lnk.download = 'subcontinent-civ.png';
          document.body.appendChild(lnk); lnk.click(); lnk.parentNode?.removeChild(lnk);
          if (revoke) setTimeout(() => URL.revokeObjectURL(href), 4000);
          this.toast('Image saved');
        };
        try {
          const { viewPicture } = await import('./viewcard');
          (await viewPicture(this)).toBlob((b) => {
            if (b) save(URL.createObjectURL(b), true);
            else this.toast('Could not create the image');
          }, 'image/png');
        } catch { this.toast('Could not create the image'); }
      }
    };
  }

  toast(msg: string, ms = 1600) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    t.classList.toggle('long', msg.length > 60);
    window.clearTimeout((t as unknown as { _t: number })._t);
    (t as unknown as { _t: number })._t = window.setTimeout(() => { t.hidden = true; }, ms);
  }

  /** keep the address bar in sync with camera + lens + worldview + open panel */
  syncURL(now = false) {
    if (!now) { this.scheduleViewSync(); return; }
    // the intro drives the map like a visitor would: keep its scenes out of the address bar (and out of
    // history); the URL catches up once it has handed over
    if (this.onboarding?.active) { this.scheduleViewSync(); return; }
    const u = new URL(location.href);
    const c = this.map.cam;
    const set = (k: string, v: string | null) => { if (v) u.searchParams.set(k, v); else u.searchParams.delete(k); };
    set('lens', state.lens);
    set('worldview', state.worldview !== 'defacto' ? state.worldview : null);
    set('city', this.panel === 'city' && this.panelKey != null ? String(this.panelKey) : null);
    set('place', this.panel === 'town' && this.panelKey != null ? String(this.panelKey) : null);
    set('sent', null);
    set('been', this.been.on ? '1' : null);
    set('advisor', this.panel === 'advisor' && this.panelKey != null ? String(this.panelKey) : null);
    // panels opened from the URL must not stick in it after they are closed (a shared link would reopen them)
    set('explorer', this.panel === 'explorer' ? `${this.explorer.x},${this.explorer.y}` : null);
    set('panel', this.panel === 'wonders' || this.panel === 'cities' || this.panel === 'council' ? this.panel : null);
    set('district', this.panel === 'district' && typeof this.panelKey === 'number' ? this.compare.key({ kind: 'district', di: this.panelKey }).slice(2) : null);
    set('hex', this.panel === 'hex' && typeof this.panelKey === 'number' ? this.d.ids[this.panelKey] : null);
    const pk = this.panel === 'polity' && this.panelKey != null ? String(this.panelKey).split('@')[0] : '';
    set('polity', /^\d+$/.test(pk) ? pk : null);
    // History year and Civilopedia chapter (while their data loads, keep what the URL already says)
    set('era', this.eras.active ? (this.eras.year != null ? String(this.eras.year) : u.searchParams.get('era')) : null);
    set('pedia', this.pedia.isOpen ? (this.pedia.param ?? u.searchParams.get('pedia')) : null);
    set('ui', state.uiVisible ? null : '0');
    set('month', state.lens === MONSOON_LENS_KEY ? String(this.monsoon.month) : null);
    set('onset', state.lens === MONSOON_LENS_KEY && this.monsoon.mode === 'onset' ? '1' : null);
    set('compare', this.compare.a && this.compare.b ? `${this.compare.key(this.compare.a)},${this.compare.key(this.compare.b)}` : null);
    // ?tour= only starts the tour on load: a Share link taken later must open the shared view
    set('tour', null);
    // The camera is kept with the history entry (Back, a reload), and is in the address only when it says something:
    // a coloured view of some region. A place frames itself, and an address copied after just looking around stays
    // the plain address, so whoever gets it is greeted like any other visitor. The Share card adds the camera.
    const view = this.cameraParam();
    set('clue', this.today?.param ?? null);
    const names = NAV_KEYS.some((k) => k !== 'era' && u.searchParams.has(k));
    set('view', u.searchParams.has('lens') && !names && !this.atHome() ? view : null);
    // opening something adds a history entry and closing it steps back over it (ui/back.ts); camera moves, another
    // view or year, the tour and Back / Forward themselves only rewrite the current entry
    this.back.record(u.toString(), view, this.openNow(u.searchParams), performance.now() >= this.noPushUntil && !this.tour.active && !this.automated);
  }

  private cameraParam() { const c = this.map.cam; return `${c.x.toFixed(0)},${c.y.toFixed(0)},${c.s.toFixed(3)}`; }

  /** the address of exactly what is on screen, camera included (the Share card) */
  shareLink(): string {
    const u = new URL(location.href);
    u.searchParams.set('view', this.cameraParam());
    return u.toString();
  }

  openHelp(tab = this.helpTab, flashSource?: string) {
    // v2: help tabs live in the Civilopedia
    if (tab === 'sources' && flashSource) { return this.pedia.open('sources').then(() => this.pedia.show('sources', null, flashSource)); }
    return this.pedia.open(tab || 'about');
  }

  /** the old side-panel help (kept for reference / fallback) */
  openHelpPanel(tab = this.helpTab, flashSource?: string) {
    this.leaveExplorer();
    this.helpTab = tab;
    const r = this.showPanel('help', tab, helpView(this.d, tab));
    if (tab === 'sources') {
      const f = $('#src-filter') as HTMLInputElement;
      const filt = () => { const q = f.value.toLowerCase(); for (const tr of $$('#src-table tbody tr')) tr.hidden = !!q && !tr.dataset.text!.includes(q); };
      f.oninput = filt;
      if (flashSource) {
        const tr = document.querySelector(`#src-table tr[data-src="${CSS.escape(flashSource)}"]`) as HTMLElement | null;
        if (tr) { tr.classList.add('flash'); tr.scrollIntoView({ block: 'center' }); }
      }
    }
    return r;
  }

  openExplorer(x?: string | null, y?: string | null) {
    if (x || y) this.explorer.setCols(x, y);
    const wasHome = !this.automated && this.atHome();
    const p = this.showPanel('explorer', null, '', true);
    this.explorer.mount($('#panel-body'));
    if (wasHome) void this.home(600);
    return p;
  }

  showWonder(w: Wonder) {
    const s = Math.max(this.map.cam.s, 2.2);
    const p = this.map.frame({ point: [w.x, w.y] }, { maxZoom: s });
    this.popupAt(wonderPopup(this.d, w), w.x, w.y, 30, -100);
    return p;
  }

  private lastPointer = 0;
  /** popup anchored to a map point: it follows the camera and closes once the point leaves the screen */
  private popAnchor: { x: number; y: number; dx: number; dy: number } | null = null;

  popupAt(html: string, wx: number, wy: number, dx = 0, dy = 0) {
    this.popAnchor = { x: wx, y: wy, dx, dy };
    const [sx, sy] = this.map.toScreen(wx, wy);
    this.popup(html, sx + dx, sy + dy, true);
  }

  private placePopup() {
    const a = this.popAnchor;
    const el = $('#popup');
    if (!a || el.hidden) return;
    const [sx, sy] = this.map.toScreen(a.x, a.y);
    if (!this.map.anim && (sx < -60 || sy < -60 || sx > this.map.W + 60 || sy > this.map.H + 60)) { el.hidden = true; this.popAnchor = null; return; }
    this.setPopupPos(el, sx + a.dx, sy + a.dy);
  }

  private setPopupPos(el: HTMLElement, x: number, y: number) {
    if (!el.style.left) { el.style.left = '0px'; el.style.top = '0px'; }
    const w = el.offsetWidth || 270, h = el.offsetHeight || 150;
    el.style.left = clamp(x + 14, 8, window.innerWidth - w - 8) + 'px';
    el.style.top = clamp(y - 20, 60, window.innerHeight - h - 8) + 'px';
  }

  /** popup at a screen position (not anchored, unless called through popupAt) */
  popup(html: string, x: number, y: number, anchored = false) {
    if (!anchored) this.popAnchor = null;
    const el = $('#popup');
    el.innerHTML = html;
    el.hidden = false;
    this.setPopupPos(el, x, y);
  }

  // ------------------------------------------------------------------ lenses
  private get selectedLens() {
    return this.monsoon.active ? MONSOON_LENS_KEY : state.lens;
  }

  /** Apply a choice from the UI and track it once the requested lens is active. */
  async selectLens(key: string | null): Promise<void> {
    const previous = this.selectedLens;
    // at the overview, opening or closing the History / Monsoon bar re-frames it above the bar
    const wasHome = !this.onboarding.active && !this.tour.active && (this.atHome() || !!this.today?.leftAsFramed());
    const switching = this.setLens(key);
    const transition = this.lensTransition;
    if (wasHome) void Promise.resolve(switching).then(() => { if (transition === this.lensTransition && !this.onboarding.active && !this.tour.active && !this.atHome()) void this.home(600); });
    if (switching) await switching;
    if (!key || key === previous || transition !== this.lensTransition || state.lens !== key) return;
    trackLens(key);
    if (key === 'history') trackEvent('history_open');
  }

  setLens(key: string | null): Promise<void> | void {
    const requested = key === 'eras' ? 'history' : key;
    if (requested !== this.selectedLens) this.lensTransition++;
    if (key === 'history' || key === 'eras') {
      if (this.monsoon.active) this.monsoon.exit();
      this.closeMenu();
      // the previous lens (or the Explorer's) must not leak into History tooltips, legend and totals
      if (this.panel === 'explorer') this.closePanels();
      this.lensScale = null; this.explorerLensScale = null;
      const p = this.eras.enter();
      this.applyLens(); this.updateLegend(); this.renderTotals(); this.renderDock(); this.syncURL();
      return p;
    }
    if (key === MONSOON_LENS_KEY) { if (this.eras.active) this.eras.exit(); this.closeMenu(); return this.monsoon.active ? Promise.resolve() : this.monsoon.enter(); }
    if (this.eras.active) this.eras.exit();
    if (this.monsoon.active) this.monsoon.exit();
    const L = key ? this.d.lenses.find((l) => l.key === key) : null;
    if ((L ? L.key : null) !== state.lens) this.announce(L ? `The land by: ${L.name}` : 'The land as it is');
    state.lens = L ? L.key : null;
    this.lensScale = L ? makeLensScale(this.d, L) : null;
    this.applyLens();
    if (this.menuKind === 'lens') this.renderMenu();
    this.updateLegend();
    this.renderDock();
    this.renderTotals();
    this.syncURL();
  }

  /** a lens scale built outside lenses.json (monsoon months): same plumbing as setLens */
  setLensScale(key: string, sc: LensScale) {
    const changed = state.lens !== key;
    if ((changed || sc.lens.name !== this.lensScale?.lens.name) && !this.monsoon.playing) this.announce(sc.lens.name);
    state.lens = key;
    this.lensScale = sc;
    this.applyLens();
    if (this.menuKind === 'lens' && changed) this.renderMenu();
    this.updateLegend();
    if (changed) { this.renderDock(); this.renderTotals(); }
    this.syncURL();
  }

  private applyLens() {
    // a hover tooltip from the previous mode ("British Raj in 1900" over the Monsoon map) goes; it returns on the next move
    $('#tooltip').hidden = true;
    const sc = this.eraLens || this.explorerLensScale || this.lensScale, was = this.shownView;
    if (sc?.lens.key !== was?.lens.key) this.mapKey.reset();
    // one dissolve from the old colours to the new (the films time their own changes, the rains bring theirs)
    if (sc !== was && !this.automated && !this.onboarding?.active && !(this.monsoon?.active && sc?.lens.key === MONSOON_LENS_KEY)) this.map.crossfade(this.eras?.playing ? 480 : 320);
    this.shownView = sc;
    this.map.setStyle({ lens: this.lit(sc) });
    if (this.miniBase) this.drawMiniBase();
    document.body.classList.toggle('lens-on', !!(this.explorerLensScale || this.lensScale));
  }

  private shownView: LensScale | null = null;
  /** the view with one group of its key lit, if somebody touched one */
  private lit(sc: LensScale | null) { return sc && this.mapKey.lit != null && sc.kind === 'cat' ? only(sc, this.mapKey.lit) : sc; }

  /** the coloured view on the map (not History, not the rains) */
  view(): LensScale | null { return this.explorerLensScale || this.lensScale; }

  /** back to the plain land from whatever view is on */
  leaveView() { if (this.explorerLensScale) void this.closePanels(); else void this.selectLens(null); }

  /** the same view again after its key was touched */
  repaintView(ms: number) { this.map.crossfade(ms); this.map.setStyle({ lens: this.lit(this.shownView) }); }

  /** a colour of the key was touched (null: everything is lit again) */
  keyTouched(k: string | null) { if (this.eras.active) { if (k) this.eras.askRealm(k); else this.slip.hide(); } }

  /** history mode colour scale (ui/eras.ts) */
  setEraLens(sc: LensScale | null) {
    this.eraLens = sc;
    this.applyLens();
    this.renderDock();
  }

  setExplorerLens(col: string | null, log: boolean) {
    if (!col) { this.explorerLensScale = null; this.applyLens(); this.updateLegend(); return; }
    const info = this.d.columns.district[col] || {};
    const L: Lens = { key: '__explorer', name: info.label || col, icon: '📊', column: col, table: 'district', scale: log ? 'log' : 'seq', palette: 'Viridis', desc: `From the Explorer${info.desc ? ' — ' + info.desc : ''}`, sources: info.sources, unit: info.unit, format: info.format };
    this.explorerLensScale = makeLensScale(this.d, L);
    this.applyLens();
    this.updateLegend();
    this.syncURL();
  }

  setWorldview(key: string) {
    if (!this.d.wvCountry[key]) return;
    state.worldview = key;
    this.map.setStyle({ worldview: key });
    if (this.lensScale?.lens.column === 'admin') this.updateLegend();
    this.drawMiniBase();
    if (this.menuKind === 'layers') this.renderMenu();
    const wv = this.d.meta.worldviews.find((w) => w.key === key);
    $('#worldview-badge').textContent = badgeOf(wv?.name);
    this.syncURL();
  }

  setLayer(key: string, on: boolean) {
    if (key in this.d.features) { if (on) state.featureLayers.add(key); else state.featureLayers.delete(key); this.map.invalidate(); }
    else if (key in this.d.lines || key === 'rivers') { if (on) state.lineLayers.add(key); else state.lineLayers.delete(key); this.map.setStyle({ lineLayers: [...state.lineLayers] }); }
    else if (key === 'yields') this.setYields(on);
    else if (key === 'wonders') { state.showWonders = on; this.map.invalidate(); }
    else if (key === 'grid') { state.showGrid = on; this.map.setStyle({ grid: on }); }
    else if (key === 'improvements' || key === 'admin') this.map.setStyle({ [key]: on });
    else if (key === 'labels') { this.map.showLabels = on; this.map.invalidate(); }
    if (this.menuKind === 'layers') this.renderMenu();
    if (on && ((key === 'wonders' && this.map.cam.s < 0.4) || ((key === 'grid' || key === 'improvements') && this.map.cam.s < 0.6))) this.closer();
  }

  /** something was switched on that is drawn only from nearer by */
  private closer() { if (!this.automated && !this.tour.active && !this.onboarding.active) this.toast('Come closer to see it on the map', 2200); }

  /** the visitor asks for a fact (one that comes by itself stays away from History and the rains: wow.css) */
  private askFact() { document.body.classList.add('fact-asked'); void this.facts.show(undefined, true); }

  setYields(on: boolean) {
    state.showYields = on;
    if (on && this.map.R < 56) this.closer();
    $('#btn-yields').classList.toggle('on', on);
    this.map.invalidate();
  }

  private toggleMenu(kind: 'lens' | 'layers') {
    if (this.menuKind === kind) { this.closeMenu(); return; }
    this.menuKind = kind;
    $('#share-pop').hidden = true;
    this.renderMenu();
  }

  closeMenu() {
    const am = document.querySelector('.adv-menu:not([hidden])') as HTMLElement | null;
    if (am) { am.id = ''; leave(am); $('[data-adv="__more"]').setAttribute('aria-expanded', 'false'); }
    this.toggleGlance(false);
    this.menuKind = null;
    $('#menu').hidden = true;
    $('#menu').classList.remove('grid');
    $('#btn-layers').classList.remove('active');
    $('#btn-lens').classList.remove('open');
  }

  private swatchCache = new Map<string, string>();
  /** CSS background showing a lens's colours (ramp or category stripes) */
  private lensSwatch(l: Lens): string {
    let s = this.swatchCache.get(l.key);
    if (s) return s;
    if (l.scale === 'cat' || l.scale === 'categorical') {
      let cols = Object.values(l.categories || {}).map((c) => c.color).filter(Boolean);
      if (l.column === 'admin') cols = this.d.meta.scope.map((c) => this.d.meta.countries[c]?.color || '#888');
      if (l.column === 'terrain') cols = Object.values(this.d.meta.terrain).map((t) => t.color);
      cols = cols.slice(0, 8);
      s = cols.length ? `linear-gradient(90deg,${cols.map((c, k) => `${c} ${(k / cols.length * 100).toFixed(0)}% ${((k + 1) / cols.length * 100).toFixed(0)}%`).join(',')})` : '#666';
    } else {
      try {
        const sc = makeLensScale(this.d, { ...l, domain: l.domain && l.domain.length >= 2 ? l.domain : [0, 1] });
        s = `linear-gradient(90deg,${Array.from({ length: 7 }, (_, k) => sc.interp!(k / 6)).join(',')})`;
      } catch { s = '#666'; }
    }
    this.swatchCache.set(l.key, s);
    return s;
  }

  /** quick lens buttons in the bottom dock */
  private renderDock() {
    const d = this.d;
    const want = ['political', 'density', 'religion', 'literacy', 'gdp_pc'];
    const ls = want.map((k) => d.lenses.find((l) => l.key === k)).filter(Boolean) as Lens[];
    const short = DOCK_NAMES;
    $('#lens-quick').innerHTML = `<button class="ctl lq${!state.lens && !this.explorerLensScale ? ' on' : ''}" data-lens="" aria-label="Land (the plain map)" aria-pressed="${!state.lens && !this.explorerLensScale}" title="The land as it is"><span class="ic">⛰️</span><span class="lbl">Land</span><i class="sw" style="background:linear-gradient(90deg,#7DA343,#BFAE5A,#E3CF8F,#2F6B2F)"></i></button>` +
      (this.historyAvailable || state.lens === 'history' ? `<button class="ctl lq${state.lens === 'history' ? ' on' : ''}" data-lens="history" aria-label="History" aria-pressed="${state.lens === 'history'}" title="History: who ruled each place, ${esc(this.historySpan)} — with a time slider"><span class="ic">⏳</span><span class="lbl">History</span><i class="sw" style="background:linear-gradient(90deg,#d6a43a,#3d8a4f,#c0392b,#7a5aa8,#d0605a)"></i></button>` : '') +
      (this.monsoon.available || state.lens === MONSOON_LENS_KEY ? `<button class="ctl lq${state.lens === MONSOON_LENS_KEY ? ' on' : ''}" data-lens="${MONSOON_LENS_KEY}" aria-label="Rain, month by month" aria-pressed="${state.lens === MONSOON_LENS_KEY}" title="Monsoon: a year of rain, month by month — press play to watch the monsoon sweep in"><span class="ic">🌧️</span><span class="lbl">Rain</span><i class="sw" style="background:linear-gradient(90deg,#efe4c4,#9fd0de,#2f86c2,#25358a)"></i></button>` : '') +
      ls.map((l) => `<button class="ctl lq${state.lens === l.key ? ' on' : ''}" data-lens="${esc(l.key)}" aria-label="${esc(short[l.key] || l.name)}" aria-pressed="${state.lens === l.key}" title="${esc(l.name)} — ${esc(l.desc || '')}"><span class="ic">${esc(l.icon || '◆')}</span><span class="lbl">${esc(short[l.key] || l.name)}</span><i class="sw" style="background:${this.lensSwatch(l)}"></i></button>`).join('');
    const other = state.lens && state.lens !== 'history' && state.lens !== MONSOON_LENS_KEY && !want.includes(state.lens) ? d.lenses.find((l) => l.key === state.lens) : null;
    const more = $('#btn-lens');
    more.classList.toggle('on', !!other);
    // phones keep the word "More": a view's full name would be cut off, and the key above the dock says it
    ($('.lbl', more) as HTMLElement).innerHTML = other ? `<span class="full">${esc(other.name)}</span><span class="nar">More</span>` : 'More';
    ($('.ic', more) as HTMLElement).innerHTML = other ? iconFor(other.icon, 'jaali') : icon('jaali');
  }

  private renderMenu() {
    const el = $('#menu');
    const d = this.d;
    // keyboard users keep their place when a toggle re-renders the menu
    const fa = document.activeElement as HTMLElement | null;
    const keep = fa && el.contains(fa) ? (fa.dataset.layer != null ? `[data-layer="${CSS.escape(fa.dataset.layer)}"]` : fa.dataset.lens != null ? `[data-lens="${CSS.escape(fa.dataset.lens)}"]` : null) : null;
    queueMicrotask(() => { if (keep) (el.querySelector(keep) as HTMLElement | null)?.focus({ preventScroll: true }); });
    el.hidden = false;
    if (this.menuKind === 'lens') {
      el.classList.add('grid');
      $('#btn-lens').classList.add('open');
      const groups = new Map<string, Lens[]>();
      for (const l of d.lenses) { const g = l.group || 'More'; if (!groups.has(g)) groups.set(g, []); groups.get(g)!.push(l); }
      const btn = (l: Lens) => `<button aria-pressed="${state.lens === l.key}" class="lbtn${state.lens === l.key ? ' on' : ''}" data-lens="${esc(l.key)}" title="${esc(l.desc || '')}"><span class="ic">${esc(l.icon || '◆')}</span><span class="nm">${esc(l.name)}</span><i class="sw" style="background:${this.lensSwatch(l)}"></i></button>`;
      el.innerHTML = `<div class="lp-head"><h3>See the land by…</h3><button type="button" class="x" data-close aria-label="Close this list">✕</button></div>
        <div class="lp-grid"><section><h4>The land</h4><div class="lp-btns"><button class="lbtn${!state.lens ? ' on' : ''}" data-lens=""><span class="ic">⛰️</span><span class="nm">The land as it is</span><i class="sw" style="background:linear-gradient(90deg,#7DA343,#BFAE5A,#E3CF8F,#2F6B2F)"></i></button><button class="lbtn" data-been-view title="The places you have marked, alight on the whole map"><span class="ic">✨</span><span class="nm">Places I’ve been</span><i class="sw" style="background:linear-gradient(90deg,#0a1c29,#ffe08c)"></i></button></div></section>` +
        [...groups.entries()].map(([g, ls]) => `<section><h4>${esc(g)}</h4><div class="lp-btns">${ls.map(btn).join('')}</div></section>`).join('') + '</div>';
      el.onclick = (e) => {
        if ((e.target as HTMLElement).closest('[data-close]')) { this.closeMenu(); return; }
        if ((e.target as HTMLElement).closest('[data-been-view]')) { this.closeMenu(); this.been.open(); return; }
        const it = (e.target as HTMLElement).closest('[data-lens]') as HTMLElement | null;
        if (it) { this.sound.play('place'); void this.selectLens(it.dataset.lens || null); this.closeMenu(); }
      };
    } else {
      el.classList.remove('grid');
      $('#btn-layers').classList.add('active');
      const fg = new Map<string, string[]>();
      for (const [k, L] of Object.entries(d.features)) { const g = L.group || 'Places'; if (!fg.has(g)) fg.set(g, []); fg.get(g)!.push(k); }
      const lineKeys = Object.keys(d.lines);
      if (!lineKeys.includes('rivers')) lineKeys.unshift('rivers');
      el.innerHTML = `<h3 class="menu-h">What to show</h3><h4>Whose borders</h4><select id="wv-select" aria-label="Whose borders to draw">${(d.meta.worldviews || []).map((w) => `<option value="${esc(w.key)}"${w.key === state.worldview ? ' selected' : ''}>${esc(plainLabel(w.name))}</option>`).join('')}</select>
        <div class="small muted" style="margin:4px 2px">Disputed land is always striped. The map opens with each piece coloured by the country that runs it today.</div>
        <h4>Day and night</h4><select id="light-select" aria-label="Day and night">${[['auto', 'As it is now'], ['day', 'Always day'], ['night', 'Always night']].map(([k, n]) => `<option value="${k}"${k === this.map.lightChoice ? ' selected' : ''}>${n}</option>`).join('')}</select>
        <h4>Map</h4>
        ${this.toggleItem('yields', '🌾', 'What the land gives', state.showYields)}
        ${this.toggleItem('wonders', '🏛', `Wonders`, state.showWonders, d.wonders.length)}
        ${this.toggleItem('grid', '⬡', 'Lines between the tiles', state.showGrid)}
        ${this.toggleItem('improvements', '🏘', 'Fields, mines & buildings', this.map.style.improvements !== false)}
        ${this.toggleItem('admin', '┄', 'State & district borders', this.map.style.admin !== false)}
        ${this.toggleItem('labels', 'Aa', 'Place names', this.map.showLabels)}
        ${mapKeyHTML(esc)}
        <h4>Lines</h4>
        ${lineKeys.map((k) => this.toggleItem(k, '', k === 'border_disputed' ? 'Disputed borders' : titleCase(k), state.lineLayers.has(k), d.lines[k]?.length, lineStyle(k).color)).join('')}
        ${[...fg.entries()].map(([g, ks]) => `<h4>${esc(g)}</h4>${ks.map((k) => this.toggleItem(k, d.features[k].icon || '•', d.features[k].name || k, state.featureLayers.has(k), d.features[k].items?.length)).join('')}`).join('')}`;
      ($('#light-select', el) as HTMLSelectElement).onchange = (e) => { this.map.lightChoice = (e.target as HTMLSelectElement).value as 'auto' | 'day' | 'night'; };
      ($('#wv-select', el) as HTMLSelectElement).onchange = (e) => this.setWorldview((e.target as HTMLSelectElement).value);
      el.onclick = (e) => {
        const it = (e.target as HTMLElement).closest('[data-layer]') as HTMLElement | null;
        if (!it || (e.target as HTMLElement).tagName === 'SELECT') return;
        const k = it.dataset.layer!;
        const on = k === 'yields' ? !state.showYields : k === 'wonders' ? !state.showWonders : k === 'grid' ? !state.showGrid
          : k === 'improvements' ? this.map.style.improvements === false : k === 'admin' ? this.map.style.admin === false : k === 'labels' ? !this.map.showLabels : k in d.features ? !state.featureLayers.has(k) : !state.lineLayers.has(k);
        this.setLayer(k, on);
      };
    }
  }

  private toggleItem(k: string, icon: string, name: string, on: boolean, cnt?: number, swatch?: string) {
    return `<button type="button" role="switch" aria-checked="${on}" class="mitem${on ? ' on' : ''}" data-layer="${esc(k)}"><span class="ic" aria-hidden="true">${swatch ? `<i style="display:inline-block;width:14px;height:4px;border-radius:2px;vertical-align:middle;background:${swatch}"></i>` : esc(icon)}</span>${esc(name)}${cnt != null ? `<span class="cnt">${compact(cnt)}</span>` : ''}</button>`;
  }

  updateLegend() {
    const el = $('#legend');
    const sc = this.explorerLensScale || this.lensScale;
    const d = this.d;
    if (!sc) {
      if (!this.eras?.active) this.mapKey.hide();
      this.slip.refresh();
      el.hidden = false;
      el.classList.add('compact');
      el.innerHTML = `<span class="sw dispute"></span><span>Disputed</span><span class="muted">· who claims it?</span>`;
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.openHelp('borders'); } };
      el.title = 'Striped ground is disputed. Point at it to see who runs it and who claims it; Show can redraw the borders as each government shows them.';
      el.onclick = () => this.openHelp('borders');
      return;
    }
    el.onclick = null;
    el.onkeydown = null;
    el.removeAttribute('role');
    el.removeAttribute('tabindex');
    el.title = '';
    el.classList.remove('compact');
    el.hidden = false;
    const L = sc.lens;
    const info = { ...(sc.table === 'district' ? d.columns.district[L.column] : d.columns.hex[L.column]) || {}, ...(L.unit ? { unit: L.unit } : {}), ...(L.format ? { format: L.format } : {}) };
    let body = '';
    let hatched = false;
    let stripCats = sc.categories || [];
    if (sc.kind === 'cat') {
      let cats = sc.categories || [];
      if (L.column === 'admin') {
        // the seven countries, plus any other country the selected worldview assigns hexes to (China's claims)
        const C = d.wvCountry[state.worldview] || d.wvCountry.defacto;
        const present = new Set<string>();
        for (let i = 0; i < d.n; i++) if (!d.water[i] && C[i] !== 255) present.add(d.countryKeys[C[i]]);
        cats = cats.filter((c) => d.meta.scope.includes(c.key) || (present.has(c.key) && c.key !== 'DSP'));
      }
      else {
        cats = cats.filter((c) => c.count > 0);
        // faiths stand in the order of the alphabet, without figures: a key, not a table of winners
        if (L.key === 'religion') cats.sort((a, b) => Number(/^other/i.test(a.label)) - Number(/^other/i.test(b.label)) || a.label.localeCompare(b.label));
        else if (L.key !== MONSOON_LENS_KEY) cats.sort((a, b) => b.count - a.count);
        if (L.column !== 'terrain') for (let i = 0; i < d.n && !hatched; i++) if (!d.water[i] && d.scope[i] && !hasValue(sc.valueOf(i))) hatched = true;
      }
      stripCats = cats;
      const tot = cats.reduce((a, c) => a + c.count, 0) || 1, shares = L.column !== 'admin' && L.key !== 'religion';
      body = `<div class="cats">${cats.slice(0, 14).map((c) => `<div data-k="${esc(c.key)}" role="button" tabindex="0" title="Show only: ${esc(c.label)}"><span class="sw" style="background:${c.color}"></span><span class="cl">${esc(c.label)}</span>${shares ? `<span class="cn">${c.count / tot < 0.005 ? '<1' : Math.round(c.count / tot * 100)}%</span>` : ''}</div>`).join('')}</div>${cats.length > 14 ? `<div class="small muted">+${cats.length - 14} more</div>` : ''}${shares ? '<div class="small muted" style="margin-top:3px">% = share of mapped land, not of people</div>' : ''}`;
    } else {
      // histogram of in-scope land hexes along the colour ramp
      const NB = 36;
      const bins = new Array(NB).fill(0);
      let n = 0, nd = 0;
      for (let i = 0; i < d.n; i++) {
        if (d.water[i] || !d.scope[i]) continue;
        const v = sc.valueOf(i);
        if (typeof v !== 'number' || !Number.isFinite(v)) { nd++; continue; }
        bins[Math.min(NB - 1, Math.floor(sc.tOf!(v) * NB))]++; n++;
      }
      const mx = Math.max(1, ...bins);
      const bars = bins.map((b, k) => `<i style="height:${(4 + 96 * Math.sqrt(b / mx)).toFixed(0)}%;background:${sc.interp!((k + 0.5) / NB)}"></i>`).join('');
      const dm = sc.domain;
      const lo = dm[0], hi = dm[dm.length - 1];
      const at = (t: number) => sc.log ? 10 ** (Math.log10(Math.max(lo, 1e-9)) + t * (Math.log10(hi) - Math.log10(Math.max(lo, 1e-9)))) : sc.sqrt ? (Math.sqrt(Math.max(lo, 0)) + t * (Math.sqrt(hi) - Math.sqrt(Math.max(lo, 0)))) ** 2 : dm.length === 3 ? (t < 0.5 ? lo + (dm[1] - lo) * t * 2 : dm[1] + (hi - dm[1]) * (t - 0.5) * 2) : lo + (hi - lo) * t;
      // nice tick values: log ramps to 2 significant digits; linear ramps to a step that fits the
      // range (so 850…1100 does not collapse to 1,000 / 1,100 / 1,100); integer-valued columns stay whole
      let intCol = true;
      for (let i = 0, seen = 0; i < d.n && seen < 400; i++) { const v = sc.valueOf(i); if (typeof v === 'number') { seen++; if (!Number.isInteger(v)) { intCol = false; break; } } }
      const span = Math.max(1e-9, Math.abs(hi - lo) / 8), p10 = 10 ** Math.floor(Math.log10(span));
      const step = [5, 2, 1].map((m) => m * p10).find((v) => v <= span) || p10;
      const nice = (v: number, end = false) => {
        // the ≤ / ≥ end ticks are the real domain limits; interior ticks are rounded to a nice step
        let r = end ? Number(v.toPrecision(3)) : sc.log || sc.sqrt ? Number(v.toPrecision(2)) : Math.round(v / step) * step;
        if (intCol && Math.abs(r) >= 1) r = Math.round(r);
        return Number(r.toPrecision(12));
      };
      const f = (v: number, end = false) => {
        const r = nice(v, end);
        const fm = String(info.format || '');
        // whole numbers need no decimals on the ramp (5.0 / 40.0 / 2,500.0 per km²)
        const ii = /^float/.test(fm) && Number.isInteger(r) ? { ...info, format: 'int' } : info;
        // compact (1.1k) only for big numbers: 1,050 vs 1,100 must stay distinguishable
        return fmt(r, ii, { short: Math.abs(r) >= 1e4 || /usd/.test(fm), unit: false });
      };
      const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => `<span>${t === 0 ? '≤ ' : t === 1 ? '≥ ' : ''}${esc(f(at(t), t === 0 || t === 1))}</span>`).join('');
      const stops = Array.from({ length: 11 }, (_, k) => sc.interp!(k / 10)).join(',');
      hatched = nd > 0;
      body = `<div class="hist">${bars}</div><div class="ramp" style="background:linear-gradient(90deg,${stops})"></div><div class="ticks">${ticks}</div>
        <div class="small muted" style="margin-top:3px">${info.unit && !/^(share|%|\$)$/.test(info.unit) ? `In ${esc(info.unit)} · ` : ''}${sc.log ? 'small numbers spread out · ' : sc.sqrt ? 'small numbers spread out · ' : ''}</div>`.replace(' · </div>', '</div>');
    }
    const srcs = (L.sources?.length ? L.sources : info.sources || []).map((s: string) => d.sourceById.get(s)?.publisher ? `${d.sourceById.get(s)!.name}` : d.sourceById.get(s)?.name || s);
    el.innerHTML = `<button type="button" class="x" title="Back to the plain map" aria-label="Back to the plain map">✕</button><h4><span class="ic">${esc(L.icon || '◆')}</span>${esc(L.name)}${sc.table === 'district' ? ' <span class="badge" title="One number for each district, painted over all of it">district</span>' : ''}</h4>
      ${L.desc ? `<div class="desc">${esc(L.desc)}</div>` : ''}${L.rule && !L.said ? `<div class="rule">${esc(L.rule)}</div>` : ''}
      ${body}<div class="small keyrow">${hatched ? '<span title="Nobody has measured this here"><span class="sw hatch"></span>not measured</span>' : ''}<span><span class="sw dispute"></span>disputed</span></div>
      ${srcs.length ? `<button type="button" class="srcs link" title="${esc(srcs.join('\n'))}">Where this comes from</button>` : ''}`;
    const from = $('.srcs', el) as HTMLElement | null;
    if (from) from.onclick = (e) => { e.stopPropagation(); this.openHelp('sources', String((L.sources?.length ? L.sources : info.sources || [])[0])); };
    ($('.x', el) as HTMLElement).onclick = () => { if (this.explorerLensScale) this.closePanels(); else this.setLens(null); };
    ($('.x', el) as HTMLElement).addEventListener('click', (e) => e.stopPropagation()); // the key it closes is itself a button a moment later
    // the same key as one line (phones)
    const closes = L.key !== MONSOON_LENS_KEY; // the rains' own bar has its cross
    if (sc.kind === 'cat') this.mapKey.groups(L.name, stripCats.slice(0, 40).map((c) => ({ key: c.key, label: c.label, color: c.color })), closes);
    else this.mapKey.ramp(L.key === MONSOON_LENS_KEY ? 'Rain this month' : L.name, sc, String(info.unit || ''), closes);
    this.slip.refresh();
  }

  // ------------------------------------------------------------------ top bar
  private buildTopbar() {
    const d = this.d;
    const sel = $('#country-select') as HTMLSelectElement;
    sel.innerHTML = `<option value="">${window.innerWidth <= 600 ? 'All 7' : window.innerWidth <= 1560 ? 'All 7 nations' : 'South Asia (all 7)'}</option>` + (d.meta.scope || []).map((c) => `<option value="${c}">${esc(d.countryName(c))}</option>`).join('');
    sel.onchange = () => this.selectCountry(sel.value || null);
    this.renderTotals();
    const bar = $('#advisor-bar');
    bar.innerHTML = `<button class="adv-btn wide tour-btn" data-adv="__tour" aria-label="Take the guided tour" hidden title="Take the guided tour (T)"><span>${icon('play')}</span><b>Tour</b></button>` +
      `<button class="adv-btn wide council-btn" data-adv="__council" aria-label="Advisors" title="Your council of advisors (1–9)"><span>${icon('advisor')}</span><b>Advisors</b></button>` +
      `<button class="adv-btn wide" data-adv="__explorer" aria-label="Explorer" title="Explorer: pick two things and see where they go together (E)"><span>${icon('bars')}</span><b>Explorer</b></button>` +
      `<button class="adv-btn wide" data-adv="__wonders" aria-label="Wonders" title="Wonders (W)"><span>${icon('monument')}</span><b>Wonders</b></button>` +
      `<button class="adv-btn wide pedia-btn" data-adv="__pedia" aria-label="Civilopedia" title="Civilopedia — history, empires, cities, mountains, wildlife, languages, culture (?)"><span>${icon('book')}</span><b>Civilopedia</b></button>` +
      `<span class="adv-sep"></span>` +
      `<button class="adv-btn dice" data-adv="__fact" hidden aria-label="Did you know? A random fact" title="Did you know? — a random fact">${icon('bulb')}</button>` +
      `<button class="adv-btn" data-adv="__share" aria-label="Share this view" title="Share: copy a link to this view or download a picture">${icon('share')}</button>` +
      `<button class="adv-btn snd-btn" data-adv="__sound" aria-pressed="true" aria-label="Sound on — mute (M)" title="Sound (M)">${icon('sound')}</button>` +
      `<button class="adv-btn snd-more" data-adv="__soundmenu" aria-label="Sound settings" aria-haspopup="dialog" aria-expanded="false" title="Sound settings: music, effects, narration, volume">${icon('down')}</button>` +
      `<button class="adv-btn help" data-adv="__help" aria-label="About and help" title="Civilopedia — what every number means and where it comes from (?)">${icon('help')}</button>` +
      `<button class="adv-btn adv-more" data-adv="__more" title="More" aria-label="More" aria-haspopup="true">${icon('menu')}</button>`;
    bar.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('[data-adv]') as HTMLElement | null;
      if (!b) return;
      const k = b.dataset.adv!;
      if (k === '__share') { this.toggleShare(b); return; }
      if (k === '__sound') { this.sound.toggle(); return; }
      if (k === '__soundmenu') { this.sound.toggleMenu(b); return; }
      if (k === '__tour') { if (this.tour.active) this.tour.stop(); else this.tour.start(0, true); return; }
      if (k === '__fact') { this.askFact(); return; }
      if (k === '__more') { this.toggleMoreMenu(b); return; }
      if (k === '__pedia' || k === '__help') { if (this.pedia.isOpen) this.pedia.close(); else this.pedia.open(k === '__help' ? 'about' : null); return; }
      if (b.classList.contains('active')) { this.closePanels(); return; }
      if (k === '__explorer') this.openExplorer(); else if (k === '__wonders') this.openWonders(); else if (k === '__help') this.openHelp(); else if (k === '__council') this.openCouncil(); else this.openAdvisor(k);
    };
    $('#totals').onkeydown = (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && (e.target as HTMLElement).matches?.('[data-act="cities"], [data-lens]')) { e.preventDefault(); (e.target as HTMLElement).click(); }
    };
    $('#totals').onclick = (e) => {
      if ((e.target as HTMLElement).closest('[data-act="cities"]')) {
        this.toggleGlance(false);
        if (this.panel === 'cities') this.closePanels(); else void this.openCities();
        return;
      }
      const ch = (e.target as HTMLElement).closest('[data-lens]') as HTMLElement | null;
      if (!ch) return;
      const k = ch.dataset.lens!;
      this.toggleGlance(false);
      void this.selectLens(state.lens === k ? null : k);
    };
    $('#btn-glance').onclick = () => this.toggleGlance($('#totals').hidden);
    window.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest?.('#totals, #btn-glance')) this.toggleGlance(false); }, true);
    const wv = d.meta.worldviews.find((w) => w.key === state.worldview);
    $('#worldview-badge').textContent = badgeOf(wv?.name);
  }

  /** phones and short windows: everything the wide top bar holds, behind one button */
  private toggleMoreMenu(anchor: HTMLElement) {
    const old = document.getElementById('adv-menu');
    if (old) { const wasOpen = !old.hidden; old.id = ''; leave(old); if (wasOpen) { anchor.setAttribute('aria-expanded', 'false'); return; } }
    const m = document.createElement('div');
    m.id = 'adv-menu';
    m.className = 'adv-menu card ui';
    const item = (key: string, ic: IconName, name: string) => `<button type="button" data-m="${key}"><span>${icon(ic)}</span>${name}</button>`;
    const tour = !($('[data-adv="__tour"]') as HTMLElement).hidden;
    const group = (name: string, cls: string, html: string) => `<div role="group" aria-label="${name}" class="am-g ${cls}">${html}</div>`;
    m.innerHTML =
      group('Start here', 'am-first', (tour ? item('tour', 'play', 'Take the tour') : '') + item('place', 'compass', 'Today’s place') + (this.facts.available ? item('fact', 'bulb', 'Did you know?') : '') + item('been', 'pin', 'Places I’ve been')) +
      group('Look things up', 'am-find', item('wonders', 'monument', 'Wonders') + item('cities', 'city', 'All cities') + item('pedia', 'book', 'Civilopedia') + item('explorer', 'bars', 'Explorer') + item('council', 'advisor', 'Advisors') +
        `<label class="am-land"><span>${icon('flag')}</span><select aria-label="Show one country">${$('#country-select').innerHTML}</select></label>`) +
      group('This map', 'am-last', item('share', 'share', 'Share') + item('sound', 'music', 'Sound') + item('about', 'help', 'About'));
    $('#app').appendChild(m);
    anchor.setAttribute('aria-expanded', 'true');
    const sel = $('select', m) as HTMLSelectElement;
    sel.options[0].text = 'All countries';
    sel.value = state.country || '';
    const shut = () => { m.id = ''; leave(m); anchor.setAttribute('aria-expanded', 'false'); window.removeEventListener('pointerdown', outside, true); };
    const outside = (e: Event) => { if (!(e.target as HTMLElement).closest('.adv-menu, [data-adv="__more"]')) shut(); };
    window.addEventListener('pointerdown', outside, true);
    sel.onchange = () => { shut(); void this.selectCountry(sel.value || null); };
    m.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('[data-m]') as HTMLElement | null;
      if (!b) return;
      shut();
      const k = b.dataset.m;
      if (k === 'tour') void this.tour.start(0, true); else if (k === 'council') this.openCouncil(); else if (k === 'pedia') this.pedia.open(null); else if (k === 'cities') void this.openCities();
      else if (k === 'explorer') this.openExplorer(); else if (k === 'wonders') this.openWonders(); else if (k === 'been') this.been.open(); else if (k === 'fact') this.askFact();
      else if (k === 'place') this.today.open();
      else if (k === 'share') this.toggleShare(anchor); else if (k === 'sound') this.sound.toggleMenu(anchor); else this.pedia.open('about');
    };
  }

  /** the totals of the land chosen in the top bar: one step in, as a small table */
  private toggleGlance(on: boolean) {
    const el = $('#totals'), b = $('#btn-glance');
    if (el.hidden !== on) return;
    el.hidden = !on;
    b.setAttribute('aria-expanded', String(on));
  }

  private totalsFor(country: string | null) {
    const d = this.d;
    const t: Record<string, number> = {};
    const mt = d.meta.totals as Record<string, Record<string, number>> | undefined;
    const key = country || 'ALL';
    if (mt && mt[key]) Object.assign(t, mt[key]);
    const ys = d.meta.yields || [];
    for (const y of ys) {
      if (t[y.key] != null) continue;
      const a = d.cols[y.key] as (number | null)[] | undefined;
      let s = 0;
      if (a) for (let i = 0; i < d.n; i++) { if (!d.scope[i]) continue; if (country && d.countryOf(i) !== country) continue; s += a[i] || 0; }
      t[y.key] = s;
    }
    if (t.pop == null) {
      const P = d.districts.cols.pop_total as (number | null)[] | undefined;
      const C = d.districts.cols.country as string[] | undefined;
      if (P && P.length) { let s = 0; for (let i = 0; i < P.length; i++) if (!country || C?.[i] === country) s += P[i] || 0; if (s) t.pop = s; }
    }
    if (t.pop == null) {
      const pk = ['pop', 'pop_2020', 'population'].find((k) => d.cols[k]);
      if (pk) { let s = 0; const a = d.cols[pk] as (number | null)[]; for (let i = 0; i < d.n; i++) if (d.scope[i] && (!country || d.countryOf(i) === country)) s += a[i] || 0; t.pop = s; }
    }
    let cities = 0;
    for (const c of d.cities) if (!country || c.country === country) cities++;
    t.cities = cities;
    return t;
  }

  private renderTotals() {
    const d = this.d;
    const t = this.totalsFor(state.country);
    const ys = d.meta.yields || [];
    const row = (attrs: string, ic: string, name: string, value: string, title: string, on = false) =>
      `<span class="chip${on ? ' on' : ''}" role="button" tabindex="0" ${attrs} title="${esc(title)}"><span class="ic">${ic}</span><span>${esc(name)}</span><b>${value}</b></span>`;
    $('#totals').innerHTML = `<h4>${esc(state.country ? d.countryName(state.country) : 'All seven countries')}</h4>` +
      (t.pop ? row('data-lens="density"', icon('people'), 'People', compact(t.pop), `${fmt(t.pop, 'int')} people in 2025. Click to see where they live.`, state.lens === 'density') : '') +
      row('data-act="cities"', icon('city'), 'Cities', 'See them all', `${CITY_RULE}. Click for the full list.`) +
      (t.gdp_usd != null ? row('data-lens="gdp_pc"', icon('purse'), 'Economy', `$${compact(t.gdp_usd)}`, `Everything made and earned in 2025, in dollars that buy the same everywhere (World Bank): $${compact(t.gdp_usd)}${t.pop ? `, $${compact(t.gdp_usd / t.pop)} per person` : ''}. Click to see it per person.`, state.lens === 'gdp_pc') : '') +
      ys.map((y) => {
        const lk = d.lenses.find((l) => l.column === y.key)?.key;
        return row(lk ? `data-lens="${esc(lk)}"` : '', iconFor(y.icon), y.name, 'See where', 'See where the land gives the most of it', !!lk && state.lens === lk);
      }).join('');
    ($('#btn-glance .n') as HTMLElement).textContent = t.pop ? `${compact(t.pop)} people` : 'At a glance';
  }

  selectCountry(c: string | null) {
    state.country = c;
    ($('#country-select') as HTMLSelectElement).value = c || '';
    this.renderTotals();
    if (this.panel === 'cities') void this.openCities((this.panelKey as CitySort) || 'pop');
    if (!c) return this.home();
    const d = this.d;
    const hs: number[] = [];
    for (let i = 0; i < d.n; i++) if (!d.water[i] && d.countryOf(i) === c && d.scope[i]) hs.push(i);
    return this.map.frame({ hexes: hs }, { maxZoom: 4 });
  }

  // ------------------------------------------------------------------ search
  private buildSearch() {
    const inp = $('#search-input') as HTMLInputElement;
    const res = $('#search-results');
    const d = this.d;
    // ARIA 1.2 combobox: the input owns a listbox of options; the highlighted one is its active descendant
    // built again when more of the map arrives: an invitation in the box stays
    if (!/^(Now|Add)/.test(inp.placeholder)) inp.placeholder = innerWidth < 380 ? 'Find your town…' : 'Find your city or town…';
    inp.setAttribute('aria-label', 'Search cities, towns, districts, states, wonders, people, empires and maps, in any script');
    inp.setAttribute('role', 'combobox');
    inp.setAttribute('aria-autocomplete', 'list');
    inp.setAttribute('aria-controls', 'search-results');
    inp.setAttribute('aria-expanded', 'false');
    inp.setAttribute('enterkeyhint', 'search');
    res.setAttribute('role', 'listbox');
    res.setAttribute('aria-label', 'Search results');
    const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const items: SearchItem[] = [];
    const add = (it: SearchItem) => { it.n = norm(it.name); if (it.alt) it.alt = it.alt.map(norm); items.push(it); };
    // a place known by several names is found by each; the row only says how the map writes it
    const whereIs = (c: City) => whereCity(d, c);
    const onMap = (c: City) => `on the map as ${c.name} · ${whereIs(c)}`;
    for (const c of d.cities) add({ kind: 'city', name: c.name, sub: whereIs(c), icon: '🏙', ref: { type: 'city', id: c.id }, rank: c.size + 2 });
    for (let i = 0; i < d.districts.n; i++) {
      const n = d.districtValue('name', i);
      if (n != null) add({ kind: 'district', name: String(n), sub: `${d.districtValue('admin1', i) ?? ''}${d.districtValue('country', i) ? ', ' + d.countryName(String(d.districtValue('country', i))) : ''}`, icon: '🗺', ref: { type: 'district', id: i }, rank: 1 });
    }
    for (const w of d.wonders) add({ kind: 'wonder', name: w.name, sub: w.category || '', icon: w.icon || '★', ref: { type: 'wonder', id: w.id }, rank: 20 });
    for (const a of d.advisors) add({ kind: 'advisor', name: a.name, sub: a.title || '', icon: a.icon || '👤', ref: { type: 'advisor', id: a.key }, rank: 0 });
    // old / colonial / alternate names -> today's city names
    for (const [alias, target] of Object.entries(CITY_ALIASES)) {
      const c = d.cities.find((x) => x.name.toLowerCase() === target.toLowerCase()) || d.cities.find((x) => x.name.toLowerCase().startsWith(target.toLowerCase()));
      if (c && c.name.toLowerCase() !== alias.toLowerCase()) add({ kind: 'city', name: alias, sub: onMap(c), icon: '🏙', ref: { type: 'city', id: c.id }, rank: c.size + 2 });
    }
    // towns merged into a metro (Gurgaon -> Delhi), and a city's own other names
    const cityNames = new Set(d.cities.map((c) => c.name.toLowerCase()));
    for (const c of d.cities) {
      // the city itself under another name: ahead of the district that still carries the old one
      for (const n of Array.isArray(c.alt_names) ? c.alt_names as string[] : []) if (n && !cityNames.has(String(n).toLowerCase())) add({ kind: 'city', name: String(n), sub: onMap(c), icon: '🏙', ref: { type: 'city', id: c.id }, rank: c.size + 1 });
      for (const n of Array.isArray(c.includes) ? c.includes as string[] : []) if (n && !cityNames.has(String(n).toLowerCase())) add({ kind: 'city', name: String(n), sub: `part of ${c.name} · ${whereIs(c)}`, icon: '🏙', ref: { type: 'city', id: c.id }, rank: 1 });
    }
    // the seven countries, under their own names too
    for (const l of LANDS) if (d.meta.countries[l.id]) add({ kind: 'country', name: d.countryName(l.id), sub: 'The whole country', icon: '🌏', ref: { type: 'country', id: l.id }, rank: 100, alt: [...l.other], nat: l.native });
    // states / provinces and other areas of the map
    // (there is a Punjab on both sides: each has its own row, "Punjab|PAK")
    const states = new Map<string, [string, string]>();
    for (let i = 0; i < d.districts.n; i++) { const a = d.districtValue('admin1', i), cc = String(d.districtValue('country', i) ?? ''); if (a != null) states.set(`${a}|${cc}`, [String(a), cc]); }
    for (const [id, [a, cc]] of states) {
      add({ kind: 'state', name: a, sub: d.countryName(cc), icon: '🗾', ref: { type: 'admin1', id }, rank: 3 });
      // Orissa, Kerala / Keralam, NWFP…: found under each of its names, whichever one the map carries
      for (const n of otherRegionNames(a)) add({ kind: 'state', name: n, sub: `on the map as ${a} · ${d.countryName(cc)}`, icon: '🗾', ref: { type: 'admin1', id }, rank: 2.5 });
    }
    const isState = new Set([...states.values()].flatMap(([a]) => [a, ...otherRegionNames(a)]).map(norm));
    // found by their own name only, and without a word on who claims them: the map itself tells that
    (d.meta.disputes || []).forEach((z, k) => { if (!isState.has(norm(z.name)) && !LANDS.some((l) => z.name.startsWith(l.name))) add({ kind: 'area', name: z.name, sub: 'An area of the map', icon: '🗾', ref: { type: 'dispute', id: k }, rank: 2 }); });
    const split = splitter([...states.values()].map(([name, country]) => ({ name, country, other: otherRegionNames(name) })));
    /** the place lies in the country or state named with it */
    const inside = (it: SearchItem, w: Within[]) => {
      const c = it.ref.type === 'city' ? d.cityById.get(Number(it.ref.id)) : undefined;
      if (c) return fits(w, c.country, String(c.admin1 || ''));
      if (it.spot) return fits(w, it.spot.country, it.spot.admin1);
      if (it.ref.type === 'district') return fits(w, String(d.districtValue('country', Number(it.ref.id)) ?? ''), String(d.districtValue('admin1', Number(it.ref.id)) ?? ''));
      const st = it.ref.type === 'admin1' ? states.get(String(it.ref.id)) : undefined;
      return !!st && fits(w, st[1], st[0]);
    };
    // map lenses by name and by what they answer ("rain", "wettest", "rich", "height"…)
    for (const l of d.lenses) add({ kind: 'lens', name: `${l.name}`, sub: `See the land by… · ${l.group || 'More'}`, icon: l.icon || '◈', ref: { type: 'lens', id: l.key }, rank: 4, alt: [l.key.replace(/_/g, ' '), ...(LENS_WORDS[l.key] || [])] });
    add({ kind: 'lens', name: 'History', sub: 'Who ruled where, through 4,000 years', icon: '⏳', ref: { type: 'lens', id: 'history' }, rank: 4, alt: ['empires', 'eras', 'rulers', 'timeline', 'kingdoms', 'past'] });
    add({ kind: 'lens', name: 'Monsoon', sub: 'A year of rain, month by month', icon: '🌧️', ref: { type: 'lens', id: MONSOON_LENS_KEY }, rank: 4, alt: ['rain by month', 'rainy season', 'monsoon onset', 'rains'] });
    // Civilopedia items (great people, dishes, festivals…) and the realms of the history map join on first use
    let extraLoaded = false, storiesLoaded = false, namesIn = false;
    const loadExtra = () => {
      if (extraLoaded) return;
      extraLoaded = true;
      const refresh = () => { if (inp.value.trim() && document.activeElement === inp && !res.hidden) redraw(); };
      // names in other scripts, old spellings, and towns without a page of their own
      loadNames(d).then((N) => {
        const main = new Map(items.filter((it) => it.kind === 'city' && !it.sub.startsWith('on the map as') && !it.sub.startsWith('part of')).map((it) => [Number(it.ref.id), it]));
        const have = new Set(items.filter((it) => it.kind === 'city').map((it) => `${it.ref.id}|${latin(it.name)}`));
        for (const { c, other, native: nat } of N.cities) {
          const it = main.get(c.id);
          if (it) it.nat = nat;
          for (const n of other) if (!have.has(`${c.id}|${latin(n)}`)) add({ kind: 'city', name: n, sub: onMap(c), icon: '🏙', ref: { type: 'city', id: c.id }, rank: c.size });
        }
        const towns = new Set<string>();
        for (const t of N.towns) {
          const spot = townSpot(d, t);
          if (spot.hex < 0) continue;
          for (const n of [t.name, ...t.other]) towns.add(latin(n));
          add({ kind: 'town', name: t.name, sub: whereOf(d, spot), icon: '🏡', ref: { type: 'town', id: townKey(t) }, rank: 2, alt: t.other, nat: t.native, spot });
        }
        // Rawalpindi, Howrah, Lalitpur… stand on their own ground, not on the neighbour they were counted with
        for (let k = items.length - 1; k >= 0; k--) if (items[k].sub.startsWith('part of') && towns.has(latin(items[k].name))) items.splice(k, 1);
        namesIn = true;
        refresh();
      }).catch(() => { extraLoaded = false; namesIn = true; refresh(); });
      if (storiesLoaded) return;
      storiesLoaded = true;
      loadPedia().then((topics) => {
        for (const t of topics) {
          if (t.key === 'wonders') continue;
          for (const sec of t.sections) for (const it of sec.items || []) {
            if (!it || !it.name) continue;
            add({ kind: t.key === 'great_people' ? 'person' : 'pedia', name: it.name, sub: [it.sub, t.title].filter(Boolean).join(' · ').slice(0, 90), icon: t.icon || DEFAULT_PEDIA_ICON[t.key] || '📜', ref: { type: 'pedia', id: `${t.key}/${slug(it.name)}` }, rank: -1 });
          }
        }
        refresh();
      }).catch(() => {});
      loadEras().then((e) => {
        e.polities.forEach((pl, k) => add({ kind: 'empire', name: pl.name, sub: `${fmtRange(pl.start ?? null, pl.end ?? null)} · on the History map`, icon: '👑', ref: { type: 'polity', id: k }, rank: 5 }));
        refresh();
      }).catch(() => {});
    };
    const FUZZY = new Set(['city', 'town', 'district', 'state', 'country', 'area', 'wonder', 'empire', 'lens', 'person', 'advisor']);
    let active = 0;
    let shown: SearchItem[] = [];
    const close = () => { res.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); };
    this.closeSearch = close;
    const mark = () => {
      $$('[data-k]', res).forEach((el) => { const on = +el.dataset.k! === active; el.classList.toggle('active', on); el.setAttribute('aria-selected', String(on)); if (on) el.scrollIntoView({ block: 'nearest' }); });
      if (shown.length && !res.hidden) inp.setAttribute('aria-activedescendant', `sr-opt-${active}`); else inp.removeAttribute('aria-activedescendant');
    };
    const row = (it: SearchItem, k: number) => `<div class="sr${k === active ? ' active' : ''}" id="sr-opt-${k}" role="option" aria-selected="${k === active}" data-k="${k}"><span class="ic" aria-hidden="true">${esc(it.icon)}</span><div>${esc(it.name)}<br><small>${esc(it.sub)}</small></div><span class="k">${esc(it.kind)}</span></div>`;
    /** everything the text names, best first */
    const find = (raw: string): { it: SearchItem; p: number }[] => {
      const q = norm(raw), other = isNative(raw), nq = other ? native(raw) : '';
      // typed in Bengali, Urdu, Hindi, Tamil…: whole names first, then the start of one
      const spelled = (it: SearchItem) => { let best: string | undefined, p = 0; for (const x of it.nat ?? []) { const y = native(x); const v = y === nq ? 4 : nq.length >= 2 && y.startsWith(nq) ? 3 : 0; if (v > p) { p = v; best = x; } } return { p, best }; };
      const once = new Set<string>();
      // a whole name typed out: the country, then the city or town, then the monument that shares it (Kandy, Jaipur, Anuradhapura)
      const home = (x: { it: SearchItem; p: number }) => (x.p < 4 ? 0 : x.it.kind === 'country' ? 2 : Number(x.it.kind === 'city' || x.it.kind === 'town'));
      const all = items.map((it) => {
        const n = it.n!;
        if (other) { const m = spelled(it); return { it: m.best ? { ...it, sub: `${m.best} · ${it.sub}` } : it, p: m.p }; }
        let p = n === q ? 4 : n.split(/[^a-z0-9]+/).includes(q) ? 3.5 : n.startsWith(q) ? 3 : n.includes(' ' + q) ? 2 : n.includes(q) ? 1 : 0;
        if (it.kind === 'country' && it.alt?.includes(q)) p = 4;
        if (it.spot && it.alt) { const k = it.alt.indexOf(q); if (k >= 0) return { it: p === 4 ? it : { ...it, sub: `also called ${it.spot.town?.other?.[k] ?? raw} · ${it.sub}` }, p: Math.max(p, 3.6) }; }
        if (!p && it.alt) for (const a of it.alt) { if (a === q) { p = 3; break; } if (q.length >= 3 && (a.startsWith(q) || a.includes(' ' + q))) p = Math.max(p, 1.5); }
        return { it, p };
      }).filter((x) => x.p > 0).sort((a, b) => b.p - a.p || home(b) - home(a) || b.it.rank - a.it.rank)
        // adding places to one's own map: only places are offered
        .filter((x) => !this.been.on || x.it.kind === 'city' || x.it.kind === 'town')
        // one row for a city or a state, under the name that fits best
        .filter((x) => { if (x.it.kind !== 'city' && x.it.kind !== 'state') return true; const k = `${x.it.kind}:${x.it.ref.id}`; if (once.has(k)) return false; once.add(k); return true; });
      return all.filter((x) => x.it.kind !== 'area' || x.p === 4 || (x.p >= 3 && all.every((y) => y.it.kind === 'area' || y.p < 3)));
    };
    const PLACE = new Set(['city', 'town', 'district', 'state']);
    const rowOf = (c: City) => items.find((it) => it.kind === 'city' && Number(it.ref.id) === c.id)!;
    const render = () => {
      const raw = inp.value.trim();
      if (!raw) { close(); return; }
      let hits = find(raw);
      // a country: itself, then its capital and largest cities, then whatever else carries the name
      const names = (l: (typeof LANDS)[number]) => (isNative(raw) ? !!sameSpelling(l.native, raw) : [d.countryName(l.id), l.name, ...l.other].some((n) => norm(n) === norm(raw)));
      const land = LANDS.find((l) => d.meta.countries[l.id] && names(l));
      if (land) {
        const own = d.cities.filter((c) => c.country === land.id).sort((a, b) => Number(b.capital === 'national') - Number(a.capital === 'national') || (b.pop || 0) - (a.pop || 0)).slice(0, 5).map((c) => ({ it: rowOf(c), p: 4 }));
        const first = hits.filter((x) => x.it.kind === 'country' && x.it.ref.id === land.id);
        hits = [...first, ...own, ...hits.filter((x) => !first.includes(x) && !own.some((o) => o.it.ref.id === x.it.ref.id && x.it.kind === 'city'))];
      }
      // "Lahore Pakistan", "dhaka, bd", "Sindh Hyderabad": the place, in the land named with it
      const cut = land || hits.some((x) => x.p === 4) ? null : split(raw);
      if (cut) {
        const all = find(cut.rest).filter((x) => PLACE.has(x.it.kind) && x.p >= 3), there = all.filter((x) => inside(x.it, cut.within));
        const best = there.length ? there : all.filter((x) => x.p >= 3.6);
        if (best.length) hits = [...best, ...hits.filter((x) => !best.some((o) => o.it.ref.type === x.it.ref.type && o.it.ref.id === x.it.ref.id))];
      }
      const far = hits.some((x) => x.p >= 3.6 && (PLACE.has(x.it.kind) || x.it.kind === 'country')) ? null : farAway(raw);
      if (far) hits = hits.filter((x) => x.p >= 3 && (x.it.kind === 'empire' || x.it.kind === 'wonder'));
      shown = hits.slice(0, 12).map((x) => x.it);
      let head = '';
      const nice = (s: string) => (s === s.toLowerCase() ? s.replace(/(^|[\s-])\p{L}/gu, (x) => x.toUpperCase()) : s);
      if (far) head = `<div class="sr-hint" role="presentation"><b>${esc(/^(u[ks]|us?ae?|usa|ksa|nyc)$/i.test(far) ? far.toUpperCase() : nice(far))}</b> is beyond this map.${this.been.on ? '' : ' Where is your family from?'}</div>`;
      else if (!shown.length && !namesIn && extraLoaded) head = '<div class="sr-hint" role="presentation">Looking…</div>'; // (names in other scripts and small towns are on their way)
      else if (!shown.length) {
        // typo-tolerant fallback: "Mumbay" -> Did you mean Mumbai?
        const said = cut?.rest ?? raw, q = norm(said);
        const near: { it: SearchItem; at: number }[] = [];
        if (q.length >= 4) {
          const max = q.length <= 4 ? 1 : 2;
          const seen = new Set<string>();
          for (const it of items) {
            if (!FUZZY.has(it.kind) || (this.been.on && it.kind !== 'city' && it.kind !== 'town')) continue;
            if (cut && !inside(it, cut.within)) continue;
            const dd = nearMiss(q, it.n!, max);
            if (dd > max || (dd > 1 && q.length < 7 && it.kind !== 'city')) continue;
            const key = `${it.ref.type}:${it.ref.id}`;
            if (seen.has(key)) continue;
            seen.add(key);
            // one more slip is forgiven for a place many people come from ("lahoor" is Lahore before it is Lahor)
            near.push({ it, at: dd * 10 - Math.min(it.rank, 24) + (it.n![0] === q[0] ? 0 : 6) });
          }
          near.sort((a, b) => a.at - b.at);
        }
        shown = near.slice(0, 6).map((x) => x.it);
        const name = goodName(said) ? nice(said) : '';
        head = `<div class="sr-hint" role="presentation">${shown.length ? 'Did you mean…' : `We don’t have ${esc(name || raw)} by name yet.${name ? ` If it lies on this map, ${coarsePointer() ? 'tap' : 'click'} its place and we’ll show you its story.` : ''}`}</div>`;
        // never a dead end: show us where it is, or look through the stories
        if (name) shown.push({ kind: 'map', name: `Show ${name} on the map`, sub: `${coarsePointer() ? 'Tap' : 'Click'} its place and we’ll show you its story`, icon: '📍', ref: { type: 'spot', id: name }, rank: 0 });
        if (!this.been.on) shown.push({ kind: 'search', name: `Look for “${raw}” in the stories`, sub: 'History, people, places, food, festivals…', icon: '📜', ref: { type: 'pedia-search', id: raw }, rank: 0 });
      }
      active = 0;
      res.hidden = false;
      inp.setAttribute('aria-expanded', 'true');
      res.innerHTML = head + shown.map(row).join('');
      // phones: the list ends above the on-screen keyboard
      const vv = window.visualViewport;
      if (vv) res.style.maxHeight = `${Math.max(150, Math.min(360, vv.height + vv.offsetTop - res.getBoundingClientRect().top - 10))}px`;
      mark();
    };
    /** the list again, as more names arrive, with the row the visitor moved to still chosen */
    const redraw = () => {
      const said = (el: Element | null) => el?.querySelector('.ic + *')?.firstChild?.textContent ?? '', on = res.querySelector('.sr.active');
      const was = on && on !== res.querySelector('.sr') ? said(on) : '';
      render();
      const k = was ? $$('.sr', res).findIndex((el) => said(el) === was) : -1;
      if (k > 0) { active = k; mark(); }
    };
    const pick = (k: number) => {
      const it = shown[k];
      if (!it) return;
      close();
      const raw0 = inp.value.trim();
      const t = it.ref.type;
      if (t === 'pedia-search') { inp.value = ''; void this.pedia.openSearch(String(it.ref.id)); return; }
      if (this.been.on && (it.spot || t === 'city')) {
        // the cursor stays: the next place can be typed at once
        const c0 = t === 'city' ? this.findCity(it.ref.id) : undefined;
        inp.value = '';
        if (c0) this.been.mark(citySpot(d, c0), true); else if (it.spot) this.been.mark(it.spot, true);
        return;
      }
      if (t === 'spot') { inp.value = ''; inp.blur(); this.askSpot(String(it.ref.id)); return; }
      if (t === 'lens-menu') { inp.blur(); this.toggleMenu('lens'); window.setTimeout(() => ($('#menu [data-lens]') as HTMLElement | null)?.focus({ preventScroll: true }), 0); return; }
      inp.value = it.name;
      // a lens or an area changes the map but opens nothing: the cursor stays in the search box
      if (t === 'lens') { void this.selectLens(String(it.ref.id) || null); inp.select(); return; }
      if (t === 'country') { inp.blur(); void this.selectCountry(String(it.ref.id)); return; }
      if (t === 'admin1' || t === 'dispute') { void this.flyToArea(t, it.ref.id); inp.select(); return; }
      // a panel opens: it takes focus, and Esc / ✕ bring focus back to the search box
      this.focusPanelUntil = performance.now() + 4000;
      const opener = inp;
      // their own city or town: the map takes them there (ui/homecoming.ts)
      const c = t === 'city' ? this.findCity(it.ref.id) : undefined;
      if ((c || it.spot) && !this.automated) {
        const typed = isNative(raw0) ? sameSpelling(it.nat, raw0) : undefined;
        this.focusPanelUntil = performance.now() + 12000;
        this.nextOpener = opener;
        inp.blur();
        void this.arrive(c ? citySpot(d, c, typed) : { ...it.spot!, native: typed });
        return;
      }
      inp.blur();
      if (t === 'advisor') void this.openAdvisor(String(it.ref.id));
      else this.go(it.ref, true);
      if (!$('#panel').hidden) this.panelOpener = opener;
      else window.setTimeout(() => { if (!$('#panel').hidden) this.panelOpener = opener; }, 600);
      if (t === 'wonder') window.setTimeout(() => { const pop = $('#popup'); if (!pop.hidden) { pop.tabIndex = -1; pop.focus({ preventScroll: true }); } }, 50);
    };
    inp.oninput = () => { loadExtra(); render(); };
    inp.onfocus = () => { loadExtra(); if (inp.value) inp.select(); };
    inp.onkeydown = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (res.hidden) { render(); }
        else { active = clamp(active + (e.key === 'ArrowDown' ? 1 : -1), 0, Math.max(0, shown.length - 1)); mark(); }
      } else if (e.key === 'Enter') { e.preventDefault(); if (!res.hidden) pick(active); else render(); }
      else if (e.key === 'Escape') { if (!res.hidden) close(); else if (inp.value) inp.value = ''; else inp.blur(); }
      e.stopPropagation();
    };
    res.onmousedown = (e) => { const el = (e.target as HTMLElement).closest('[data-k]') as HTMLElement | null; if (el) { e.preventDefault(); pick(+el.dataset.k!); } else e.preventDefault(); };
    inp.onblur = () => setTimeout(() => { if (document.activeElement !== inp) close(); }, 150);
    // more of the map arrived while the list was open: the rows on screen belong to the search before this one. Drawn
    // again from what is typed, with the same row chosen
    if (!res.hidden && inp.value.trim()) { loadExtra(); redraw(); }
  }

  // ------------------------------------------------------------------ tooltip
  private placeTip(el: HTMLElement, ev: PointerEvent) {
    el.hidden = false;
    // measure at the origin: an absolutely positioned box near the right edge shrinks to the space
    // left of it, which made tooltips there measure too narrow and then overflow the screen
    el.style.left = '0px'; el.style.top = '0px';
    const w = el.offsetWidth, h = el.offsetHeight;
    let x = ev.clientX + 16, yy = ev.clientY + 16;
    if (x + w > window.innerWidth - 8) x = ev.clientX - w - 12;
    if (yy + h > window.innerHeight - 8) yy = ev.clientY - h - 12;
    el.style.left = Math.max(8, x) + 'px'; el.style.top = Math.max(8, yy) + 'px';
  }

  private cityTooltip(c: City, ev: PointerEvent) {
    const d = this.d;
    const el = $('#tooltip');
    const ys = (d.meta.yields || []).filter((t) => { const v = (c.yields as Record<string, number> | undefined)?.[t.key]; return typeof v === 'number' && v !== 0; });
    el.innerHTML = `<div class="t">${c.capital === 'national' ? '★ ' : ''}${esc(c.name)} <span class="muted" style="font-family:var(--ui);font-size:11px">size ${esc(c.size)}</span></div>
      <div class="muted">${esc(whereCity(d, c, ' · '))}${c.pop && c.pop > 0 ? ' · ' + fmt(c.pop, 'int') + ' people' : ''}</div>
      ${c.epithet ? `<div class="ep"><b>${esc(c.epithet)}</b>${c.epithet_why ? ` — ${esc(plainLabel(String(c.epithet_why)))}` : ''}</div>` : ''}
      ${ys.length ? `<div class="y">${ys.map((t) => `<span title="${esc(t.name)}"><i style="background:${t.color}"></i>${(c.yields as Record<string, number>)[t.key]}</span>`).join('')}</div>` : ''}
      <div class="muted small">Click to open the City View</div>`;
    this.placeTip(el, ev);
  }

  private tooltip(i: number, ev: PointerEvent | null) {
    const el = $('#tooltip');
    if (i < 0 || !ev) { el.hidden = true; return; }
    const d = this.d;
    const parts: string[] = [];
    parts.push(`<div class="t">${esc(landTitle(d, i))}${d.river[i] ? ' <span class="muted">· river</span>' : ''}</div>`);
    const cc = d.countryOf(i, state.worldview);
    const sub: string[] = [];
    const ci = d.cityRef(d.city[i]);
    const own = d.cityRef(d.owner[i]);
    if (ci) sub.push(`🏙 <b>${esc(ci.name)}</b>`); else if (own) sub.push(`Worked by ${esc(own.name)}`);
    if (d.district[i] >= 0) sub.push(esc(d.districtName(d.district[i])));
    if (cc) sub.push(esc(d.countryName(cc)));
    if (sub.length) parts.push(`<div class="muted">${sub.join(' · ')}</div>`);
    const art = this.map.describeHex(i);
    if (art) parts.push(`<div class="small">${esc(art)}</div>`);
    const y = hexYields(d, i);
    const ys = (d.meta.yields || []).filter((t) => (y[t.key] || 0) > 0);
    if (ys.length) parts.push(`<div class="y">${ys.map((t) => `<span title="${esc(t.name)}"><i style="background:${t.color}"></i>${y[t.key]}</span>`).join('')}</div>`);
    const dz = disputeText(d, i);
    if (dz) parts.push(`<div class="dz">⚠ ${esc(dz)}</div>`);
    const sc = this.eras.active ? null : this.explorerLensScale || this.lensScale;
    if (sc && sc.lens.column !== 'admin' && sc.lens.column !== 'terrain') {
      const info = (sc.table === 'district' ? d.columns.district[sc.lens.column] : d.columns.hex[sc.lens.column]) || {};
      const v = sc.valueOf(i);
      const catLabel = sc.kind === 'cat' && hasValue(v) ? sc.categories?.find((c) => c.key === String(v))?.label : undefined;
      if (catLabel) parts.push(`<div class="lv">${esc(sc.lens.icon || '')} ${esc(sc.lens.name)}: <b>${esc(catLabel)}</b></div>`);
      else if (hasValue(v)) parts.push(`<div class="lv">${esc(sc.lens.icon || '')} ${esc(sc.lens.name)}: <b>${esc(fmt(v, { ...info, ...(sc.lens.format ? { format: sc.lens.format } : {}), ...(sc.lens.unit ? { unit: sc.lens.unit } : {}) }))}</b></div>`);
    } else {
      const pk = ['pop_2020', 'pop', 'population'].find((k) => d.cols[k]);
      const pv = pk && d.scope[i] && !d.water[i] ? d.hexValue(pk, i) : null;
      if (typeof pv === 'number' && pv > 0) parts.push(`<div class="lv">👥 ${esc(fmt(pv, d.columns.hex[pk!] || 'int'))}</div>`);
      const ek = d.elev && !d.water[i] ? d.elev[i] : NaN;
      if (Number.isFinite(ek)) parts.push(`<div class="muted small">⛰ ${fmt(ek, 'int')} m</div>`);
    }
    if (this.eras.active) parts.push(this.eras.tooltipLine(i));
    if (this.monsoon.active) parts.push(this.monsoon.tooltipLine(i));
    el.innerHTML = parts.join('');
    this.placeTip(el, ev);
  }

  // ------------------------------------------------------------------ minimap & scale
  private buildMinimap() {
    const c = $('#minimap') as HTMLCanvasElement;
    const drag = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      const b = this.d.meta.bounds;
      const { k, ox, oy } = this.miniXform(r.width, r.height);
      const x = (e.clientX - r.left - ox) / k + b.minx;
      const y = b.maxy - (e.clientY - r.top - oy) / k;
      this.map.cancelAnim();
      this.map.setView(x, y, this.map.cam.s);
    };
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); drag(e); c.onpointermove = drag; });
    c.addEventListener('pointerup', () => { c.onpointermove = null; });
    this.drawMiniBase();
    this.map.onLight = () => this.drawMiniBase();
  }

  private miniXform(w: number, h: number) {
    const b = this.d.meta.bounds;
    const k = Math.min(w / (b.maxx - b.minx), h / (b.maxy - b.miny));
    return { k, ox: (w - (b.maxx - b.minx) * k) / 2, oy: (h - (b.maxy - b.miny) * k) / 2 };
  }

  private drawMiniBase() {
    const c = $('#minimap') as HTMLCanvasElement;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth || 220, h = c.clientHeight || 220;
    // size the visible canvas now, so the first frame does not see a size change and paint the base twice
    if (c.clientWidth && c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const base = document.createElement('canvas');
    base.width = w * dpr; base.height = h * dpr;
    const g = base.getContext('2d')!;
    g.scale(dpr, dpr);
    g.fillStyle = rgb(FOG_BG); g.fillRect(0, 0, w, h);
    const d = this.d;
    const b = d.meta.bounds;
    const { k, ox, oy } = this.miniXform(w, h);
    const C = d.wvCountry[state.worldview] || d.wvCountry.defacto;
    const st = { lens: this.lensScale && this.lensScale.lens.column !== 'terrain' ? this.lensScale : null, worldview: state.worldview, lineLayers: [], grid: false };
    for (let i = 0; i < d.n; i++) {
      const x = (d.x[i] - b.minx) * k + ox, y = (b.maxy - d.y[i]) * k + oy;
      const c0 = this.map.painter.baseColor(i, st, 3), c = c0 && !st.lens ? this.map.inLight(i, c0) : c0;
      const al = this.map.painter.alphaOf(i);
      g.fillStyle = c ? rgb(c, al) : '#5a5e64';
      // edge to edge on whole pixels: overlaps and gaps showed as stripes
      const px = (v: number) => Math.round(v * dpr) / dpr, x0 = px(x - 10 * k), y0 = px(y - 8.66 * k);
      g.fillRect(x0, y0, Math.max(1 / dpr, px(x + 10 * k) - x0), Math.max(1 / dpr, px(y + 8.66 * k) - y0));
    }
    // country outlines
    g.fillStyle = 'rgba(255,240,200,0.75)';
    for (let i = 0; i < d.n; i++) {
      if (d.water[i] || !d.scope[i]) continue;
      for (const kk of [0, 4, 5]) {
        const j = d.neighbors[i * 6 + kk];
        if (j < 0 || d.water[j] || C[j] === C[i]) continue;
        const x = ((d.x[i] + d.x[j]) / 2 - b.minx) * k + ox, y = (b.maxy - (d.y[i] + d.y[j]) / 2) * k + oy;
        g.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
      }
    }
    this.miniBase = base;
    this.map.invalidate();
  }

  private drawMinimapAndScale() {
    const c = $('#minimap') as HTMLCanvasElement;
    if (!this.miniBase) return;
    const w = c.clientWidth, h = c.clientHeight;
    if (!w) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); this.drawMiniBase(); }
    const g = c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.miniBase, 0, 0);
    g.scale(dpr, dpr);
    const b = this.d.meta.bounds;
    const { k, ox, oy } = this.miniXform(w, h);
    const [x0, y1] = this.map.toWorld(0, 0), [x1, y0] = this.map.toWorld(this.map.W, this.map.H);
    const rx = (x0 - b.minx) * k + ox, ry = (b.maxy - y1) * k + oy, rw = (x1 - x0) * k, rh = (y1 - y0) * k;
    g.fillStyle = 'rgba(255,240,200,0.12)';
    g.fillRect(rx, ry, rw, rh);
    g.strokeStyle = '#f0d68a'; g.lineWidth = 1.5;
    g.strokeRect(Math.max(1, rx), Math.max(1, ry), Math.min(rw, w - 2), Math.min(rh, h - 2));
    // scale bar
    const target = 110 / this.map.cam.s;
    const p = 10 ** Math.floor(Math.log10(target));
    const nice = [1, 2, 5, 10].map((m) => m * p).filter((v) => v <= target).pop() || p;
    $('#scale-line').style.width = (nice * this.map.cam.s).toFixed(0) + 'px';
    $('#scale-label').textContent = `${nice >= 1 ? fmt(nice, 'int') : nice} km`;
  }

  // ------------------------------------------------------------------ URL / keys
  private scheduleViewSync() {
    if (this.viewTimer !== null) return;
    this.viewTimer = window.setTimeout(() => {
      this.viewTimer = null;
      this.syncURL(true);
    }, 500);
  }

  private key(e: KeyboardEvent) {
    const t = e.target as HTMLElement;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === ' ' && t?.closest?.('button, a[href], summary, [role="button"]')) return; // Space presses what has the focus
    if (e.key === 'm' || e.key === 'M') { this.sound.toggle(); e.preventDefault(); return; }
    if (e.key === 'Escape' && this.sound.menuOpen) { this.sound.closeMenu(true); e.preventDefault(); return; }
    // the first-run intro hands over on the first key (its own capture listener ends it before this runs)
    if (this.onboarding.active) return;
    if (this.tour.key(e)) return;
    if (e.key === 'Escape' && (this.compare.isOpen || this.compare.picking)) { this.compare.close(); e.preventDefault(); return; }
    if (this.pedia.isOpen) { if (e.key === 'Escape') { this.pedia.close(); e.preventDefault(); } return; }
    if (this.eras.active && (e.key === '[' || e.key === ']' || e.key === ' ')) {
      e.preventDefault();
      if (e.key === ' ') { if (this.eras.playing) this.eras.stop(); else this.eras.play(); } else this.eras.step(e.key === ']' ? 1 : -1);
      return;
    }
    if (this.monsoon.active && (e.key === '[' || e.key === ']' || e.key === ' ')) {
      e.preventDefault();
      if (e.key === ' ') { if (this.monsoon.playing) this.monsoon.stop(); else this.monsoon.play({ loops: Infinity }); } else { this.monsoon.stop(); this.monsoon.setMonth(this.monsoon.month + (e.key === ']' ? 1 : -1)); }
      return;
    }
    const m = this.map;
    const pan = 160 / m.cam.s;
    switch (e.key) {
      case 'Escape':
        if (!$('#share-pop').hidden) $('#share-pop').hidden = true;
        else if (this.menuKind) { const k = this.menuKind; const inMenu = $('#menu').contains(document.activeElement); this.closeMenu(); if (inMenu) $(k === 'lens' ? '#btn-lens' : '#btn-layers').focus(); }
        else if (!$('#popup').hidden) $('#popup').hidden = true;
        else if (this.slip.isOpen) this.slip.hide();
        else if (this.been.on) this.been.close();
        else this.closePanels();
        break;
      case '+': case '=': m.flyTo(m.cam.x, m.cam.y, m.cam.s * 1.8, 300); break;
      case '-': case '_': m.flyTo(m.cam.x, m.cam.y, m.cam.s / 1.8, 300); break;
      case 'ArrowLeft': m.flyTo(m.cam.x - pan, m.cam.y, m.cam.s, 250); break;
      case 'ArrowRight': m.flyTo(m.cam.x + pan, m.cam.y, m.cam.s, 250); break;
      case 'ArrowUp': m.flyTo(m.cam.x, m.cam.y + pan, m.cam.s, 250); break;
      case 'ArrowDown': m.flyTo(m.cam.x, m.cam.y - pan, m.cam.s, 250); break;
      case '0': this.home(); break;
      case 'l': case 'L': this.toggleMenu('lens'); if (this.menuKind === 'lens') window.setTimeout(() => (($('#menu [data-lens].on') || $('#menu [data-lens]')) as HTMLElement | null)?.focus({ preventScroll: true }), 0); break;
      case 'y': case 'Y': this.setYields(!state.showYields); break;
      case 'e': case 'E': this.openExplorer(); break;
      case 'w': case 'W': this.openWonders(); break;
      case '?': case 'h': case 'H': this.openHelp(); break;
      case 'u': case 'U': this.setUI(!state.uiVisible); break;
      case 't': case 'T': if (this.tour.available) this.tour.start(0, true); else return; break;
      // the replayed intro must not play behind a Compare card, the Civilopedia or a menu
      case 'i': case 'I': void this.closeAll(); this.onboarding.start(); break;
      case '/': e.preventDefault(); ($('#search-input') as HTMLInputElement).focus(); break;
      default:
        if (/^[1-9]$/.test(e.key)) { const a = this.d.advisors[+e.key - 1]; if (a) this.openAdvisor(a.key); else return; break; }
        return;
    }
    e.preventDefault();
  }

  setUI(visible: boolean) {
    state.uiVisible = visible;
    document.body.classList.toggle('ui-hidden', !visible);
    this.syncURL();
    $('#tooltip').hidden = true;
    this.map.invalidate();
  }
}

/** colonial / old / alternate spellings -> the city name used on the map */
const CITY_ALIASES: Record<string, string> = {
  Bombay: 'Mumbai', Calcutta: 'Kolkata', Madras: 'Chennai', Bangalore: 'Bengaluru', Mysore: 'Mysuru', Mysuru: 'Mysore', Chittagong: 'Chattogram',
  Dacca: 'Dhaka', Benares: 'Varanasi', Banaras: 'Varanasi', Kashi: 'Varanasi', Allahabad: 'Prayagraj', Gurgaon: 'Gurugram', Trivandrum: 'Thiruvananthapuram',
  Cochin: 'Kochi', Poona: 'Pune', Baroda: 'Vadodara', Simla: 'Shimla', Calicut: 'Kozhikode', Pondicherry: 'Puducherry', Mangalore: 'Mangaluru',
  Belgaum: 'Belagavi', Cawnpore: 'Kanpur', Lyallpur: 'Faisalabad', Jessore: 'Jashore', Comilla: 'Cumilla', Barisal: 'Barishal', Bogra: 'Bogura',
  Tanjore: 'Thanjavur', Hubli: 'Hubballi', Gulbarga: 'Kalaburagi', Bijapur: 'Vijayapura', Vizag: 'Visakhapatnam', Waltair: 'Visakhapatnam',
  Patliputra: 'Patna', Pataliputra: 'Patna', Indraprastha: 'Delhi', 'New Delhi': 'Delhi',
  Kantipur: 'Kathmandu', Amdavad: 'Ahmedabad', Trichy: 'Tiruchirappalli', Tiruchi: 'Tiruchirappalli', Pondy: 'Puducherry',
};
/** what a lens answers, for the search ("wettest" finds Rainfall) */
const LENS_WORDS: Record<string, string[]> = {
  rainfall: ['rain', 'precipitation', 'wettest', 'driest', 'wet', 'dry', 'mawsynram', 'cherrapunji'], monsoon: ['monsoon rain', 'rainy season'],
  elevation: ['height', 'altitude', 'mountains', 'highest', 'relief', 'himalaya'], heat: ['hottest', 'temperature', 'hot', 'summer'],
  density: ['population', 'people', 'crowded', 'densest'], literacy: ['education', 'reading', 'schooling', 'literate'], religion: ['faith', 'hindu', 'muslim', 'buddhist', 'christian', 'sikh'],
  gdp_pc: ['wealth', 'rich', 'richest', 'income', 'poverty', 'poorest'], gdp: ['economy', 'output'], lights: ['night', 'electricity at night'], forest: ['trees', 'forests', 'jungle', 'woods'],
  language: ['languages', 'tongue', 'spoken'], hazard: ['danger', 'risk', 'floods', 'disasters'], quakes: ['earthquake', 'seismic'], cyclones: ['storms', 'hurricanes'],
  urban: ['cities', 'urbanisation', 'urban'], lifeexp: ['life expectancy', 'health', 'longevity'], hdi: ['development', 'human development index'], sex_ratio: ['women', 'gender'],
  women_lit_gap: ['women', 'gender', 'girls'], great_people: ['famous people', 'notable people'], city_age: ['oldest', 'ancient', 'founded'], protected: ['national parks', 'reserves'],
  crops: ['agriculture', 'farming', 'rice', 'wheat'], power: ['energy', 'power plants'], research: ['science', 'universities'], wildlife: ['animals', 'tigers'], wild_flagship: ['animals', 'tigers', 'elephants'],
};

/** edit distance (Damerau–Levenshtein, adjacent swaps) of a query against a name, also against each of the
 *  name's words and against its first letters (typing "Kathmandoo" or half-typed "Banglo"); capped at max + 1 */
function nearMiss(q: string, n: string, max: number): number {
  let best = osa(q, n, max);
  if (best <= max) return best;
  if (n.includes(' ')) for (const w of n.split(/[^a-z0-9]+/)) if (w.length >= 4 && Math.abs(w.length - q.length) <= max) best = Math.min(best, osa(q, w, max));
  if (n.length > q.length + 1) for (const L of [q.length, q.length + 1]) best = Math.min(best, osa(q, n.slice(0, L), max));
  return best;
}

function osa(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  if (a === b) return 0;
  const m = a.length, n = b.length;
  let pp = new Array<number>(n + 1), p = new Array<number>(n + 1), c = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) p[j] = j;
  for (let i = 1; i <= m; i++) {
    c[0] = i;
    let lo = c[0];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, pp[j - 2] + 1);
      c[j] = v;
      if (v < lo) lo = v;
    }
    if (lo > max) return max + 1;
    [pp, p, c] = [p, c, pp];
  }
  return p[n];
}
const DEFAULT_PEDIA_ICON: Record<string, string> = { great_people: '⭐', cuisine: '🍛', arts: '🎭', crafts: '🧵', sports: '🏏', famous: '🏷️', architecture: '🕌', empires: '👑', history: '📜', mountains: '🏔️', wildlife: '🐅', languages: '🗣️', impact: '🌍', cities: '🏙️' };

/** whose borders are drawn, under the small map: "Borders: as they stand today" */
function badgeOf(name = 'As they stand today') { const n = plainLabel(name); return `Borders: ${n[0].toLowerCase()}${n.slice(1)}`; }

function titleCase(k: string) {
  return k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
void layerColor;
