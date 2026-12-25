// The one question about statistics: may a visit be counted? One quiet line, once, at the earliest after the visitor has
// opened a place of their own and come to rest; never over a film, a homecoming or anything else. Yes and no weigh
// the same. Nothing is counted before a yes, and leaving it unanswered is a no. The same choice lives in Civilopedia, About.
import type { App } from './app';
import { canAskToCount, chooseCounting } from '../analytics';
import { storeGet, storeSet } from './prefs';
import { leave } from './dom';
import './ask.css';

const ASKED = 'scc.asked.count.v1';
/** ms without a touch, key or wheel before it may appear; how long it waits for an answer */
const REST = 4000, STAY = 45000;

/** `sent`: the visitor came for a place somebody sent, which is not yet one of their own */
export function waitToAsk(app: App, sent = false) {
  if (!canAskToCount() || storeGet(ASKED)) return;
  let last = performance.now(), opens = sent ? -1 : 0, seen = '';
  const touch = () => { last = performance.now(); };
  const kinds = ['pointerdown', 'keydown', 'wheel'] as const;
  for (const k of kinds) window.addEventListener(k, touch, { capture: true, passive: true });
  const timer = window.setInterval(() => {
    const b = document.body.classList, wide = window.innerWidth > 1100;
    const film = app.onboarding.active || app.tour.active, coming = app.homecoming.active;
    if (film || coming) last = performance.now();
    if (film) return;
    if (app.panel === 'city' || app.panel === 'town') {
      const k = `${app.panel}:${app.panelKey ?? ''}`;
      if (k !== seen) { seen = k; opens++; last = performance.now(); }
    }
    const a = document.activeElement;
    const busy = coming || document.hidden || app.automated || (!!app.panel && !wide) || !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)
      || ['pedia-open', 'cmp-open', 'cmp-picking', 'today-on', 'era-on', 'monsoon-on'].some((c) => b.contains(c))
      || !!document.querySelector('#menu:not([hidden]), #search-results:not([hidden]), .fact-card:not([hidden]), .slip:not([hidden]), .been-card, .send-wrap, .spot-ask');
    if (opens < 1 || busy || performance.now() - last < REST) return;
    window.clearInterval(timer);
    for (const k of kinds) window.removeEventListener(k, touch, { capture: true });
    if (canAskToCount()) ask(app); // (they may have found the switch in the meantime)
  }, 500);
}

function ask(app: App) {
  storeSet(ASKED, '1');
  const el = document.createElement('div');
  el.className = 'count-ask card ui';
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', 'A question about statistics');
  el.innerHTML = `<p>May we count how the map is used? This uses Google Analytics and its cookies. <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">How Google uses this data</a></p>
    <div><button type="button" data-a="1">Yes</button><button type="button" data-a="0">No</button></div>`;
  document.getElementById('app')!.appendChild(el);
  document.body.classList.add('count-on');
  app.announce('A question: may we count how the map is used? Yes or No, at the bottom of the page.');
  const close = () => { window.clearTimeout(timer); document.body.classList.remove('count-on'); leave(el); };
  const timer = window.setTimeout(close, STAY);
  el.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    chooseCounting(b.dataset.a === '1');
    close();
  });
}
