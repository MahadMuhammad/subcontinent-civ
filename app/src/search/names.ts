// Names people type: the scripts of the region, old and common spellings, and towns that have no page of their
// own. names.json is built by pipeline/85_search/build_names.py from Wikidata (CC0) and published birthplaces;
// it is fetched the first time somebody uses the search box, never at start-up.
import file from './names.json?url';
import type { Data } from '../data';
import type { City } from '../types';
import type { Town } from '../ui/spot';

export interface CityNames { c: City; other: string[]; native: string[] }
export interface Names { cities: CityNames[]; towns: (Town & { other: string[] })[] }

interface NamesFile { admin1: string[]; cities: Record<string, [string[], string[]]>; towns: [string, number, number, string, number, string[], string[]][] }

let cache: Promise<Names> | null = null;
export function loadNames(d: Data): Promise<Names> {
  return (cache ??= fetch(file).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<NamesFile>; }).then((j) => ({
    cities: Object.entries(j.cities).flatMap(([id, [other, native]]) => { const c = d.cityById.get(+id); return c ? [{ c, other: other.filter((n) => latin(n) !== latin(c.name)), native }] : []; }),
    towns: j.towns.map(([name, x, y, country, a, native, other]) => ({ name, x, y, country, admin1: j.admin1[a], native, other })),
  })).catch((e) => { cache = null; throw e; }));
}

/** Latin letters without accents, lower case */
export const latin = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, '');

/** typed in another script than Latin */
export const isNative = (s: string) => /[^\u0000-\u024f\u1e00-\u1eff\u2000-\u206f]/.test(s);

/** one form for spellings that differ only in how they are written down: dots under letters, nasal signs,
 *  Arabic and Urdu forms of the same letter, spaces and joiners */
export function native(s: string): string {
  return s.normalize('NFD')
    .replace(/[\u093c\u09bc\u0a3c\u0abc\u0b3c]/g, '')
    .replace(/[\u064b-\u065f\u0670\u0610-\u061a]/g, '')
    .replace(/[يىئ]/g, 'ی').replace(/ك|ڪ/g, 'ک').replace(/[ةھۃہۀ]/g, 'ه').replace(/ۍ|ې/g, 'ی').replace(/[أإآ]/g, 'ا')
    .replace(/[ङञणनम]\u094d(?=[क-म])/g, '\u0902').replace(/\u0901/g, '\u0902')
    .replace(/[ঙঞণনম]\u09cd(?=[ক-ম])/g, '\u0982').replace(/\u0981/g, '\u0982')
    // joined and unjoined letters are written either way (হায়দ্রাবাদ, হায়দরাবাদ)
    .replace(/[\u094d\u09cd\u0a4d\u0acd\u0b4d\u0c4d\u0ccd\u0d4d]/g, '')
    .replace(/[\s\u200b-\u200f\u00ad\-–—.·‘’'"]+/g, '')
    .toLowerCase();
}

/** the spelling on the list that the typed text names, if it names one in full */
export function sameSpelling(list: string[] | undefined, typed: string): string | undefined {
  const q = native(typed);
  return list?.find((n) => native(n) === q);
}
