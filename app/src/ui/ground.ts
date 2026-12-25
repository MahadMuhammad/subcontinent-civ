// Who has held a piece of ground: the one place where realms are counted and named for a city, a town or any
// spot on the map (the reading itself is in reigns.ts).
import type { Data } from '../data';
import type { City } from '../types';
import { FOREIGN_RULE, gridOf, LAST, NOT_SHOWN, readGround, realmName, type Ground, type Place } from './reigns';
import { erasCache, loadEras } from './v2data';

export { heldLine, longestReign, ownLine, pastLine, yearsShown, realmName, theRealm, type Ground, type Place, type Reign } from './reigns';

const hexOf = (d: Data, c: City) => { const i = d.indexById(c.hex || ''); return i >= 0 ? i : d.pick(c.x, c.y); };

export async function cityGround(d: Data, c: City): Promise<Ground | null> {
  const e = await loadEras();
  return e.years.length ? readGround(d, e, hexOf(d, c), c) : null;
}

/** the same answer at once when eras.json is already here (null: not loaded, or nothing known) */
export function cityGroundNow(d: Data, c: City): Ground | null {
  return erasCache?.years.length ? readGround(d, erasCache, hexOf(d, c), c) : null;
}

/** any square; the district it is in says whose old kingdom it was */
export async function hexGround(d: Data, hex: number, at: Place): Promise<Ground | null> {
  const [e] = await Promise.all([loadEras(), d.ensureDistricts().catch(() => null)]);
  const k = d.district[hex] ?? -1, col = (c: string) => { const v = d.districtValue(c, k); return v == null ? null : String(v); };
  return e.years.length ? readGround(d, e, hex, { country: at.country, name: at.name, admin1: col('admin1') ?? at.admin1, district: col('name') }) : null;
}

/** a realm that held both places in the same drawn year: the longest-shared one, never foreign rule */
export function sharedRealm(d: Data, a: City, b: City): string | null {
  const e = erasCache;
  const A = cityGroundNow(d, a), B = cityGroundNow(d, b);
  if (!e || !A || !B) return null;
  // a realm left out of one place's own past (reigns.ts) does not join it to another
  const known = (g: Ground, p: unknown) => g.reigns.some((r) => r.polity === p);
  const n = new Map<number, number>();
  for (const y of e.years) {
    if (y > LAST) break;
    const g = gridOf(e, y), v = g ? g[A.hex] : -1;
    const p = v >= 0 ? e.polities[v] : null;
    if (!p || v !== g![B.hex] || FOREIGN_RULE.has(String(p.type)) || p.type === 'various' || NOT_SHOWN.test(p.name) || !known(A, p) || !known(B, p)) continue;
    n.set(v, (n.get(v) || 0) + 1);
  }
  // one drawn year alone is too thin a claim to join two places by
  const best = [...n].filter((x) => x[1] > 1).sort((x, y) => y[1] - x[1])[0];
  return best ? realmName(e.polities[best[0]]) : null;
}
