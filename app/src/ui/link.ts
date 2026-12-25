// The address a visit begins with. A link to a city, /c/<slug>, is a small page of its own made at build time
// (scripts/pages/city-pages.mjs): it carries the city's title for the preview, then opens the map on that city.
// data.ts reads this before anything else runs.
import { slugify } from './slug';

/** the parameters of this visit; a /c/<slug> page counts as ?city=<id>&sent=1 and /been (the invitation that goes
 *  with somebody's map) as ?been=1, and the address goes back to the site's root. An address the site does not have
 *  (404.html) opens the map as well: a typed /c/Lahore goes on to /c/lahore, /c/nowhere says there is no such city */
export function openedAddress(): URLSearchParams {
  const p = new URLSearchParams(location.search);
  const el = document.documentElement, city = el.dataset.city;
  if (city) { p.set('city', city); p.set('sent', '1'); } else if (el.dataset.invite) p.set('been', '1'); else if (el.dataset.lost) lost(p); else return p;
  p.delete('view');
  const root = new URL('.', document.baseURI).href;
  try {
    const base = document.querySelector('base');
    if (base) base.href = root;
    history.replaceState(null, '', `${root}?${p}`);
  } catch { /* sandboxed: the page still opens on its city */ }
  if (el.dataset.title) document.title = el.dataset.title;
  return p;
}

function lost(p: URLSearchParams) {
  let path = location.pathname;
  try { path = decodeURIComponent(path); } catch { /* a stray % */ }
  if (/^\/been\/?$/i.test(path)) { p.set('been', '1'); return; }
  const said = /^\/c\/+(.*?)\/*$/i.exec(path)?.[1];
  if (!said) return;
  const slug = slugify(said);
  if (slug && path !== `/c/${slug}`) location.replace(new URL(`c/${slug}`, document.baseURI).href + location.search);
  p.set('city', said.replace(/[-+_/\s]+/g, ' ').trim());
}

/** somebody sent this link to a place (not a view of the map, a year, a comparison…) */
export function sentPlace(p: URLSearchParams, own: boolean): boolean {
  if (p.has('sent')) return true;
  return !own && (p.has('city') || p.has('place')) && !['lens', 'era', 'compare', 'pedia', 'tour', 'advisor', 'explorer', 'panel', 'ui', 'worldview', 'month', 'sync', 'intro'].some((k) => p.has(k));
}
