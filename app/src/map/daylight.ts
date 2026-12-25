// When to paint the map by day, dusk or night. In 'auto' the land follows the real sun: a new sky every ten minutes
// while the sun rises or sets somewhere on the map, and nothing at all for the rest of the day and night. A change
// dissolves in while the map is at rest, never during a drag or a flight. Films, tours and automation always get day.
import { reducedMotion, automatedBrowser } from '../ui/prefs';
import { Sky, skyKey } from './night';
import type { MapView } from './map';

const HOLD_DAY = ['ob-on', 'ix-film', 'ix-title-on', 'ix-cta', 'tour-on'];
const IST = 5.5 * 3600000;

export class Daylight {
  private _mode: 'auto' | 'day' | number = 'auto';
  private key = 'day';
  private cam = '';

  constructor(private map: MapView) {
    const w = window as unknown as { __sccCine?: boolean };
    if (automatedBrowser() || w.__sccCine) this._mode = 'day';
    setInterval(() => this.tick(), 2000);
    // a film or tour begins or ends: do not wait for the next tick
    new MutationObserver(() => { if (this._mode === 'auto' && (this.hold() ? this.key !== 'day' : true)) this.tick(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  get mode() { return this._mode; }
  set mode(v: 'auto' | 'day' | number) {
    if (v !== 'auto' && v !== 'day' && !Number.isFinite(v)) return;
    this._mode = v;
    this.apply(this.want(), false);
  }

  darkAt(x: number, y: number) {
    const st = this.map.style.lens;
    if (st) return st.lens.key === 'lights' ? 1 : 0;
    return this.map.painter.sky?.dark(x, y) ?? 0;
  }

  private hold() {
    const b = document.body.classList;
    return HOLD_DAY.some((c) => b.contains(c)) || !!(window as unknown as { __civApp?: { automated?: boolean } }).__civApp?.automated;
  }
  private want(): string {
    const m = this._mode;
    if (m === 'day' || (m === 'auto' && this.hold())) return 'day';
    if (m === 'auto') return skyKey(this.map.d, Date.now());
    // an hour of Indian time is taken on today's date
    return String(m >= 1e6 ? m : Math.floor((Date.now() + IST) / 86400000) * 86400000 - IST + m * 3600000);
  }
  private tick() {
    if (this._mode !== 'auto' || document.hidden) return;
    const k = this.want(), c = this.map.cam, at = `${c.x},${c.y},${c.s}`, still = at === this.cam;
    this.cam = at;
    if (k !== this.key && (still || k === 'day')) this.apply(k, true);
  }
  private apply(k: string, soft: boolean) {
    if (k === this.key) return;
    this.key = k;
    if (soft && !reducedMotion()) this.map.crossfade(1200);
    // 'night': any moment of full night will do
    this.map.painter.sky = k === 'day' ? null : k === 'night' ? new Sky(Date.now()) : new Sky(+k);
    if (!this.map.style.lens) this.map.setStyle({}); else this.map.painter.invalidate();
  }
}
