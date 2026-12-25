// Phones: one round button that brings the whole land back, there only when it is not in view. For a few seconds
// after it was used it offers the way back to where one was.
import type { App } from './app';
import { bus } from '../state';
import { $ } from './dom';

const HOME = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 11.5 12 5l8 6.5M6.5 10v8.5h11V10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const BACK = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 6 4.5 10.5 9 15M5 10.5h9a5 5 0 0 1 0 10h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function installWayHome(app: App) {
  const b = document.createElement('button');
  b.id = 'way-home'; b.type = 'button'; b.hidden = true;
  const area = $('#lens-area');
  area.insertBefore(b, area.firstChild);
  let from: { x: number; y: number; s: number } | null = null, until = 0, shown = '', next = 0;
  const show = (k: '' | 'home' | 'back') => {
    if (k === shown) return;
    shown = k; b.hidden = !k;
    if (k) { b.innerHTML = k === 'home' ? HOME : BACK; const t = k === 'home' ? 'See the whole land' : 'Back to where you were'; b.title = t; b.setAttribute('aria-label', t); }
  };
  const look = () => {
    const now = performance.now();
    if (now < next) return;
    next = now + 120;
    if (app.onboarding.active || app.tour.active) { show(''); return; }
    const home = app.atHome();
    if (home) { show(from && now < until ? 'back' : ''); if (now >= until) from = null; } else if (!app.map.anim) show('home');
  };
  bus.on('frame', look);
  window.setInterval(look, 500);
  b.onclick = () => {
    if (shown === 'back' && from) { const f = from; from = null; until = 0; void app.map.flyTo(f.x, f.y, f.s, 700); show(''); return; }
    from = { ...app.map.cam }; until = performance.now() + 6700;
    void app.home(700);
  };
}
