// Build and run from the repository root:
//   (cd app && pnpm install --frozen-lockfile && pnpm exec playwright install chromium)
//   VITE_GA4_MEASUREMENT_ID=G-TESTMAP000 bash scripts/pages/build.sh
//   node app/tests/analytics.mjs [root=out/pages]
//
// The production hostname is mapped to the local static build. All external HTTP requests
// are intercepted, including the Google tag, which is fulfilled with a local stub.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startServer } from './serve.mjs';

const map = 'https://maps.mmahad.com';
const legacyMap = 'https://map.mmahad.com';
const id = 'G-TESTMAP000';
const tag = `https://www.googletagmanager.com/gtag/js?id=${id}`;
const preference = 'civ-analytics-opt-in';
const server = await startServer({ root: process.argv[2] || 'out/pages', gzip: false });
let browser;

try {
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  let tagLoads = 0;
  const unexpected = [];
  await context.route('**/*', async (route) => {
    const request = new URL(route.request().url());
    if (request.origin === new URL(server.url).origin) return route.continue();
    if (request.origin === map || request.origin === legacyMap) {
      const local = new URL(server.url);
      local.pathname = request.pathname;
      local.search = request.search;
      const response = await route.fetch({ url: local.href, maxRedirects: 0 });
      return route.fulfill({ response });
    }
    if (request.href === tag) {
      tagLoads++;
      assert.equal(route.request().headers().referer, undefined, 'tag request does not include the referrer');
      return route.fulfill({
        contentType: 'application/javascript',
        body: 'window.testTagCommands = (window.dataLayer ?? []).map((entry) => Array.from(entry));',
      });
    }
    unexpected.push(request.href);
    return route.abort();
  });

  await context.addInitScript(() => {
    window.testCspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => window.testCspViolations.push(event.blockedURI));
  });

  async function load(page, url, options) {
    await page.goto(url, options);
    await page.waitForFunction(() => window.civ?.ready);
    await page.evaluate(() => window.civ.ready);
    const skip = page.getByRole('button', { name: 'Skip intro' });
    if (await skip.isVisible()) await skip.click();
  }

  const openAbout = async (page) => {
    await page.getByRole('button', { name: 'About and help' }).click();
    await page.locator('#pedia .pedia-frame').waitFor({ state: 'visible' });
    return page.getByRole('checkbox', { name: 'Share map usage with Google Analytics' });
  };
  const closeAbout = (page) => page.getByRole('button', { name: 'Close the Civilopedia' }).click();
  const lens = (page, key) => page.locator(`#lens-quick [data-lens="${key}"]`);
  const commands = (page) => page.evaluate(() => (window.dataLayer ?? []).map((entry) => Array.from(entry)));
  const events = async (page) => (await commands(page)).filter(([command]) => command === 'event').map(([, ...event]) => event);

  const offHost = await context.newPage();
  await offHost.addInitScript((key) => localStorage.setItem(key, '1'), preference);
  for (const url of [server.url, legacyMap]) {
    await load(offHost, url);
    await openAbout(offHost);
    assert.equal(await offHost.locator('[data-analytics-opt-in]').count(), 0, `analytics control absent on ${url}`);
    assert.deepEqual(await commands(offHost), [], `no analytics commands on ${url}`);
  }
  await offHost.close();

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // A map-state query and a referrer path must never appear in analytics commands.
  const referrer = 'https://referrer.example';
  await load(page, `${map}/?lens=density&query=private-search`, { referer: `${referrer}/private-path?token=example` });
  const optIn = await openAbout(page);
  await optIn.waitFor({ state: 'visible' });
  assert.equal(await optIn.isChecked(), false, 'fresh visitor is opted out');
  await closeAbout(page);
  await lens(page, 'political').click();
  assert.deepEqual(await commands(page), []);
  assert.equal(tagLoads, 0);

  await openAbout(page);
  await optIn.check();
  await page.waitForFunction(() => window.dataLayer?.some((entry) => entry[1] === 'page_view'));
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), preference), '1');
  assert.equal(tagLoads, 1);
  const pageFields = {
    page_location: `${map}/`,
    page_referrer: `${referrer}/`,
  };
  const defaults = {
    ...pageFields,
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_domain: 'maps.mmahad.com',
  };
  const initialCommands = await page.evaluate(() => window.testTagCommands);
  assert.deepEqual(initialCommands.map(([command]) => command), ['set', 'js', 'config'], 'the tag starts with canonical defaults and auto page views disabled');
  assert.deepEqual(initialCommands[0], ['set', defaults]);
  assert.deepEqual(initialCommands[2], ['config', id, defaults]);
  const expected = [['page_view', pageFields]];
  assert.deepEqual(await events(page), expected);
  await page.keyboard.press('Escape');
  await optIn.waitFor({ state: 'hidden' });

  await lens(page, 'density').click();
  await lens(page, 'density').click();
  await lens(page, 'history').click();
  await page.waitForFunction(() => window.dataLayer?.some((entry) => entry[1] === 'history_open'));
  await lens(page, 'history').click();
  expected.push(['lens_change', { ...pageFields, lens_key: 'density' }], ['lens_change', { ...pageFields, lens_key: 'history' }], ['history_open', pageFields]);
  assert.deepEqual(await events(page), expected, 'only changed lenses and a History entry count');

  // Internal map state, tour stops, and restoration must not look like user choices.
  await page.evaluate(async () => {
    await window.civ.setLens('political');
    await window.civ.setEra(1650);
    await window.civ.startTour();
    await window.civ.tourStep(1);
    await window.civ.stopTour();
  });
  assert.deepEqual(await events(page), expected, 'map and tour automation generate no events');

  const tour = page.locator('#tour-card');
  const startTour = page.getByRole('button', { name: 'Take the guided tour' });
  const next = tour.locator('[data-t="next"]');
  async function waitForArrival() {
    // The next frame can still show the previous stop's progress just after a click.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.waitForFunction(() => parseFloat(document.querySelector('#tour-card .tc-prog i')?.style.width) > 0);
  }
  await startTour.click();
  await tour.getByRole('button', { name: 'End the tour' }).click();
  await tour.waitFor({ state: 'hidden' });
  expected.push(['tour_start', pageFields]);
  assert.deepEqual(await events(page), expected, 'abandoning a tour only counts as a start');

  await startTour.click();
  await tour.locator('[data-i]').last().click();
  await waitForArrival();
  await next.click();
  await tour.waitFor({ state: 'hidden' });
  expected.push(['tour_start', pageFields]);
  assert.deepEqual(await events(page), expected, 'jumping to the final stop does not complete a tour');

  await startTour.click();
  await tour.waitFor();
  const count = await page.evaluate(() => window.civ.tourState().n);
  assert.ok(count > 1, 'tour has multiple stops to complete');
  for (let stop = 0; stop < count; stop++) {
    await waitForArrival();
    assert.equal(await page.evaluate(() => window.civ.tourState().index), stop);
    await next.click();
  }
  await tour.waitFor({ state: 'hidden' });
  expected.push(['tour_start', pageFields], ['tour_complete', pageFields]);
  assert.deepEqual(await events(page), expected, 'finishing successive stops counts exactly once');

  await openAbout(page);
  await optIn.uncheck();
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), preference), null);
  assert.equal(await page.evaluate((key) => window[key], `ga-disable-${id}`), true);
  await closeAbout(page);
  await lens(page, 'political').click();
  assert.deepEqual(await events(page), expected, 'revoking consent stops events immediately');
  await openAbout(page);
  await optIn.check();
  assert.equal(tagLoads, 1, 're-opt-in does not insert a second script');
  assert.deepEqual(await events(page), expected, 're-opt-in does not repeat the page view');

  // Start-at-first-stop links count. Links that open an individual later stop do not.
  for (const stop of [1, 2]) {
    const linked = await context.newPage();
    await load(linked, `${map}/?tour=${stop}`);
    await linked.locator('#tour-card').waitFor();
    await linked.waitForFunction(() => window.dataLayer?.some((entry) => entry[1] === 'page_view'));
    const linkedFields = { page_location: `${map}/`, page_referrer: '' };
    const linkedEvents = [['page_view', linkedFields]];
    if (stop === 1) linkedEvents.push(['tour_start', linkedFields]);
    assert.deepEqual(await events(linked), linkedEvents, `tour link to stop ${stop}`);
    await linked.close();
  }
  await optIn.uncheck();
  await closeAbout(page);

  assert.deepEqual(await page.evaluate(() => window.testCspViolations), [], 'production CSP permits the opt-in tag');
  await page.reload();
  await page.evaluate(() => window.civ.ready);
  await openAbout(page);
  assert.equal(await optIn.isChecked(), false, 'revocation persists across page loads');
  assert.equal(tagLoads, 3, 'consent applies to new pages until revoked');
  assert.deepEqual(await commands(page), []);
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, [], 'all external traffic was intercepted');
  console.log('analytics: passed (hostname, consent, payloads, explicit lenses/History, tours, and revocation)');
  // background loads (audio, history data) may still be in the route handler when the browser closes
  await context.unrouteAll({ behavior: 'ignoreErrors' });
} finally {
  await browser?.close();
  await server.close();
}
