// Map labels drawn per frame in screen space, with collision culling against city banners and
// each other: the seven countries, states / provinces (admin1 of census districts), seas,
// mountain ranges / deserts / plateaus (features.natural + a small list of seas and regions beyond
// the data), and named rivers (lines.json rivers) set along their course.
import type { Data } from '../data';
import type { Derived } from './derive';
import { clamp } from './geom';
import { state } from '../state';
import type { Nation } from './overview';

interface View { cam: { x: number; y: number; s: number }; W: number; H: number; ancient?: boolean; film?: { names: boolean } | null; nameLookAt(x: number, y: number): NameLook; toScreen(x: number, y: number): [number, number]; toWorld(x: number, y: number): [number, number] }
type Rect = [number, number, number, number];
type Kind = 'country' | 'state' | 'sea' | 'ocean' | 'gulf' | 'range' | 'desert' | 'plateau' | 'region' | 'valley';
interface Label { name: string; kind: Kind; x: number; y: number; minS: number; maxS: number; size: number; n?: number }
interface River { name: string; order: number; pts: Float32Array; cum: Float32Array; len: number }

/** Seas, gulfs and large regions outside what features.json covers (entries off the mapped grid are
 *  dropped at build time; sea names snap onto the nearest open water hex). Positions: lon/lat projected with the
 *  map's Albers projection (meta.hex.proj) in pipeline/lib/hexgrid.lonlat_to_xy, in km. meta.labels (same
 *  shape: name, kind, x, y, rank) replaces this list when the pipeline provides it. */
const GEO_LABELS: { name: string; kind: Kind; x: number; y: number; rank: number }[] = [
  { name: 'Arabian Sea', kind: 'sea', x: -1180, y: -560, rank: 1 },
  { name: 'Bay of Bengal', kind: 'sea', x: 760, y: -470, rank: 1 },
  { name: 'Laccadive Sea', kind: 'sea', x: -601, y: -1171, rank: 2 },
  { name: 'Andaman Sea', kind: 'sea', x: 1720, y: -821, rank: 2 },
  { name: 'Gulf of Oman', kind: 'gulf', x: -2130, y: 654, rank: 2 },
  { name: 'Gulf of Mannar', kind: 'gulf', x: -110, y: -1280, rank: 3 },
  { name: 'Gulf of Kutch', kind: 'gulf', x: -1046, y: 326, rank: 3 },
  { name: 'Gulf of Khambhat', kind: 'gulf', x: -770, y: 198, rank: 3 },
  { name: 'Palk Strait', kind: 'gulf', x: -22, y: -1114, rank: 3 },
  { name: 'Gulf of Martaban', kind: 'gulf', x: 1782, y: -363, rank: 3 },
  { name: 'Tibetan Plateau', kind: 'plateau', x: 564, y: 1448, rank: 1 },
  { name: 'Hindu Kush', kind: 'range', x: -875, y: 1770, rank: 1 },
  { name: 'Pamir Mountains', kind: 'range', x: -587, y: 2071, rank: 2 },
  { name: 'Taklamakan Desert', kind: 'desert', x: 270, y: 2094, rank: 1 },
  { name: 'Kunlun Mountains', kind: 'range', x: 368, y: 1794, rank: 2 },
  { name: 'Arakan Mountains', kind: 'range', x: 1436, y: 2, rank: 2 },
  { name: 'Gangetic Plain', kind: 'region', x: 147, y: 746, rank: 1 },
  { name: 'Indus Plain', kind: 'region', x: -889, y: 994, rank: 2 },
  { name: 'Rann of Kutch', kind: 'region', x: -997, y: 470, rank: 2 },
  { name: 'Sundarbans', kind: 'region', x: 930, y: 240, rank: 2 },
  { name: 'Dasht-e Lut', kind: 'desert', x: -2047, y: 1312, rank: 2 },
  { name: 'Registan Desert', kind: 'desert', x: -1429, y: 1257, rank: 2 },
  { name: 'Irrawaddy Basin', kind: 'region', x: 1569, y: 241, rank: 2 },
  { name: 'Shan Hills', kind: 'range', x: 1771, y: 260, rank: 2 },
  { name: 'Karakum Desert', kind: 'desert', x: -1790, y: 2271, rank: 2 },
];

/** Colours of country and state names, in one place. On the daylight land dark ink with a soft light halo reads best;
 *  every coloured or dark view, the sea and the fog keep cream with a dark halo. */
export const NAME_COLOURS = {
  day: { country: '42,36,22', countryA: 0.86, state: '42,36,22', stateA: 0.82, halo: '236,226,188', haloA: 0.5, haloW: 4 },
  dark: { country: '255,248,225', countryA: 0.9, state: '255,246,222', stateA: 0.72, halo: '10,20,30', haloA: 0.55, haloW: 3.2 },
};
/** which of the two sets a view wears, and how strongly (names fade through a change of view: MapView.nameLookAt) */
export interface NameLook { day: boolean; a: number }

const SERIF = "'Cormorant Garamond', Georgia, serif";
const DISPLAY = "'Cinzel', 'Cormorant Garamond', Georgia, serif";

export class MapLabels {
  private list: Label[] = [];
  private rivers: River[] = [];
  private widthCache = new Map<string, number>();

  constructor(private v: View, private d: Data, private dv: Derived) {
    this.buildCountries();
    this.buildStates();
    this.buildPhysical();
    this.buildRivers();
  }

  private buildCountries() {
    const d = this.d;
    const scope = new Set(d.meta.scope || []);
    const acc = new Map<string, { x: number; y: number; n: number }>();
    for (let i = 0; i < d.n; i++) {
      if (d.water[i] || d.dispute[i] >= 0) continue;
      const c = d.countryOf(i);
      if (!c) continue;
      let a = acc.get(c);
      if (!a) acc.set(c, (a = { x: 0, y: 0, n: 0 }));
      a.x += d.x[i]; a.y += d.y[i]; a.n++;
    }
    const nudge: Record<string, [number, number]> = { IND: [0, -150], MDV: [0, 60] };
    for (const [c, a] of acc) {
      // only the seven countries are named on the map (neighbouring countries are not mapped)
      if (!scope.has(c)) continue;
      const nd = nudge[c] || [0, 0];
      const name = d.meta.countries[c]?.name || c;
      const x = a.x / a.n + nd[0], y = a.y / a.n + nd[1];
      // keep the anchor on the country's own land (concave shapes)
      const i = d.pick(x, y);
      const ok = i >= 0 && d.countryOf(i) === c;
      const [px, py] = ok ? [x, y] : this.nearestOf(x, y, (j) => d.countryOf(j) === c && !d.water[j]);
      this.list.push({ name: name.toUpperCase(), kind: 'country', x: px, y: py, minS: 0, maxS: 0.75, size: Math.sqrt(a.n), n: a.n });
    }
  }

  /** nearest water hex at least `minDepth` rings from land (falls back to any water) -> [x, y, distance km] */
  private nearestWater(x: number, y: number, minDepth: number): [number, number, number] {
    const d = this.d;
    let best = -1, bd = Infinity, any = -1, ad = Infinity;
    for (let i = 0; i < d.n; i++) {
      if (!d.water[i] || d.water[i] === 3 || this.dv.edgeDist[i] < 2) continue;
      const dd = (d.x[i] - x) ** 2 + (d.y[i] - y) ** 2;
      if (dd < ad) { ad = dd; any = i; }
      if (d.waterDepth[i] >= minDepth && dd < bd) { bd = dd; best = i; }
    }
    const k = best >= 0 ? best : any;
    return k >= 0 ? [d.x[k], d.y[k], Math.sqrt(best >= 0 ? bd : ad)] : [x, y, Infinity];
  }

  private nearestOf(x: number, y: number, ok: (i: number) => boolean): [number, number] {
    const d = this.d;
    let best = -1, bd = Infinity;
    for (let i = 0; i < d.n; i++) { if (!ok(i)) continue; const dd = (d.x[i] - x) ** 2 + (d.y[i] - y) ** 2; if (dd < bd) { bd = dd; best = i; } }
    return best >= 0 ? [d.x[best], d.y[best]] : [x, y];
  }

  /** admin1 label at the hex deepest inside the state (BFS from its boundary) */
  private buildStates() {
    const d = this.d, A1 = this.dv.admin1;
    const groups = new Map<number, number[]>();
    for (let i = 0; i < d.n; i++) { const a = A1[i]; if (a >= 0 && !d.water[i]) { let g = groups.get(a); if (!g) groups.set(a, (g = [])); g.push(i); } }
    const depth = new Int16Array(d.n).fill(-1);
    for (const [a, hexes] of groups) {
      let fr: number[] = [];
      for (const i of hexes) {
        let edge = false;
        for (let k = 0; k < 6; k++) { const j = d.neighbors[i * 6 + k]; if (j < 0 || A1[j] !== a || d.water[j]) { edge = true; break; } }
        if (edge) { depth[i] = 0; fr.push(i); }
      }
      let dd = 0;
      while (fr.length) {
        dd++;
        const nx: number[] = [];
        for (const i of fr) for (let k = 0; k < 6; k++) { const j = d.neighbors[i * 6 + k]; if (j >= 0 && A1[j] === a && depth[j] < 0) { depth[j] = dd; nx.push(j); } }
        fr = nx;
      }
      let cx = 0, cy = 0;
      for (const i of hexes) { cx += d.x[i]; cy += d.y[i]; }
      cx /= hexes.length; cy /= hexes.length;
      let best = hexes[0], bs = -Infinity;
      for (const i of hexes) { const sc = depth[i] * 30 - Math.hypot(d.x[i] - cx, d.y[i] - cy) * 0.5; if (sc > bs) { bs = sc; best = i; } }
      const n = hexes.length;
      const name = this.dv.admin1Names[a];
      // small states only closer in
      const minS = n > 400 ? 0.42 : n > 120 ? 0.6 : n > 30 ? 0.95 : 1.6;
      this.list.push({ name, kind: 'state', x: d.x[best], y: d.y[best], minS, maxS: 3.4, size: Math.sqrt(n), n });
    }
  }

  private buildPhysical() {
    const metaLabels = (this.d.meta as Record<string, unknown>).labels;
    const geo = Array.isArray(metaLabels) ? (metaLabels as typeof GEO_LABELS) : GEO_LABELS;
    const seen = new Set<string>();
    const d = this.d;
    for (const g of geo) {
      const big = g.kind === 'sea' || g.kind === 'ocean';
      const water = big || g.kind === 'gulf';
      let x = g.x, y = g.y;
      // only label what is on the map: land names must sit on mapped land; sea names move onto the
      // nearest open water of the grid (the sea beyond it is unexplored fog)
      const i = d.pick(x, y);
      if (water) {
        if (i < 0 || !d.water[i]) {
          const [nx, ny, dist] = this.nearestWater(x, y, 1);
          // seas keep their place (as a chart annotation just off the mapped coast) unless far out in
          // the fog; gulfs and straits snap onto their water
          if (dist > (big ? 450 : 120)) continue;
          if (!big) { x = nx; y = ny; }
        }
      } else if (i < 0 || d.water[i] || !d.scope[i]) continue;
      this.list.push({ name: g.name, kind: g.kind, x, y, minS: g.rank === 1 ? (big ? 0 : 0.22) : g.rank === 2 ? 0.45 : 1.0, maxS: big ? 3 : 2.4, size: g.rank === 1 ? 3 : g.rank === 2 ? 2 : 1 });
      seen.add(g.name.toLowerCase());
    }
    const nat = this.d.features?.natural?.items || [];
    const KIND: Record<string, Kind> = { mountain_range: 'range', desert: 'desert', plateau: 'plateau', valley: 'valley' };
    for (const it of nat) {
      const k = KIND[String(it.props?.kind || '')];
      if (!k || !it.name || seen.has(it.name.toLowerCase())) continue;
      const hi = d.pick(it.x, it.y);
      if (hi < 0 || !d.scope[hi]) continue;
      if (/national park|reserve|sanctuary|\(|,/i.test(it.name)) continue;
      const sl = Number(it.props?.sitelinks) || 0;
      const minS = sl >= 45 ? 0.3 : sl >= 20 ? 0.7 : sl >= 10 ? 1.3 : 2.2;
      this.list.push({ name: it.name, kind: k, x: it.x, y: it.y, minS, maxS: 4.5, size: sl >= 45 ? 3 : sl >= 20 ? 2 : 1 });
      seen.add(it.name.toLowerCase());
    }
  }

  private buildRivers() {
    const items = this.d.lines?.rivers || [];
    for (const it of items) {
      if (!it.name || !Array.isArray(it.coords) || it.coords.length < 3) continue;
      const p = it.props || {};
      const order = Number(p.order ?? p.strahler ?? p.ord_stra_max ?? 5) || 5;
      const n = it.coords.length;
      const pts = new Float32Array(n * 2), cum = new Float32Array(n);
      let L = 0;
      for (let k = 0; k < n; k++) {
        pts[2 * k] = it.coords[k][0]; pts[2 * k + 1] = it.coords[k][1];
        if (k) L += Math.hypot(pts[2 * k] - pts[2 * k - 2], pts[2 * k + 1] - pts[2 * k - 1]);
        cum[k] = L;
      }
      if (L < 60) continue;
      this.rivers.push({ name: it.name, order, pts, cum, len: L });
    }
    this.rivers.sort((a, b) => b.order - a.order || b.len - a.len);
  }

  private toWorld(x: number, y: number) { return this.v.toWorld(x, y); }

  private tw(font: string, text: string, ctx: CanvasRenderingContext2D, spacing: number) {
    const k = font + '|' + spacing + '|' + text;
    let w = this.widthCache.get(k);
    if (w === undefined) { ctx.font = font; w = ctx.measureText(text).width + spacing * text.length; this.widthCache.set(k, w); }
    return w;
  }

  private labelRects: Rect[] = [];

  /** width of a country name set with letter gaps */
  nameWidth(ctx: CanvasRenderingContext2D, text: string, size: number, spacing: number) {
    // measured once at a round size: the far view asks every frame
    return (this.tw(`600 20px ${DISPLAY}`, text, ctx, 0) * size) / 20 + spacing * text.length;
  }

  private drawNations(ctx: CanvasRenderingContext2D, list: Nation[]) {
    for (const n of list) {
      const look = n.inside ? this.v.nameLookAt(...this.v.toWorld(n.x, n.y)) : { day: false, a: 1 };
      const C = look.day ? NAME_COLOURS.day : NAME_COLOURS.dark, a = look.a;
      ctx.font = `600 ${n.size}px ${DISPLAY}`;
      (ctx as unknown as { letterSpacing: string }).letterSpacing = `${n.spacing}px`;
      ctx.lineJoin = 'round'; ctx.lineWidth = C.haloW;
      ctx.strokeStyle = `rgba(${C.halo},${(C.haloA * a).toFixed(3)})`;
      ctx.strokeText(n.name, n.x + n.spacing / 2, n.y);
      ctx.fillStyle = `rgba(${C.country},${(C.countryA * a).toFixed(3)})`;
      ctx.fillText(n.name, n.x + n.spacing / 2, n.y);
    }
  }

  /** `nations`: country names already placed (the far view, overview.ts); then no others are drawn */
  draw(ctx: CanvasRenderingContext2D, avoid: Rect[], nations: Nation[] = []): Rect[] {
    const s = this.v.cam.s;
    this.labelRects = [];
    const placed: Rect[] = [...avoid];
    const hit = (r: Rect) => placed.some((p) => !(r[2] < p[0] || r[0] > p[2] || r[3] < p[1] || r[1] > p[3]));
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // priority: countries, seas, states, physical, rivers
    const order: Kind[][] = [['country'], ['ocean', 'sea'], ['state'], ['range', 'desert', 'plateau', 'region'], ['gulf', 'valley']];
    // Eras mode: today's countries / states would cover the historical realm names (eras.ts draws those); in an
    // intro film's deep time they would be anachronisms
    const history = state.lens === 'history' || !!this.v.ancient;
    const film = this.v.film;
    if (nations.length && (!film || film.names)) this.drawNations(ctx, nations);
    for (const kinds of order) {
      // (an intro film keeps the map quiet: country and sea names on the wide shots, nothing on the close ones)
      if (film && (!film.names || !(kinds.includes('country') || kinds.includes('sea')))) continue;
      if (nations.length && kinds[0] === 'country') continue;
      if (history && (kinds.includes('country') || kinds.includes('state'))) continue;
      const ls = this.list.filter((l) => kinds.includes(l.kind) && s >= l.minS && s < l.maxS).sort((a, b) => b.size - a.size);
      for (const l of ls) this.drawOne(ctx, l, placed, hit);
      if (kinds[0] === 'state') this.drawRivers(ctx, placed, hit);
    }
    (ctx as unknown as { letterSpacing: string }).letterSpacing = '0px';
    ctx.restore();
    return this.labelRects;
  }

  private drawOne(ctx: CanvasRenderingContext2D, l: Label, placed: Rect[], hit: (r: Rect) => boolean) {
    const s = this.v.cam.s;
    const [x, y] = this.v.toScreen(l.x, l.y);
    if (x < -300 || y < -60 || x > this.v.W + 300 || y > this.v.H + 60) return;
    // fade in / out at the zoom limits
    const a = clamp((s - l.minS) / Math.max(0.05, l.minS * 0.25), 0, 1) * clamp((l.maxS - s) / (l.maxS * 0.25), 0, 1);
    if (a <= 0.02) return;
    const look = this.v.nameLookAt(l.x, l.y), C = look.day ? NAME_COLOURS.day : NAME_COLOURS.dark, la = look.a;
    let font: string, spacing: number, fill: string, halo: string, text = l.name, size: number;
    switch (l.kind) {
      case 'country':
        size = clamp(l.size * s * 3.2, 9, 34);
        if (size < 13) return;
        font = `600 ${size}px ${DISPLAY}`; spacing = size * 0.25; fill = `rgba(${C.country},${C.countryA * a * la})`; halo = `rgba(${C.halo},${C.haloA * a * la})`;
        break;
      case 'state':
        size = clamp(9 + l.size * s * 0.55, 10, 19);
        font = `600 ${size}px ${DISPLAY}`; spacing = size * 0.18; text = l.name.toUpperCase();
        // a name half faded in is hard to read: it comes up early in its fade
        fill = `rgba(${C.state},${C.stateA * Math.sqrt(a) * la})`; halo = `rgba(${C.halo},${C.haloA * Math.sqrt(a) * la})`;
        break;
      case 'sea': case 'ocean': case 'gulf':
        size = l.kind === 'ocean' ? 22 : l.kind === 'sea' ? clamp(14 + s * 8, 15, 24) : 13;
        font = `italic 500 ${size}px ${SERIF}`; spacing = size * (l.kind === 'gulf' ? 0.08 : 0.3);
        fill = `rgba(184,220,242,${0.85 * a})`; halo = `rgba(8,24,40,${0.55 * a})`;
        break;
      default: {
        size = l.size >= 3 ? 15 : l.size >= 2 ? 13.5 : 12.5;
        font = `italic 600 ${size}px ${SERIF}`; spacing = size * 0.16;
        const col = l.kind === 'desert' ? '255,226,170' : l.kind === 'range' ? '245,225,200' : l.kind === 'plateau' ? '240,225,190' : '235,240,215';
        fill = `rgba(${col},${0.85 * a})`; halo = `rgba(35,25,12,${0.6 * a})`;
        if (l.kind === 'range' || l.kind === 'desert' || l.kind === 'plateau') text = l.name;
      }
    }
    const area = l.kind === 'country' || l.kind === 'state';
    const W = this.v.W, H = this.v.H;
    const onScreen = (r: Rect) => r[0] >= 2 && r[2] <= W - 2 && r[1] >= 2 && r[3] <= H - 2;
    // area names stay over their own area (never drift out over the sea or the unexplored fog)
    const anchor = this.d.pick(l.x, l.y);
    const home = l.kind === 'country' ? this.d.countryOf(anchor) : null;
    const landAt = (sx: number, sy: number) => { const [wx, wy] = this.toWorld(sx, sy); const j = this.d.pick(wx, wy); return j >= 0 && !this.d.water[j] ? j : -1; };
    const onArea = (r: Rect) => {
      if (!area) return true;
      const cy = (r[1] + r[3]) / 2, wd = r[2] - r[0];
      const j = landAt(r[0] + wd / 2, cy);
      if (j < 0 || landAt(r[0] + wd * 0.12, cy) < 0 || landAt(r[0] + wd * 0.88, cy) < 0) return false;
      return l.kind === 'country' ? this.d.countryOf(j) === home : this.dv.admin1[j] === this.dv.admin1[anchor];
    };
    // area labels try a few vertical offsets to clear city banners; country names also slide sideways
    // and then shrink before, as a last resort, sitting under the banners
    let r: Rect | null = null;
    let w = 0;
    const scales = l.kind === 'country' ? (size * 0.72 >= 12 ? [1, 0.72] : size > 11.5 ? [1, 11 / size] : [1]) : [1];
    const base = size;
    for (const sc of scales) {
      size = base * sc;
      if (sc !== 1) { font = font.replace(/[\d.]+px/, `${size}px`); spacing *= sc; }
      w = this.tw(font, text, ctx, spacing);
      const rectAt = (dy: number): Rect => [x - w / 2 - 4, y + dy - size * 0.6, x + w / 2 + 4, y + dy + size * 0.6];
      const offs = area ? [0, -1.7, 1.7, -3.2, 3.2] : [0];
      for (const o of offs) { const c = rectAt(o * size); if (onScreen(c) && !hit(c) && (o === 0 || onArea(c))) { r = c; break; } }
      if (!r && l.kind === 'country') {
        outer: for (const fx of [-0.35, 0.35, -0.6, 0.6]) for (const o of [0, -1.7, 1.7, -3.2, 3.2]) {
          const c = rectAt(o * size); c[0] += fx * w; c[2] += fx * w;
          if (onScreen(c) && !hit(c) && onArea(c)) { r = c; break outer; }
        }
      }
      if (r) break;
    }
    // no free spot: leave the name out rather than half-hide it under banners (it returns as you zoom)
    if (!r) return;
    const dy = (r[1] + r[3]) / 2 - y, dx = (r[0] + r[2]) / 2 - x;
    placed.push(r);
    this.labelRects.push(r);
    ctx.font = font;
    (ctx as unknown as { letterSpacing: string }).letterSpacing = `${spacing}px`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = area ? C.haloW : 3.2;
    ctx.strokeStyle = halo;
    ctx.strokeText(text, x + dx + spacing / 2, y + dy);
    ctx.fillStyle = fill;
    ctx.fillText(text, x + dx + spacing / 2, y + dy);
  }

  private drawRivers(ctx: CanvasRenderingContext2D, placed: Rect[], hit: (r: Rect) => boolean) {
    const s = this.v.cam.s;
    const minOrder = s < 0.35 ? 99 : s < 0.6 ? 8 : s < 1.1 ? 7 : s < 2 ? 6 : s < 3.5 ? 5 : 3;
    const seen = new Map<string, [number, number][]>();
    const size = clamp(11 + s * 1.2, 11.5, 15);
    const font = `italic 600 ${size}px ${SERIF}`;
    const spacing = size * 0.12;
    const W = this.v.W, H = this.v.H;
    let count = 0;
    for (const rv of this.rivers) {
      if (rv.order < minOrder) continue;
      if (count > 40) break;
      const tw = this.tw(font, rv.name, ctx, spacing);
      const lenPx = rv.len * s;
      if (lenPx < tw * 1.6) continue;
      const step = Math.max(tw * 4, 520);
      const nLab = Math.max(1, Math.floor(lenPx / step));
      for (let t = 0; t < nLab; t++) {
        const at = ((t + 0.5) / nLab) * rv.len;
        const k = this.seg(rv, at);
        const f = (at - rv.cum[k]) / Math.max(1e-6, rv.cum[k + 1] - rv.cum[k]);
        const wx = rv.pts[2 * k] + (rv.pts[2 * k + 2] - rv.pts[2 * k]) * f, wy = rv.pts[2 * k + 1] + (rv.pts[2 * k + 3] - rv.pts[2 * k + 1]) * f;
        const [x, y] = this.v.toScreen(wx, wy);
        if (x < 40 || y < 40 || x > W - 40 || y > H - 40) continue;
        // only where the river runs through the mapped hexes (its course beyond is under the fog)
        const hi = this.d.pick(wx, wy);
        if (hi < 0 || !this.d.scope[hi] && !this.d.water[hi]) continue;
        const prev = seen.get(rv.name) || [];
        if (prev.some(([px, py]) => Math.hypot(px - x, py - y) < 420)) continue;
        // direction from a window of ~tw along the river
        const k0 = this.seg(rv, Math.max(0, at - tw / s / 2)), k1 = this.seg(rv, Math.min(rv.len, at + tw / s / 2));
        const [ax, ay] = this.v.toScreen(rv.pts[2 * k0], rv.pts[2 * k0 + 1]);
        const [bx, by] = this.v.toScreen(rv.pts[2 * k1 + 2], rv.pts[2 * k1 + 3]);
        let ang = Math.atan2(by - ay, bx - ax);
        if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
        const c = Math.abs(Math.cos(ang)), sn = Math.abs(Math.sin(ang));
        const hw = (tw * c + size * sn) / 2 + 3, hh = (tw * sn + size * c) / 2 + 2;
        const off = size * 0.75; // sit beside the line, not on it
        const ox = -Math.sin(ang) * off, oy = Math.cos(ang) * off;
        const r: Rect = [x + ox - hw, y + oy - hh, x + ox + hw, y + oy + hh];
        if (hit(r)) continue;
        placed.push(r);
        this.labelRects.push(r);
        prev.push([x, y]); seen.set(rv.name, prev);
        count++;
        ctx.save();
        ctx.translate(x + ox, y + oy);
        ctx.rotate(ang);
        ctx.font = font;
        (ctx as unknown as { letterSpacing: string }).letterSpacing = `${spacing}px`;
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,30,55,0.6)';
        ctx.strokeText(rv.name, spacing / 2, 0);
        ctx.fillStyle = 'rgba(180,225,255,0.95)';
        ctx.fillText(rv.name, spacing / 2, 0);
        ctx.restore();
      }
    }
  }

  private seg(rv: River, at: number) {
    let lo = 0, hi = rv.cum.length - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (rv.cum[m] <= at) lo = m; else hi = m - 1; }
    return Math.max(0, Math.min(rv.cum.length - 2, lo));
  }
}
