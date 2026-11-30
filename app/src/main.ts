import '@fontsource/cinzel/latin-600.css';
import '@fontsource/cinzel/latin-ext-600.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/cinzel/latin-ext-700.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-ext-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-ext-600.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/cormorant-garamond/latin-ext-500-italic.css';
import '@fontsource/cormorant-garamond/latin-600-italic.css';
import '@fontsource/cormorant-garamond/latin-ext-600-italic.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-ext-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-ext-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/latin-ext-700.css';
import '@fontsource/inter/latin-800.css';
import '@fontsource/inter/latin-ext-800.css';
import './style.css';

import { Data, params } from './data';
import { installAPI } from './api';
import { App } from './ui/app';
import { MONSOON_LENS_KEY } from './ui/monsoon';
import { $, tween } from './ui/dom';
import type { App as AppT } from './ui/app';

let app: App | null = null;
let resolveReady!: () => void;
let rejectReady!: (e: unknown) => void;
const ready = new Promise<void>((res, rej) => { resolveReady = res; rejectReady = rej; });
ready.catch(() => {});
installAPI(() => app, ready);

async function boot() {
  const bar = $('#load-bar'), label = $('#load-label');
  const fonts = Promise.all([
    '700 12px Cinzel', '600 12px Cinzel', '500 12px "Cormorant Garamond"', 'italic 600 12px "Cormorant Garamond"',
    '400 12px Inter', '600 12px Inter', '700 12px Inter', '800 12px Inter',
  ].map((f) => document.fonts.load(f).catch(() => null)));
  const d = new Data();
  await d.load((f, l) => { bar.style.width = (f * 100).toFixed(1) + '%'; label.textContent = l; });
  await fonts;
  label.textContent = 'Drawing the map…';
  app = new App(d);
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
  if (params.get('panel') === 'help') app.openHelp();
  if (params.get('era')) app.eras.setYear(+params.get('era')!);
  if (params.get('pedia')) app.pedia.open(params.get('pedia'));
  // wow: monsoon month / onset, comparison, tour deep links
  if (params.get('lens') === MONSOON_LENS_KEY && (params.get('month') || params.get('onset'))) await app.monsoon.enter(params.get('month') ? +params.get('month')! : null, params.get('onset') === '1' ? 'onset' : 'rain');
  if (params.get('compare')) { const [a, b] = params.get('compare')!.split(','); const A = app.compare.parse(a), B = app.compare.parse(b); if (A && B) app.compare.open(A, B); }
  await app.map.idle();
  bar.style.width = '100%';
  const ld = $('#loading');
  ld.classList.add('done');
  const deep = ['view', 'city', 'advisor', 'explorer', 'panel', 'pedia', 'era', 'compare', 'tour', 'lens'].some((k) => params.has(k));
  const hideUI = params.get('ui') === '0';
  if (!deep && !hideUI) await reveal(app, ld);
  else await tween(350, (t) => { ld.style.opacity = String(1 - t); });
  ld.remove();
  resolveReady();
  if (hideUI) return;
  const A = app;
  // first impression: "Take the tour" and a first "Did you know?" fact (unless automation took over)
  await Promise.all([A.tour.ensure(), A.facts.ensure()]);
  if (A.automated) return;
  if (params.get('tour') != null && A.tour.available) { A.tour.start(Math.max(0, (+params.get('tour')! || 1) - 1)); return; }
  const narrow = window.innerWidth <= 820;
  if (!deep && A.tour.available) A.showWelcome();
  if (A.facts.available) {
    // phones: the fact card waits until the welcome card is gone (both sit above the dock)
    if (narrow && !deep && A.tour.available) {
      const w = $('#welcome');
      const mo = new MutationObserver(() => { if (w.hidden) { mo.disconnect(); if (!A.automated && !A.tour.active) setTimeout(() => A.facts.show(), 400); } });
      mo.observe(w, { attributes: true, attributeFilter: ['hidden'] });
    } else setTimeout(() => { if (!A.automated && !A.tour.active) A.facts.show(); }, deep ? 1500 : 900);
  }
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
  console.error(e);
  $('#load-label').textContent = 'Failed to load map data: ' + (e?.message || e);
  rejectReady(e);
});
