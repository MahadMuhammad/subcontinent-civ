// Who has held a piece of ground: the one place where realms are counted and named for a city, a town or any
// spot on the map (the reading itself is in reigns.ts).
import type { Data } from '../data';
import type { City } from '../types';
import { FOREIGN_RULE, gridOf, LAST, NOT_SHOWN, readGround, realmName, type Ground } from './reigns';
import { erasCache, loadEras } from './v2data';

export { heldLine, longestReign, pastLine, realmName, theRealm, type Ground, type Reign } from './reigns';

const hexOf = (d: Data, c: City) => { const i = d.indexById(c.hex || ''); return i >= 0 ? i : d.pick(c.x, c.y); };

export async function cityGround(d: Data, c: City): Promise<Ground | null> {
  const e = await loadEras();
  return e.years.length ? readGround(d, e, hexOf(d, c), c.country) : null;
}

/** the same answer at once when eras.json is already here (null: not loaded, or nothing known) */
export function cityGroundNow(d: Data, c: City): Ground | null {
  return erasCache?.years.length ? readGround(d, erasCache, hexOf(d, c), c.country) : null;
}

/** any square; `country` is today's country there */
export async function hexGround(d: Data, hex: number, country: string | null): Promise<Ground | null> {
  const e = await loadEras();
  return e.years.length ? readGround(d, e, hex, country) : null;
}

/** a realm that held both places in the same drawn year: the longest-shared one, never foreign rule */
export function sharedRealm(d: Data, a: City, b: City): string | null {
  const e = erasCache;
  const A = cityGroundNow(d, a), B = cityGroundNow(d, b);
  if (!e || !A || !B) return null;
  const n = new Map<number, number>();
  for (const y of e.years) {
    if (y > LAST) break;
    const g = gridOf(e, y), v = g ? g[A.hex] : -1;
    const p = v >= 0 ? e.polities[v] : null;
    if (!p || v !== g![B.hex] || FOREIGN_RULE.has(String(p.type)) || p.type === 'various' || NOT_SHOWN.test(p.name)) continue;
    n.set(v, (n.get(v) || 0) + 1);
  }
  // one drawn year alone is too thin a claim to join two places by
  const best = [...n].filter((x) => x[1] > 1).sort((x, y) => y[1] - x[1])[0];
  return best ? realmName(e.polities[best[0]]) : null;
}
