#!/usr/bin/env node
// Render stills (or every frame) of the drift opener through trailer/drift/preview.html in headless Chromium.
//   node trailer/drift/render_stills.cjs --out DIR [--times 0,1.5,3] [--n 16] [--frames] [--fps 30] [--port 5193]
// --n N renders N stills evenly over the timeline (default 16); --frames renders every frame at --fps as JPEGs
// (f00000.jpg ...) for ffmpeg. Serves the repository root itself on 127.0.0.1:PORT.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = (() => {
  try { return require('playwright'); } catch (e) { return require(require.resolve('playwright', { paths: [path.join(__dirname, '..', '..', 'app')] })); }
})();

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const has = (k) => args.includes('--' + k);
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.resolve(opt('out', path.join(__dirname, 'stills')));
const PORT = +opt('port', 5193), FPS = +opt('fps', 30);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--force-color-profile=srgb', '--hide-scrollbars'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('[console]', m.text()); });
  await page.goto(`http://127.0.0.1:${PORT}/trailer/drift/preview.html?still=1`);
  await page.waitForFunction(() => window.__driftReady === true, null, { timeout: 120000 });
  const dur = await page.evaluate(() => SCCDrift.duration);
  let times;
  if (has('frames')) times = Array.from({ length: Math.round(dur * FPS) }, (_, i) => i / FPS);
  else if (opt('times')) times = opt('times').split(',').map(Number);
  else { const n = +opt('n', 16); times = Array.from({ length: n }, (_, i) => +(i * dur / (n - 1)).toFixed(3)); }
  const ms = [];
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    ms.push(await page.evaluate((t) => window.drawAt(t), t));
    if (has("timing")) console.log(`t=${t.toFixed(2)} ${ms[ms.length - 1].toFixed(0)} ms`);
    const name = has('frames') ? `f${String(i).padStart(5, '0')}.jpg` : `drift_${t.toFixed(2).padStart(5, '0')}.jpg`;
    const el = await page.$('#c');
    await el.screenshot({ path: path.join(OUT, name), type: 'jpeg', quality: 92 });
    if (has('frames') && i % 60 === 0) console.log(`frame ${i}/${times.length}`);
  }
  ms.sort((a, b) => a - b);
  console.log(`rendered ${times.length} frames; render() ms: median ${ms[ms.length >> 1].toFixed(0)}, max ${ms[ms.length - 1].toFixed(0)}`);
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
