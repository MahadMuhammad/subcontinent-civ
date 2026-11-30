// Per-hex derived map data, computed once from the loaded data. Every glyph the painter draws on a
// hex comes from here, and every entry here comes from a real column / feature item:
//   farms        <- hex crop_value (MapSPAM) + dominant crop (hex `crop`)
//   plantations  <- hex `resource` Tea / Coffee / Rubber / Spices / Coconut / Bananas / Dates / Mangoes
//   pastures     <- `resource` Cattle / Goats & sheep, or GLW4 livestock >= 50k TLU where cropping is light
//   mines        <- features.mines items (USGS / OSM) + `resource` Coal / Iron / Aluminum / Marble / Salt / Oil
//   fishing      <- `resource` Fish on water hexes
//   lumber       <- forest feature with >= 50% tree cover, worked by a city (owner) and < 30% protected
//   industry     <- OSM industrial land (industrial_km2) and processing plants in features.mines
//   infra        <- features airports / ports / power / dams
//   districts    <- cities.json districts placed on hexes around the city centre
import type { Data } from '../data';
import type { City } from '../types';

export const IMP = { NONE: 0, FARM: 1, PLANT: 2, PASTURE: 3, MINE: 4, QUARRY: 5, OIL: 6, SALT: 7, FISH: 8 } as const;

/** farm crop groups (index into the painter's field palettes) */
export const CROP_GROUPS = ['rice', 'wheat', 'maize', 'cotton', 'cane', 'veg', 'pulses', 'mustard', 'oilseed', 'orchard', 'jute', 'tobacco'] as const;
const CROP_OF: Record<string, number> = {
  rice: 0,
  wheat: 1, barley: 1, other_cereals: 1,
  maize: 2, millet: 2, sorghum: 2, pearl_millet: 2, small_millet: 2,
  cotton: 3,
  sugarcane: 4, sugar: 4,
  vegetables: 5, potato: 5, other_roots: 5, cassava: 5, sweet_potato: 5, yams: 5, onion: 5,
  beans: 6, chickpea: 6, lentil: 6, other_pulses: 6, pigeonpea: 6, cowpea: 6,
  rapeseed_mustard: 7, rapeseed: 7,
  soybean: 8, groundnut: 8, sesame: 8, sunflower: 8, other_oil_crops: 8, oil_palm: 8,
  tropical_fruit: 9, temperate_fruit: 9, banana: 9, plantain: 9,
  jute: 10, other_fibre: 10,
  tobacco: 11,
};
export const PLANTS = ['tea', 'coffee', 'rubber', 'spices', 'coconut', 'bananas', 'dates', 'mangoes'] as const;

export type InfraKind = 'airport' | 'port' | 'power' | 'dam' | 'factory';
export interface Infra { kind: InfraKind; sub: string; name: string; size: number }

export interface Derived {
  imp: Uint8Array; // IMP kind
  impSub: Uint8Array; // crop group / plantation index / animal (0 cattle, 1 goats) / mine flavour
  impAmt: Float32Array; // 0..1 intensity
  lumber: Uint8Array;
  infra: Map<number, Infra[]>;
  admin1: Int16Array; // per hex, -1 none
  admin1Names: string[];
  admin1Country: string[];
  edgeDist: Uint8Array; // water hexes: rings from the outer edge of the grid (0 = on the edge)
  districtAt: Map<number, { type: string; city: number }>;
  cityCentres: Map<number, City>;
}

const num = (a: unknown[] | undefined, i: number) => { const v = a ? a[i] : null; return typeof v === 'number' ? v : 0; };

export function derive(d: Data): Derived {
  const n = d.n;
  const C = d.cols;
  const imp = new Uint8Array(n), impSub = new Uint8Array(n), impAmt = new Float32Array(n), lumber = new Uint8Array(n);
  const res = (C.resource || []) as (string | null)[];
  const crop = (C.crop || []) as (string | null)[];
  const cropV = C.crop_value as unknown[] | undefined, live = C.livestock as unknown[] | undefined;
  const forest = C.forest as unknown[] | undefined, prot = C.protected as unknown[] | undefined;
  const indus = C.industrial_km2 as unknown[] | undefined;
  const fk = d.featureKeys;

  // feature items by hex
  const infra = new Map<number, Infra[]>();
  const addInfra = (i: number, o: Infra) => { let a = infra.get(i); if (!a) infra.set(i, (a = [])); a.push(o); };
  const mineAt = new Map<number, { kind: string; com: string }>();
  const L = d.features || {};
  const at = (it: { hex?: string; x: number; y: number }) => (it.hex ? d.indexById(it.hex) : -1) >= 0 ? d.indexById(it.hex!) : d.pick(it.x, it.y);
  for (const it of L.airports?.items || []) {
    const k = String(it.props?.kind || '');
    if (!/large|medium/.test(k)) continue;
    const i = at(it); if (i >= 0) addInfra(i, { kind: 'airport', sub: k, name: it.name, size: /large/.test(k) ? 2 : 1 });
  }
  for (const it of L.ports?.items || []) { const i = at(it); if (i >= 0) addInfra(i, { kind: 'port', sub: String(it.props?.harbor_size || ''), name: it.name, size: Number(it.props?.cargo_mt) > 50 ? 2 : 1 }); }
  for (const it of L.power?.items || []) {
    const mw = Number(it.props?.capacity_mw) || 0;
    if (mw < 100) continue;
    const i = at(it); if (i >= 0) addInfra(i, { kind: 'power', sub: String(it.props?.fuel || 'Other'), name: it.name, size: mw >= 1000 ? 2 : 1 });
  }
  for (const it of L.dams?.items || []) { const i = at(it); if (i >= 0) addInfra(i, { kind: 'dam', sub: 'dam', name: it.name, size: 1 }); }
  for (const it of L.mines?.items || []) {
    const i = at(it); if (i < 0) continue;
    const kind = String(it.props?.kind || ''), com = String(it.props?.commodity || '').toLowerCase();
    if (kind === 'plant') { addInfra(i, { kind: 'factory', sub: com, name: it.name, size: 1 }); continue; }
    if (!mineAt.has(i) || kind === 'mine') mineAt.set(i, { kind, com });
  }
  for (const a of infra.values()) a.sort((p, q) => q.size - p.size);

  const QUARRY = /limestone|aggregate|granite|stone|marble|sand|gravel|clay|laterite|dolomite|slate/;
  for (let i = 0; i < n; i++) {
    const w = d.water[i];
    const r = res[i] || '';
    if (w) {
      if (r === 'Fish') { imp[i] = IMP.FISH; impAmt[i] = 1; }
      continue;
    }
    if (!d.scope[i]) continue;
    const f = fk[d.feature[i]];
    const rel = d.relief[i];
    const cv = num(cropV, i), lv = num(live, i);
    const m = mineAt.get(i);
    if (r === 'Oil' || (m && m.kind === 'oil_gas')) { imp[i] = IMP.OIL; impAmt[i] = 1; }
    else if (r === 'Salt' || (m && m.kind === 'salt_pan')) { imp[i] = IMP.SALT; impAmt[i] = 1; }
    else if (r === 'Marble' || (m && (QUARRY.test(m.com) || (m.kind === 'quarry_or_mine' && !m.com)) && r !== 'Coal' && r !== 'Iron' && r !== 'Aluminum')) { imp[i] = IMP.QUARRY; impAmt[i] = 1; }
    else if (r === 'Coal' || r === 'Iron' || r === 'Aluminum' || m) {
      imp[i] = IMP.MINE; impAmt[i] = 1;
      const s = (r + ' ' + (m?.com || '')).toLowerCase();
      impSub[i] = /coal|lignite/.test(s) ? 0 : /iron/.test(s) ? 1 : /alum|bauxite/.test(s) ? 2 : 3;
    } else {
      const pk = PLANTS.indexOf(r.toLowerCase() as typeof PLANTS[number]);
      if (pk >= 0) { imp[i] = IMP.PLANT; impSub[i] = pk; impAmt[i] = 1; }
      else if (r === 'Cattle' || r === 'Goats & sheep') { imp[i] = IMP.PASTURE; impSub[i] = r === 'Cattle' ? 0 : 1; impAmt[i] = 1; }
      else if (rel !== 2 && f !== 'jungle' && f !== 'glacier' && cv > 4e6) {
        imp[i] = IMP.FARM;
        let g = CROP_OF[String(crop[i] || '')] ?? 5;
        if (r === 'Cotton') g = 3; else if (r === 'Sugar') g = 4; else if (r === 'Jute') g = 10; else if (r === 'Rice') g = 0; else if (r === 'Wheat') g = 1;
        impSub[i] = g;
        // share of the hex in fields: log-scaled crop value ($4M .. $60M)
        impAmt[i] = Math.max(0.2, Math.min(1, Math.log(cv / 4e6) / Math.log(15)));
      } else if (lv >= 5e4 && f !== 'forest' && f !== 'jungle' && rel !== 2) { imp[i] = IMP.PASTURE; impSub[i] = 0; impAmt[i] = 0.6; }
    }
    if ((f === 'forest' || f === 'jungle') && d.owner[i] >= 0 && num(forest, i) >= 0.5 && num(prot, i) < 0.3 && imp[i] === IMP.NONE) lumber[i] = 1;
    if (num(indus, i) >= 3) addInfra(i, { kind: 'factory', sub: 'industrial', name: 'Industrial land', size: num(indus, i) >= 15 ? 2 : 1 });
  }

  // admin1 per hex from district rows
  const da1 = (d.districts.cols.admin1 || []) as (string | null)[];
  const dco = (d.districts.cols.country || []) as (string | null)[];
  const admin1 = new Int16Array(n).fill(-1);
  const names: string[] = [], countries: string[] = [];
  const idx = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const di = d.district[i];
    if (di < 0 || d.water[i] === 2) continue;
    const a = da1[di];
    if (!a) continue;
    const key = (dco[di] || '') + '|' + a;
    let k = idx.get(key);
    if (k === undefined) { k = names.length; idx.set(key, k); names.push(a); countries.push(dco[di] || ''); }
    admin1[i] = k;
  }

  // water: rings from the grid's outer edge, so the sea dissolves into the unexplored fog
  const edgeDist = new Uint8Array(n).fill(255);
  let fr: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!d.water[i]) continue;
    for (let k = 0; k < 6; k++) if (d.neighbors[i * 6 + k] < 0) { edgeDist[i] = 0; fr.push(i); break; }
  }
  for (let dd = 1; fr.length && dd < 12; dd++) {
    const nx: number[] = [];
    for (const i of fr) for (let k = 0; k < 6; k++) { const j = d.neighbors[i * 6 + k]; if (j >= 0 && d.water[j] && edgeDist[j] === 255) { edgeDist[j] = dd; nx.push(j); } }
    fr = nx;
  }

  const { districtAt, cityCentres } = placeDistricts(d);
  // built-over hexes show the city / district, not the improvement underneath
  for (const i of [...districtAt.keys(), ...cityCentres.keys()]) { imp[i] = IMP.NONE; lumber[i] = 0; }
  return { imp, impSub, impAmt, lumber, infra, admin1, admin1Names: names, admin1Country: countries, edgeDist, districtAt, cityCentres };
}

/** Civ-style district placement around each city centre (bigger cities pick first, no overlaps) */
function placeDistricts(d: Data) {
  const taken = new Set<number>();
  const centres = new Map<number, City>();
  const districtAt = new Map<number, { type: string; city: number }>();
  for (const c of d.cities) { const i = d.indexById(c.hex); if (i >= 0) { taken.add(i); centres.set(i, c); } }
  const order = [...d.cities].sort((a, b) => b.size - a.size);
  for (const c of order) {
    const hi = d.indexById(c.hex);
    if (hi < 0 || !Array.isArray(c.districts) || !c.districts.length) continue;
    const ring1: number[] = [], ring2: number[] = [];
    for (let k = 0; k < 6; k++) { const j = d.neighbors[hi * 6 + ((k + 5) % 6)]; if (j >= 0) ring1.push(j); }
    for (const j of ring1) for (let k = 0; k < 6; k++) { const m = d.neighbors[j * 6 + k]; if (m >= 0 && m !== hi && !ring1.includes(m) && !ring2.includes(m)) ring2.push(m); }
    const cands = [...ring1, ...ring2];
    for (const dd of c.districts) {
      const harbor = /harbo/i.test(dd.type);
      const pick = cands.find((j) => !taken.has(j) && (harbor ? d.water[j] === 1 : !d.water[j] && (d.owner[j] === c.id || d.owner[j] < 0 || d.countryOf(j) === c.country)))
        ?? cands.find((j) => !taken.has(j) && !d.water[j]);
      if (pick === undefined) continue;
      taken.add(pick);
      districtAt.set(pick, { type: dd.type, city: c.id });
    }
  }
  return { districtAt, cityCentres: centres };
}

const CROP_LABEL = ['Rice paddies', 'Wheat fields', 'Maize & millet fields', 'Cotton fields', 'Sugarcane fields', 'Vegetable plots', 'Pulse fields', 'Mustard fields', 'Oilseed fields', 'Orchards', 'Jute fields', 'Tobacco fields'];
const PLANT_LABEL = ['Tea garden', 'Coffee estate', 'Rubber plantation', 'Spice gardens', 'Coconut groves', 'Banana plantation', 'Date palms', 'Mango orchards'];
const INFRA_LABEL: Record<string, string> = { airport: 'Airport', port: 'Seaport', power: 'Power plant', dam: 'Dam', factory: 'Industry' };

/** one-line description of what the map draws on hex i (for the tooltip) */
export function describeHex(d: Data, dv: Derived, i: number): string {
  const out: string[] = [];
  const dd = dv.districtAt.get(i);
  if (dd) { const c = d.cityById.get(dd.city); out.push(`${dd.type}${c ? ' of ' + c.name : ''}`); }
  const k = dv.imp[i];
  if (k === IMP.FARM) out.push(CROP_LABEL[dv.impSub[i]] || 'Fields');
  else if (k === IMP.PLANT) out.push(PLANT_LABEL[dv.impSub[i]] || 'Plantation');
  else if (k === IMP.PASTURE) out.push(dv.impSub[i] === 1 ? 'Goat & sheep pasture' : 'Cattle pasture');
  else if (k === IMP.MINE) out.push(['Coal mine', 'Iron mine', 'Bauxite mine', 'Mine'][dv.impSub[i]] || 'Mine');
  else if (k === IMP.QUARRY) out.push('Quarry');
  else if (k === IMP.OIL) out.push('Oil & gas wells');
  else if (k === IMP.SALT) out.push('Salt pans');
  else if (k === IMP.FISH) out.push('Fishing grounds');
  if (dv.lumber[i]) out.push('Lumber');
  for (const o of dv.infra.get(i) || []) {
    if (o.kind === 'factory' && o.sub === 'industrial') { out.push('Industrial estate'); continue; }
    const t = o.kind === 'power' ? `${o.sub} power plant` : INFRA_LABEL[o.kind];
    out.push(`${t}${o.name && o.kind !== 'factory' ? ' — ' + o.name : o.kind === 'factory' && o.sub ? ' — ' + o.sub : ''}`);
    if (out.length > 4) break;
  }
  return out.join(' · ');
}
