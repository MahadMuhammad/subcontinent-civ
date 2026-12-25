// When to paint the map by day, dusk or night. In 'auto' the land follows the real sun: a new sky every ten minutes
// while the sun rises or sets somewhere on the map, and nothing at all for the rest of the day and night. A change
// dissolves in while the map is at rest, never during a drag or a flight.
//   - a first visit is all day, whatever the hour; from the second visit on the map follows the time
//   - the visitor's own choice (Layers) comes before both and is remembered
//   - films, tours, the homecoming and Places I've been (where city lights would pass for marks) always get day; so
//     does automation, unless it sets a light itself
import { reducedMotion, automatedBrowser, storeGet, storeSet } from '../ui/prefs';
import { Sky, skyKey } from './night';
import type { MapView } from './map';

export type LightChoice = 'auto' | 'day' | 'night';
const HOLD_DAY = ['ob-on', 'ix-film', 'ix-title-on', 'ix-cta', 'tour-on', 'home-on', 'been-on'];
const IST = 5.5 * 3600000, HALF_HOUR = 1800000;
const CHOICE = 'scc.light.v1', CAME = 'scc.came.v1';

/** Is this a first visit? It lasts until the site has been left alone for half an hour, over reloads and tabs. Without
 *  storage every visit is a first one. */
function firstVisit(): boolean {
  const v = storeGet(CAME), now = Date.now();
  if (v === 'back') return false;
  // here before this was kept: they have seen a film
  const old = v === null ? storeGet('scc.onboarded.v1') === '1' : now - Number(v) > HALF_HOUR;
  storeSet(CAME, old ? 'back' : String(now));
  return !old;
}

export class Daylight {
  /** set by code (films, tests): beats everything else */
  private forced: 'day' | number | null = null;
  private chosen: LightChoice | null = null;
  private first = false;
  private key = 'day';
  private cam = '';
  /** called when the light of the map has changed */
  onChange: () => void = () => {};

  constructor(private map: MapView) {
    if (automatedBrowser() || (window as unknown as { __sccCine?: boolean }).__sccCine) this.forced = 'day';
    const c = storeGet(CHOICE);
    if (c === 'auto' || c === 'day' || c === 'night') this.chosen = c;
    this.first = firstVisit();
    setInterval(() => this.tick(), 2000);
    // a film or tour begins: day at once. It ends: do not wait for the next tick
    new MutationObserver(() => { if (this.forced === null && (!this.hold() || this.key !== 'day')) this.tick(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  get mode(): 'auto' | 'day' | number { return this.forced ?? 'auto'; }
  set mode(v: 'auto' | 'day' | number) {
    if (v !== 'auto' && v !== 'day' && !Number.isFinite(v)) return;
    this.forced = v === 'auto' ? null : v;
    this.apply(this.want(), false);
  }

  /** what the visitor sees selected. On a first visit that is the day they are looking at */
  get choice(): LightChoice { return this.chosen ?? (this.first ? 'day' : 'auto'); }
  set choice(v: LightChoice) {
    this.chosen = v;
    storeSet(CHOICE, v);
    this.forced = null;
    this.apply(this.want(), true);
  }

  darkAt(x: number, y: number) {
    const st = this.map.style.lens;
    if (st) return st.lens.key === 'lights' ? 1 : 0;
    return this.map.painter.sky?.dark(x, y) ?? 0;
  }

  private hold() {
    const b = document.body.classList;
    // driven from outside (window.civ): the stable look, unless the visitor has chosen
    if (!this.chosen && (window as unknown as { __civApp?: { automated?: boolean } }).__civApp?.automated) return true;
    return HOLD_DAY.some((c) => b.contains(c));
  }
  private want(): string {
    const m = this.forced;
    if (m === 'day' || (m === null && this.hold())) return 'day';
    if (m === null) return this.choice === 'auto' ? skyKey(this.map.d, Date.now()) : this.choice;
    // an hour of Indian time is taken on today's date
    return String(m >= 1e6 ? m : Math.floor((Date.now() + IST) / 86400000) * 86400000 - IST + m * 3600000);
  }
  private tick() {
    if (document.hidden) return;
    if (this.first && storeGet(CAME) !== 'back') storeSet(CAME, String(Date.now()));
    if (this.forced !== null) return;
    const k = this.want(), c = this.map.cam, at = `${c.x},${c.y},${c.s}`, still = at === this.cam;
    this.cam = at;
    if (k !== this.key && (still || k === 'day')) this.apply(k, true);
  }
  private apply(k: string, soft: boolean) {
    if (k === this.key) return;
    this.key = k;
    if (soft && !this.map.style.lens) this.map.crossfade(reducedMotion() ? 1 : 1200);
    this.map.painter.sky = k === 'day' ? null : k === 'night' ? Sky.midnight() : new Sky(+k);
    if (!this.map.style.lens) this.map.setStyle({}); else this.map.painter.invalidate();
    this.onChange();
  }
}
