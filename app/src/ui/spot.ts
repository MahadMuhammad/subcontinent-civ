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

/** "Punjab, Pakistan"; a town on disputed ground is placed by its region alone */
export function whereOf(d: Data, s: Spot): string {
  const land = s.town && s.hex >= 0 && d.dispute[s.hex] >= 0 ? '' : d.countryName(s.country);
  return [s.admin1 && s.admin1 !== s.name ? s.admin1 : '', land].filter(Boolean).join(', ');
}

/** what "Today" is called on this ground: the country cities.json gives, or the region on disputed ground */
export function todayName(d: Data, s: Spot): string {
  return s.hex >= 0 && d.dispute[s.hex] >= 0 && s.admin1 ? s.admin1 : d.countryName(s.country);
}
