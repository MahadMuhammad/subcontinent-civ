#!/usr/bin/env node
// Deterministic frame capture for the Subcontinent Civ trailer.
//   node capture.cjs [--out frames] [--from SEC] [--to SEC] [--stride N] [--shots a,b] [--url URL] [--scale K] [--timeline]
// Size: a shot list may set view = { w, h, dpr } (the page's own size and its pixel density; default 1920x1080 at 1).
// --scale 0.5 keeps the layout and halves the pixels (rough cuts). --timeline only writes build/timeline_<cut>.json.
// A shot list with films: true (shots_feed.cjs, shots_full.cjs) is drawn with overlay/films.js; see README.md.
// Loads the built app (served by make_trailer.sh on 127.0.0.1:$TRAILER_PORT, default 5180) in headless Chromium with a fake clock, injects the
// trailer overlay (overlay/overlay.js + css) and renders every frame of shots.cjs:
// per frame -> civ.flyTo(x,y,z,0) + overlay.set(t) + clock.runFor(1000/30) + JPEG screenshot.
const fs = require('fs');
const path = require('path');
// Playwright: a global/NODE_PATH install, else the copy pinned in app/package.json (app/node_modules)
const { chromium } = (() => {
  try { return require('playwright'); } catch (e) {
    try { return require(require.resolve('playwright', { paths: [path.join(__dirname, '..', 'app')] })); } catch (e2) {
      console.error('playwright not found: run `cd app && pnpm install --frozen-lockfile && pnpm exec playwright install chromium`');
      process.exit(1);
    }
  }
})();
// TRAILER_CUT=suspense -> shots_suspense.cjs / build/timeline_suspense.json (default: shots.cjs)
const CUT = process.env.TRAILER_CUT && process.env.TRAILER_CUT !== 'main' ? process.env.TRAILER_CUT : '';
const S = require(CUT ? `./shots_${CUT}.cjs` : './shots.cjs');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const OUT = path.resolve(__dirname, opt('out', 'frames'));
const FROM = +opt('from', 0), TO = +opt('to', 1e9), STRIDE = +opt('stride', 1);
const ONLY = opt('shots', '') ? new Set(opt('shots').split(',')) : null;
const URL = opt('url', `http://127.0.0.1:${process.env.TRAILER_PORT || 5180}/?sync=1`);
const FPS = S.FPS, DT = 1000 / FPS;
const fr = (t) => Math.round(t * FPS); // hard cuts, words and pictures change on the same frame
const V = S.view || { w: 1920, h: 1080, dpr: 1 }, SCALE = +opt('scale', 1);
const W = V.w, H = V.h;
const STEP = S.films ? STRIDE : 1;   // the films' clock follows the film, also when frames are skipped

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const EASE = {
  linear: (u) => u,
  inOut: (u) => { u = clamp(u); return u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; },
  out: (u) => 1 - Math.pow(1 - clamp(u), 2.2),
  sine: (u) => (1 - Math.cos(Math.PI * clamp(u))) / 2,
};
function camAt(shot, t) {
  const c = shot.cam; const c0 = c.t0 ?? shot.t0, c1 = c.t1 ?? shot.t1;   // rewind cut: a move may start later (cam.t0)
  const u0 = c.t0 != null || c.t1 != null ? clamp((t - c0) / (c1 - c0)) : (t - shot.t0) / (shot.t1 - shot.t0);
  const u = c.ease === 'linear' ? u0 : EASE[c.ease || 'inOut'](clamp(u0));
  const [x0, y0, z0] = c.from, [x1, y1, z1] = c.to;
  const z = Math.exp(Math.log(z0) + (Math.log(z1) - Math.log(z0)) * u);
  let x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
  if (c.panelPx) x += c.panelPx / z; // keep the subject left of the side panel
  return [x, y, z];
}
function keyed(arr, t, dflt = 0) { // piecewise-linear [[t,v],...]
  if (!arr || !arr.length) return dflt;
  if (t <= arr[0][0]) return arr[0][1];
  for (let i = 1; i < arr.length; i++) if (t <= arr[i][0]) {
    const [ta, va] = arr[i - 1], [tb, vb] = arr[i]; return va + (vb - va) * (t - ta) / (tb - ta);
  }
  return arr[arr.length - 1][1];
}
function keyedV(arr, t) { // piecewise-linear [[t, a, b, ...], ...] -> [a, b, ...] (rewind cut: driftView)
  if (!arr || !arr.length) return null;
  const n = arr[0].length - 1;
  return Array.from({ length: n }, (_, i) => keyed(arr.map((k) => [k[0], k[i + 1]]), t));
}
function stateAt(shot, t) { // desired app state (lens / worldview / yields / layers) at time t
  const st = { lens: shot.setup.lens ?? null, era: shot.setup.era ?? null, monsoon: shot.setup.monsoon ?? null, worldview: shot.setup.worldview || 'defacto', yields: !!shot.setup.yields, layers: { ...(shot.setup.layers || {}) } };
  for (const ch of shot.changes || []) if (t >= ch.at - 1e-6) {
    if ('lens' in ch) st.lens = ch.lens;
    if ('era' in ch) st.era = ch.era;
    if ('monsoon' in ch) st.monsoon = ch.monsoon;
    if ('worldview' in ch) st.worldview = ch.worldview;
    if ('yields' in ch) st.yields = ch.yields;
    if (ch.layers) Object.assign(st.layers, ch.layers);
  }
  return st;
}
const allItems = S.shots.flatMap((s) => s.items || []);
allItems.forEach((it, i) => { it.id = i; });
const { smooth } = require('./films.cjs');
if (S.gold) { // the gold titles change on the very frame on which the picture changes
  const snap = (t) => Math.round(t * FPS) / FPS - 1e-4;
  for (const it of allItems) {
    if (['title', 'count', 'lamp', 'points', 'iris', 'ring'].includes(it.type)) continue;
    it.t0 = snap(it.t0); it.t1 = snap(it.t1);
    if (it.steps) it.steps = it.steps.map(([t, ...s]) => [snap(t), ...s]);
    if (it.tw) it.tw = it.tw.map(snap);
    if (it.pins) for (const p of it.pins) p.t = snap(p.t);
  }
}

const nTotal = Math.round(S.T_END * FPS);
function writeTimeline() {
  fs.mkdirSync(path.join(__dirname, 'build'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'build', CUT ? `timeline_${CUT}.json` : 'timeline.json'), JSON.stringify({
    fps: FPS, frames: nTotal, duration: nTotal / FPS, T_CUT: S.T_CUT, T_HIT: S.T_HIT, T_END: S.T_END, vadStart: S.vadStart, DH0: S.DH0, audio: S.audio || null, poster: S.poster ?? null,
    shots: S.shots.map((s) => ({ name: s.name, t0: +s.t0.toFixed(3), t1: +s.t1.toFixed(3), f0: Math.round(s.t0 * FPS), f1: Math.round(s.t1 * FPS) })),
  }, null, 1));
}

(async () => {
  if (args.includes('--timeline')) { writeTimeline(); return; }
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--disable-gpu-vsync', '--force-color-profile=srgb', '--hide-scrollbars'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: V.dpr * SCALE });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('[console.error]', m.text().slice(0, 200)); });
  await page.clock.install({ time: new Date(S.clock || '2026-01-01T00:00:00Z') });
  if (S.films) await page.addInitScript(() => { // names drawn on the map's canvases can be left out: __hide = a pattern
    for (const f of ['fillText', 'strokeText']) {
      const old = CanvasRenderingContext2D.prototype[f];
      CanvasRenderingContext2D.prototype[f] = function (s, ...a) { if (!window.__hide || !window.__hide.test(s)) old.call(this, s, ...a); };
    }
    // still: the drifting land played backwards without the strike's own dark breath and flash
    const fill = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (...a) { if (!window.__still || (this.fillStyle !== '#000306' && this.globalCompositeOperation !== 'color-dodge')) fill.apply(this, a); };
  });
  await page.goto(URL);
  await page.evaluate(() => { const w = () => (window.civ ? window.civ.ready.then(() => (window.__rdy = true)) : setTimeout(w, 30)); w(); });
  for (let i = 0; i < 3000 && !(await page.evaluate(() => window.__rdy === true)); i++) await page.clock.runFor(100);
  for (const lay of S.films ? (S.gold ? ['films', 'overlay'] : ['films']) : ['overlay']) {   // gold: the big gold titles of the older cuts over the films' picture
    await page.addStyleTag({ url: `trailer/${lay}.css` });
    await page.addScriptTag({ url: `trailer/${lay}.js` });
  }
  if (S.drift) { // hook cut: the continental-drift sequence (overlay/drift.js + drift.json, drawn by the 'drift' item)
    try {
      await page.addScriptTag({ url: 'trailer/drift.js' });
      await page.evaluate(async () => { await window.SCCDrift.load('trailer/drift.json'); });
      console.log('drift loaded', await page.evaluate(() => JSON.stringify({ duration: window.SCCDrift.duration, events: window.SCCDrift.events })));
    } catch (e) { console.log('[warn] drift.js / drift.json not available, the drift sequence renders empty:', e.message.slice(0, 120)); }
  }
  await page.evaluate(async () => {
    const specs = !window.__trl ? [] : ['400 40px TrlCinzel', '600 40px TrlCinzel', '700 40px TrlCinzel', '900 40px TrlCinzel', '500 40px TrlCorm', 'italic 500 40px TrlCorm', 'italic 600 40px TrlCorm'];
    await Promise.all(specs.map((s) => document.fonts.load(s)));
    civ.setSyncTiles(true);
  });
  if (S.films) await page.evaluate(() => {
    if (window.__civApp.map.layoutWonders) window.__civApp.map.layoutWonders = () => [];      // no signs on the films' land
    window.__bare = (on) => { const m = window.__civApp.map; m.ancient = on; m.showLabels = !on; if ('film' in m) m.film = on ? { city: null, names: false } : null; m.invalidate(); };
  });
  // warm up lazily loaded features (eras.json, monsoon.json, compare) so their first use renders at once
  await page.evaluate(() => { civ.setEra && civ.setEra(1700); });
  for (let i = 0; i < 20; i++) { await page.clock.runFor(100); await page.waitForTimeout(50); }
  await page.evaluate(() => { civ.setEra && civ.setEra(null); civ.setMonsoonMonth && civ.setMonsoonMonth(7, 'onset'); });
  for (let i = 0; i < 20; i++) { await page.clock.runFor(100); await page.waitForTimeout(50); }
  if (!S.films) await page.evaluate(() => { civ.setLens(null); civ.compare && civ.compare('Dhaka', 'Mumbai'); civ.tourStep && civ.tourStep(1); });
  for (let i = 0; i < 20; i++) { await page.clock.runFor(100); await page.waitForTimeout(50); }
  await page.evaluate(() => { civ.closeCompare && civ.closeCompare(); civ.stopTour && civ.stopTour(); civ.closePanels(); civ.home(0); });
  await page.clock.runFor(500);
  console.log('app ready', JSON.stringify(await page.evaluate(() => civ.info())).slice(0, 200));
  console.log('facts', JSON.stringify(S.facts));

  // from here the films' clock stands still between frames (an installed clock also runs with real time until it is paused)
  if (S.films) await page.clock.pauseAt(await page.evaluate(() => Date.now() + 2000));

  let applied = { lens: undefined, era: null, monsoon: null, worldview: undefined, yields: undefined, layers: {} };
  async function applyState(st) {
    const calls = [];
    const mKey = (m) => (m ? `${m.m}:${m.mode || 'rain'}` : null);
    if (st.era !== applied.era) calls.push(`civ.setEra && civ.setEra(${JSON.stringify(st.era)})`);
    if (mKey(st.monsoon) !== mKey(applied.monsoon)) {
      if (st.monsoon) calls.push(`civ.setMonsoonMonth(${st.monsoon.m}, ${JSON.stringify(st.monsoon.mode || 'rain')})`);
      else applied.lens = undefined; // leaving the monthly lens: re-apply the shot's lens
    }
    if (st.lens !== applied.lens && st.era == null && !st.monsoon) calls.push(`civ.setLens(${JSON.stringify(st.lens)})`);
    if (st.worldview !== applied.worldview) calls.push(`civ.setWorldview(${JSON.stringify(st.worldview)})`);
    if (st.yields !== applied.yields) calls.push(`civ.setYields(${st.yields})`);
    const keys = new Set([...Object.keys(applied.layers), ...Object.keys(st.layers)]);
    for (const k of keys) { const on = !!st.layers[k]; if (on !== !!applied.layers[k]) calls.push(`civ.setLayer(${JSON.stringify(k)}, ${on})`); }
    if (calls.length) await page.evaluate(calls.join(';'));
    applied = { lens: st.era == null && !st.monsoon ? st.lens : applied.lens, era: st.era, monsoon: st.monsoon, worldview: st.worldview, yields: st.yields, layers: Object.fromEntries([...keys].map((k) => [k, !!st.layers[k]])) };
  }
  // ---- the films: the picture is the map alone, or the drifting land, or the site bringing somebody home
  async function filmSetup(shot) {
    const s = shot.setup || {};
    await page.evaluate(() => window.civ.driftFrame(null));
    if (await page.evaluate(() => !!window.__civApp.homecoming?.active)) { // end an arrival that is still on
      await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
      await page.clock.runFor(1500);
    }
    await page.evaluate((s) => {
      civ.closePanels(); civ.setUI(false); document.body.classList.add('flm');
      window.__still = !!s.still;
      window.__hide = s.hide ? new RegExp(s.hide) : null;
      // plain: the land by itself, without borders, squares, roads or towns
      const m = window.__civApp.map;
      window.__lines ??= [...m.style.lineLayers]; window.__maxS ??= m.maxS;
      const q = m.painter;
      for (const k of ['borders', 'relief', 'disputes', 'calm', 'flat', 'woods']) delete q[k];
      if (s.plain || s.range || s.board) q.borders = () => {};
      if (s.board) q.disputes = q.calm = () => {};
      // range: the painted mountains alone, their far edge worn soft into the dark instead of ending in steps
      window.__land ??= q.surface.landPath;
      q.surface.landPath = window.__land;
      if (s.range) {
        for (const k of ['relief', 'disputes', 'calm', 'flat', 'woods']) q[k] = () => {};
        const { d } = m, ridge = (window.__ridge ??= softEdge(d));
        q.surface.landPath = ridge;
        q.borders = (g, list, X, Y, R) => {
          const z = R / (20 / Math.sqrt(3));
          g.save(); g.setTransform(z, 0, 0, z, X(0) - d.x[0] * z, Y(0) + d.y[0] * z);
          g.globalCompositeOperation = 'destination-out'; g.lineJoin = 'round';
          for (let w = 1; w <= 18; w += 1) { g.lineWidth = w; g.strokeStyle = 'rgba(0,0,0,.12)'; g.stroke(ridge); }
          g.restore();
        };
      }
      const bare = s.plain || s.range;
      function softEdge(d) {
        const next = new Map(), S = 20 / Math.sqrt(3);
        const at = (i, k) => { const a = (Math.PI / 180) * (60 * k - 90), x = d.x[i] + Math.cos(a) * S, y = -d.y[i] + Math.sin(a) * S; return [x, y, Math.round(x) + ',' + Math.round(y)]; };
        const land = (i) => i >= 0 && !d.water[i];
        for (let i = 0; i < d.n; i++) if (land(i)) for (let k = 0; k < 6; k++) {
          const a = at(i, k), b = at(i, (k + 1) % 6), mx = (a[0] + b[0]) / 2, my = -(a[1] + b[1]) / 2;
          let out = true;
          for (let n = 0; n < 6; n++) { const j = d.neighbors[i * 6 + n]; if (land(j) && Math.hypot((d.x[i] + d.x[j]) / 2 - mx, (d.y[i] + d.y[j]) / 2 - my) < 3) out = false; }
          if (out) next.set(a[2], b);
        }
        const path = new Path2D();
        while (next.size) {
          const pts = []; let c = next.keys().next().value;
          while (next.has(c)) { const n = next.get(c); next.delete(c); pts.push(n); c = n[2]; }
          const N = pts.length, w = N < 24 ? 1 : 4, fine = [];
          const sm = pts.map((_, i) => { let x = 0, y = 0, t = 0; for (let j = -w; j <= w; j++) { const q = pts[(i + j + N * 9) % N], g = Math.exp(-(j * j) / (w * w * .5)); x += q[0] * g; y += q[1] * g; t += g; } return [x / t, y / t]; });
          // a little outward, as much as the soft edge takes away again
          const area = sm.reduce((t, p, i) => { const q = sm[(i + 1) % N]; return t + p[0] * q[1] - q[0] * p[1]; }, 0), o = N < 24 ? 0 : 9 * Math.sign(area);
          const wide = sm.map((p, i) => { const a = sm[(i + N - 2) % N], b = sm[(i + 2) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] + ((b[1] - a[1]) / l) * o, p[1] - ((b[0] - a[0]) / l) * o]; });
          wide.forEach((p, i) => { const q = wide[(i + 1) % N]; for (let u = 0; u < 5; u++) { const k = u / 5, x = p[0] + (q[0] - p[0]) * k, y = p[1] + (q[1] - p[1]) * k; const h = (f, o) => Math.sin(x * f + o) * Math.cos(y * f * 1.27 + o * 2); fine.push([x + 2.4 * h(.21, 1) + 1.3 * h(.53, 2), y + 2.4 * h(.19, 4) + 1.3 * h(.61, 5)]); } });
          fine.forEach((p, i) => (i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1]))); path.closePath();
        }
        return path;
      }
      m.maxS = bare ? 30 : window.__maxS; civ.setYields(!bare);
      if (s.board) { civ.setYields(false); m.maxS = 30; }   // the game board: fields, woods, towns and squares, but no lines, plates or numbers
      m.setStyle({ admin: !bare && !s.board, grid: !bare, improvements: !bare, lineLayers: bare || s.board ? window.__lines.filter((k) => /river/.test(k)) : window.__lines });
      window.__bare(s.era == null);
      civ.setEra(s.era ?? null); if (s.era == null) civ.setLens(s.lens ?? null); if (s.month != null) civ.setMonsoonMonth(s.month, 'onset');
    }, s);
    applied.era = s.era ?? null;
    await page.evaluate(() => { window.__civApp.map.daylight = null; });      // each picture makes its own sky
    await filmPicture(shot, shot.t0);
    await page.clock.runFor(1200);
    await page.waitForTimeout(100);
    if (s.era == null) await page.evaluate(() => window.__bare(true));
    await page.evaluate(([on, era]) => {   // towns: the towns stand on the land as drawn, still without their plates
      const m = window.__civApp.map;
      for (const k of ['layoutCities', 'drawFeatures']) delete m[k];
      if (on) { m.ancient = false; m.film = null; m.layoutCities = () => []; m.drawFeatures = () => {}; m.showLabels = false; m.invalidate(); }
      if (era) { m.layoutCities = () => []; m.invalidate(); }      // borders of another time: no plates of today's towns
    }, [!!s.towns, s.era != null && !!S.gold]);
    if (shot.home) await page.evaluate(({ insets: ins, size, bottom }) => {   // the arrival itself is the site's own; the words stand in the middle, as no page opens
      const a = window.__civApp; a.homecoming.insets = () => ins; a.automated = false; document.body.style.setProperty('--flm-home', size || 1); document.body.style.setProperty('--flm-home-b', `${bottom || 0}px`);
    }, shot.home);
    shot._done = new Set();
  }
  async function filmPicture(shot, t) {
    const era = (shot.eras || []).reduce((a, [at, y]) => (fr(t) >= fr(at) ? y : a), shot.setup?.era ?? null);
    if (era !== applied.era) { await page.evaluate((y) => { civ.setEra(y); }, era); applied.era = era; }
    const dl = shot.daylight == null ? 'day' : Array.isArray(shot.daylight) ? smooth(shot.daylight, t) : shot.daylight;
    const rings = shot.rings ? { at: shot.rings.at, r: keyed(shot.rings.keys, t, 0), n: fr(t) % 50 } : null;     // the lamps are lit as far as r km from one place
    const free = shot.home && shot._done?.has('home');      // from the frame after the arrival is asked for, the site flies by itself
    await page.evaluate(({ dl, cam, free, nolamps, rings }) => {
      const m = window.__civApp.map;
      if (rings) dl += .013 * rings.n;
      if (nolamps && dl !== 'day') dl -= .013;      // the map keeps what it drew for an hour: the hour without lamps is another one
      if (m.daylight !== dl) {
        m.daylight = dl; m.invalidate();
        const sky = m.painter.sky;
        if (sky) { delete sky.dark; delete sky.sun; }
        if (rings && sky) {
          const sun = sky.sun.bind(sky), dark = sky.dark.bind(sky), far = (x, y) => Math.max(0, Math.min(1, (rings.r - Math.hypot(x - rings.at[0], y - rings.at[1])) / 160 + .5));
          sky.dark = (x, y) => dark(x, y) * far(x, y); sky.sun = (x, y) => { const s = sun(x, y); return s + (Math.max(-8.2, s) - s) * (1 - far(x, y)); };
        }
        if (nolamps && sky) { const sun = sky.sun.bind(sky); sky.dark = () => 0; sky.sun = (x, y) => Math.max(-8.2, sun(x, y)); }   // dusk or night without the lights of the towns
      }
      if (!free) civ.flyTo(cam[0], cam[1], cam[2], 0);
      if (free) window.__civApp.automated = false;
    }, { dl, cam: camAt(shot, t), free, rings, nolamps: !!shot.setup?.range || shot.setup?.lamps === false });
    if (shot.months) { const m = shot.months.reduce((a, [at, x]) => (fr(t) >= fr(at) ? x : a), null); if (m != null && m !== applied.month) { await page.evaluate((m) => { civ.setMonsoonMonth(m, 'onset'); }, m); applied.month = m; } } else applied.month = null;
    if (shot.drift) {
      const v = keyedV(shot.driftView, t);
      await page.evaluate(([td, v]) => window.civ.driftFrame(td, v ? { zoom: v[0], dx: v[1], dy: v[2] } : undefined), [smooth(shot.drift, t), v]);
    }
  }
  async function filmFrame(shot, f) {
    const t = f / FPS;
    await filmPicture(shot, t);
    if (shot.home && fr(t) >= fr(shot.home.at) && !shot._done.has('home')) {
      shot._done.add('home');
      // the place is asked for as a visitor asks: typed in the search box, then Enter
      await page.evaluate((city) => { window.__civApp.automated = false; const i = document.querySelector('#search-input'); i.value = city; i.dispatchEvent(new Event('input', { bubbles: true })); }, shot.home.city);
      await page.clock.runFor(200); await page.waitForTimeout(80);
      await page.evaluate(() => document.querySelector('#search-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
      await page.waitForTimeout(1500);      // real time, not film time: the place's history is a file that has to arrive
    }
    if (shot.home) await page.evaluate(() => { const m = window.__civApp.map; if (!m.ancient) window.__bare(true); });   // no plates come back at its end
    const items = allItems.filter((it) => fr(t) >= fr(it.t0) && fr(t) < fr(it.t1));
    const own = new Set(['title', 'count', 'lamp', 'points', 'iris', 'ring']), black = keyed(shot.black, t, 0), dim = keyed(shot.dim, t, 0), cam = camAt(shot, t);
    await page.evaluate(([t, st, w]) => window.__flm.set(t, st, w), [t, { items: items.filter((it) => own.has(it.type)), cam, black: S.gold ? 0 : black, dim: S.gold ? 0 : dim }, V.w * V.dpr]);
    if (S.gold) await page.evaluate(([t, st]) => window.__trl.set(t, st), [t, { items: items.filter((it) => !own.has(it.type)), cam, black, dim,
      flash: keyed(shot.flash, t, 0), fog: keyed(shot.fog, t, 0), bars: keyed(shot.bars, t, 0), tilt: keyed(shot.tilt, t, 0), tiltZ: keyed(shot.tiltZ, t, 0), vig: 1 }]);
    await page.clock.runFor(DT * STEP * (shot.home ? shot.home.speed || 1 : 1));
    return page.screenshot({ type: 'jpeg', quality: SCALE < 1 ? 88 : 97 });
  }

  async function setupShot(shot) {
    if (S.films) return filmSetup(shot);
    const s = shot.setup;
    if (S.appDrift) await page.evaluate(() => window.civ.driftFrame && window.civ.driftFrame(null)); // hook cut: clear the app's drift layer
    // panels / tour / compare can change the lens or worldview behind our back: re-apply everything
    applied = { ...applied, lens: undefined, worldview: undefined, yields: undefined };
    const p = s.panel;
    let js = `civ.closeCompare && civ.closeCompare(); civ.hideFact && civ.hideFact(); if (civ.tourState && civ.tourState().active) civ.stopTour(); civ.closePanels(); civ.setUI(${!!s.ui});`;
    if (p && p.type === 'compare') js += `civ.compare(${JSON.stringify(p.a)}, ${JSON.stringify(p.b)});`;
    if (p && p.type === 'tour') js += `civ.tourStep(${p.i});`;
    if (p && p.type === 'fact') js += `civ.showFact(${p.i});`;
    if (p && p.type === 'city') js += `civ.openCity(${JSON.stringify(p.name)});`;
    if (p && p.type === 'advisor') js += `civ.openAdvisor(${JSON.stringify(p.key)});`;
    if (p && p.type === 'explorer') js += `civ.openExplorer(${JSON.stringify(p.x)}, ${JSON.stringify(p.y)});`;
    if (p && p.type === 'help') js += `civ.openHelp(${JSON.stringify(p.tab)});`;
    if (p && p.type === 'wonders') js += `civ.openWonders();`;
    await page.evaluate(js);
    await applyState(stateAt(shot, shot.t0));
    const [x, y, z] = camAt(shot, shot.t0);
    await page.evaluate(([x, y, z]) => civ.flyTo(x, y, z, 0), [x, y, z]);
    await page.evaluate(() => window.__trl.set(0, { items: [] }));
    await page.clock.runFor(p || s.era != null || s.monsoon ? 1200 : 200); // panels fade in, tiles settle (not captured)
    // stopTour / closeCompare restore state asynchronously: apply the shot's state once more
    applied = { ...applied, lens: undefined, worldview: undefined, yields: undefined };
    await applyState(stateAt(shot, shot.t0));
    await page.clock.runFor(150);
    // resolve named scroll anchors (section headings in the side panel) to pixel offsets
    shot._anchors = await page.evaluate(() => {
      const body = document.querySelector('#panel-body') || document.querySelector('#panel');
      const out = { top: 0 };
      if (!body) return out;
      const all = [...body.querySelectorAll('h1,h2,h3,h4,h5,.sec-title,.section-title,div,section')];
      const find = (re) => { const el = all.find((e) => e.children.length < 4 && re.test((e.textContent || '').trim().slice(0, 40))); return el ? Math.max(0, el.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - 12) : null; };
      out.chronicle = find(/^chronicle/i); out.great = find(/^great people/i); out.districts = find(/^districts/i);
      out.body = body.id + ':' + body.scrollHeight + '/' + body.clientHeight;
      return out;
    });
  }
  function scrollAt(shot, t) {
    if (shot.panelScroll && !shot._logged) { shot._logged = 1; console.log('anchors', shot.name, JSON.stringify(shot._anchors)); }
    if (!shot.panelScroll) return null;
    const pts = shot.panelScroll.map(([tt, v]) => [tt, typeof v === 'string' ? (shot._anchors && shot._anchors[v] != null ? shot._anchors[v] : 0) : v]);
    return keyed(pts, t, 0);
  }
  async function renderFrame(shot, f, opts = {}) {
    if (S.films) return filmFrame(shot, f);
    const t = f / FPS;
    await applyState(stateAt(shot, t));
    const cam = camAt(shot, t);
    const items = opts.bare ? [] : allItems.filter((it) => t >= it.t0 - 0.05 && t <= it.t1 + 0.05);
    const ov = {
      items, fog: opts.bare ? 0 : keyed(shot.fog, t, 0), black: opts.bare ? 0 : keyed(shot.black, t, 0),
      flash: opts.bare ? 0 : keyed(shot.flash, t, 0), dim: opts.bare ? 0 : keyed(shot.dim, t, 0), vig: shot.setup.ui ? 0.35 : 1, xf: opts.xf || null,
    };
    if (shot.tilt) { ov.tilt = keyed(shot.tilt, t, 0); ov.tiltZ = keyed(shot.tiltZ, t, 0); } // challenge cut: 3D tabletop tilt of the map
    if (shot.bars && !opts.bare) ov.bars = keyed(shot.bars, t, 0);   // rewind cut: letterbox (0..1)
    ov.cam = cam;                                                  // rewind cut: 'pins' items project map points with it
    const sc = scrollAt(shot, t);
    if (shot.appDrift && !opts.bare) { // hook cut: the app draws the continental-drift frame itself (civ.driftFrame)
      const td = Math.max(0, shot.appDrift.from + (t - shot.t0) * shot.appDrift.rate);   // a negative rate plays it backwards
      const v = keyedV(shot.driftView, t);   // rewind cut: [zoom, dx, dy] reframing of the film camera
      await page.evaluate(([td, v]) => window.civ.driftFrame(td, v ? { zoom: v[0], dx: v[1], dy: v[2] } : undefined), [td, v]);
    }
    await page.evaluate(async ({ cam, t, ov, sc }) => {
      civ.flyTo(cam[0], cam[1], cam[2], 0);
      if (sc != null) { const b = document.querySelector('#panel-body') || document.querySelector('#panel'); if (b) b.scrollTop = sc; }
      await window.__trl.set(t, ov);
    }, { cam, t, ov, sc });
    await page.clock.runFor(DT);
    return page.screenshot({ type: 'jpeg', quality: 92 });
  }

  writeTimeline();

  const t0 = Date.now(); let n = 0;
  for (let i = 0; i < S.shots.length; i++) {
    const shot = S.shots[i];
    if (ONLY && !ONLY.has(shot.name)) continue;
    const F0 = Math.round(shot.t0 * FPS), F1 = i === S.shots.length - 1 ? nTotal : Math.round(shot.t1 * FPS);
    const frames = [];
    for (let f = F0; f < F1; f++) if (f / FPS >= FROM && f / FPS < TO && f % STRIDE === 0) frames.push(f);
    if (!frames.length) continue;
    // cross-dissolve: render the previous shot past its end (map only) and fade it out over this one
    const xf = new Map();
    // challenge cut: hex-tile flip transition over the previous shot's last captured frame (overlay included)
    const lastPrev = path.join(OUT, `f${String(F0 - 1).padStart(5, '0')}.jpg`);
    const hexFrom = shot.xfade && i > 0 && shot.xfadeMode === 'hex' && fs.existsSync(lastPrev) ? fs.readFileSync(lastPrev).toString('base64') : null;
    if (hexFrom) for (const f of frames.filter((f) => f < F0 + Math.round(shot.xfade * FPS))) xf.set(f, hexFrom);
    else if (shot.xfade && i > 0) {
      const prev = S.shots[i - 1];
      const need = frames.filter((f) => f < F0 + Math.round(shot.xfade * FPS));
      if (need.length) {
        await setupShot(prev);
        for (const f of need) xf.set(f, (await renderFrame(prev, f, { bare: true })).toString('base64'));
      }
    }
    await setupShot(shot);
    for (const f of frames) {
      let x = null;
      if (xf.has(f)) {
        const u = (f - F0) / (shot.xfade * FPS);
        x = { src: 'data:image/jpeg;base64,' + xf.get(f), opacity: 1 - (u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2) };
        if (shot.xfadeMode) { x.mode = shot.xfadeMode; x.u = u; }
      }
      const buf = await renderFrame(shot, f, { xf: x });
      fs.writeFileSync(path.join(OUT, `f${String(f).padStart(5, '0')}.jpg`), buf);
      n++;
      if (n % 60 === 0) console.log(`  ${shot.name} f${f} (${n} frames, ${(n / ((Date.now() - t0) / 1000)).toFixed(1)} fps)`);
    }
    console.log(`shot ${shot.name}: frames ${F0}-${F1 - 1} done`);
  }
  console.log(`captured ${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
