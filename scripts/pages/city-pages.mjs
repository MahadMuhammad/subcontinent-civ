#!/usr/bin/env node
// A small page for every city, /c/<slug>: its own title and description for link previews, and the map behind it
// (app/src/ui/link.ts turns the page into ?city=<id>). Made after the Vite build, from the published data:
//   node --experimental-strip-types scripts/pages/city-pages.mjs out/pages
// Cities are read at build time, so a renamed city gets its new address by itself. Old and other published names
// (alt_names, and the spellings search knows) lead to the same page, unless another city needs the address.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(process.argv[2] || 'out/pages');
const repo = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const ts = (f) => import(pathToFileURL(join(repo, 'app/src/ui', f)).href);
const { proudLine, warmLine } = await ts('lines.ts');
const { pastLine, readGround } = await ts('reigns.ts');
const { slugOf, slugify } = await ts('slug.ts');
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));

const cities = json(join(root, 'data/cities.json'));
const info = json(join(root, 'data/cityinfo.json'));
const eras = json(join(root, 'data/eras.json'));
const hex = json(join(root, 'data/hexes.json')).cols;
const names = json(join(repo, 'app/src/search/names.json')).cities;
const shell = readFileSync(join(root, 'index.html'), 'utf8');
const infoOf = (c) => (info.cities ?? info)[String(c.id)] ?? null;
const squares = { n: hex.id.length, x: hex.x, y: hex.y };
const at = new Map(hex.id.map((h, i) => [h, i]));
eras.years.sort((a, b) => a - b);

const LAND = { IND: 'India', PAK: 'Pakistan', BGD: 'Bangladesh', NPL: 'Nepal', BTN: 'Bhutan', LKA: 'Sri Lanka', MDV: 'Maldives' };
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** replace exactly one place in the shell; a changed index.html must not silently ship half a page */
function swap(html, re, to) {
  if ((html.match(new RegExp(re.source, re.flags + 'g')) || []).length !== 1) throw new Error(`city pages: ${re} should match index.html once`);
  return html.replace(re, () => to);
}
const meta = (html, attr, key, value) => swap(html, new RegExp(`<meta ${attr}="${key}" content="[^"]*" />`), `<meta ${attr}="${key}" content="${esc(value)}" />`);

const site = /<link rel="canonical" href="([^"]+)" \/>/.exec(shell)[1];
const homeTitle = /<title>([^<]*)<\/title>/.exec(shell)[1];

const slugs = new Map(cities.map((c) => [slugOf(c, cities), c]));
if (slugs.size !== cities.length) throw new Error('city pages: two cities share an address');
const main = new Map([...slugs].map(([s, c]) => [c.id, s]));

function page(c) {
  const url = `${site}c/${main.get(c.id)}`;
  const i = infoOf(c);
  const ground = at.has(c.hex) ? readGround(squares, eras, at.get(c.hex), c) : null;
  // on ground the map marks as disputed, the region alone (the same rule as app/src/ui/spot.ts)
  const land = hex.dispute?.[at.get(c.hex)] ? '' : LAND[c.country];
  const where = [c.admin1 && (c.admin1 !== c.name || !land) ? c.admin1 : '', land].filter(Boolean).join(', ');
  const title = `${c.name}, ${where}: the story of this ground`;
  const said = [pastLine(ground), proudLine(c, i, cities), warmLine(i)].filter(Boolean).slice(0, 2).join(' ');
  const text = `${said} Watch the years roll over ${c.name}, then find your own city.`.trim();
  let h = shell;
  h = swap(h, /<html lang="en">/, `<html lang="en" data-city="${c.id}" data-title="${homeTitle}">`);
  // everything the page loads is at the site's root, one level up
  h = swap(h, /<meta charset="utf-8" \/>/, '<meta charset="utf-8" />\n  <base href="../" />');
  h = swap(h, /<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  h = swap(h, /<link rel="canonical" href="[^"]+" \/>/, `<link rel="canonical" href="${url}" />`);
  h = meta(h, 'name', 'description', text);
  h = meta(h, 'property', 'og:url', url);
  h = meta(h, 'property', 'og:title', title);
  h = meta(h, 'property', 'og:description', text);
  h = meta(h, 'property', 'og:image', `${site}og-city.jpg`);
  h = meta(h, 'property', 'og:image:alt', 'A city’s land glowing on the map of the subcontinent, with the words: The story of your ground');
  h = meta(h, 'name', 'twitter:title', title);
  h = meta(h, 'name', 'twitter:description', text);
  h = meta(h, 'name', 'twitter:image', `${site}og-city.jpg`);
  return h;
}

rmSync(join(root, 'c'), { recursive: true, force: true });
mkdirSync(join(root, 'c'), { recursive: true });
const write = (slug, html) => writeFileSync(join(root, 'c', `${slug}.html`), html);
const html = new Map(cities.map((c) => [c.id, page(c)]));
for (const [slug, c] of slugs) write(slug, html.get(c.id));

// other names: /c/bombay opens Mumbai. A name that fits two places is left out, except for the best-known
// (largest) of several cities of the same name: /c/hyderabad
const wants = new Map();
const want = (name, c, own) => {
  const s = slugify(String(name || ''));
  if (s.length < 3 || slugs.has(s)) return;
  wants.set(s, [...(wants.get(s) || []), { c, own }]);
};
for (const c of cities) {
  want(c.name, c, true);
  for (const n of [...(Array.isArray(c.alt_names) ? c.alt_names : []), ...(names[String(c.id)]?.[0] || [])]) want(n, c, false);
}
let extra = 0;
for (const [s, all] of wants) {
  const own = all.filter((x) => x.own).sort((a, b) => (b.c.pop || 0) - (a.c.pop || 0));
  const ids = new Set(all.map((x) => x.c.id));
  const c = own.length ? own[0].c : ids.size === 1 ? all[0].c : null;
  if (c) { write(s, html.get(c.id)); extra++; }
}

// /been: what goes with "Send my map" (app/src/ui/been.ts). It knows nothing about the sender.
{
  const title = 'Where have you been? Light up your own map';
  const text = 'Tap the cities you know, from Gilgit to Kandy, and watch them light up in gold. Then send your map to somebody.';
  let h = shell;
  h = swap(h, /<html lang="en">/, `<html lang="en" data-invite="been" data-title="${homeTitle}">`);
  h = swap(h, /<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  h = meta(h, 'name', 'description', text);
  h = meta(h, 'property', 'og:url', `${site}been`);
  for (const [a, p] of [['property', 'og'], ['name', 'twitter']]) { h = meta(h, a, `${p}:title`, title); h = meta(h, a, `${p}:description`, text); }
  writeFileSync(join(root, 'been.html'), h);
}

// 404.html: the map again, for an address the site does not have. Without it Cloudflare Pages answers those with
// index.html, whose files are then looked for beside the unknown address and never found.
writeFileSync(join(root, '404.html'), swap(swap(shell, /<html lang="en">/, `<html lang="en" data-lost="1" data-title="${homeTitle}">`),
  /<meta charset="utf-8" \/>/, '<meta charset="utf-8" />\n  <base href="/" />\n  <meta name="robots" content="noindex" />'));

// the sitemap names each city once, under its main address
const map = join(root, 'sitemap.xml');
const xml = readFileSync(map, 'utf8');
writeFileSync(map, xml.replace('</urlset>', `${[...slugs.keys()].sort().map((s) => `  <url><loc>${site}c/${s}</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>\n`).join('')}</urlset>`));
console.log(`city pages: ${slugs.size} cities, ${extra} other names, sitemap ${slugs.size + 1} addresses`);
