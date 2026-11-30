// Lead's verification screenshots: node scripts/shot_lead.cjs <baseUrl> '<json shots>'
const { chromium } = require('playwright');
(async () => {
  const [url, shotsJson] = [process.argv[2], process.argv[3]];
  const shots = JSON.parse(shotsJson);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.civ && window.civ.ready, null, { timeout: 120000 });
  await page.evaluate(() => window.civ.ready);
  for (const s of shots) {
    await page.evaluate(s.js);
    await page.evaluate(() => window.civ.idle && window.civ.idle());
    await page.waitForTimeout(s.wait || 1500);
    await page.screenshot({ path: `/tmp/claude-0/-home-user/7a8f52cb-6f7a-5657-b09c-137e0e990773/scratchpad/${s.name}.png` });
  }
  console.log('errors:', errs.slice(0, 10).join(' | '));
  await browser.close();
})();
