// Fonts: the per-weight files declare each subset with its unicode-range, so a browser fetches only the
// subsets the text on screen uses (Latin; Latin Extended only for names with diacritics). The
// latin-*/latin-ext-* files used before had no unicode-range, so every weight downloaded both (~440 kB).
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import '@fontsource/cormorant-garamond/600-italic.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import './style.css';

import { Data, DataLoadError, params, type LatePart } from './data';
import { installAPI } from './api';
import { initAnalytics } from './analytics';
import { App } from './ui/app';
import { MONSOON_LENS_KEY } from './ui/monsoon';
import { $, tween } from './ui/dom';
import { state } from './state';
import { makeLensScale } from './lens';
import { reducedMotion } from './ui/prefs';
import { esc } from './format';
import type { App as AppT } from './ui/app';

let app: App | null = null;
let resolveReady!: () => void;
let rejectReady!: (e: unknown) => void;
const ready = new Promise<void>((res, rej) => { resolveReady = res; rejectReady = rej; });
ready.catch(() => {});
installAPI(() => app, ready);

// the script runs: the no-JS / old-browser hint in the loader (CSS-timed) stays hidden
document.documentElement.classList.add('js-boot');
const mark = (n: string) => { try { performance.mark(n); } catch { /* old browser */ } };

/** what the map needs from the browser (module scripts are already a given if we got here) */
function unsupported(): string | null {
  try {
    const c = document.createElement('canvas');
    if (!c.getContext || !c.getContext('2d')) return 'canvas';
  } catch { return 'canvas'; }
  if (typeof fetch !== 'function' || typeof ResizeObserver !== 'function' || typeof TextDecoder !== 'function' || typeof requestAnimationFrame !== 'function') return 'api';
  return null;
}

/** replace the loading screen's progress with a message (+ retry) — the page never sits on a frozen loader */
function fatal(title: string, detail: string, retry = true) {
  const ld = document.getElementById('loading');
  const inner = ld?.querySelector('.loading-inner') as HTMLElement | null;
  if (!ld || !inner) return;
  ld.classList.add('failed');
  ld.style.opacity = '1';
  inner.style.opacity = '1'; inner.style.transform = '';
  for (const sel of ['.bar', '#load-label', '.loading-sub']) { const e = inner.querySelector(sel) as HTMLElement | null; if (e) e.hidden = true; }
  inner.querySelector('.load-error')?.remove();
  const box = document.createElement('div');
  box.className = 'load-error';
  box.setAttribute('role', 'alert');
  box.innerHTML = `<p class="le-t">${esc(title)}</p><p class="le-d">${esc(detail)}</p>${retry ? '<button type="button" class="le-retry">↻ Try again</button>' : ''}`;
  inner.appendChild(box);
  const b = box.querySelector('.le-retry') as HTMLButtonElement | null;
  if (b) { b.onclick = () => location.reload(); b.focus(); }
}

/** some optional files failed: the map works, but say so (dismissible, with reload) */
function partialNotice(files: string[]) {
  const el = document.createElement('div');
  el.className = 'data-notice card ui';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>⚠ Some map data could not be loaded (${esc(files.slice(0, 4).join(', '))}${files.length > 4 ? ` +${files.length - 4}` : ''}). Parts of the map may be empty.</span>
    <button type="button" class="dn-retry">Reload</button><button type="button" class="dn-x" aria-label="Dismiss">✕</button>`;
  $('#app').appendChild(el);
  ($('.dn-retry', el) as HTMLElement).onclick = () => location.reload();
  ($('.dn-x', el) as HTMLElement).onclick = () => el.remove();
}

async function boot() {
  const bar = $('#load-bar'), label = $('#load-label');
  const why = unsupported();
  if (why) {
    fatal('This browser cannot draw the map', why === 'canvas'
      ? 'The map needs HTML canvas drawing, which is turned off or unavailable here. Try a current version of Chrome, Edge, Firefox or Safari.'
      : 'Please open the map in a current version of Chrome, Edge, Firefox or Safari.', false);
    rejectReady(new Error('unsupported browser: ' + why));
    return;
  }
  // the loading screen: a progress bar that follows the bytes received (also for assistive tech), plain words
  const barBox = bar.parentElement;
  barBox?.setAttribute('role', 'progressbar');
  barBox?.setAttribute('aria-label', 'Loading the map');
  barBox?.setAttribute('aria-valuemin', '0');
  barBox?.setAttribute('aria-valuemax', '100');
  const setProgress = (f: number, l?: string) => {
    bar.style.width = (f * 100).toFixed(1) + '%';
    barBox?.setAttribute('aria-valuenow', String(Math.round(f * 100)));
    if (l && label.textContent !== l) label.textContent = l;
  };
  // a slow connection: say so early instead of leaving a silent progress bar
  const slow = window.setTimeout(() => {
    if (document.getElementById('loading') && !document.querySelector('.load-error') && !document.querySelector('.loading-slow')) {
      label.insertAdjacentHTML('afterend', '<p class="loading-label loading-slow">Slow connection — the map is still on its way. It opens much faster next time.</p>');
    }
  }, 8000);
  const fontSet = (document as Document & { fonts?: FontFaceSet }).fonts;
  const fonts = Promise.all([
    '700 12px Cinzel', '600 12px Cinzel', '500 12px "Cormorant Garamond"', 'italic 600 12px "Cormorant Garamond"',
    '400 12px Inter', '600 12px Inter', '700 12px Inter', '800 12px Inter',
  ].map((f) => (fontSet && typeof fontSet.load === 'function' ? fontSet.load(f) : Promise.resolve(null)).catch(() => null)));
  const d = new Data();
  await d.load(setProgress);
  initAnalytics([...d.lenses.map((lens) => lens.key), 'history', MONSOON_LENS_KEY]);
  mark('civ:data');
  // a shared link to a district lens, the Explorer, a comparison or the tour needs data that otherwise
  // arrives just after the first map frame: fetch it first
  const needs = deepLinkNeeds(d);
  if (needs.length) { setProgress(0.97, 'Opening the shared view…'); await d.ensure(...needs); }
  // fonts never block the map for long (a blocked font request must not freeze the loader)
  await Promise.race([fonts, new Promise((r) => setTimeout(r, 3000))]);
  window.clearTimeout(slow);
  setProgress(0.98, 'Drawing the map…');
  app = new App(d);
  watchLateData(app);
  (window as unknown as { __civApp: App }).__civApp = app;
  if (params.get('sync') === '1') app.map.syncTiles = true;
  // initial view: ?view=x,y,zoom (zoom = CSS px per km) else whole subcontinent
  const v = (params.get('view') || '').split(',').map(Number);
  if (v.length === 3 && v.every(Number.isFinite)) app.map.setView(v[0], v[1], v[2]);
  else await app.home(0);
  if (params.get('worldview')) app.setWorldview(params.get('worldview')!);
  if (params.get('lens')) app.setLens(params.get('lens'));
  if (params.get('ui') === '0') app.setUI(false);
  if (params.get('city')) {
    const c = app.findCity(params.get('city')!);
    // a shared city link without a camera position flies to the city
    if (c && !(v.length === 3 && v.every(Number.isFinite))) app.focusCity(c, 2.6, 0);
    app.openCity(params.get('city')!);
  }
  if (params.get('advisor')) app.openAdvisor(params.get('advisor')!);
  if (params.get('explorer')) { const [x, y] = params.get('explorer')!.split(','); app.openExplorer(x, y); }
  if (params.get('panel') === 'wonders') app.openWonders();
  if (params.get('panel') === 'cities') void app.openCities();
  if (params.get('panel') === 'help') app.openHelp();
  // ?era=abc / 1e999 would otherwise jump silently to the first snapshot
  if (params.get('era')) { const y = Number(params.get('era')); if (Number.isFinite(y)) app.eras.setYear(y); }
  if (params.get('pedia')) app.pedia.open(params.get('pedia'));
  // wow: monsoon month / onset, comparison, tour deep links
  if (params.get('lens') === MONSOON_LENS_KEY && (params.get('month') || params.get('onset'))) await app.monsoon.enter(params.get('month') ? +params.get('month')! : null, params.get('onset') === '1' ? 'onset' : 'rain');
  if (params.get('compare')) { const [a, b] = params.get('compare')!.split(','); const A = app.compare.parse(a), B = app.compare.parse(b); if (A && B) app.compare.open(A, B); }
  await app.map.idle();
  mark('civ:first-frame');
  bar.style.width = '100%';
  const ld = $('#loading');
  ld.classList.add('done');
  const deep = ['view', 'city', 'advisor', 'explorer', 'panel', 'pedia', 'era', 'compare', 'tour', 'lens'].some((k) => params.has(k));
  const hideUI = params.get('ui') === '0';
  // every visit (not deep links, not ?ui=0) opens with an intro — a different one each time (ui/intro/);
  // ?intro=<id> forces one. Its "Tap to enter" gate takes over straight from the loading screen.
  const intro = !deep && !hideUI;
  const forced = params.get('intro');
  const gated = intro && app.onboarding.prelude(forced);
  if (gated) ld.style.opacity = '0';
  else if (!deep && !hideUI && !reducedMotion()) await reveal(app, ld);
  else await tween(350, (t) => { ld.style.opacity = String(1 - t); });
  ld.remove();
  mark('civ:ready');
  resolveReady();
  // the rest of the data (districts, rivers / roads / rail, feature layers) is applied as it arrives
  d.allowLate();
  if (d.failed.length) { console.warn('[data] optional files missing or unreadable:', d.failed.join(', ')); partialNotice(d.failed); }
  if (hideUI) return;
  const A = app;
  // first impression: "Take the tour" and a first "Did you know?" fact (unless automation took over)
  await Promise.all([A.tour.ensure(), A.facts.ensure()]);
  if (A.automated) return;
  const tourParam = params.get('tour');
  if (tourParam != null && A.tour.available) {
    const stop = Math.max(0, (+tourParam || 1) - 1);
    A.tour.start(stop, stop === 0);
    return;
  }
  if (intro) {
    await Promise.race([A.dockReady, new Promise((r) => setTimeout(r, 4000))]);
    if (A.automated || A.tour.active) { A.onboarding.finish(false); return; }
    // skipped at the gate already: nothing left to play
    if (gated && !A.onboarding.active) return;
    await A.onboarding.start(forced);
    if (A.facts.available && !A.automated && !A.tour.active) setTimeout(() => { if (!A.automated && !A.tour.active && !A.onboarding.active) A.facts.show(); }, 1200);
    return;
  }
  if (A.facts.available) setTimeout(() => { if (!A.automated && !A.tour.active) A.facts.show(); }, 1500);
}

/** loading screen -> title reveal -> map: the dark cover opens from the centre while the camera
 *  descends onto the subcontinent and the title rises away (rAF-timed, ~1.9 s; a click skips ahead) */
async function reveal(app: App, ld: HTMLElement) {
  const inner = $('.loading-inner', ld), bg = $('.loading-bg', ld), h1 = $('h1', ld);
  const fadeEls = [$('.bar', ld), $('#load-label', ld), $('.loading-sub', ld)].filter(Boolean) as HTMLElement[];
  const m = app.map;
  const { x, y, s } = m.cam;
  m.setView(x, y + 60 / s, s * 0.78);
  let skip = false;
  const onSkip = () => { skip = true; };
  ld.addEventListener('pointerdown', onSkip, { once: true });
  ld.classList.add('revealing');
  const fly = m.flyTo(x, y, s, 1900);
  const R = Math.hypot(window.innerWidth, window.innerHeight) * 0.62;
  await new Promise<void>((resolve) => {
    let t0: number | null = null;
    const step = (ts: number) => {
      if (t0 === null) t0 = ts;
      const t = skip ? 1 : Math.min(1, (ts - t0) / 1900);
      const ease = (a: number, b: number) => { const u = Math.max(0, Math.min(1, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
      for (const el of fadeEls) el.style.opacity = String(1 - ease(0, 0.18));
      // golden light sweeps across the title, which grows a little and then lifts away
      h1.style.backgroundPosition = `${(1 - ease(0.05, 0.55)) * 100}% 0`;
      const lift = ease(0.55, 0.95);
      inner.style.transform = `translateY(${-lift * 46}px) scale(${1 + ease(0.05, 0.6) * 0.08 - lift * 0.06})`;
      inner.style.opacity = String(1 - lift);
      // the cover opens as a widening circle with a soft gold rim
      const r = ease(0.22, 0.92) * R;
      const mask = `radial-gradient(circle at 50% 48%, transparent ${r.toFixed(0)}px, rgba(0,0,0,0.85) ${(r + 90).toFixed(0)}px, #000 ${(r + 220).toFixed(0)}px)`;
      bg.style.webkitMaskImage = mask; bg.style.maskImage = mask;
      bg.style.opacity = String(1 - ease(0.8, 1));
      if (t < 1) requestAnimationFrame(step); else resolve();
    };
    requestAnimationFrame(step);
  });
  if (skip) m.flyTo(x, y, s, 0);
  await fly;
}

boot().catch((e) => {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (e instanceof DataLoadError) {
    console.warn('[boot]', e.message);
    fatal('The map data could not be loaded', `${offline ? 'You seem to be offline. ' : ''}${e.files.join(' and ')} did not arrive intact. Check your connection and try again.`);
  } else {
    console.error(e);
    fatal('Something went wrong while drawing the map', `${offline ? 'You seem to be offline. ' : ''}Reloading usually fixes it. (${String(e?.message || e).slice(0, 160)})`);
  }
  rejectReady(e);
});
