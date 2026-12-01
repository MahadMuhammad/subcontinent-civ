// Production smoke test: serves the built site (default out/pages) with the production
// Content-Security-Policy and drives it in Chromium. Fails on any console error/warning, page error,
// unhandled rejection, CSP violation or failed same-origin request in normal use.
//
//   node app/tests/smoke.mjs [root=out/pages]        (from the repository root, after scripts/pages/build.sh)
//   SMOKE_VERBOSE=1 for per-step timings.
//
// Covers: load → civ.ready, the first-screen intro (first visit, a different one on a return visit, a forced
// ?intro=<id>, the "Enter · best with sound" gate and the drift prologue in cinematic mode, hand-over on a key, Skip / Esc, the calm version
// under reduced motion),
// sound toggle (button + M) and menu, City View (Lahore), a lens, History (setEra 1650), Civilopedia
// (focus trap, Esc), compare, monsoon, a tour step, keyboard focus, prefers-reduced-motion, phone
// (390×844) and tablet (768×1024) layouts, and graceful failure when data files are missing.
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { startServer } from './serve.mjs';

const root = resolve(process.argv[2] || 'out/pages');
const verbose = !!process.env.SMOKE_VERBOSE;
const failures = [];
const notes = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else if (verbose) console.log('  ok', msg); };
const log = (...a) => console.log(...a);

const srv = await startServer({ root });
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const t0 = Date.now();

/** a page with error collectors; `allow` = regexes for expected messages (failure scenarios only) */
async function open(ctx, path = '', allow = []) {
  const page = await ctx.newPage();
  const problems = [];
  const allowed = (s) => allow.some((re) => re.test(s));
  page.on('console', (m) => {
    const t = m.type();
    if ((t === 'error' || t === 'warning') && !allowed(m.text())) problems.push(`console.${t}: ${m.text()} @ ${m.location()?.url || ''}`);
  });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => {
    const u = r.url();
    // media elements cancel range requests when a track is paused / switched: not an error
    if (r.resourceType() === 'media' || /\/audio\//.test(u)) return;
    if (!allowed(u)) problems.push(`requestfailed: ${u} ${r.failure()?.errorText}`);
  });
  page.on('response', (r) => { if (r.status() >= 400 && !allowed(r.url())) problems.push(`HTTP ${r.status()}: ${r.url()}`); });
  page.on('request', (r) => { if (!r.url().startsWith(srv.url) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) problems.push(`external request: ${r.url()}`); });
  await page.addInitScript(() => {
    window.__smoke = { csp: [], rejections: [], longtasks: [] };
    document.addEventListener('securitypolicyviolation', (e) => window.__smoke.csp.push(`${e.violatedDirective} blocked ${e.blockedURI || '(inline)'} at ${e.sourceFile}:${e.lineNumber}`));
    window.addEventListener('unhandledrejection', (e) => window.__smoke.rejections.push(String(e.reason && e.reason.message || e.reason)));
    try { new PerformanceObserver((l) => { for (const x of l.getEntries()) window.__smoke.longtasks.push(Math.round(x.duration)); }).observe({ type: 'longtask', buffered: true }); } catch { /* unsupported */ }
  });
  const start = Date.now();
  await page.goto(srv.url + path, { waitUntil: 'domcontentloaded' });
  return { page, problems, start };
}

async function ready(page, timeout = 60000) {
  await page.waitForFunction(() => window.civ && window.civ.ready, null, { timeout });
  await page.evaluate(() => window.civ.ready);
}

async function collect(page, problems, label) {
  const s = await page.evaluate(() => window.__smoke);
  for (const c of s.csp) problems.push(`CSP violation: ${c}`);
  for (const r of s.rejections) problems.push(`unhandled rejection: ${r}`);
  for (const p of problems) failures.push(`[${label}] ${p}`);
  problems.length = 0;
  return s;
}

const visible = (page, sel) => page.locator(sel).first().isVisible().catch(() => false);
const step = async (name, fn) => { const t = Date.now(); try { await fn(); } catch (e) { failures.push(`${name}: ${e.message.split('\n')[0]}`); } if (verbose) log(`  ${name} (${Date.now() - t} ms)`); };

// ---------------------------------------------------------------- 1. desktop, first visit
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const { page, problems, start } = await open(ctx);
  await ready(page);
  const readyMs = Date.now() - start;
  const marks = await page.evaluate(() => Object.fromEntries(['civ:data', 'civ:first-frame', 'civ:ready'].map((n) => [n, Math.round(performance.getEntriesByName(n)[0]?.startTime ?? -1)])));
  notes.push(`desktop load: data ${marks['civ:data']} ms, first map frame ${marks['civ:first-frame']} ms, ready (after title reveal) ${marks['civ:ready']} ms; wall ${readyMs} ms`);

  let firstIntro = null;
  let intros = [];
  await step('an intro plays for a first-time visitor and hands over on the first input', async () => {
    // automated browser: no gate and no drift prologue; the film starts straight away
    await page.locator('.ob-cap:not([hidden])').waitFor({ state: 'visible', timeout: 20000 });
    check(!(await visible(page, '.ix-gate')), 'no gate in an automated browser');
    const st = await page.evaluate(() => window.civ.onboardingState());
    intros = await page.evaluate(() => window.civ.intros());
    check(st.active, 'intro active');
    check(intros.includes(st.intro), `intro "${st.intro}" is one of ${intros.length}`);
    firstIntro = st.intro;
    check(!(await visible(page, '#welcome')), 'welcome card not shown together with the intro');
    check((await page.locator('.ob-cap').getAttribute('role')) === 'status', 'captions are a status region');
    check(await page.getByRole('button', { name: 'Skip intro' }).isVisible(), 'Skip intro button');
    await page.waitForTimeout(2500); // let a scene or two drive the map
    // a modifier key is not a take-over; a real key is
    await page.keyboard.press('Shift');
    await page.waitForTimeout(200);
    check(await page.evaluate(() => window.civ.onboardingState().active), 'Shift does not end the intro');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    check(!(await page.evaluate(() => window.civ.onboardingState().active)), 'a key hands the map over');
    check(!(await visible(page, '.ob-cap')), 'intro caption removed');
    check(!(await page.locator('.ix-title, .ix-year, .ix-gate').count()), 'no title card / year counter left');
    check(await page.evaluate(() => window.civ.onboardingState().seen), 'intro remembered');
    // tidy up whatever the film left on screen, as a visitor would (a civ.* call would mark the session automated)
    await page.keyboard.press('Escape');
    if (await page.evaluate(() => document.body.classList.contains('era-on') || document.body.classList.contains('monsoon-on'))) await page.locator('#lens-quick [data-lens="political"]').click({ timeout: 3000 }).catch(() => {});
  });

  await step('sound toggle', async () => {
    const btn = page.locator('[data-adv="__sound"]');
    const before = await btn.getAttribute('aria-pressed');
    await btn.click();
    const after = await btn.getAttribute('aria-pressed');
    check(before !== after, `sound button toggles (${before} → ${after})`);
    await page.keyboard.press('m');
    check((await btn.getAttribute('aria-pressed')) === before, 'key M toggles back');
    await page.locator('[data-adv="__soundmenu"]').click();
    await page.locator('#snd-pop').waitFor({ state: 'visible' });
    check(/Kevin MacLeod/.test(await page.locator('#snd-pop').textContent()), 'music credit in the sound menu');
    await page.keyboard.press('Escape');
    check(!(await visible(page, '#snd-pop')), 'Esc closes the sound menu');
    await page.evaluate(() => window.civ.setSound(true));
    const st = await page.evaluate(() => window.civ.soundState());
    check(st.enabled === true, 'civ.setSound(true) enables sound');
    await page.evaluate(() => window.civ.setSound(false));
  });

  await step('keyboard focus is visible', async () => {
    await page.locator('#search-input').focus();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Tab');
    const ring = await page.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return 'none'; const cs = getComputedStyle(a); return `${cs.outlineStyle} ${cs.outlineWidth}`; });
    check(!/^none/.test(ring) && ring !== 'none', `focused control shows an outline (${ring})`);
  });

  await step('City View: Lahore', async () => {
    await page.evaluate(() => window.civ.flyToCity('Lahore', 3, 0));
    await page.evaluate(() => window.civ.openCity('Lahore'));
    await page.locator('#panel').waitFor({ state: 'visible' });
    check(/Lahore/.test(await page.locator('#panel-body').textContent()), 'panel shows Lahore');
  });

  await step('lens', async () => {
    const key = await page.evaluate(() => { const ls = window.civ.info().lenses; return ls.includes('religion') ? 'religion' : ls[0]; });
    await page.evaluate((k) => window.civ.setLens(k), key);
    await page.evaluate(() => window.civ.idle());
    check(await visible(page, '#legend h4'), `legend for lens ${key}`);
    await page.evaluate(() => window.civ.setLens(null));
  });

  await step('History 1650', async () => {
    await page.evaluate(() => window.civ.setEra(1650));
    await page.evaluate(() => window.civ.idle());
    check(await page.evaluate(() => document.body.classList.contains('era-on')), 'history mode on');
    await page.evaluate(() => window.civ.setEra(null));
  });

  await step('Civilopedia', async () => {
    await page.evaluate(() => window.civ.closePanels());
    await page.locator('[data-adv="__pedia"]').click();
    await page.locator('#pedia .pedia-frame').waitFor({ state: 'visible' });
    check((await page.locator('#pedia .pedia-frame').getAttribute('aria-modal')) === 'true', 'Civilopedia is a modal dialog');
    for (let k = 0; k < 25; k++) await page.keyboard.press('Tab');
    check(await page.evaluate(() => !!document.activeElement?.closest('#pedia')), 'focus stays inside the Civilopedia');
    await page.evaluate(() => window.civ.openPedia('about'));
    await page.waitForFunction(() => /Kevin MacLeod/.test(document.querySelector('#pedia .pedia-main')?.textContent || ''), null, { timeout: 10000 });
    check(await visible(page, '#pedia [data-intro]'), '"Replay the intro" in About');
    await page.keyboard.press('Escape');
    check(!(await visible(page, '#pedia')), 'Esc closes the Civilopedia');
    check(await page.evaluate(() => document.activeElement?.getAttribute('data-adv') === '__pedia'), 'focus returns to the Civilopedia button');
  });

  await step('compare', async () => {
    await page.evaluate(() => window.civ.compare('Lahore', 'Delhi'));
    await page.locator('.cmp-card').waitFor({ state: 'visible' });
    check(await page.evaluate(() => !!document.activeElement?.closest('.cmp-card')), 'focus moves into the comparison');
    await page.keyboard.press('Escape');
    check(!(await visible(page, '.cmp-card')), 'Esc closes the comparison');
  });

  await step('monsoon', async () => {
    await page.evaluate(() => window.civ.setMonsoonMonth(7));
    check(await page.evaluate(() => new URL(location.href).searchParams.get('month') === '7' || document.body.textContent.includes('Jul')), 'monsoon month 7');
    await page.evaluate(() => window.civ.setLens(null));
  });

  await step('tour step', async () => {
    await page.evaluate(() => window.civ.tourStep(1));
    check(await visible(page, '#tour-card'), 'tour card');
    check((await page.evaluate(() => window.civ.tourState())).index === 1, 'tour at stop 2');
    await page.evaluate(() => window.civ.stopTour());
  });

  await page.waitForTimeout(500);
  const s = await collect(page, problems, 'desktop');
  const lt = s.longtasks;
  notes.push(`long tasks during load + walkthrough: ${lt.length} (max ${lt.length ? Math.max(...lt) : 0} ms, ≥ 200 ms: ${lt.filter((x) => x >= 200).length})`);

  // every visit opens with an intro, a different one each time
  await step('returning visitor: a different intro, Esc ends it on a clean map', async () => {
    const p2 = await open(ctx);
    await ready(p2.page);
    await p2.page.locator('.ob-cap:not([hidden])').waitFor({ state: 'visible', timeout: 20000 });
    const st = await p2.page.evaluate(() => window.civ.onboardingState());
    check(st.active && st.seen, 'an intro plays on a return visit too');
    check(intros.length < 2 || (st.intro && st.intro !== firstIntro), `return visit shows another intro (${firstIntro} → ${st.intro})`);
    await p2.page.waitForTimeout(1500);
    await p2.page.keyboard.press('Escape');
    await p2.page.waitForTimeout(400);
    check(!(await p2.page.evaluate(() => window.civ.onboardingState().active)), 'Esc ends the intro');
    const clean = await p2.page.evaluate(() => ({ panel: !document.getElementById('panel').hidden, era: document.body.classList.contains('era-on'), monsoon: document.body.classList.contains('monsoon-on'), lens: new URL(location.href).searchParams.get('lens') }));
    check(!clean.panel && !clean.era && !clean.monsoon && !clean.lens, `Esc leaves a clean map (${JSON.stringify(clean)})`);
    await collect(p2.page, p2.problems, 'return visit');
    await p2.page.close();
  });

  await step('?intro=<id> forces an intro; Skip ends it', async () => {
    const id = intros[intros.length - 1];
    const p3 = await open(ctx, `?intro=${encodeURIComponent(id)}`);
    await ready(p3.page);
    await p3.page.locator('.ob-cap:not([hidden])').waitFor({ state: 'visible', timeout: 20000 });
    check((await p3.page.evaluate(() => window.civ.onboardingState().intro)) === id, `?intro=${id} plays that intro`);
    await p3.page.getByRole('button', { name: 'Skip intro' }).click();
    await p3.page.waitForTimeout(300);
    check(!(await p3.page.evaluate(() => window.civ.onboardingState().active)), 'Skip ends the intro');
    await collect(p3.page, p3.problems, 'forced intro');
    await p3.page.close();
  });

  const sent = [...srv.stats.entries()];
  const sum = (re) => sent.filter(([k]) => re.test(k)).reduce((a, [, v]) => a + v, 0);
  notes.push(`transferred (gzip): JS ${(sum(/\.js$/) / 1024).toFixed(0)} kB, CSS ${(sum(/\.css$/) / 1024).toFixed(0)} kB, fonts ${(sum(/\.woff2?$/) / 1024).toFixed(0)} kB, data ${(sum(/^\/data\//) / 1024).toFixed(0)} kB, audio requests ${sent.filter(([k]) => /^\/audio\//.test(k)).length}`);
  await ctx.close();
}

// ---------------------------------------------------------------- 1b. cinematic mode: the gate and the drift prologue
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => { window.__sccCine = true; });
  const { page, problems } = await open(ctx);
  await step('gate: "Enter" plays the drift prologue, Esc ends it', async () => {
    const gate = page.getByRole('button', { name: /Enter with sound/ });
    await gate.waitFor({ state: 'visible', timeout: 60000 });
    await ready(page);
    check(await page.evaluate(() => window.civ.onboardingState().active), 'intro active behind the gate');
    check((await page.getByRole('button', { name: 'Skip intro' }).count()) === 1, 'one Skip intro button at the gate');
    check(await page.evaluate(() => document.activeElement?.classList.contains('ix-gate-go')), 'the gate button has focus');
    check(await page.getByRole('button', { name: 'Enter without sound' }).isVisible(), '"Enter without sound" at the gate');
    check(await page.evaluate(() => localStorage.getItem('scc.intro.seen.v1') === null), 'an intro only counts as seen once it plays');
    await gate.click();
    // the gate stays up until the drift film's first frame is under it, then crossfades away
    await page.waitForFunction(() => !document.querySelector('.ix-gate:not(.out)'), null, { timeout: 15000 });
    check(await page.locator('canvas.ix-drift').count() === 1, 'the drift prologue plays');
    check(!(await visible(page, '#topbar')), 'the app controls are hidden during the prologue');
    check(await visible(page, '.ix-ctl .ob-cap-skip'), 'Skip stays on screen');
    await page.waitForTimeout(700);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    check(!(await page.evaluate(() => window.civ.onboardingState().active)), 'Esc ends the intro');
    check(!(await page.locator('.ix-gate, .ix-title, .ob-cap, .ix-ctl, canvas.ix-drift').count()), 'no intro overlay left');
    check(await visible(page, '#topbar'), 'the app controls are back');
  });
  await collect(page, problems, 'gate');
  await ctx.close();
}

// ---------------------------------------------------------------- 2. phone + tablet
for (const vp of [{ name: 'phone', width: 390, height: 844, mobile: true }, { name: 'tablet', width: 768, height: 1024, mobile: true }]) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: true, deviceScaleFactor: 2 });
  const { page, problems } = await open(ctx);
  await step(`${vp.name}: load`, () => ready(page));
  await step(`${vp.name}: intro`, async () => {
    await page.locator('.ob-cap:not([hidden])').waitFor({ state: 'visible', timeout: 20000 });
    const box = await page.locator('.ob-cap').boundingBox();
    check(box && box.x >= -1 && box.x + box.width <= vp.width + 1, `${vp.name}: intro caption fits the screen`);
    await page.locator('.ob-cap-skip').tap();
    await page.waitForTimeout(300);
    check(!(await visible(page, '.ob-cap')), `${vp.name}: Skip ends the intro`);
    check(!(await page.evaluate(() => window.civ.onboardingState().active)), `${vp.name}: intro inactive after Skip`);
  });
  const overflow = async (what) => {
    const o = await page.evaluate((W) => {
      const bad = [];
      if (document.documentElement.scrollWidth > W + 1) bad.push(`page scrollWidth ${document.documentElement.scrollWidth}`);
      for (const el of document.querySelectorAll('#topbar, #topbar > *, #search, #lens-dock, #panel, #legend, .tour-card, .facts-card, .cmp-card, .pedia-frame, #welcome')) {
        const r = el.getBoundingClientRect();
        if (r.width && (r.right > W + 1 || r.left < -1) && getComputedStyle(el).visibility !== 'hidden') bad.push(`${el.id || el.className} ${Math.round(r.left)}…${Math.round(r.right)}`);
      }
      return bad;
    }, vp.width);
    check(!o.length, `${vp.name} ${what}: nothing overflows horizontally (${o.join('; ')})`);
  };
  await step(`${vp.name}: layout`, async () => {
    await overflow('home');
    const small = await page.evaluate(() => {
      const out = [];
      for (const b of document.querySelectorAll('#topbar button, #lens-dock button, .zoom-ctl button')) {
        const r = b.getBoundingClientRect();
        if (!r.width || getComputedStyle(b).display === 'none') continue;
        const a = getComputedStyle(b, '::after');
        const w = Math.max(r.width, parseFloat(a.width) || 0), h = Math.max(r.height, parseFloat(a.height) || 0);
        if (w < 39.5 || h < 39.5) out.push(`${b.getAttribute('aria-label') || b.title || b.textContent.trim()} ${Math.round(w)}×${Math.round(h)}`);
      }
      return out;
    });
    check(!small.length, `${vp.name}: touch targets ≥ 40 px (${small.join(', ')})`);
  });
  await step(`${vp.name}: city panel scrolls`, async () => {
    await page.evaluate(() => window.civ.openCity('Lahore'));
    await page.locator('#panel').waitFor({ state: 'visible' });
    const sc = await page.evaluate(() => { const b = document.querySelector('#panel-body'); const cs = getComputedStyle(b); return { oy: cs.overflowY, sh: b.scrollHeight, ch: b.clientHeight }; });
    check(sc.sh <= sc.ch || /auto|scroll/.test(sc.oy), `${vp.name}: panel body scrolls (${JSON.stringify(sc)})`);
    await overflow('City View');
    await page.evaluate(() => window.civ.closePanels());
    await page.evaluate(() => window.civ.openPedia('history'));
    await overflow('Civilopedia');
    await page.evaluate(() => window.civ.closePedia());
    await page.evaluate(() => window.civ.tourStep(0));
    await overflow('tour');
    await page.evaluate(() => window.civ.stopTour());
  });
  await collect(page, problems, vp.name);
  await ctx.close();
}

// ---------------------------------------------------------------- 3. prefers-reduced-motion
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const { page, problems } = await open(ctx, '?view=1000,1200,0.4');
  await step('reduced motion: instant flights', async () => {
    await ready(page);
    const v = await page.evaluate(async () => { const c = window.civ; const t = performance.now(); await c.flyTo(1500, 1500, 2, 2000); return { ms: performance.now() - t, v: c.getView() }; });
    check(v.ms < 200 && Math.abs(v.v.x - 1500) < 1, `flyTo jumps instantly under reduced motion (${Math.round(v.ms)} ms)`);
  });
  await collect(page, problems, 'reduced motion');
  const calm = await open(ctx);
  await step('reduced motion: a calm intro (no gate, no 3D, captions only)', async () => {
    await ready(calm.page);
    await calm.page.locator('.ob-cap:not([hidden])').waitFor({ state: 'visible', timeout: 20000 });
    check(!(await calm.page.locator('.ix-gate, canvas.ix-drift').count()), 'no gate or prologue under reduced motion');
    check(await calm.page.evaluate(() => window.civ.onboardingState().active), 'calm intro active');
    await calm.page.waitForFunction(() => !window.civ.onboardingState().active, null, { timeout: 30000 });
    check(!(await visible(calm.page, '.ob-cap')), 'calm intro ends by itself');
  });
  await collect(calm.page, calm.problems, 'reduced motion intro');
  await ctx.close();
}

// ---------------------------------------------------------------- 4. failure handling
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.route('**/data/hexes.json', (r) => r.fulfill({ status: 503, body: 'unavailable' }));
  const { page, problems } = await open(ctx, '', [/hexes\.json/, /Failed to load resource/, /\[boot\]/]);
  await step('missing hexes.json → error screen with retry', async () => {
    await page.locator('.load-error .le-retry').waitFor({ state: 'visible', timeout: 30000 });
    check(/could not be loaded/i.test(await page.locator('.load-error').textContent()), 'clear message');
  });
  await collect(page, problems, 'hexes failure');
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.route('**/data/wonders.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"broken": ' }));
  const { page, problems } = await open(ctx, '?view=1000,1200,0.4', [/wonders\.json/, /optional files/]);
  await step('broken wonders.json → map still loads, notice shown', async () => {
    await ready(page);
    await page.locator('.data-notice').waitFor({ state: 'visible', timeout: 10000 });
  });
  await collect(page, problems, 'wonders failure');
  await ctx.close();
}

await browser.close();
await srv.close();
for (const n of notes) log('•', n);
log(`smoke: ${failures.length ? 'FAILED' : 'passed'} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
if (failures.length) { for (const f of failures) console.error('  ✗', f); process.exit(1); }
