// The address of a city's own page, /c/<slug>. No imports: scripts/pages/city-pages.mjs uses the same rule.
interface Named { id: number; name: string; country: string; pop?: number | null }

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f’']/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const LAND: Record<string, string> = { IND: 'india', PAK: 'pakistan', BGD: 'bangladesh', NPL: 'nepal', BTN: 'bhutan', LKA: 'sri-lanka', MDV: 'maldives' };

export const slugify = plain;

/** the name; two cities that share one add their country, and a second one in the same country its number */
export function slugOf(c: Named, all: Named[]): string {
  const s = plain(c.name);
  const same = all.filter((x) => plain(x.name) === s);
  if (same.length < 2) return s;
  const here = same.filter((x) => x.country === c.country).sort((a, b) => (b.pop || 0) - (a.pop || 0));
  const k = here.findIndex((x) => x.id === c.id);
  return `${s}-${LAND[c.country] ?? plain(c.country)}${k > 0 ? `-${k + 1}` : ''}`;
}
