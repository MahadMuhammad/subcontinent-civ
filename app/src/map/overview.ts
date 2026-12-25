// The far view (whole land on screen): which cities get a dot, which get a name plate, where the plates and the
// names of the seven countries go. The rules, in order:
//   1. every country is named, and so is at least one of its cities;
//   2. a plate never covers the dot of another city if there is any way round it, so every dot can be touched;
//   3. the great cities come first.
// Pure layout: map.ts draws the result and answers the taps.
import type { Data } from '../data';
import type { City } from '../types';

export type Rect = [number, number, number, number];
export interface Dot { c: City; sx: number; sy: number }
export interface Placed { c: City; sx: number; sy: number; bx: number; by: number; w: number; h: number; rect: Rect }
export interface Nation { code: string; name: string; x: number; y: number; size: number; spacing: number; rect: Rect; inside: boolean }

/** the far view: below this zoom (px per km) plates and dots follow the rules above */
export const FAR = 0.3;
const TOP = 60;
const STEPS: [number, number, number, number, number, number, number][] = [
  [0.42, 21, 14, 9, 1, 2, 4],
  [0.6, 19, 12, 8, 1, 3, 5],
  [0.9, 18, 11, 6, 1, 4, 7],
  [1.4, 16, 9, 4, 2, 5, 9],
  [2.2, 13, 7, 2, 3, 7, 14],
  [3.4, 10, 4, 0, 4, 12, 99],
  [4.6, 7, 0, 0, 5, 99, 99],
];

const hit = (a: Rect, b: Rect) => !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);

export interface Layout { dots: Dot[]; plates: Placed[]; nations: Nation[] }
export interface LayoutOptions {
  toScreen(x: number, y: number): [number, number]; toWorld(x: number, y: number): [number, number];
  free: Rect; plate(c: City): { w: number; h: number }; nameWidth(text: string, size: number, spacing: number): number;
  selected: number; nations: boolean; compact: boolean; maxPlates: number; mood: string; avoid?: Rect[];
}

export class Overview {
  /** cities with a dot in the far view, most important first */
  readonly cities: City[];
  /** place of a city among its own country's, 0 the largest: towns are judged against their own country, so that
   *  the smaller countries keep their names at every zoom */
  readonly rank = new Map<number, number>();
  private first = new Set<number>();
  private box = new Map<string, Rect>(); // world: minx, miny, maxx, maxy
  private inner = new Map<string, number[]>(); // a sample of each country's land
  private mid = new Map<string, [number, number]>();

  constructor(private d: Data) {
    const byPop = d.cities.slice().sort((a, b) => (b.pop || 0) - (a.pop || 0));
    const rank = new Map(byPop.map((c, k) => [c.id, k]));
    const biggest = new Set<number>();
    const seen = new Set<string>();
    for (const c of byPop) if (!seen.has(c.country)) { seen.add(c.country); biggest.add(c.id); }
    const count = new Map<string, number>();
    for (const c of byPop) { const k = count.get(c.country) || 0; this.rank.set(c.id, k); count.set(c.country, k + 1); }
    const national = (c: City) => c.capital === 'national';
    for (const c of d.cities) if (national(c) || biggest.has(c.id)) this.first.add(c.id);
    this.cities = d.cities.filter((c) => c.size >= 15 || national(c) || (rank.get(c.id) ?? 999) < TOP)
      .sort((a, b) => +this.first.has(b.id) - +this.first.has(a.id) || (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));
    const acc = new Map<string, { x: number; y: number; n: number }>();
    for (let i = 0; i < d.n; i++) {
      if (d.water[i] || !d.scope[i] || d.dispute[i] >= 0) continue;
      const c = d.countryOf(i);
      if (!c || !d.meta.scope.includes(c)) continue;
      const b = this.box.get(c);
      if (!b) this.box.set(c, [d.x[i], d.y[i], d.x[i], d.y[i]]);
      else { b[0] = Math.min(b[0], d.x[i]); b[1] = Math.min(b[1], d.y[i]); b[2] = Math.max(b[2], d.x[i]); b[3] = Math.max(b[3], d.y[i]); }
      const a = acc.get(c) || { x: 0, y: 0, n: 0 };
      if (a.n % 37 === 0) { let s = this.inner.get(c); if (!s) this.inner.set(c, (s = [])); s.push(i); }
      a.x += d.x[i]; a.y += d.y[i]; a.n++; acc.set(c, a);
    }
    for (const [c, a] of acc) this.mid.set(c, [a.x / a.n, a.y / a.n]);
  }

  /** how much of a city shows closer in: 0 a full plate, 1 a dot with its plain name, 2 only the dot, 3 nothing yet */
  weight(c: City, s: number): 0 | 1 | 2 | 3 {
    if (c.capital === 'national') return 0;
    const k = this.rank.get(c.id) ?? 999;
    // zoom, plate from this size on, name from this size on, dot from this size on, and the same by place in its country
    for (const [z, plate, name, dot, kp, kn, kd] of STEPS) if (s < z) return c.size >= plate || k < kp ? 0 : c.size >= name || k < kn ? 1 : c.size >= dot || k < kd ? 2 : 3;
    return 0;
  }

  private last: { sig: string; r: Layout } | null = null;
  /** dots, plates and country names for one frame. `free` is the part of the screen the bars leave open. */
  layout(o: LayoutOptions): Layout {
    const [ax, ay] = o.toScreen(0, 0), [bx, by] = o.toScreen(1000, 1000);
    const sig = [ax, ay, bx, by, ...o.free, ...(o.avoid || []).flat(), o.selected, o.nations, o.compact, o.maxPlates, o.mood].join();
    if (this.last?.sig === sig) return this.last.r;
    // names of countries first, or capitals first: whichever leaves more of the other cities' dots free
    const a = this.attempt(o, false);
    const b = o.nations && a.cost > 0 ? this.attempt(o, true) : a;
    const r = b.cost < a.cost ? b : a;
    this.last = { sig, r };
    return r;
  }

  private attempt(o: LayoutOptions, capitalsFirst: boolean): Layout & { cost: number } {
    const d = this.d, F = o.free;
    const dots: Dot[] = [];
    for (const c of this.cities) {
      const [sx, sy] = o.toScreen(c.x, c.y);
      if (sx < -20 || sy < -20 || sx > F[2] + 60 || sy > F[3] + 200) continue;
      dots.push({ c, sx, sy });
    }
    if (o.selected >= 0 && !dots.some((t) => t.c.id === o.selected)) {
      const c = d.cityById.get(o.selected);
      if (c) { const [sx, sy] = o.toScreen(c.x, c.y); dots.unshift({ c, sx, sy }); }
    }
    const taken: Rect[] = [...(o.avoid || [])];
    const nations: Nation[] = [];
    const inFree = (r: Rect) => r[0] >= F[0] && r[2] <= F[2] && r[1] >= F[1] && r[3] <= F[3];
    const covered = (r: Rect, own: number) => { let n = 0; for (let k = 0; k < dots.length; k++) { const t = dots[k]; if (t.c.id !== own && t.sx > r[0] - 2 && t.sx < r[2] + 2 && t.sy > r[1] - 2 && t.sy < r[3] + 2) n += this.first.has(t.c.id) ? 40 : 3 - 2 * (k / dots.length); } return n; };
    const country = (sx: number, sy: number) => { const [x, y] = o.toWorld(sx, sy); const i = d.pick(x, y); return i >= 0 && !d.water[i] ? d.countryOf(i) : null; };

    const nation = (code: string, inside: boolean) => {
      const b = this.box.get(code), m = this.mid.get(code);
      if (!b || !m) return;
      const [x0, y0] = o.toScreen(b[0], b[3]), [x1, y1] = o.toScreen(b[2], b[1]);
      const name = (d.meta.countries[code]?.name || code).toUpperCase();
      const big = x1 - x0;
      let best: Nation | null = null, bs = Infinity;
      const consider = (cx: number, cy: number, size: number, spacing: number, w: number, extra: number) => {
        const r: Rect = [cx - w / 2 - 3, cy - size * 0.62, cx + w / 2 + 3, cy + size * 0.62];
        if (!inFree(r) || taken.some((t) => hit(t, r))) return;
        let s = extra + covered(r, -1) * 5;
        if (inside) { for (const f of [0.03, 0.5, 0.97]) if (country(r[0] + (r[2] - r[0]) * f, cy) !== code) return; }
        // a name outside its land must not lie on a neighbour's
        else for (const f of [0, 0.25, 0.5, 0.75, 1]) { const q = country(r[0] + (r[2] - r[0]) * f, cy); if (q && q !== code) s += 14; }
        if (s < bs) { bs = s; best = { code, name, x: cx, y: cy, size, spacing, rect: r, inside }; }
      };
      if (inside) {
        const [mx, my] = o.toScreen(m[0], m[1]);
        // as wide as the land allows, then smaller
        for (const size of [Math.min(30, big / 11), Math.min(20, big / 15), o.compact ? 11 : 12]) {
          const spacing = size * 0.22, w = o.nameWidth(name, size, spacing);
          for (const i of this.inner.get(code) || []) { const [cx, cy] = o.toScreen(d.x[i], d.y[i]); consider(cx, cy, size, spacing, w, Math.hypot(cx - mx, (cy - my) * 1.4) * 0.12); }
          if (best) break;
        }
        if (best) { nations.push(best); taken.push((best as Nation).rect); }
        return;
      }
      const size = o.compact ? 10.5 : 13, spacing = size * 0.16, w = o.nameWidth(name, size, spacing);
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, g = size * 0.62 + 3, hw = w / 2 + 6;
      const N = [cx, y0 - g], S = [cx, y1 + g], E = [x1 + hw, cy], W = [x0 - hw, cy];
      const pref: Record<string, number[][]> = { NPL: [N, [cx + 20, y0 - g + 8]], BTN: [N, E], BGD: [S, [cx + 14, y1 + g + 8], E], LKA: [E, S, W], MDV: [E, W, [x1 + hw, cy + 40], [x1 + hw, cy - 40]] };
      (pref[code] || [N, S, E, W]).forEach(([px, py], k) => {
        for (const [dx, dy] of [[0, 0], [0, -12], [0, 12], [-14, 0], [14, 0], [-28, -12], [28, -12], [-28, 12], [28, 12], [0, -26], [0, 26]]) consider(px + dx, py + dy, size, spacing, w, k * 6 + (Math.abs(dx) + Math.abs(dy)) * 0.25);
      });
      if (best) { nations.push(best); taken.push((best as Nation).rect); }
    };

    const plates: Placed[] = [];
    const plate = (t: Dot, must: boolean, big = false) => {
      const { c, sx, sy } = t;
      const { w, h } = o.plate(c);
      const up = sy - h - 6, dn = sy + 6, mid = sy - h / 2;
      const cands: [number, number, number][] = [
        [sx - w / 2, up, 0], [sx + 7, mid, 0.6], [sx - w - 7, mid, 0.7], [sx - w / 2, dn, 0.8],
        [sx - w * 0.18, up, 0.5], [sx - w * 0.82, up, 0.5], [sx - w * 0.18, dn, 1], [sx - w * 0.82, dn, 1],
        [sx - w / 2, up - 10, 1.6], [sx - w / 2, dn + 10, 1.8], [sx + 4, up - 6, 1.6], [sx - w - 4, up - 6, 1.6],
        [sx + 4, dn + 4, 1.8], [sx - w - 4, dn + 4, 1.8],
        ...(must ? [[sx - w / 2, up - 24, 3], [sx + 16, up - 14, 3], [sx - w - 16, up - 14, 3], [sx + 18, mid, 3], [sx - w - 18, mid, 3], [sx - w / 2, dn + 24, 3], [sx + 14, up - 30, 4], [sx - w - 14, up - 30, 4]] as [number, number, number][] : []),
      ];
      let best: Placed | null = null, bs = Infinity;
      for (const [x, y, p] of cands) {
        const bx = Math.max(F[0], Math.min(F[2] - w, x));
        if (Math.abs(bx - x) > w * 0.6) continue;
        const rect: Rect = [bx - 1, y - 1, bx + w + 1, y + h + 1];
        if (!inFree(rect) || taken.some((r) => hit(r, rect))) continue;
        if (sx > rect[0] && sx < rect[2] && sy > rect[1] && sy < rect[3]) continue;
        const s = p + covered(rect, c.id) * 6;
        if (s < bs) { bs = s; best = { c, sx, sy, bx, by: y, w, h, rect }; }
      }
      const sel = c.id === o.selected;
      if (!best && sel) best = { c, sx, sy, bx: sx - w / 2, by: up, w, h, rect: [sx - w / 2 - 1, up - 1, sx + w / 2 + 1, up + h + 1] };
      if (!best || (!must && !sel && bs >= (big && this.cities.indexOf(c) < 16 ? 16 : 5))) return;
      plates.push(best); taken.push(best.rect);
    };

    const scope = d.meta.scope;
    const big = (c: string) => c === 'IND' || c === 'PAK';
    // the small countries have the fewest places to go, so they choose first
    const small = () => { if (o.nations) for (const c of ['BTN', 'NPL', 'BGD', 'MDV', 'LKA'].filter((k) => scope.includes(k))) nation(c, false); };
    const free = (t: Dot) => t.sx >= F[0] && t.sx <= F[2] && t.sy >= F[1] && t.sy <= F[3];
    const lead = () => { for (const t of dots) if (t.c.id === o.selected || (this.first.has(t.c.id) && free(t))) plate(t, true); };
    if (capitalsFirst) { lead(); small(); } else { small(); lead(); }
    if (o.nations) for (const c of scope.filter(big)) nation(c, true);
    for (const t of dots) { if (plates.length >= o.maxPlates) break; if (!plates.some((p) => p.c === t.c) && free(t)) plate(t, false, true); }
    let cost = 0;
    for (const p of plates) for (const t of dots) if (t.c !== p.c && t.sx > p.rect[0] && t.sx < p.rect[2] && t.sy > p.rect[1] && t.sy < p.rect[3]) cost += 1;
    cost += (o.nations ? scope.length - nations.length : 0) * 40;
    for (const t of dots) if (this.first.has(t.c.id) && free(t) && !plates.some((p) => p.c === t.c)) cost += 4;
    return { dots, plates, nations, cost };
  }
}
