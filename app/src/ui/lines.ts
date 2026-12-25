// What a city's page, its picture and its shared link say first: one proud line and one warm line, both picked
// from published fields (cities.json, cityinfo.json). Pure functions with no imports, so that
// scripts/pages/city-pages.mjs writes the same words into the /c/<name> pages.
//
// The published text is machine-gathered: these pickers are strict, and say nothing rather than something odd.
// They never use people, ranks, scores, faith comparisons or the size number.

interface CityLike {
  id: number; name: string; country: string; admin1?: string | null; capital?: string | null;
  pop?: number | null; pop_official?: number | null; [k: string]: unknown;
}
interface InfoLike {
  nicknames?: unknown; known_for?: unknown; famous_food?: unknown; landmarks?: unknown; confidence?: string | null; curated_fields?: string[] | null;
  founded_year?: number | null; elevation_m?: unknown; [k: string]: unknown;
}

const list = (v: unknown): string[] => (Array.isArray(v) ? v : []).map((x) => (x && typeof x === 'object' ? String((x as { name?: unknown }).name ?? '') : String(x ?? ''))).map((s) => s.trim()).filter(Boolean);

// ------------------------------------------------------------------ names
/** a nickname has to say something in English, and stand on its own feet rather than on another city's */
const NICK = /\b(City|Capital|Queen|Prince|Jewel|Bride|Heart|Gateway|Garden|Land|Town|Venice|Crown|Granary|Abode|Island|Bowl|Paradise)\b/;
const NICK_NO = /Manchester|Detroit|Paris|Oxford|Silicon|Switzerland|Scotland|Holland|Little |Mini |California|Vegas|Ruhr|Mumbai|Constantinople|Martyr|Warrior|Soldier|Minister|Lions|twelve|Below|Jerusalem|\]|\(|&|\/|Industrial|Commercial|Petrochem|Power|Energy|Chemical|Fertilizer|udicial|Coaching|IT |Pub |Dollar|Second|Tri-City|Cracker|Millennium|Medi |Education|Knitwear|Health|Sports|Tiger|Pump|education|Steel|Coal|Black Gold|Seed|Company|Arunachal|Djinns|Spiritual|Cows|Garden City$|Valley|Birds|Street Food|Bardoli|and |Devotion|^City of Life|, |Mindfulness|Pensioner|Retreat|Scindias|Benne|Dhulian/;
/** what the published lists leave out (each read in the city's Wikipedia article) */
const CALLED: Record<string, string> = { Ratnapura: 'the City of Gems' };
const HOME_OF: Record<string, string> = { Trincomalee: 'the Koneswaram Temple', Ratnapura: 'the Maha Saman Devalaya temple' };
export function nickname(info: InfoLike | null | undefined): string | null {
  const own = CALLED[String(info?.name)];
  if (own) return own;
  const n = list(info?.nicknames).find((s) => NICK.test(s) && !NICK_NO.test(s) && !/\b(of|to)$/i.test(s) && s.length <= 40);
  if (!n) return null;
  const t = n.replace(/^the /i, '').replace(/^heart/, 'Heart').replace(/\b(city|lake|hills|town)\b/g, (w) => w[0].toUpperCase() + w.slice(1)).replace(/Of/g, 'of').replace('Tourist', 'Tourism').replace(/^Cultural capital/, 'Cultural Capital').replace(/of Arabian sea/i, 'of the Arabian Sea').replace('victory', 'Victory').replace('granites', 'Granites');
  return /^God.s/.test(t) ? t : `the ${t}`;
}

// ------------------------------------------------------------------ the proud line
const COUNTRY: Record<string, string> = { IND: 'India', PAK: 'Pakistan', BGD: 'Bangladesh', NPL: 'Nepal', BTN: 'Bhutan', LKA: 'Sri Lanka', MDV: 'the Maldives' };

/** largest by the measured and by the official count, among `pool`; a tie or a missing count says nothing */
function largest(c: CityLike, pool: CityLike[]): boolean {
  const top = (k: 'pop' | 'pop_official') => { const v = c[k]; return typeof v === 'number' && v > 0 && pool.every((x) => x === c || x.id === c.id || (typeof x[k] === 'number' && (x[k] as number) < v)); };
  return pool.length > 3 && top('pop') && top('pop_official');
}

/** the published founding year is a fort, a temple or a town plan; the place itself is older or was named later */
const OLDER = /^(Thanjavur|Kannur|Vellore|Aizawl|Belgaum|Warangal|Amravati|Buxar)$/;
/**
 * Published as "documented founding", but the year is that of a district, a town council, a merger, a new name, a move
 * of the capital, a fort or a guess: read one by one against the evidence printed beside each. No founding is claimed.
 */
const NOT_FOUNDED = new Set(('Ahmedabad|Aligarh|Amaravati|Araria|Asansol|Basirhat|Beed|Begusarai|Bhusawal|Birendranagar|Birgunj|Budaun|Chakradharpur|Chandpur|Chandrapur|'
  + 'Chhatrapati Sambhajinagar|Chhindwara|Cumilla|Dhanbad|Dhulian|Dindigul|Gelephu|Ghorahi|Godawari|Gujar Khan|Gujrat|Hubli–Dharwad|Itanagar|Jalgaon|'
  + 'Jalpaiguri|Jamalpur|Jamshedpur|Jind|Jitpursimara|Jorhat|Kannur|Khairpur|Khulna|Kohima|Kollam|Kushtia|Larkana|Latur|Leh|Machilipatnam|Maunath Bhanjan|'
  + 'Medininagar|Mehsana|Motihari|Munger|Murwara|Mymensingh|Nagaon|Nagapattinam|Nanded Waghala|Nandurbar|Panaji|Puducherry|Purnia|Purulia|Quetta|Saharsa|'
  + 'Shakargarh|Silvassa|Sitamarhi|Siwan|Tando Adam|Tangail|Thanjavur|Tirupati|Tonk|Triyuga|Tulsipur|Vellore').split('|'));

export interface Founding { kind: 'founded' | 'remains' | 'record' | 'told' | 'status'; label: string; text: string; /** the years since then are the age of the place */ aged: boolean }
/**
 * What the published date says, in its own words. Most of the dates are the first one the place's article gives, or the
 * year it got a town council: those are never called a founding, and never turned into an age.
 */
export function founding(info: InfoLike | null | undefined): Founding | null {
  const conf = String(info?.confidence ?? ''), y = info?.founded_year;
  const raw = String(info?.founded_text ?? '');
  let text = raw.replace(/^first dated reference\s+|^existed by\s+/i, '')
    .replace(/\s*\((?:municipal\/administrative status|earliest dated reference in the article|Incorporated.*|Granted municipality status|Years ago)\)$/i, '')
    .replace(/\s+—\s+….*$/, '').replace(/(\d)\(/g, '$1 (').replace(/(\d)(BCE?|CE|AD)\b/g, '$1 $2').trim();
  if (!text && typeof y === 'number') text = y < 0 ? `${-y} BCE` : String(y);
  text = text.replace(/ \(Wikipedia estimate\)|, Wikipedia infobox 'Settled'|^In (?=\d)/g, '').replace(/(\d(?:st|nd|rd|th))-(?=century)/g, '$1 ').replace(/^(\d+th) centuries/, '$1 century')
    .replace(/\bCentury\b/g, 'century').replace(/^(?=beginning)/, 'the ');
  if (!text) return null;
  if (/^documented|planned/.test(conf)) return NOT_FOUNDED.has(String(info?.name ?? '')) ? null : { kind: 'founded', label: 'Founded', text, aged: true };
  if (conf === 'archaeological') return { kind: 'remains', label: 'Oldest remains', text, aged: !/caves|megaliths/.test(text) };
  if (conf === 'municipal status') return /Preceded/.test(text) ? null : { kind: 'status', label: 'Municipal status since', text, aged: false };
  if (/^tradition|unverified|nearby|estimated/.test(conf)) return { kind: 'told', label: 'Said to go back to', text, aged: false };
  // an article whose first date is a modern one says nothing about when the place began; a year like "33 CE" is a legend's
  if (typeof y === 'number' && y >= 1800 && /^first dated|^existed by/i.test(raw)) return null;
  if (/^\d{1,2} (CE|AD)$/.test(text)) return { kind: 'told', label: 'Said to go back to', text, aged: false };
  return { kind: 'record', label: 'On record by', text, aged: false };
}
const metres = (m: number) => Math.round(m).toLocaleString('en-US');
export const elevationOf = (info: InfoLike | null | undefined): number | null => { const v = Number(info?.elevation_m); return Number.isFinite(v) && info?.elevation_m != null ? v : null; };

export function proudLine(c: CityLike, info: InfoLike | null | undefined, cities: CityLike[]): string | null {
  const nick = nickname(info);
  if (nick) return `They call it ${nick}.`;
  // Sri Lanka's parliament sits in Kotte, so Colombo is called its largest city instead
  if ((c.capital === 'national' || c.capital === 'primary') && c.country !== 'LKA') return `The capital of ${COUNTRY[c.country] ?? 'its country'}.`;
  if (largest(c, cities.filter((x) => x.country === c.country))) return `The largest city in ${COUNTRY[c.country]}.`;
  const st = String(c.admin1 || '');
  // "Punjab" is a province and a state: the bare name would claim too much
  if (st && !/^Punjab$|Capital|Territory/.test(st) && largest(c, cities.filter((x) => x.country === c.country && x.admin1 === c.admin1))) return `The largest city in ${/Islands$/.test(st) ? 'the ' : ''}${st}.`;
  const m = elevationOf(info);
  if (m != null && m >= 1200) return `${metres(m)} m above the sea.`;
  const y = info?.founded_year, first = Number(info?.first_mention_year ?? NaN);
  if (typeof y === 'number' && y >= 1000 && y <= 1850 && y % 100 > 1 && /^(documented founding|modern planned city)$/.test(String(info?.confidence))
    && String(info?.founded_text ?? '').includes(String(y)) && !(first < y) && !OLDER.test(c.name) && !NOT_FOUNDED.has(c.name)) return `Founded in ${y}.`;
  return null;
}

// ------------------------------------------------------------------ the warm line
const PROPER = /^(Hyderabad|Kolkata|Karachi|Lahor|Bombay|Iran|Chettinad|Mughlai|Udupi|Osmania|Nagpur|Banaras|Langra|Peshawar|Malabar|Kozhikode|Kashmir|Amritsar|Assam|Mysore|Dharwad|Sylhet|Bikaner|Kolhapur|Bogura|Tirunelveli|Tirupati|Mathura|Thakali|Shahi|Muktagachha|Jaffna|Thalassery|Darjeeling|Goan|Kerala|Gujarat|Awadh|Tunday|Kakori|Kakinada|Surti|Mangalor|Dindigul|Mahaprasad)/;
const dish = (s: string) => { const t = s.replace(/\s*\([^)]*\)/g, '').trim(); return PROPER.test(t) ? t : t[0].toLowerCase() + t.slice(1); };

/** what a place makes or is loved for; the rest of known_for is schools, offices, companies and stray sentences */
const GOOD = /\b(rice|silk|silks|tea|mangoe?s?|oranges?|litchis?|dates|sweets?|halwa|laddu|cuisine|food|kunda|cheese|carpets?|pottery|embroidery|weaving|bangles|glassware|brass|brassware|brass-ware|saris?|sarees?|handlooms?|handicrafts?|handcrafted|bandhani|marble|granite|cashew|gardens?|lakes?|backwaters|waterways|houseboats|palaces?|forests?|festivals?|music|wood carving|paper|shawls|gold jewellery|inlay|locks|perfumes?|attar|stepwells?|temples|Dasara|folk ?tale|folk art|scenery|beach|beaches|waterfalls?|rivers)\b/i;
const BAD = /\b(his|her|he|that period|here|same|formerly|was|were|used to|battle|battles|war|company|companies|school|college|university|headquarters|industr\w+|units|stadium|team|cricket|hockey|station|hospital|court|bank|mall|movement|largest|richest|only|disaster|terror\w*|Sena|party|census|now|two|economy|mills?|tehsil|district|subdivision|producer|their|wholesale|cultivation|derived|similar|also known|known as|Famous|bowling|coaching|infrastructure|courses|religious|significance|agriculture|major|Mughal emperor|killed|\d+)\b|[;:"“”/]|Sri\s|Shri\s/i;
const KNOWN = /^(?:(?:The city|It|This city) is (?:also )?(?:well[- ]|world[- ])?)?(?:known|famous|noted|renowned) for (.+)$/i;
export function knownFor(info: InfoLike | null | undefined): string | null {
  for (const s of list(info?.known_for)) {
    const m = KNOWN.exec(s.replace(/\.$/, ''));
    if (!m) continue;
    const what = m[1].trim();
    if (what.length > 76 || what.length < 8 || !GOOD.test(what) || BAD.test(what)) continue;
    return `Known for ${what}.`;
  }
  return null;
}

interface Landmark { name?: string; type?: string | null; dist_km?: number | null; sitelinks?: number | null }
const SIGHT = /^(mosque|Hindu temple|temple|museum|fort|palace|church building|lake|Catholic cathedral|tomb|mausoleum|cathedral|clock tower|bridge|cave|beach|stupa|archaeological site|monument|gurdwara|Jain temple|fortress|gate|botanical garden|national park|Buddhist temple|hill|lighthouse|stepwell|national museum|art museum|archaeological museum|tower|garden|waterfall|Tibetan Buddhist monastery|dargah|castle|island|city gate|peace pagoda|zoo|park)$/;
const THE = /\b(Fort|Mandir|Monument|Fountain|complex|petroglyphs|Zoological Park|temple|masjid|clock tower|palace|Temple|Mosque|Masjid|Palace|Museum|Cathedral|Church|Bridge|Minar|Tomb|Zoo|Gardens?|Stupa|Caves?|Gate|Tower|Monastery|Lighthouse|Mausoleum|Dzong|Gurdwara|Shrine|National Park|Basilica|Ghat)$/;
export function sight(info: InfoLike | null | undefined): string | null {
  const all = (Array.isArray(info?.landmarks) ? info!.landmarks : []) as Landmark[];
  for (const l of all) {
    if (!l || typeof l !== 'object' || !l.name || !SIGHT.test(String(l.type)) || (l.dist_km ?? 99) > 12 || (l.sitelinks ?? 0) < 3) continue;
    const n = l.name.replace(/,.*$| with .*$/, '').replace(/\s*\([^)]*\)/g, '').trim();
    if (n.length > 44 || /\d|disaster|collapse|cemetery|war|jail|prison|army|military|Prahadisvarar|Atala|Shahi Jama|Great Mosque|Gyanvapi|Babri|Idgah|Bhojshala|Kamal Maula|Rajiv Gandhi|Pananchery/i.test(n) || n === info?.name) continue;
    if (/^(tomb|shrine|basilica|mausoleum) of /i.test(n)) return `the ${n[0].toLowerCase()}${n.slice(1)}`;
    if (/^House of /i.test(n)) continue;
    if (/^Temple of Vedic/i.test(n)) return 'the Temple of the Vedic Planetarium';
    return THE.test(n) && !/^(the|St|Saint|Our|Jama|Data) ?/i.test(n) ? `the ${n}` : n.replace(/^The /, 'the ');
  }
  return null;
}

export function warmLine(info: InfoLike | null | undefined): string | null {
  const own = HOME_OF[String(info?.name)];
  if (own) return `Home of ${own}.`;
  if ((info?.curated_fields || []).includes('famous_food')) {
    const f = list(info?.famous_food).filter((x) => !/ and |namak mandi/i.test(x)).map(dish).filter((x, k, a) => !a.some((o, j) => j < k && o.toLowerCase().includes(x.toLowerCase()))).slice(0, 2);
    if (f.length) return `Come hungry for ${f.join(' and ')}.`;
  }
  const k = knownFor(info);
  if (k) return k;
  const s = sight(info);
  if (s) return `Home of ${/^National /.test(s) ? 'the ' : ''}${s}.`;
  // the published order puts the everyday language first (Shikarpur's does not)
  const l = info?.name === 'Shikarpur' ? [] : list(info?.languages).filter((x) => x !== 'English' && /^[A-Z][a-zé]+$/.test(x));
  return l.length > 1 ? `You will hear ${l[0]} and ${l[1]} here.` : null;
}

// ------------------------------------------------------------------ the answer to a film
/** The film just seen asked one question of the visitor's city; the first city opened answers it.
 *  null: nothing true to say, so the city opens as usual. */
export function filmAnswer(film: string, c: CityLike, info: InfoLike | null | undefined, rainMonth: string | null, past: string): string | null {
  if (film === 'monsoon') return rainMonth ? `The rain reaches ${c.name} in ${rainMonth}.` : null;
  if (film === 'roof-of-the-world') { const m = elevationOf(info); return m != null && m >= 1 ? `${c.name} stands ${metres(m)} m above the sea.` : null; }
  if (film === 'megacities') return typeof c.pop === 'number' && c.pop > 0 ? `${about(c.pop)} people call it home.` : null;
  if (film === 'rewind' || film === 'ancient-cities') return past || null;
  return warmLine(info);
}

/** a population the way people say it */
export function about(n: number): string {
  if (n >= 995e3) { const m = n / 1e6; return `About ${m >= 10 ? Math.round(m) : (Math.round(m * 10) / 10).toString()} million`; }
  const step = n >= 1e5 ? 1e4 : 1e3;
  return `About ${(Math.round(n / step) * step).toLocaleString('en-US')}`;
}
