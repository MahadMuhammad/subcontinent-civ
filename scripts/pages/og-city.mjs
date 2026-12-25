#!/usr/bin/env node
// Makes app/public/og-city.jpg, the one preview picture of every /c/<city> page, from the built site:
//   node scripts/pages/og-city.mjs            (after scripts/pages/build.sh; needs app's Playwright)
// Run it again when the look of the land changes. No place is named in it: it stands for all of them.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { startServer } from '../../app/tests/serve.mjs';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const { chromium } = createRequire(`${repo}app/package.json`)('playwright');
const srv = await startServer({ root: `${repo}out/pages`, port: 0 });
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto(`${srv.url}?ui=0&intro=0`);
  await page.waitForFunction(() => window.__civApp && !document.getElementById('loading'), null, { timeout: 90000 });
  await page.waitForFunction(() => window.__civApp.map.painter.light, null, { timeout: 60000 }); // the baked light of the land is in
  await page.waitForTimeout(1500);
  const url = await page.evaluate(async () => {
    const app = window.__civApp, d = app.d, W = 1200, H = 630, s = 4.3;
    const c0 = app.findCity('Sylhet');
    const lit = []; let x = 0, y = 0;
    for (let i = 0; i < d.n; i++) if (d.owner[i] === c0.id || d.city[i] === c0.id) { lit.push(i); x += d.x[i]; y += d.y[i]; }
    x /= lit.length; y /= lit.length;
    const land = document.createElement('canvas'); land.width = land.height = W;
    const ox = x * s - 890, oy = -y * s - H / 2;
    const none = () => {};
    Object.assign(Object.create(app.map.painter), { disputes: none, borders: none, sky: null })
      .paint(land.getContext('2d'), s, ox, oy, W, { ...app.map.style, lens: null, worldview: 'defacto', grid: false, admin: false });
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const c = out.getContext('2d');
    c.drawImage(land, 0, 0);
    const R = 20 / Math.sqrt(3) * s, K = [0, 1, 2, 3, 4, 5].map((k) => { const a = Math.PI / 180 * (60 * k - 30); return [Math.cos(a) * R, Math.sin(a) * R]; });
    const cell = (i, grow) => { const cx = d.x[i] * s - ox, cy = -d.y[i] * s - oy; K.forEach((p, k) => (k ? c.lineTo : c.moveTo).call(c, cx + p[0] * grow, cy + p[1] * grow)); c.closePath(); };
    c.beginPath(); c.rect(0, 0, W, H); for (const i of lit) cell(i, 1.01);
    c.fillStyle = 'rgba(4,13,21,0.6)'; c.fill('evenodd');
    // the outer edges only
    const count = new Map(), edge = (a, b) => [a, b].map((p) => p.map(Math.round).join()).sort().join('|');
    const all = [];
    for (const i of lit) { const cx = d.x[i] * s - ox, cy = -d.y[i] * s - oy; for (let k = 0; k < 6; k++) { const a = [cx + K[k][0], cy + K[k][1]], b = [cx + K[(k + 1) % 6][0], cy + K[(k + 1) % 6][1]]; const e = edge(a, b); all.push([e, a, b]); count.set(e, (count.get(e) || 0) + 1); } }
    c.beginPath(); for (const [e, a, b] of all) if (count.get(e) === 1) { c.moveTo(...a); c.lineTo(...b); }
    c.lineCap = 'round'; c.shadowColor = 'rgba(255,206,100,.95)'; c.shadowBlur = 18; c.strokeStyle = '#ffe08c'; c.lineWidth = 5; c.stroke(); c.shadowBlur = 0;
    const g = c.createLinearGradient(330, 0, 760, 0); g.addColorStop(0, 'rgba(5,15,24,.95)'); g.addColorStop(1, 'rgba(5,15,24,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    await Promise.all(['700 70px Cinzel', '600 34px "Cormorant Garamond"', '600 24px Inter'].map((f) => document.fonts.load(f)));
    c.fillStyle = '#f3d58a'; c.font = '700 66px Cinzel'; c.fillText('The story of', 64, 226); c.fillText('your ground', 64, 304);
    c.fillStyle = '#d9b04f'; c.fillRect(66, 338, 92, 3);
    c.fillStyle = '#f8efda'; c.font = '600 36px "Cormorant Garamond"'; c.fillText('Every realm that has held it,', 64, 398); c.fillText('from the first cities to today.', 64, 442);
    c.fillStyle = '#e3bd5f'; c.font = '600 24px Inter'; c.fillText('Find your city · maps.mmahad.com', 64, 540);
    c.fillStyle = 'rgba(243,232,205,.8)'; c.font = '500 15px Inter'; c.textAlign = 'right'; c.fillText('© OpenStreetMap contributors', W - 24, H - 20);
    return out.toDataURL('image/jpeg', 0.86);
  });
  const jpg = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(`${repo}app/public/og-city.jpg`, jpg);
  console.log(`app/public/og-city.jpg ${jpg.length} bytes`);
} finally { await browser.close(); await srv.close(); }
