// The page of one piece of the land. Like a city's page it says first what a person would tell you about the place;
// the figures are folded underneath.
import type { Data } from '../data';
import { esc, fmt, hasValue } from '../format';
import type { City, Scalar } from '../types';
import { icon } from './icons';
import { cites, disputeText, districtTable, hexYields, yieldChips } from './panels';
import { rainSparkHTML } from './monsoon';
import { contested, placeColor } from './spot';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const link = (type: string, id: string | number, text: string) => `<span class="link" data-go="${type}:${esc(String(id))}">${esc(text)}</span>`;

/** crops and animals are filed under short codes; people read these */
const CROPS: Record<string, string> = {
  tropical_fruit: 'tropical fruit', temperate_fruit: 'apples and other fruit of cool places', rapeseed_mustard: 'mustard and rapeseed', other_pulses: 'pulses', other_roots: 'root vegetables',
  other_oilcrops: 'oil seeds', other_fibres_jute: 'jute and other fibres', other_cereals: 'grains', pigeonpea: 'pigeon pea', sugarbeet: 'sugar beet',
};
const PROPER = /^(indian|bengal|asian|asiatic|himalayan|sri|lanka|lankan|ganges|indus|nilgiri)$/;
/** a crop or an animal as written in the published files, in words */
export function plainWord(k: string): string {
  if (CROPS[k]) return CROPS[k];
  if (!/^[a-z]+(_[a-z]+)*$/.test(k)) return k;
  return k.split('_').map((w) => (PROPER.test(w) ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');
}

/** what kind of ground it is, as one would say it: "Wooded hills" */
export function landTitle(d: Data, i: number): string {
  const f = d.featureKeys[d.feature[i]], t = d.terrainKeys[d.terrain[i]], r = d.relief[i];
  if (d.water[i]) return f === 'reef' ? 'Coral reef' : t === 'lake' ? 'Lake' : t === 'coast' ? 'Sea by the shore' : 'Open sea';
  const by = (flat: string, hills: string, peaks: string) => (r === 2 ? peaks : r === 1 ? hills : flat);
  switch (f) {
    case 'glacier': return 'Glacier';
    case 'mangrove': return 'Mangrove forest';
    case 'marsh': return 'Marsh';
    case 'oasis': return 'Oasis';
    case 'reef': return 'Coral island';
    case 'floodplains': return 'River plain';
    case 'jungle': return by('Rainforest', 'Rainforest hills', 'Rainforest mountains');
    case 'forest': return by('Woods', 'Wooded hills', 'Wooded mountains');
  }
  const built = d.hexValue('built', i);
  if (typeof built === 'number' && built >= 0.3) return 'Streets and houses';
  switch (t) {
    case 'snow': return by('Snowfield', 'Snowy hills', 'Snowy mountains');
    case 'tundra': return by('High cold plain', 'High cold hills', 'High cold mountains');
    case 'desert': return by('Desert', 'Desert hills', 'Desert mountains');
    case 'grassland': return by('Green plain', 'Green hills', 'Green mountains');
    default: return by('Open plain', 'Open hills', 'Mountains');
  }
}

/** the city this land belongs to, or the nearest one within a day's walk or two */
function cityNear(d: Data, i: number): City | undefined {
  if (d.city[i] >= 0) return d.cityRef(d.city[i]);
  if (d.owner[i] >= 0) return d.cityRef(d.owner[i]);
  let best: City | undefined, bd = 150 * 150;
  for (const c of d.cities) { const q = (c.x - d.x[i]) ** 2 + (c.y - d.y[i]) ** 2; if (q < bd) { bd = q; best = c; } }
  return best;
}

const about = (n: number) => { const p = 10 ** Math.max(1, Math.floor(Math.log10(n)) - 1); return (Math.round(n / p) * p).toLocaleString('en-GB'); };

function lines(d: Data, i: number): string[] {
  const out: string[] = [], v = (k: string) => d.hexValue(k, i), num = (k: string) => { const x = v(k); return typeof x === 'number' && Number.isFinite(x) ? x : null; };
  const p = (cls: string, html: string) => out.push(`<p class="${cls}">${html}</p>`);
  const here = d.wonders.filter((w) => w.hex === d.ids[i]).slice(0, 2);
  if (here.length) p('ol-view', `Here you find ${here.map((w) => link('wonder', w.id, w.name)).join(' and ')}.`);
  const pop = num('pop'), elev = num('elev'), high = elev != null && elev >= 20 ? `${about(elev)} metres above the sea` : null;
  if (!d.water[i] && pop != null) {
    if (pop >= 10) p('ol-past', `Home to about ${about(pop)} people${high ? `, ${high}` : ''}.`);
    else p('ol-past', `Hardly anyone lives here${high ? `, ${high}` : ''}.`);
  } else if (high && !d.water[i]) p('ol-past', `It lies ${high}.`);
  const port = d.water[i] ? cityNear(d, i) : undefined;
  if (port) p('ol-past', `About ${about(Math.max(10, Math.hypot(port.x - d.x[i], port.y - d.y[i])))} kilometres from ${esc(port.name)}.`);
  if (d.river[i]) { const r = v('river_name'); p('', hasValue(r) ? `The ${esc(String(r))} runs through it.` : 'A river runs through it.'); }
  if (!d.water[i]) {
    const rain = num('precip'), share = num('monsoon'), on = d.cols.monsoon_onset?.[i];
    const comes = typeof on === 'string' && on !== 'none' ? `The monsoon reaches it in ${on}` : null, most = share != null && share >= 0.6;
    if (rain != null && rain < 250) p('', 'Very little rain falls here in a whole year.');
    else if (comes) p('', `${comes}${most ? ' and brings most of the year’s rain' : ''}.`);
    else if (most) p('', 'Most of its rain comes with the monsoon, from June to September.');
    const crop = v('crop'), flag = v('wild_flagship');
    const grows = hasValue(crop) ? plainWord(String(crop)) : '';
    const seen = hasValue(flag) ? plainWord(String(flag)) : '';
    if (grows) p('', `The main crop here is ${esc(grows)}.`);
    if (seen) p('', `The ${esc(seen)} has been seen here.`);
  } else { const flag = v('wild_flagship'); if (hasValue(flag)) p('', `The ${esc(plainWord(String(flag)))} has been seen here.`); }
  return out;
}

/** the figures worth keeping, in plain words: [group, [column, what it says, how it is written]] */
type Row = [string, string, ((n: number) => string)?];
const n0 = (u: string) => (n: number) => `${Math.round(n).toLocaleString('en-GB')}${u}`;
const share = (n: number) => `${Math.round(n * 100)}%`;
const ROWS: [string, Row[]][] = [
  ['The land', [['elev', 'Height above the sea', n0(' m')], ['elev_max', 'Highest point', n0(' m')], ['forest', 'Under trees', share], ['protected', 'Protected for nature', share], ['resource', 'Known for']]],
  ['The weather', [['precip', 'Rain in a year', n0(' mm')], ['tmax', 'Afternoons in the hottest month', n0(' °C')], ['tmin', 'Nights in the coldest month', n0(' °C')]]],
  ['People', [['pop', 'People living here', (n) => about(Math.max(1, n))], ['density', 'People on each square kilometre', n0('')], ['life_exp', 'Length of life', n0(' years')], ['school_years', 'Years at school', (n) => fmt(n, 'float1')], ['gdp_pc', 'Income per person in a year', n0('')]]],
  ['Work and roads', [['crop', 'Main crop'], ['power_mw', 'Power stations', n0(' megawatts')], ['rail_km', 'Railway', n0(' km')], ['road_km', 'Main roads', n0(' km')]]],
  ['Culture', [['worship', 'Places of worship on the map', n0('')], ['great_people', 'Well-known people born here', n0('')], ['works', 'Research papers and books', n0('')]]],
  ['Nature’s dangers', [['quakes', 'Strong earthquakes nearby since 1900', n0('')], ['cyclones', 'Cyclones that came close since 1970', n0('')], ['floods', 'Great floods', n0('')]]],
];

function rows(d: Data, i: number): string {
  const cc = d.countryOf(i), out: string[] = [];
  for (const [title, list] of ROWS) {
    const trs: string[] = [];
    for (const [k, label, say] of list) {
      const v = d.hexValue(k, i) as Scalar;
      if (!hasValue(v) || (typeof v === 'number' && Math.abs(v) < (say === share ? 0.005 : 0.5) && !/^t(max|min)$/.test(k))) continue;
      if (d.water[i] && /^(elev|elev_max)$/.test(k)) continue;
      const val = typeof v === 'number' && say ? `${k === 'gdp_pc' ? '$' : ''}${say(v)}` : plainWord(String(v)).replace(/^./, (c) => c.toUpperCase());
      trs.push(`<tr><td>${esc(label)}</td><td class="v">${esc(val)}${cites(d, d.columns.hex[k]?.sources, cc)}</td></tr>`);
    }
    if (trs.length) out.push(`<tr class="grp"><td colspan="2">${esc(title)}</td></tr>${trs.join('')}`);
  }
  return out.length ? `<table class="kv">${out.join('')}</table>` : '';
}

function whose(d: Data, i: number, worldview: string): string {
  const cc = d.countryOf(i, worldview), now = d.countryOf(i), r: string[] = [], name = (c: string | null) => esc(d.countryName(c));
  if (cc) r.push(`<tr><td>${worldview === 'defacto' ? 'Run by' : 'Country, on these borders'}</td><td class="v">${name(cc)}</td></tr>`);
  if (worldview !== 'defacto' && now && now !== cc) r.push(`<tr><td>Run by</td><td class="v">${name(now)}</td></tr>`);
  if (d.dispute[i] >= 0) {
    const w = (d.meta.worldviews || []).filter((x) => x.key !== 'defacto').map((x) => `${esc(x.name.replace(/^As claimed by /, ''))}: ${name(d.countryOf(i, x.key))}`);
    if (w.length) r.push(`<tr><td>As each government draws it</td><td class="v">${w.join('<br>')}</td></tr>`);
  }
  const di = d.district[i];
  if (di >= 0) r.push(`<tr><td>District</td><td class="v">${link('district', di, d.districtName(di))}</td></tr>`);
  const lon = d.hexValue('lon', i), lat = d.hexValue('lat', i);
  if (typeof lon === 'number' && typeof lat === 'number') r.push(`<tr><td>On the globe</td><td class="v">${Math.abs(lat).toFixed(1)}° ${lat < 0 ? 'south' : 'north'}, ${lon.toFixed(1)}° east</td></tr>`);
  return `<table class="kv">${r.join('')}</table>`;
}

function rainYear(d: Data, i: number): string {
  if (!d.cols.monsoon_m1 || d.water[i]) return '';
  const v = MONTHS.map((_, k) => { const x = d.cols[`monsoon_m${k + 1}`]?.[i]; return typeof x === 'number' ? x : NaN; });
  if (!v.some(Number.isFinite)) return '';
  const on = d.cols.monsoon_onset?.[i], info = d.columns.hex.monsoon_m1;
  return `<div class="sec"><h3>A year of rain</h3>${rainSparkHTML(v, 0, info?.unit || 'mm', typeof on === 'string' ? MONTHS.indexOf(on) + 1 : 0)}<div class="rain-months">${'JFMAMJJASOND'.split('').map((m) => `<span>${m}</span>`).join('')}</div>${cites(d, info?.sources)}</div>`;
}

export function landPage(d: Data, i: number, worldview: string): string {
  const cc = d.countryOf(i, worldview), near = cityNear(d, i), di = d.district[i];
  const admin = di >= 0 && d.districts.n ? String(d.districtValue('admin1', di) ?? '') : '';
  // on disputed ground the region alone is named, the same on every side
  const where = [di >= 0 ? d.districtName(di) : '', admin, contested(d, i) || !cc ? '' : d.countryName(cc)].filter((x, k, a) => x && a.indexOf(x) === k).join(', ');
  const own = near && (d.owner[i] >= 0 || d.city[i] >= 0);
  const chips = yieldChips(d, Object.fromEntries(Object.entries(hexYields(d, i)).filter(([k]) => k !== 'faith')));
  const dz = disputeText(d, i), told = d.dispute[i] >= 0 ? d.meta.disputes[d.dispute[i]].note || '' : '', note = /^admin/i.test(told) ? '' : told; // (who runs and who claims it stands above)
  const table = rows(d, i);
  return `<div class="ph place-ph land-ph"><div class="stripe" style="background:${esc(cc ? placeColor(d, cc, i) : '#5d8ba0')}"></div>
    <div class="ph-main"><div class="kicker">${esc(where || (near ? `The sea near ${near.name}` : 'The sea'))}</div>
    <h2>${esc(landTitle(d, i))}</h2>
    ${near ? `<div class="ol-native">${own ? `The land of ${esc(near.name)}` : where ? `Near ${esc(near.name)}` : ''}</div>` : ''}
    <div class="ol-lines">${lines(d, i).join('')}</div>
    ${near ? `<div class="ol-do"><button type="button" class="pri land-go" data-go="city:${esc(String(near.id))}">Open ${esc(near.name)}</button></div>` : ''}
    </div></div>
    ${dz ? `<div class="land-dz">${icon('flag')}<div><b>${esc(dz)}</b>${note ? `<span>${esc(note)}</span>` : ''}</div></div>` : ''}
    ${chips ? `<div class="sec"><h3>What the ${d.water[i] ? 'sea' : 'land'} gives</h3>${chips}</div>` : ''}
    ${rainYear(d, i)}
    <details class="numbers"><summary>All the numbers</summary><div class="sec">${whose(d, i, worldview)}${table}</div>${di >= 0 ? districtTable(d, di) : ''}</details>`;
}
