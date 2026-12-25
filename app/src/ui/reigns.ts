// How the past of a piece of ground is read from eras.json, counted and put into words. No imports besides
// types: scripts/pages/city-pages.mjs writes the same lines into the /c/<name> pages. The file draws approximate
// borders for a few dozen years, so the wording is always "at least".
import type { ErasData, Polity } from './v2data';

export interface Reign {
  /** the first drawn year this realm holds the ground in this run */
  year: number;
  /** drawn years in this run */
  drawn: number;
  polity: Polity;
  /** name for the screen: no scholarly brackets */
  name: string;
  color: string;
  /** counted in `held` (a loose group of states or an archaeological culture is shown, not counted) */
  counted: boolean;
}

export interface Ground {
  /** the square the answer was read from */
  hex: number;
  /** in order, up to 1900; the same realm twice in a row is one reign */
  reigns: Reign[];
  /** different realms up to 1900 */
  held: number;
  /** the present country's first drawn year here, when it has held the ground without a break since */
  sameSince: number | null;
  /** the place has an entry in OWN */
  own?: Own;
}

/** where a place is, as far as the reading of its past needs it */
export interface Place { country: string | null; admin1?: string | null; name?: string | null; district?: string | null }

interface Own {
  /** "IND|Manipur": country and state */
  at: RegExp;
  /** only these cities, or towns in these districts (without either: the whole state) */
  cities?: RegExp; districts?: RegExp;
  /** the line about its past; without one the line is counted as everywhere else */
  line?: string;
  /** of the drawn realms show only these; or leave these out; or read one as another (the realm that was really there).
   *  None of the three and no `roll`: the maps do not know this ground, so no years are shown */
  keep?: RegExp; drop?: RegExp; swap?: [RegExp, string]; roll?: true;
  /** the people's own realm, when it is among the drawn ones: named in the film, from the year it began */
  named?: RegExp;
}

// The maps draw empires well and small kingdoms badly. Where they miss the people's own realm, or show one that
// never ruled there, this table speaks first. Every line was read on the Wikipedia page of the realm or the place
// (listed with the wrong drawings in the build notes); one plain sentence, no conflict, no ranking. The first
// match counts, so a city stands before its state.
const FAR = /Zhangzhung|Rajput/;
const OWN: Own[] = [
  // ---- the north-east of India
  { at: /^IND\|Manipur$/, cities: /^Imphal$/, line: 'Seat of the kings of Manipur until 1949.' },
  { at: /^IND\|Manipur$/, line: 'Once part of the kingdom of Manipur.' },
  { at: /^IND\|Mizoram$/, line: 'Mizo chiefs ruled these hills until the 1890s.' },
  { at: /^IND\|Nagaland$/, cities: /^Dimapur$/, line: 'Once the capital of the Dimasa kingdom.' },
  { at: /^IND\|Nagaland$/, line: 'Every Naga village here once ruled itself.' },
  { at: /^IND\|Tripura$/, line: 'The Manikya kings ruled Tripura for over 500 years.' },
  { at: /^IND\|Meghalaya$/, districts: /Garo/, line: 'Garo chiefs ruled these hills until the 19th century.' },
  { at: /^IND\|Meghalaya$/, districts: /Jaintia/, line: 'Once part of the Jaintia Kingdom.' },
  { at: /^IND\|Meghalaya$/, line: 'In these hills the Khasi people chose their own kings.' },
  { at: /^IND\|Arunachal Pradesh$/, cities: /^Itanagar$/, line: 'Named after Ita Fort, its fort of bricks, some 600 years old.' },
  { at: /^IND\|Arunachal Pradesh$/, line: 'Arunachal means the land of dawn-lit mountains.' },
  { at: /^IND\|Assam$/, cities: /^Silchar$/, districts: /^(Cachar|Hailakandi|Dima Hasao)$/, line: 'Once part of the Dimasa kingdom.' },
  { at: /^IND\|Assam$/, cities: /^Guwahati$/, line: 'The kings of ancient Kamarupa had their capital here.', drop: /Maurya/, named: /^Kamarupa$/ },
  { at: /^IND\|Assam$/, drop: /Maurya/ },
  { at: /^IND\|Sikkim$/, line: 'A kingdom of its own for over 300 years.', keep: /Sikkim/, named: /Sikkim/ },
  { at: /^IND\|West Bengal$/, cities: /^(Darjeeling|Siliguri)$/, districts: /^Darjiling$/, line: 'Once part of the Kingdom of Sikkim.', keep: /Sikkim/, named: /Sikkim/ },
  { at: /^IND\|West Bengal$/, cities: /^Cooch Behar$/, line: 'Seat of the Koch kings until 1949.' },
  { at: /^IND\|West Bengal$/, cities: /^Jalpaiguri$/, districts: /^(Koch Bihar|Jalpaiguri)$/, line: 'Once part of the Koch kingdom.' },
  // ---- Bengal
  { at: /^IND\|West Bengal$/, cities: /^Bankura$/, districts: /^Bankura$/, line: 'The Malla kings of Bishnupur ruled this land for about 1,000 years.', roll: true },
  { at: /^IND\|West Bengal$/, cities: /^(Kolkata|Habra)$/, drop: /^(Danish|Dutch) India/ },
  { at: /^BGD\|Chattogram/, districts: /^Rangamati$/, line: 'Home of the Chakma raja.' },
  { at: /^BGD\|Chattogram/, districts: /^Bandarban$/, line: 'Home of the Bohmong raja.' },
  { at: /^BGD\|Chattogram/, districts: /^Khagrachhari$/, line: 'Home of the Mong raja.' },
  { at: /^BGD\|Chattogram/, cities: /^(Chattogram|Cox's Bazar|Chandanaish)$/, districts: /^(Chattogram|Cox's Bazar)$/, drop: /Maurya|Gupta/ },
  // ---- Bhutan and Nepal
  { at: /^BTN\|/, keep: /^Bhutan$/, named: /^Bhutan$/ },
  { at: /^NPL\|Bagmati/, cities: /^Kathmandu$/, districts: /^(Kathmandu|Lalitpur|Bhaktapur)$/, line: 'The Malla kings ruled this valley for over 500 years.', keep: /^(Malla|Kingdom of Nepal)/, swap: [/^Hill principalities/, 'Malla kingdoms'], named: /^Malla/ },
  { at: /^NPL\|Karnali/, line: 'The Khasa Malla kings ruled western Nepal from the 11th to the 14th century.', keep: /^(Hill principalities|Kingdom of Nepal)/ },
  { at: /^NPL\|(Bagmati|Gandaki)/, keep: /^(Hill principalities|Kingdom of Nepal)/ },
  { at: /^NPL\|/, drop: FAR },
  // ---- the high north
  { at: /\|Ladakh$/, line: 'Ladakh was a kingdom of its own for over 900 years.' },
  { at: /\|Gilgit-Baltistan$/, cities: /^Gilgit$/, districts: /^Gilgit$/, line: 'The Trakhan kings ruled Gilgit until the 19th century.' },
  { at: /\|Gilgit-Baltistan$/, districts: /^(Skardu|Shigar|Ghanche|Kharmang)$/, line: 'The Maqpon kings ruled Baltistan for around 700 years.' },
  { at: /\|Gilgit-Baltistan$/, districts: /^Hunza$/, line: 'Hunza had its own rulers until 1974.' },
  { at: /\|Gilgit-Baltistan$/, districts: /^Nagar$/, line: 'Nagar had its own rulers until 1972.' },
  { at: /\|Gilgit-Baltistan$/, line: '' },
  { at: /\|Jammu and Kashmir$/, cities: /^(Srinagar|Anantnag)$/, drop: /^(Alexander|Indus)/ },
  { at: /^PAK\|Khyber/, districts: /Chitral$/, line: 'Chitral was a kingdom of its own until 1969.' },
  { at: /^PAK\|Khyber/, cities: /^(Mingora|Barikot)$/, districts: /^Swat$/, line: 'Swat had its own ruler until 1969.', drop: /Afghanistan/ },
  { at: /^PAK\|Khyber/, cities: /^Timergara$/, districts: /Dir$/, line: 'Dir had its own ruler until 1969.', drop: /Afghanistan/ },
  { at: /^PAK\|Khyber/, drop: /Emirate of Afghanistan/ },
  { at: /^IND\|Himachal/, districts: /^Chamba$/, line: 'Chamba had its own kings for over 1,300 years.' },
  { at: /^IND\|Himachal/, line: 'Himachal was made of 28 small states, each with a ruler of its own.' },
  { at: /^IND\|Uttarakhand/, cities: /^(Dehradun|Rishikesh)$/, districts: /^(Uttarkashi|Chamoli|Rudraprayag|Tehri Garhwal|Dehradun|Garhwal)$/, line: 'Garhwal had its own kings for many centuries.', drop: /Rajput|Hindu Shahis/ },
  { at: /^IND\|Uttarakhand/, cities: /^(Haldwani-Kathgodam|Kashipur|Rudrapur)$/, districts: /^(Pithoragarh|Bageshwar|Almora|Champawat|Nainital|Udham Singh Nagar)$/, line: 'Kumaon had its own kings for many centuries.', drop: FAR },
  // ---- Balochistan
  { at: /^PAK\|Balochistan/, cities: /^Hub$/, districts: /^Lasbela$/, line: 'Once part of Las Bela, a state of its own until 1955.' },
  { at: /^PAK\|Balochistan/, cities: /^(Quetta|Khuzdar|Turbat|Panjgur)$/, districts: /^(Quetta|Khuzdar|Kech|Panjgur|Gwadar|Kalat|Mastung|Surab|Kachhi)$/, line: 'Once part of the Khanate of Kalat.' },
  { at: /^PAK\|Balochistan/, drop: /Talpur|East India/ },
  // ---- Bahawalpur
  { at: /^PAK\|Punjab/, cities: /^Bahawalpur$/, line: 'Seat of the Nawabs of Bahawalpur until 1955.', drop: /Sikh|Talpur/ },
  { at: /^PAK\|Punjab/, cities: /^(Rahim Yar Khan|Sadiqabad|Khanpur|Bahawalnagar|Hasilpur|Ahmedpur East|Chishtian|Haroonabad)$/, districts: /^(Bahawalpur|Bahawalnagar|Rahim Yar Khan)$/, line: 'Once part of Bahawalpur, a state of its own until 1955.', drop: /Sikh|Talpur/ },
  // ---- Gujarat and the west coast
  { at: /^IND\|Gujarat/, cities: /^(Bhuj|Gandhidham)$/, districts: /^Kachchh$/, line: 'Kutch had its own kings for 800 years.', drop: /Kalhora|Maratha/ },
  { at: /^IND\|Gujarat/, cities: /^Ahmedabad$/, line: 'Built in 1411 as the capital of the sultans of Gujarat.', roll: true },
  { at: /^IND\|Dadra/, cities: /^Daman$/, districts: /^(Daman|Diu)$/, drop: /Mughal|Maratha|East India|British/ },
  { at: /^IND\|Dadra/, drop: /Portuguese|East India|British/ },
  { at: /^IND\|Goa/, drop: FAR },
  { at: /^IND\|Karnataka/, cities: /^(Mangalore|Udupi)$/, districts: /^(Dakshina Kannada|Udupi)$/, line: 'The Alupa kings held this coast for over 700 years.', drop: FAR },
  { at: /^IND\|Kerala/, cities: /^Kannur$/, line: 'Seat of the Kolathiri kings.', drop: FAR },
  { at: /^IND\|Kerala/, cities: /^Kozhikode$/, line: 'Seat of the Zamorins, the kings of Calicut.', drop: /Portuguese|Dutch/ },
  { at: /^IND\|Kerala/, cities: /^Malappuram$/, districts: /^Malappuram$/, line: 'Once ruled by the Zamorins, the kings of Calicut.', roll: true },
  { at: /^IND\|Kerala/, cities: /^Kochi$/, line: 'Seat of the kings of Cochin until 1949.', swap: [/Portuguese|Dutch|East India|British/, 'Kingdom of Cochin'], named: /Cochin/ },
  { at: /^IND\|Kerala/, cities: /^Thrissur$/, line: 'Once a capital of the Kingdom of Cochin.', swap: [/East India|British/, 'Kingdom of Cochin'], named: /Cochin/ },
  { at: /^IND\|Kerala/, cities: /^Thiruvananthapuram$/, line: 'Seat of the kings of Travancore until 1949.', swap: [/East India|British/, 'Kingdom of Travancore'], named: /Travancore/ },
  { at: /^IND\|(Kerala|Tamil Nadu)/, cities: /^(Kollam|Attingal|Kottayam|Alappuzha|Nagercoil|Colachel)$/, districts: /^(Thiruvananthapuram|Kollam|Pathanamthitta|Kottayam|Alappuzha|Idukki|Kanniyakumari)$/, line: 'Once part of the Kingdom of Travancore.', drop: /Portuguese/, swap: [/Dutch|East India|British/, 'Kingdom of Travancore'], named: /Travancore/ },
  { at: /^IND\|Kerala/, drop: /Rajput|French/ },
  { at: /^IND\|Puducherry/, swap: [/East India|British/, 'French India'] },
  // ---- the islands
  { at: /^IND\|Lakshadweep/, line: 'Once ruled by the kings and queens of Arakkal.' },
  { at: /^IND\|Andaman/, line: 'People have lived on these islands for more than 2,000 years.' },
  { at: /^MDV\|/, line: 'Part of a sultanate that lasted more than 800 years.', roll: true, named: /Maldives/ },
  // ---- central India
  { at: /^IND\|Chhattisgarh/, cities: /^Jagdalpur$/, districts: /Bastar|^Narayanpur$|^Bijapur$/, line: 'Bastar had its own kings for over 600 years.' },
  { at: /^IND\|Chhattisgarh/, cities: /^Bilaspur$/, districts: /^Bilaspur$/, line: 'The Kalachuri kings ruled from nearby Ratanpur.', drop: FAR },
  { at: /^IND\|Chhattisgarh/, drop: FAR },
  { at: /^IND\|Maharashtra/, cities: /^Chandrapur$/, line: 'Founded by the Gond king Khandkya Ballal Shah.', drop: FAR },
  { at: /^IND\|Maharashtra/, cities: /^Nagpur$/, line: 'Founded in 1702 by the Gond king Bakht Buland Shah.', drop: FAR },
  { at: /^IND\|Madhya Pradesh/, cities: /^Jabalpur$/, districts: /^(Jabalpur|Mandla|Dindori)$/, line: 'Once ruled by the Gond kings of Garha-Mandla.', roll: true },
  { at: /^IND\|Madhya Pradesh/, cities: /^Chhindwara$/, districts: /^Chhindwara$/, line: 'Once part of the Gond kingdom of Deogarh.', drop: FAR },
  { at: /^IND\|Madhya Pradesh/, cities: /^Bhopal$/, line: 'Four queens ruled Bhopal for over 100 years.', roll: true },
  { at: /^IND\|Jharkhand/, cities: /^Ranchi$/, districts: /^(Ranchi|Gumla|Lohardaga|Khunti)$/, line: 'The Nagvanshi kings ruled this land for centuries.', roll: true },
  { at: /^IND\|Rajasthan/, cities: /^Bharatpur$/, line: 'Seat of the Jat kings of Bharatpur.', roll: true },
  { at: /^IND\|Rajasthan/, cities: /^Tonk$/, line: 'Once the seat of the Nawabs of Tonk.', roll: true },
  { at: /^IND\|Uttar Pradesh/, cities: /^Rampur$/, line: 'Seat of the Nawabs of Rampur until 1949.', roll: true },
  { at: /^PAK\|Punjab/, drop: /Emirate of Afghanistan/ },
  { at: /^IND\|(Tamil Nadu|Andhra Pradesh|Telangana|Karnataka)/, drop: /^Gupta/ },
  // ---- Sri Lanka
  { at: /^LKA\|Northern/, cities: /^Jaffna$/, line: 'Seat of the Jaffna Kingdom for some 400 years.', swap: [/^Sinhalese/, 'Jaffna Kingdom'], named: /Jaffna/ },
  { at: /^LKA\|Northern/, districts: /^Jaffna$/, line: 'Once part of the Jaffna Kingdom.', swap: [/^Sinhalese/, 'Jaffna Kingdom'], named: /Jaffna/ },
  { at: /^LKA\|Northern/, districts: /^(Vavuniya|Mullaitivu|Kilinochchi)$/, line: 'The Vanni chiefs ruled this land for centuries.' },
  { at: /^LKA\|Central/, cities: /^Kandy$/, line: 'The last capital of the kings of Sri Lanka.', swap: [/Kotte|Portuguese/, 'Kingdom of Kandy'], named: /Kandy/ },
];

const ownOf = (p: Place): Own | undefined => {
  const at = `${p.country}|${p.admin1 || ''}`;
  return OWN.find((o) => o.at.test(at) && ((!o.cities && !o.districts) || (!!p.name && !!o.cities?.test(p.name)) || (!!p.district && !!o.districts?.test(p.district))));
};

/** eras.json names of today's countries */
const NOW: Record<string, string> = {
  'Republic of India': 'IND', Pakistan: 'PAK', Bangladesh: 'BGD', 'Kingdom of Nepal': 'NPL', 'Nepal (Federal Democratic Republic)': 'NPL',
  Bhutan: 'BTN', 'Sri Lanka (Ceylon)': 'LKA', 'Republic of Maldives': 'MDV',
};

const THE = /(Empire|Sultanate|[Kk]ingdoms?|[Dd]ynasty|Caliphate|Khanate|Raj|Confederacy|Civilisation|Company|Satraps|Shahis|Huns|Scythians|Kara-Khanids|Kara-Khitans)$|^(Kingdom|Sultanate|Emirate|Habbari|Nawabs|Nayaks|Chalukyas|Chahamanas|Kalachuris|Kidarites|Hill principalities|Yuezhi|Sinhalese)/;
/** a realm's name inside a sentence: "the Mughal Empire", but "Kamarupa" and "Alexander’s empire" */
export const theRealm = (name: string) => (THE.test(name) ? `the ${name}` : name);

export const LAST = 1900;
/** two archaeological cultures that name pottery and graves rather than a realm */
export const NOT_SHOWN = /^(Vedic culture|Gandhara grave)/;
export const FOREIGN_RULE = new Set(['colony', 'company state']);

export function realmName(p: Polity): string {
  const n = String(p.name || '');
  if (/^Macedonian Empire/.test(n)) return 'Alexander’s empire';
  if (/^Rajput states/.test(n)) return 'Rajput kingdoms';
  if (/^Kashmir \(/.test(n)) return 'Kingdoms of Kashmir';
  if (/^Indus Valley/.test(n)) return 'Indus Valley Civilisation';
  return n.replace(/\s*\([^)]*\)/g, '').replace(/^Janapada of /, 'Ancient ').replace("'", '’');
}

const grids = new Map<number, Int16Array>();
export function gridOf(e: ErasData, year: number): Int16Array | null {
  let g = grids.get(year);
  if (!g) {
    const s = e.grid[String(year)];
    if (!s) return null;
    try { g = new Int16Array(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer); } catch { return null; }
    grids.set(year, g);
  }
  return g;
}

const cache = new Map<string, Ground>();

/** what is read of the map: positions of the squares, in km */
export interface Squares { n: number; x: ArrayLike<number>; y: ArrayLike<number> }

/** the drawn reigns of a place in OWN, put right */
function putRight(g: Ground, o: Own, e: ErasData) {
  g.own = o;
  if (!o.keep && !o.drop && !o.swap && !o.roll) { g.reigns = []; g.held = 0; return; }
  const to = o.swap ? e.polities.find((p) => String(p.name).startsWith(o.swap![1])) : undefined;
  const out: Reign[] = [];
  for (const r0 of g.reigns) {
    const r = to && o.swap![0].test(r0.name) ? { ...r0, polity: to, name: realmName(to), color: to.color || r0.color, counted: true } : r0;
    if (o.drop?.test(r.name) || (o.keep && !o.keep.test(r.name))) continue;
    const last = out[out.length - 1];
    if (last?.polity === r.polity) last.drawn += r.drawn; else out.push({ ...r });
  }
  // the maps are far apart: a realm the place calls its own is dated from its beginning, not from the next map
  const first = o.named ? out.find((r) => o.named!.test(r.name)) : undefined;
  if (first && Number(first.polity.start) > (out[out.indexOf(first) - 1]?.year ?? -Infinity)) first.year = Math.min(first.year, Number(first.polity.start));
  g.reigns = out;
  g.held = new Set(out.filter((r) => r.counted).map((r) => r.polity)).size;
}

/** the history of one square. When eras.json ends in another country than today's (a border square), the nearest
 *  square within 45 km that agrees is read instead. */
export function readGround(d: Squares, e: ErasData, hex: number, place: Place): Ground | null {
  const country = place.country, own = ownOf(place);
  const key = `${hex}|${country}|${own ? OWN.indexOf(own) : ''}`;
  const had = cache.get(key);
  if (had) return had;
  const last = gridOf(e, e.years[e.years.length - 1]);
  if (!last || hex < 0) return null;
  const agrees = (i: number) => { const p = e.polities[last[i]]; return !!p && NOW[String(p.name)] === country; };
  let at = hex;
  if (country && !agrees(hex)) {
    let best = 45 * 45;
    at = -1;
    for (let i = 0; i < d.n; i++) {
      const dd = (d.x[i] - d.x[hex]) ** 2 + (d.y[i] - d.y[hex]) ** 2;
      if (dd < best && agrees(i)) { best = dd; at = i; }
    }
  }
  const out: Ground = { hex: at < 0 ? hex : at, reigns: [], held: 0, sameSince: null };
  if (at >= 0) {
    const seen = new Set<number>();
    let prev = -1;
    for (const y of e.years) {
      const v = gridOf(e, y)?.[at] ?? -1;
      const p = v >= 0 ? e.polities[v] : null;
      if (p && country && NOW[String(p.name)] === country) out.sameSince ??= y; else out.sameSince = null;
      if (y > LAST) continue;
      if (p && v === prev) { const r = out.reigns[out.reigns.length - 1]; if (r?.polity === p) r.drawn++; }
      if (p && v !== prev && !NOT_SHOWN.test(p.name)) {
        const loose = p.type === 'various' || p.type === 'culture';
        // the loose Rajput area is drawn far too wide in the east and in the south
        if (!(loose && /^Rajput/.test(p.name) && (d.x[at] > 300 || d.y[at] < 180))) {
          out.reigns.push({ year: y, drawn: 1, polity: p, name: realmName(p), color: p.color || '#c9a64a', counted: !loose });
          if (!loose) seen.add(v);
        }
      }
      prev = v;
    }
    out.held = seen.size;
  }
  if (own) putRight(out, own, e);
  cache.set(key, out);
  return out;
}

/** the realm to name when only one can be: the longest here (years between the drawn maps it is on), never
 *  foreign rule */
export function longestReign(g: Ground): Reign | null {
  const own = g.own?.named ? g.reigns.find((r) => g.own!.named!.test(r.name)) : undefined;
  if (own) return own;
  const span = new Map<Polity, { r: Reign; n: number }>();
  g.reigns.forEach((r, k) => {
    if (!r.counted || FOREIGN_RULE.has(String(r.polity.type))) return;
    const until = Math.min(g.reigns[k + 1]?.year ?? LAST, Number(r.polity.end ?? LAST));
    const s = span.get(r.polity) || { r, n: 0 };
    s.n += Math.max(0, until - Math.max(r.year, Number(r.polity.start ?? r.year)));
    span.set(r.polity, s);
  });
  return [...span.values()].sort((a, b) => b.n - a.n)[0]?.r ?? null;
}

/** the one wording for a count of realms */
export const heldLine = (n: number) => `At least ${n} realms have held this ground.`;

/** the line of a place whose own realm the maps do not show (needs none of them) */
export const ownLine = (p: Place): string => ownOf(p)?.line ?? '';

/** the maps have something to roll for this place */
export const yearsShown = (p: Place): boolean => { const o = ownOf(p); return !o || !!(o.keep || o.drop || o.swap || o.roll); };

/** the closing line about a place's past: its own line, or what the maps say. Nothing is said rather than a small
 *  number; nobody's home is a place that history passed by. */
export function pastLine(g: Ground | null): string {
  if (!g) return '';
  if (g.own?.line != null) return g.own.line;
  if (g.held >= 5) return heldLine(g.held);
  if (g.sameSince != null && g.sameSince <= 1800) return `Part of the same country for more than ${Math.floor((2024 - g.sameSince) / 10) * 10} years.`;
  if (g.reigns.some((r) => r.name === 'Ahom Kingdom')) return 'Once part of the Ahom Kingdom, which lasted almost 600 years.';
  if (g.reigns.some((r) => r.name === 'Kamarupa')) return 'Once part of Kamarupa, which lasted almost 800 years.';
  return g.held >= 3 ? heldLine(g.held) : '';
}
