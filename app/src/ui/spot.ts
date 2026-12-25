// A place someone may call home: one of the mapped cities, or a town known by name only (ui/towns.ts). The
// homecoming, the sent picture and the link all work from this one shape.
import type { Data } from '../data';
import type { City } from '../types';

export interface Town {
  name: string; x: number; y: number; country: string; admin1: string;
  /** the name in local scripts */
  native?: string[];
  /** old and other well-known names */
  other?: string[];
}

export interface Spot {
  name: string;
  /** the spelling the visitor typed, when it was in another script */
  native?: string;
  country: string;
  admin1: string;
  x: number; y: number;
  /** the square it stands on */
  hex: number;
  /** the land outlined for it */
  hexes: number[];
  city?: City;
  town?: Town;
}

const lands = new Map<number, number[]>();
function landOf(d: Data, c: City): number[] {
  let h = lands.get(c.id);
  if (!h) {
    h = [];
    for (let i = 0; i < d.n; i++) if (d.owner[i] === c.id || d.city[i] === c.id) h.push(i);
    lands.set(c.id, h);
  }
  return h;
}

export function citySpot(d: Data, c: City, native?: string): Spot {
  const at = d.indexById(c.hex || '');
  const hex = at >= 0 ? at : d.pick(c.x, c.y);
  const own = landOf(d, c);
  return { name: c.name, native, country: c.country, admin1: String(c.admin1 || ''), x: c.x, y: c.y, hex, hexes: own.length ? own : hex >= 0 ? [hex] : [], city: c };
}

export function townSpot(d: Data, t: Town, native?: string): Spot {
  const hex = d.pick(t.x, t.y);
  // the state's name as the map has it now; the one filed with the town until the districts are here
  const now = hex >= 0 && d.district[hex] >= 0 && d.districts.n ? d.districtValue('admin1', d.district[hex]) : null;
  return { name: t.name, native, country: t.country, admin1: now ? String(now) : t.admin1, x: t.x, y: t.y, hex, hexes: hex >= 0 ? [hex] : [], town: t };
}

/** the ground is in one of the map's own disputed areas (meta.disputes): places there are named by region alone,
 *  the same on every side */
export const contested = (d: Data, hex: number): boolean => hex >= 0 && d.dispute[hex] >= 0;
const hexOf = (d: Data, c: City) => { const i = d.indexById(c.hex || ''); return i >= 0 ? i : d.pick(c.x, c.y); };

/** "Punjab, Pakistan"; on disputed ground "Ladakh" */
export function whereOf(d: Data, s: Spot): string {
  const land = contested(d, s.hex) ? '' : d.countryName(s.country);
  return [s.admin1 && (s.admin1 !== s.name || !land) ? s.admin1 : '', land].filter(Boolean).join(', ');
}
/** the same for a city in a list; `sep` between region and country */
export function whereCity(d: Data, c: City, sep = ', '): string {
  const land = contested(d, hexOf(d, c)) ? '' : d.countryName(c.country), a = String(c.admin1 || '');
  return [a && (a !== c.name || !land) ? a : '', land].filter(Boolean).join(sep);
}
/** the country's colour, or gold where naming a country would take a side */
export const placeColor = (d: Data, country: string, hex: number): string => (contested(d, hex) ? '#c9a64a' : d.meta.countries[country]?.color || '#888');
export const cityColor = (d: Data, c: City): string => placeColor(d, c.country, hexOf(d, c));

/** what "Today" is called on this ground: the country cities.json gives, or the region on disputed ground */
export function todayName(d: Data, s: Spot): string {
  return s.hex >= 0 && d.dispute[s.hex] >= 0 && s.admin1 ? s.admin1 : d.countryName(s.country);
}
