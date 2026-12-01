// Verification screenshots of a running build of the app.
//   node scripts/shot_lead.cjs <baseUrl> '<json shots>'
//   shots: [{"name": "home", "js": "civ.home(0)", "wait": 1500}, ...]  (js runs in the page; window.civ API)
//   output: $SHOT_DIR or ./out/shots/<name>.png; exits 1 on bad arguments or page errors.
const fs = require('fs');
const path = require('path');
// Playwright: a global/NODE_PATH install, else the copy pinned in app/package.json (app/node_modules)
const { chromium } = (() => {
  try { return require('playwright'); } catch (e) {
    return require(require.resolve('playwright', { paths: [path.join(__dirname, '..', 'app')] }));
  }
})();

const [url, shotsJson] = [process.argv[2], process.argv[3]];
if (!url || !shotsJson) {
  console.error("usage: node scripts/shot_lead.cjs <baseUrl> '<json shots>'");
  process.exit(2);
}
const OUT_DIR = process.env.SHOT_DIR || path.join(process.cwd(), 'out', 'shots');
fs.mkdirSync(OUT_DIR, { recursive: true });

(async () => {
  const shots = JSON.parse(shotsJson);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errs = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    await page.goto(url);
    await page.waitForFunction(() => window.civ && window.civ.ready, null, { timeout: 120000 });
    await page.evaluate(() => window.civ.ready);
    for (const s of shots) {
      await page.evaluate(s.js);
      await page.evaluate(() => window.civ.idle && window.civ.idle());
      await page.waitForTimeout(s.wait || 1500);
      await page.screenshot({ path: path.join(OUT_DIR, `${s.name}.png`) });
      console.log('shot', path.join(OUT_DIR, `${s.name}.png`));
    }
    console.log('errors:', errs.length ? errs.slice(0, 10).join(' | ') : 'none');
    if (errs.some((e) => e.startsWith('pageerror'))) process.exitCode = 1;
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
