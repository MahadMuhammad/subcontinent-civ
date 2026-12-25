// "One more door": at most one question about somewhere near, on a city page and at the end of the tour. It uses the
// lines of ui/places.ts and nothing else: where none is near and new, there is no door.
//
// For panels.ts: `out.push(doorHTML(c))` is the whole block, or '' when there is none. It needs no other wiring: the
// click is handled here (startDoors, called once by ui/today.ts).
import type { App } from './app';
import type { City } from '../types';
import { esc } from '../format';
import { icon } from './icons';
import { roundKm, windFrom } from './place';
import { PLACES, placeById, placeOfDay, placeXY, type Place } from './places';

/** nearer than this is the city itself; farther is not "near" */
const MIN_KM = 25, MAX_KM = 650;

export interface Door { place: Place; km: number; wind: string }

/** the nearest place this visitor has not been shown, or null. The first city opened in a visit gets the nearest;
 *  after that a place across a border is preferred when it is not much farther. */
export function doorFor(a: App, city: City): Door | null {
  const today = placeOfDay();
  const near = PLACES
    .filter((p) => !a.today.wasShown(p) && p !== today)
    .map((p) => { const [x, y] = placeXY(a.d, p); return { place: p, km: Math.hypot(x - city.x, y - city.y), wind: windFrom(city.x, city.y, x, y) }; })
    .filter((o) => o.km >= MIN_KM && o.km <= MAX_KM)
    .sort((a, b) => a.km - b.km);
  if (!near.length) return null;
  if (first == null) first = city.id;
  if (first !== city.id) {
    const over = near.find((o) => countryOf(a, o.place) !== city.country && o.km < near[0].km * 1.6 + 60);
    if (over) return over;
  }
  return near[0];
}
let first: number | null = null;

function countryOf(app: App, p: Place): string | undefined {
  if (p.open.type === 'city') return app.d.cityById.get(p.open.id)?.country;
  return app.d.wonders.find((w) => w.id === p.open.id)?.country as string | undefined;
}

export function doorHTML(city: City): string {
  const o = app && doorFor(app, city);
  if (!o) return '';
  return `<button type="button" class="door" data-door="${o.place.id}" data-from="${city.id}"><small>${roundKm(o.km)} km ${o.wind} of here</small>
    <span>${esc(o.place.line)}</span><b>Where is it? <i aria-hidden="true">→</i></b></button>`;
}

/** the tour's last stop looks at all seven countries, so it asks today's question instead of one nearby */
export function tourDoorHTML(app: App): string {
  const p = placeOfDay();
  if (app.today.wasShown(p)) return '';
  return `<button type="button" class="door" data-door="${p.id}"><small>One question before you go</small><span>${esc(p.line)}</span><b>Point to it <i aria-hidden="true">→</i></b></button>`;
}

/** The tour, offered once more in words at the foot of a city page: until it has been on the screen once, or the tour
 *  has been taken. Never a pop-up. */
const ASKED = 'scc.tour.asked.v1';
let asked = false;
try { asked = !!localStorage.getItem(ASKED); } catch { /* private window: asked once a visit */ }
export function tourAskHTML(): string {
  if (asked || !app?.tour.available || app.tour.active) return '';
  queueMicrotask(watchAsk);
  return `<div class="tour-ask"><p>There are seven countries on this map.</p><button type="button" class="ctl" data-tour-ask>${icon('play')}See them all on the tour</button></div>`;
}
export function tourAsked() { asked = true; try { localStorage.setItem(ASKED, '1'); } catch { /* as above */ } }
let watch: IntersectionObserver | null = null;
function watchAsk() {
  const el = document.querySelector('.tour-ask');
  if (!el || typeof IntersectionObserver !== 'function') return;
  watch?.disconnect();
  watch = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { watch?.disconnect(); tourAsked(); } }, { threshold: 0.9 });
  watch.observe(el);
}

let app: App | null = null;
export function startDoors(a: App) {
  app = a;
  document.addEventListener('click', (e) => {
    if ((e.target as HTMLElement | null)?.closest?.('[data-tour-ask]')) { void a.tour.start(0, true); return; }
    const b = (e.target as HTMLElement | null)?.closest?.('[data-door][data-from]') as HTMLElement | null;
    if (!b) return;
    const p = placeById(+b.dataset.door!), c = a.d.cityById.get(+b.dataset.from!);
    if (p && c) a.today.openDoor(p, c);
  });
}
