// Production smoke test: serves the built site (default out/pages) with the production
// Content-Security-Policy and drives it in Chromium. Fails on any console error/warning, page error,
// unhandled rejection, CSP violation or failed same-origin request in normal use.
//
//   node app/tests/smoke.mjs [root=out/pages]        (from the repository root, after scripts/pages/build.sh)
//   SMOKE_VERBOSE=1 for per-step timings.
//
// Covers: load → civ.ready, the first-screen intro (first visit; a forced ?intro=<id>; the gate and the
// drift prologue in cinematic mode; a stray key or touch never ends a film, Skip / Esc do; the calm version under
// reduced motion; the film locked to its music, the hush and rewind's time-run on black), the returning visit (no gate
// and no film, the "Today" card, its opt-in unseen film, a tap on the map as a guess on a phone, the draggable bottom
// sheet), today's place and a place sent by a friend,
// sound toggle (button + M) and menu, City View (Lahore), a lens, History (setEra 1650), Civilopedia
// (focus trap, Esc), compare, monsoon, a tour step, keyboard focus, prefers-reduced-motion, phone
// (390×844) and tablet (768×1024) layouts, and graceful failure when data files are missing.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';

const root = resolve(process.argv[2] || 'out/pages');
const verbose = !!process.env.SMOKE_VERBOSE;
const failures = [];
const notes = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else if (verbose) console.log('  ok', msg); };
const log = (...a) => console.log(...a);

// flashing light in the homecoming, every city, worked out without the browser (tests/flash.mjs)
try { log(execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', fileURLToPath(new URL('./flash.mjs', import.meta.url))], { encoding: 'utf8' }).trim()); }
catch (e) { failures.push(String(e.stderr || e.message).trim()); }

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

const shows = (page, sel) => page.locator(sel).first().isVisible().catch(() => false);
/** on screen? Something already marked `hidden` may still be on its way out (under 0.2 s): it is looked at again after that */
const visible = async (page, sel) => {
  if (!(await shows(page, sel))) return false;
  if (!(await page.locator(sel).first().evaluate((e) => !!e.closest('[hidden]')).catch(() => false))) return true;
  await page.waitForTimeout(400);
  return shows(page, sel);
};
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
  await step('an intro plays for a first-time visitor; a stray key or touch leaves it running, Skip ends it', async () => {
    // automated browser: no gate and no drift prologue; the film starts straight away
    await page.locator('.ob-cap:not([hidden])').waitFor({ state: 'visible', timeout: 20000 });
    check(!(await visible(page, '.ix-gate')), 'no gate in an automated browser');
    const st = await page.evaluate(() => window.civ.onboardingState());
    intros = await page.evaluate(() => window.civ.intros());
    check(st.active, 'intro active');
    check(intros.includes(st.intro), `intro "${st.intro}" is one of ${intros.length}`);
    firstIntro = st.intro;
    // a first visit opens with one of four films (weighted: rewind, wild, gifts-to-the-world, megacities), never faith or
    // ancient-cities (ui/intro/director.ts FIRST_VISIT)
    check(['rewind', 'wild', 'gifts-to-the-world', 'megacities'].includes(st.intro), `a first visit opens with one of the four first films ("${st.intro}")`);
    check(!(await visible(page, '#welcome')), 'welcome card not shown together with the intro');
    check((await page.locator('.ob-cap').getAttribute('role')) === 'status', 'captions are a status region');
    check(await page.getByRole('button', { name: 'Skip intro' }).isVisible(), 'Skip intro button');
    await page.waitForTimeout(2500); // let a scene or two drive the map
    // a modifier key is not a take-over; a real key is
    await page.keyboard.press('Shift');
    await page.waitForTimeout(200);
    check(await page.evaluate(() => window.civ.onboardingState().active), 'Shift does not end the intro');
    await page.evaluate(() => { window.__ended = []; window.addEventListener('film:ended', (e) => window.__ended.push(e.detail)); });
    await page.keyboard.press('ArrowRight');
    await page.mouse.click(640, 300);
    await page.waitForTimeout(300);
    check(await page.evaluate(() => window.civ.onboardingState().active), 'a stray key or click does not end the film');
    check(await page.locator('.ix-ctl.ask').count() === 1, 'it brings the way out forward');
    await page.getByRole('button', { name: 'Skip intro' }).click();
    await page.waitForTimeout(300);
    check(!(await page.evaluate(() => window.civ.onboardingState().active)), 'Skip hands the map over');
    const ended = await page.evaluate(() => window.__ended);
    check(ended.length === 1 && ended[0].id === st.intro && ended[0].how === 'left', `film:ended says which film and how (${JSON.stringify(ended)})`);
    check(/Where are you from\?/.test(await page.locator('.ix-door-tip').first().textContent()), 'the search box asks "Where are you from?"');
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

  // a returning visitor lands on the map with the Today card; its opt-in film is one not seen yet
  await step('returning visitor: no intro, the Today card; its film is a new one and Esc ends it on a clean map', async () => {
    const p2 = await open(ctx);
    await ready(p2.page);
    const today = p2.page.getByRole('region', { name: /^Today/ });
    await today.waitFor({ state: 'visible', timeout: 15000 });
    check(!(await p2.page.evaluate(() => window.civ.onboardingState().active)), 'no intro on a return visit');
    check(!(await p2.page.locator('.ix-gate, .ob-cap:not([hidden]), canvas.ix-drift').count()), 'no gate, caption or prologue on a return visit');
    check(((await today.locator('.td-line').textContent()) || '').trim().length > 20, 'Today card shows a line about a place');
    const film = today.getByRole('button', { name: /Watch a film you haven.t seen/ });
    check(await film.isVisible(), '"Watch a film you haven\'t seen" on the Today card');
    check(new RegExp(`1 of ${intros.length} seen`).test(await film.textContent()), `film button counts the films seen (${(await film.textContent()).trim()})`);
    check(await p2.page.evaluate(() => !document.activeElement || document.activeElement === document.body), 'the Today card does not take focus');
    await p2.page.keyboard.press('Tab');
    check(await p2.page.evaluate(() => !!document.activeElement?.closest('#welcome')), 'the first Tab reaches the Today card');
    await film.click();
    await p2.page.locator('.ob-cap:not([hidden])').waitFor({ state: 'visible', timeout: 20000 });
    check(!(await visible(p2.page, '#welcome')), 'the Today card goes when the film starts');
    const st = await p2.page.evaluate(() => window.civ.onboardingState());
    check(st.active && st.seen, 'the opt-in film plays');
    check(intros.length < 2 || (st.intro && st.intro !== firstIntro), `the opt-in film is one not seen yet (${firstIntro} → ${st.intro})`);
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

  await step('Skip, then type at once: every letter goes into the search box', async () => {
    const p4 = await open(ctx, `?intro=${encodeURIComponent(intros[0])}`);
    await ready(p4.page);
    await p4.page.locator('.ob-cap:not([hidden])').waitFor({ state: 'visible', timeout: 20000 });
    const sound = await p4.page.locator('#topbar [data-adv="__sound"]').getAttribute('aria-pressed');
    await p4.page.getByRole('button', { name: 'Skip intro' }).click();
    await p4.page.keyboard.type('Mumbai', { delay: 60 });
    const typed = await p4.page.locator('#search-input').inputValue();
    check(typed === 'Mumbai', `"Mumbai" is in the box ("${typed}")`);
    check(!(await visible(p4.page, '#panel')) && !(await visible(p4.page, '#pedia')) && !(await visible(p4.page, '#menu')), 'no letter opened anything');
    check((await p4.page.locator('#topbar [data-adv="__sound"]').getAttribute('aria-pressed')) === sound, 'nor touched the sound');
    check(/Mumbai/.test(await p4.page.locator('#search-results [data-k="0"]').textContent()), 'the city is offered first');
    await collect(p4.page, p4.problems, 'skip and type');
    await p4.page.close();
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
  await step('gate: "Watch with sound" plays the drift prologue, Esc ends it', async () => {
    const gate = page.getByRole('button', { name: /Watch with sound/ });
    await gate.waitFor({ state: 'visible', timeout: 60000 });
    await ready(page);
    check(await page.evaluate(() => window.civ.onboardingState().active), 'intro active behind the gate');
    check((await page.getByRole('button', { name: 'Skip intro' }).count()) === 1, 'one Skip intro button at the gate');
    check(await page.evaluate(() => document.activeElement?.classList.contains('ix-gate-go')), 'the gate button has focus');
    check(await page.getByRole('button', { name: 'Watch silently' }).isVisible(), '"Watch silently" at the gate');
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
    await page.waitForTimeout(700); // (the gate, if Esc came that early, fades)
    check(!(await page.locator('#loading, .ix-gate, .ix-title, .ix-black, .ob-cap, .ix-ctl, canvas.ix-drift').count()), 'no intro overlay left');
    check(await visible(page, '#topbar'), 'the app controls are back');
  });
  await collect(page, problems, 'gate');
  await step('the gate answers before the map is here: the prologue plays, and Skip waits for the map', async () => {
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx2.addInitScript(() => { window.__sccCine = true; });
    let go;
    const held = new Promise((r) => { go = r; });
    await ctx2.route('**/data/hexes.json', async (r) => { await held; await r.continue(); });
    const early = await open(ctx2);
    try {
      await early.page.getByRole('button', { name: /Watch silently/ }).tap({ timeout: 60000 });
      await early.page.locator('canvas.ix-drift').waitFor({ state: 'attached', timeout: 20000 });
      check(await early.page.evaluate(() => !window.__civApp), 'the prologue plays while the map is on its way');
      await early.page.locator('.ix-ctl .ob-cap-skip').tap();
      await early.page.waitForFunction(() => !document.querySelector('canvas.ix-drift') && document.querySelector('#loading')?.getClientRects().length, null, { timeout: 5000 });
      go();
      await early.page.locator('.ix-door-tip').waitFor({ state: 'visible', timeout: 60000 });
      check(!(await early.page.evaluate(() => window.civ.onboardingState().active)), 'Skip was kept: no film starts');
      await early.page.waitForTimeout(1200);
      check(!(await early.page.locator('#loading, .ix-gate, .ix-hold, .ob-cap, canvas.ix-drift').count()), 'nothing of the opening is left');
      await collect(early.page, early.problems, 'early gate');
    } finally { go(); await ctx2.close(); }
  });
  await step('Back in a film ends it as Skip does, then closes the search list; "Watch silently" is kept', async () => {
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx2.addInitScript(() => { window.__sccCine = true; });
    const b = await open(ctx2);
    const back = async () => { await b.page.evaluate(() => history.back()); await b.page.waitForTimeout(900); };
    try {
      await b.page.getByRole('button', { name: /Watch silently/ }).tap({ timeout: 60000 });
      await b.page.locator('canvas.ix-drift').waitFor({ state: 'attached', timeout: 20000 });
      await ready(b.page);
      await back();
      check(b.page.url().startsWith(srv.url), 'Back stays on the site');
      await b.page.locator('.ix-door-tip').waitFor({ state: 'visible', timeout: 20000 });
      check(!(await b.page.evaluate(() => window.civ.onboardingState().active)), 'Back ended the film');
      check(await b.page.evaluate(() => JSON.parse(localStorage.getItem('scc.sound.v1')).on === false), 'the silent choice is kept for the next visit');
      await b.page.locator('#search-input').fill('Laho');
      await b.page.locator('#search-results [data-k]').first().waitFor({ state: 'visible' });
      await b.page.waitForTimeout(700);
      await back();
      check(b.page.url().startsWith(srv.url) && !(await visible(b.page, '#search-results')), 'Back closed the search list');
      await collect(b.page, b.problems, 'Back in a film');
    } finally { await ctx2.close(); }
  });
  await step('the film locks to its music; a stray key does not cut the prologue; rewind runs back on black in a hush', async () => {
    const p3 = await open(ctx, '?intro=rewind');
    const gate = p3.page.getByRole('button', { name: /Watch with sound/ });
    await gate.waitFor({ state: 'visible', timeout: 60000 });
    await ready(p3.page);
    await gate.click();
    await p3.page.waitForFunction(() => !document.querySelector('.ix-gate:not(.out)'), null, { timeout: 15000 });
    await p3.page.waitForTimeout(1200);
    await p3.page.keyboard.press('ArrowRight');
    await p3.page.waitForTimeout(300);
    check(await p3.page.locator('canvas.ix-drift').count() === 1, 'a stray key does not cut the prologue');
    await p3.page.locator('.ix-title').first().waitFor({ state: 'visible', timeout: 40000 });
    const intro = () => p3.page.evaluate(() => { const s = window.__civApp.sound; const el = s.cur && s.cur.el; return { t: el && /intro-/.test(el.src) ? el.currentTime : null, playing: !!el && !el.paused, hushed: s.hushed }; });
    const a = await intro();
    // the intro track plays in headless Chromium; where it cannot (no audio), the film runs on its timers
    if (a.playing && a.t != null) {
      // the first scene starts on its planned beat of the music (the track moves to it, or, where it cannot be
      // moved, e.g. a server without range requests, the plan moves to the track)
      const log = await p3.page.evaluate(() => window.__sccIntroLog || []);
      const s0 = log[0];
      check(s0 && s0.sync && Math.abs(s0.at - s0.plan) < 300, `the film's first scene is locked to the music (${s0 ? `planned ${s0.plan} ms, at ${s0.at} ms, ${s0.sync ? 'on the music' : 'on timers'}` : 'no scene'})`);
      notes.push(`music lock: first scene at track ${a.t.toFixed(2)} s (plan ${s0 ? (s0.plan / 1000).toFixed(2) : '-'} s)`);
      check(a.hushed === true, 'the black card hushes the music');
    } else notes.push('cinematic film: the intro track did not play in this browser; music lock not checked');
    await p3.page.locator('.ix-black .ix-black-y').waitFor({ state: 'visible', timeout: 12000 });
    check(/\d/.test(await p3.page.locator('.ix-black-y').textContent()), 'rewind: a big year counter on full black');
    check(await p3.page.evaluate(() => window.__civApp.map.ancient === true || window.civ.onboardingState().active), 'deep time takes today\'s cities off the map');
    await p3.page.locator('.ob-cap-t', { hasText: 'The Mauryas.' }).waitFor({ state: 'visible', timeout: 15000 });
    await p3.page.waitForTimeout(900);
    check(!(await p3.page.locator('.ix-black:not(.out)').count()), 'the Mauryas come straight out of the black onto the map');
    check(await p3.page.evaluate(() => window.__civApp.map.ancient === true), 'the Mauryas: today\'s cities stay off the map');
    if (a.playing) check((await intro()).hushed === false, 'the music comes back with the reveal');
    await p3.page.keyboard.press('Escape');
    await p3.page.waitForTimeout(400);
    check(!(await p3.page.locator('.ix-gate, .ix-title, .ix-black, .ob-cap, .ix-ctl, canvas.ix-drift').count()), 'no intro overlay left after Esc');
    check(await p3.page.evaluate(() => window.__civApp.map.ancient === false && !window.__civApp.sound.hushed), 'Esc restores the cities and the music');
    await collect(p3.page, p3.problems, 'music lock');
    await p3.page.close();
  });
  await step('cinematic return visit: no gate; "Watch a film you haven\'t seen" plays an unseen film and hands over', async () => {
    const p2 = await open(ctx);
    await p2.page.evaluate(() => localStorage.setItem('scc.intro.seen.v1', JSON.stringify(['seven-nations'])));
    await p2.page.reload({ waitUntil: 'domcontentloaded' });
    await ready(p2.page);
    const today = p2.page.getByRole('region', { name: /^Today/ });
    await today.waitFor({ state: 'visible', timeout: 15000 });
    check(!(await p2.page.locator('.ix-gate').count()), 'no gate for a returning visitor, even in cinematic mode');
    check(!(await p2.page.evaluate(() => window.civ.onboardingState().active)), 'no film for a returning visitor');
    const t = Date.now();
    await today.getByRole('button', { name: /Watch a film you haven.t seen/ }).click();
    await p2.page.waitForFunction(() => window.civ.onboardingState().active, null, { timeout: 5000 });
    check(!(await p2.page.locator('.ix-gate, canvas.ix-drift').count()), 'the opt-in film has no gate and no drift prologue');
    await p2.page.locator('.ob-cap:not([hidden]), .ix-title').first().waitFor({ state: 'visible', timeout: 15000 });
    notes.push(`opt-in film: first title or caption ${Date.now() - t} ms after the click`);
    const st = await p2.page.evaluate(() => window.civ.onboardingState());
    check(st.intro && st.intro !== 'seven-nations', `the opt-in film is unseen (${st.intro})`);
    await p2.page.waitForTimeout(2500);
    await p2.page.keyboard.press('Escape');
    await p2.page.waitForTimeout(1000);
    check(!(await p2.page.evaluate(() => window.civ.onboardingState().active)), 'Esc ends the opt-in film');
    check(!(await p2.page.locator('.ix-gate, .ix-title, .ix-black, .ob-cap, .ix-ctl').count()), 'no intro overlay left after the hand-over');
    const seen = await p2.page.evaluate(() => JSON.parse(localStorage.getItem('scc.intro.seen.v1') || '[]'));
    check(seen.length === 2 && seen[1] === st.intro, `the opt-in film is added to the seen list (${seen.join(', ')})`);
    await collect(p2.page, p2.problems, 'cinematic return visit');
    await p2.page.close();
  });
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
  await step(`${vp.name}: returning visit — Today card, a tap on a city opens it, the sheet drags`, async () => {
    const p2 = await open(ctx);
    await ready(p2.page);
    await p2.page.locator('#welcome:not([hidden])').waitFor({ state: 'visible', timeout: 15000 });
    check(!(await p2.page.evaluate(() => window.civ.onboardingState().active)), `${vp.name}: no intro on a return visit`);
    const box = await p2.page.locator('#welcome').boundingBox();
    check(box && box.x >= 0 && box.x + box.width <= vp.width + 1 && box.height < vp.height * 0.5, `${vp.name}: the Today card fits and covers under half the screen (${JSON.stringify(box)})`);
    if (vp.name === 'phone') check(await p2.page.evaluate(() => { const r = document.querySelector('#legend').getBoundingClientRect(), c = document.querySelector('#welcome').getBoundingClientRect(); return r.height > 0 && r.bottom <= c.top && !!document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)?.closest('#legend'); }), 'phone: the "Disputed" note shows above the Today card');
    // a city banner above the card (read through the app object: a civ.* call would retire the card)
    const banner = () => p2.page.evaluate(() => {
      const a = window.__civApp, el = document.querySelector('#welcome'), top = el.hidden ? innerHeight - 90 : el.getBoundingClientRect().top;
      for (const n of ['Delhi', 'Lahore', 'Karachi', 'Dhaka', 'Mumbai', 'Islamabad']) {
        const c = a.findCity(n); if (!c) continue;
        const [x, y] = a.map.toScreen(c.x, c.y);
        if (y > 130 && y < top - 20 && x > 30 && x < innerWidth - 30) return { n, id: c.id, x, y };
      }
      return null;
    });
    await p2.page.waitForTimeout(1300);
    const free = await p2.page.evaluate(() => { const a = window.__civApp, top = document.querySelector('#welcome').getBoundingClientRect(); return ['Colombo', 'Malé'].map((n) => { const c = a.findCity(n), [x, y] = a.map.toScreen(c.x, c.y); return y < top.top || x > top.right; }); });
    check(free.every(Boolean), `${vp.name}: the card leaves Sri Lanka and the Maldives open to a touch (${free})`);
    const g = await banner();
    if (g) {
      await p2.page.touchscreen.tap(g.x, g.y);
      await p2.page.waitForTimeout(400);
      const st = await p2.page.evaluate(() => ({ panel: window.__civApp.panel, rings: window.__civApp.today.map.rings.length }));
      check(!st.panel && st.rings === 1, `${vp.name}: while the card asks, a tap on the map is a guess (${JSON.stringify(st)})`);
    }
    await p2.page.locator('#welcome .td-x').click();
    await p2.page.waitForTimeout(300);
    check(!(await visible(p2.page, '#welcome')), `${vp.name}: the card closes`);
    await p2.page.evaluate(() => window.__civApp.home());
    await p2.page.waitForTimeout(1500);
    const pt = await banner();
    check(!!pt, `${vp.name}: a city banner is on screen`);
    if (pt) {
      await p2.page.touchscreen.tap(pt.x, pt.y);
      await p2.page.locator('#panel:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
      const open1 = await p2.page.evaluate(() => ({ panel: window.__civApp.panel, key: window.__civApp.panelKey }));
      check(open1.panel === 'city' && open1.key === pt.id, `${vp.name}: tapping ${pt.n} opens it (${JSON.stringify(open1)})`);
      await p2.page.waitForTimeout(500);
      // the grip drags the sheet: up to full height, down past the peek to close
      const cdp = await ctx.newCDPSession(p2.page);
      const drag = async (x, y0, y1) => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
        for (let k = 1; k <= 10; k++) { await p2.page.waitForTimeout(16); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + (y1 - y0) * k / 10 }] }); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await p2.page.waitForTimeout(450);
      };
      const g = await p2.page.locator('.sheet-grip').boundingBox();
      check(!!g && g.height >= 30, `${vp.name}: the sheet has a grip`);
      const h0 = (await p2.page.locator('#panel').boundingBox()).height;
      await drag(g.x + g.width / 2, g.y + g.height / 2, g.y + g.height / 2 - 260);
      const h1 = (await p2.page.locator('#panel').boundingBox()).height;
      check(h1 > h0 + 100 && (await p2.page.locator('#panel').getAttribute('data-snap')) === 'full', `${vp.name}: dragging the grip up expands the sheet (${Math.round(h0)} → ${Math.round(h1)} px)`);
      const b = await p2.page.locator('#panel-body').boundingBox();
      await drag(b.x + b.width / 2, b.y + b.height * 0.7, b.y + b.height * 0.3);
      check((await p2.page.evaluate(() => document.querySelector('#panel-body').scrollTop)) > 50 && Math.abs((await p2.page.locator('#panel').boundingBox()).height - h1) < 2, `${vp.name}: a swipe in the content scrolls it, the sheet stays`);
      const g2 = await p2.page.locator('.sheet-grip').boundingBox();
      await drag(g2.x + g2.width / 2, g2.y + g2.height / 2, vp.height - 4);
      check(await p2.page.evaluate(() => document.getElementById('panel').hidden), `${vp.name}: dragging the grip to the bottom closes the sheet`);
      await cdp.detach();
    }
    await collect(p2.page, p2.problems, `${vp.name} return visit`);
    await p2.page.close();
  });
  await ctx.close();
}

// ---------------------------------------------------------------- 2b. touching the map (map/overview.ts, ui/slip.ts, ui/key.ts, ui/back.ts, ui/wayhome.ts)
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const { page, problems } = await open(ctx, '');
  const cdp = await ctx.newCDPSession(page);
  const tap = async (name) => {
    const [x, y] = await page.evaluate((n) => { const a = window.__civApp, c = a.findCity(n); return a.map.toScreen(c.x, c.y); }, name);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await page.waitForTimeout(40);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const until = (f, what) => page.waitForFunction(f, null, { timeout: 8000 }).then(() => true).catch(() => false).then((ok) => check(ok, what));
  const pause = () => page.waitForTimeout(900); // the address (and with it Back) follows half a second behind
  await step('phone: seven nations named, one tap does one thing', async () => {
    await ready(page);
    await page.evaluate(async () => { const a = window.__civApp; await a.d.whenComplete; a.onboarding.finish(false); a.facts.show = async () => {}; a.facts.hide(false); await a.setLens(null); await a.home(0); await a.map.idle(); });
    const named = await page.evaluate(() => window.__civApp.map.nations.map((n) => n.code).sort().join());
    check(named === 'BGD,BTN,IND,LKA,MDV,NPL,PAK', `all seven countries are named on the first phone screen (${named})`);
    await page.waitForTimeout(1600);
    await tap('Dhaka');
    await until(() => window.__civApp.panel === 'city' && window.__civApp.d.cityById.get(window.__civApp.panelKey).name === 'Dhaka', 'a tap on Dhaka opens Dhaka');
    await pause();
    check(await page.evaluate(() => !window.__civApp.compare.picking && document.getElementById('panel').dataset.snap !== 'full'), 'the same tap does not also press what appears under it');
    await page.goBack(); await pause();
    check(await page.evaluate(() => !window.__civApp.panel && !location.search), 'Back closes the page and leaves a plain address');
  });
  await step('phone: a view answers a tap, its key lights one group, Back closes both', async () => {
    await page.evaluate(() => window.__civApp.selectLens('history'));
    await page.evaluate(() => window.__civApp.eras.setYear(1700)); await pause();
    await tap('Dhaka');
    await until(() => { const e = document.getElementById('slip'); return !e.hidden && /In 1700: ruled by the Mughal Empire/.test(e.textContent); }, 'History answers a tap with the ruler of that year');
    await pause(); await page.goBack(); await pause();
    check(await page.evaluate(() => document.getElementById('slip').hidden && window.__civApp.eras.active), 'Back closes the slip only');
    await page.goBack(); await pause();
    check(await page.evaluate(() => !window.__civApp.eras.active && !!window.__civApp), 'Back leaves History, not the site');
    await page.evaluate(() => window.__civApp.selectLens('language')); await pause();
    await page.locator('#key-strip .ks').nth(1).click(); await page.waitForTimeout(400);
    check(await page.evaluate(() => { const k = window.__civApp.mapKey; return k.lit != null && document.querySelectorAll('#key-strip .ks.on').length === 1; }), 'a colour of the key lights its group');
    await page.locator('#key-strip .ks-x').click(); await pause();
    check(await page.evaluate(() => !window.__civApp.view() && document.getElementById('key-strip').hidden), 'the cross on the key goes back to the plain land');
  });
  await step('phone: the way home', async () => {
    await page.evaluate(() => window.__civApp.map.setView(-268, 900, 2)); await page.locator('#way-home').waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('#way-home').click(); await page.waitForTimeout(1300);
    check(await page.evaluate(() => window.__civApp.atHome()), 'the home button brings the whole land back');
  });
  await collect(page, problems, 'touching the map');
  await ctx.close();
}

// ---------------------------------------------------------------- 2c. a city: a sent link, the way home, sending, finding
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const { page, problems } = await open(ctx, 'c/jalandhar?sent=1');
  const landed = () => page.waitForFunction(() => { const p = document.getElementById('panel'); return !p.hidden && !document.querySelector('.home-film:not(.out)'); }, null, { timeout: 20000 });
  await step('city: a sent link opens on that city', async () => {
    const html = await (await page.request.get(new URL('/c/jalandhar', page.url()).href)).text();
    check(/<title>Jalandhar, Punjab, India/.test(html) && /og-city\.jpg/.test(html), 'the city page carries its own title and picture');
    await ready(page);
    check(!(await page.locator('.ob-cap:not([hidden]), .ix-gate').count()), 'no film in front of a sent city');
    await page.waitForTimeout(600);
    await page.touchscreen.tap(195, 260); // any touch ends the way home
    await landed();
    check((await page.locator('#panel h2').innerText()).toLowerCase() === 'jalandhar', 'the city is open');
    check(!new URL(page.url()).pathname.includes('/c/'), `the address is the map's own again (${page.url()})`);
    check(/realms have held this ground/.test(await page.locator('#opening-lines').innerText()), 'the count of realms is shown');
    check(/Now find yours/.test(await page.locator('#search-input').getAttribute('placeholder')), 'the friend is asked for their own city');
  });
  await step('city: search finds it in other scripts and under old names', async () => {
    const first = async (q) => { await page.locator('#search-input').fill(q); await page.waitForTimeout(150); const r = page.locator('#search-results .sr').first(); return (await r.count()) ? (await r.innerText()).replace(/\s+/g, ' ') : ''; };
    await page.locator('#search-input').tap();
    await page.locator('#search-input').fill('d');
    await page.waitForResponse((r) => /names-.*\.json/.test(r.url()), { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(800);
    for (const [q, want] of [['ঢাকা', 'Dhaka'], ['لاہور', 'Lahore'], ['कोलकाता', 'Kolkata'], ['சென்னை', 'Chennai'], ['Trivandrum', 'Thiruvananthapuram'], ['Phagwara', 'Phagwara']]) check((await first(q)).includes(want), `"${q}" finds ${want} (${await first(q)})`);
    for (const [q, want] of [['Kerala', /STATE/i], ['Orissa', /Odisha/], ['NWFP', /Khyber/]]) check(want.test(await first(q)) && /STATE/i.test(await first(q)), `"${q}" finds the state first (${await first(q)})`);
    for (const [q, want] of [['Lahore Pakistan', /^\S* ?Lahore Punjab, Pakistan/], ['dhaka, bd', /Dhaka/], ['hyderabad pakistan', /Hyderabad Sindh/], ['bhutan', /Bhutan The whole country/]]) check(want.test(await first(q)), `"${q}" finds the place (${await first(q)})`);
    check(!(await first('Berlin')) && /beyond this map/.test(await page.locator('#search-results').innerText()), 'a city elsewhere is told to be beyond this map');
  });
  await step('city: an address the site does not have opens the map', async () => {
    const lost = await ctx.newPage();
    await lost.goto(new URL('/c/Lahore', page.url()).href);
    await lost.waitForFunction(() => window.__civApp && !document.getElementById('panel').hidden, null, { timeout: 60000 });
    check((await lost.locator('#panel h2').innerText()).toLowerCase() === 'lahore', '/c/Lahore leads to Lahore');
    await lost.waitForFunction(() => !document.querySelector('.home-film'), null, { timeout: 30000 });
    await lost.waitForTimeout(2500);
    await lost.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }));
    await lost.locator('#panel [data-send]').tap();
    await lost.locator('#send-card').waitFor({ state: 'visible' });
    await lost.waitForTimeout(500);
    await lost.evaluate(() => history.back());
    await lost.waitForTimeout(900);
    check(await lost.evaluate(() => !document.querySelector('#send-card') && !document.getElementById('panel').hidden), 'Back closes the Send card and only the card');
    await lost.close();
  });
  await step('city: Send makes a picture and a link', async () => {
    await page.keyboard.press('Escape');
    await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); window.civ.openCity('Dhaka'); });
    await landed();
    await page.locator('#panel [data-send]').tap();
    const pic = page.locator('.send-card img');
    await pic.waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForFunction(() => { const i = document.querySelector('.send-card img'); return i && i.naturalWidth === 1080 && i.naturalHeight === 1350; }, null, { timeout: 15000 });
    check(true, 'the picture is 1080 x 1350');
    check(!(await page.evaluate(() => [...document.querySelectorAll('a[href]')].some((a) => /wa\.me|\/c\//.test(a.href)))), 'no link in the page carries the name of the place');
    await page.keyboard.press('Escape');
  });
  await step('city: "I\u2019ve been here" and the map of places', async () => {
    await page.locator('#panel [data-been]').tap();
    check((await page.locator('#panel [data-been]').getAttribute('aria-pressed')) === 'true', 'the toggle is on');
    await page.locator('#panel [data-been-map]').tap();
    await page.locator('.been-card').waitFor({ state: 'visible', timeout: 5000 });
    check(/been to Dhaka/.test(await page.locator('.been-card h2').innerText()), 'the view names the one place');
    for (const q of ['Kandy', 'Leh']) { await page.locator('#search-input').fill(q); await page.waitForTimeout(150); await page.keyboard.press('Enter'); }
    check((await page.evaluate(() => JSON.parse(localStorage.getItem('scc.been.v1')).length)) === 3, 'search marks places and they are kept');
    check(/3 places$/.test((await page.locator('.been-card h2').innerText()).replace(/\s+/g, ' ').toLowerCase()), 'no country is counted over disputed ground');
    check(!/kandy|leh|dhaka/i.test(page.url()), 'the address says nothing about the places');
    await page.locator('[data-bn-send]').tap();
    await page.waitForFunction(() => document.querySelector('.send-card img')?.naturalWidth === 1080, null, { timeout: 15000 });
    await page.keyboard.press('Escape');
    await page.locator('.bn-x').tap();
    await page.evaluate(() => window.civ.openCity('Leh'));
    check((await page.locator('#panel .kicker').first().innerText()).toLowerCase() === 'ladakh', 'disputed ground is named by its region alone');
  });
  await step('city: a panel opened while another is leaving stays open', async () => {
    const b = await page.locator('#panel').boundingBox();
    await page.mouse.move(195, b.y + 10); await page.mouse.down(); await page.mouse.move(195, b.y + 140, { steps: 3 }); await page.mouse.move(195, 838, { steps: 2 }); await page.mouse.up();
    await page.evaluate(() => window.civ.openCity('Paro'));
    await page.waitForTimeout(900);
    check(!(await page.evaluate(() => document.getElementById('panel').hidden)), 'the second panel is still open');
  });
  await collect(page, problems, 'city');
  await ctx.close();
}

// ---------------------------------------------------------------- 2d. today's place (ui/today.ts, ui/place.ts, ui/door.ts)
{
  const seen = [() => { try { localStorage.setItem('scc.onboarded.v1', '1'); } catch { /* blocked */ } }];
  const card = (page) => page.locator('#welcome');
  await step("today's place: up to three guesses by keyboard, then the place, its story and a way in", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(...seen);
    const { page, problems } = await open(ctx);
    await ready(page);
    await card(page).waitFor({ state: 'visible', timeout: 15000 });
    check(await card(page).getByRole('button', { name: 'Tell me' }).isVisible(), '"Tell me" stands beside the question from the start');
    const line = await page.locator('.td-line').textContent();
    check(line.length <= 90, `the line is at most 90 characters (${line.length})`);
    await card(page).getByRole('button', { name: 'Type a town instead' }).focus();
    await page.keyboard.press('Enter');
    // a town far from today's place, so the first guess is never the answer
    const far = await page.evaluate(() => { const a = window.__civApp, [x, y] = a.today.map.spot; return ['Lahore', 'Colombo', 'Chittagong'].map((n) => a.findCity(n)).filter(Boolean).sort((p, q) => Math.hypot(q.x - x, q.y - y) - Math.hypot(p.x - x, p.y - y))[0].name; });
    for (let i = 0; i < 3; i++) {
      await page.keyboard.type(far);
      await page.keyboard.press('Enter');
      if (i === 0) {
        await page.waitForFunction(() => /kilometres to/.test([...document.querySelectorAll('[role="status"], [aria-live]')].map((e) => e.textContent).join(' ')), null, { timeout: 8000 }).catch(() => {});
        check(/somewhere on this ring/.test(await card(page).innerText()), 'the first ring says what it means');
        const said = await page.evaluate(() => [...document.querySelectorAll('[role="status"], [aria-live]')].map((e) => e.textContent).join(' '));
        check(/kilometres to the (north|south|east|west)/.test(said), `a screen reader hears the distance and direction (${said.slice(0, 120)})`);
      }
      await page.waitForTimeout(1900);
    }
    await page.locator('.td-name').waitFor({ state: 'visible', timeout: 5000 });
    check(!/wrong|miss|fail|attempt|guesses left|score|streak/i.test(await card(page).innerText()), 'the card never counts misses');
    check(await page.evaluate(() => !!document.activeElement?.closest('#welcome')), 'keyboard focus stays in the card at the reveal');
    const id = await page.evaluate(() => JSON.parse(localStorage.getItem('scc.place.v1')).id);
    await page.waitForTimeout(2500);
    await card(page).getByRole('button', { name: 'Send to a friend' }).click();
    const text = await page.locator('#place-send textarea').inputValue();
    const name = (await page.locator('.td-name').evaluate((e) => e.firstChild.textContent)).trim();
    check(text.includes(`?clue=${id}`) && !text.includes(name), `the message for a friend carries the question, not the name (${text})`);
    await page.locator('.td-step').click();
    await page.waitForTimeout(1500);
    check(await page.evaluate(() => !!window.__civApp.panel || !document.getElementById('popup').hidden), '"Step into" opens something');
    await collect(page, problems, "today's place");
    await ctx.close();
  });
  await step('a sent place opens on the question, with no film, also with storage blocked', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
    const { page, problems } = await open(ctx, "?clue=9");
    await ready(page);
    await card(page).waitFor({ state: 'visible', timeout: 15000 });
    check(!(await page.evaluate(() => window.civ.onboardingState().active)), 'no film over a sent place');
    check(!(await page.locator('.td-name').count()), 'the name is not given away');
    await page.locator('.td-tell').click();
    await page.locator('.td-name').waitFor({ state: 'visible', timeout: 4000 });
    await page.waitForTimeout(2600);
    await page.locator('.td-x').click();
    await page.waitForTimeout(300);
    check(!(await page.evaluate(() => /clue=/.test(location.search))), 'the address lets go of the place when the card closes');
    await collect(page, problems, 'sent place');
    await ctx.close();
  });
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
