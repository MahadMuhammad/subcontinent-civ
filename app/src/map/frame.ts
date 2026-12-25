// Framing: where the camera has to stand so that a place sits in the part of the map the top bar, the bottom
// bar, the side panel (a bottom sheet on phones) and the map key leave free. MapView.frame() is the one way to
// bring a place into view; nothing else should work out offsets for panels.
import type { Data } from '../data';

/** CSS px of the map covered from each side */
export interface Insets { top: number; right: number; bottom: number; left: number }

/** What to bring into view. `box` is [minx, miny, maxx, maxy] in map km (y points north). */
export type FrameTarget =
  | { city: number }
  | { district: number }
  | { hexes: ArrayLike<number> }
  | { box: [number, number, number, number] }
  | { point: [number, number] };

export interface FrameOptions {
  /** px covered from each side; a side left out is measured from what is on screen */
  insets?: Partial<Insets>;
  /** true: a side panel (phones: the sheet at its default height) is about to open, false: it is about to
   *  close. Left out: as it is now. */
  panel?: boolean;
  /** flight time in ms; left out it follows the distance, 0 cuts. Reduced motion always cuts. */
  ms?: number;
  /** closest zoom allowed (px per km), 5 by default. A point is shown at exactly this zoom. */
  maxZoom?: number;
}

const NARROW = 820;
/** height of a phone's sheet when it opens (ui/sheet.ts, prod.css) */
const SHEET = 0.64;

const shown = (el: Element | null): DOMRect | null => {
  if (!el || !el.getClientRects().length) return null;
  const r = el.getBoundingClientRect();
  return r.width && r.height && getComputedStyle(el).visibility !== 'hidden' ? r : null;
};

/** px of the map covered from each side by the interface */
export function measureInsets(canvas: HTMLElement, panel?: boolean): Insets {
  const m = canvas.getBoundingClientRect();
  const q = (s: string) => shown(document.querySelector(s));
  const narrow = m.width <= NARROW;
  // landscape phones keep a side panel (prod.css), portrait ones have the sheet
  const sheet = narrow && m.height > 500;
  const out: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  const bar = q('#topbar'), search = narrow ? q('#search') : null;
  if (bar) out.top = bar.bottom - m.top;
  if (search && sheet) out.top = search.bottom - m.top;
  const el = document.getElementById('panel');
  const open = panel ?? !!shown(el);
  if (open && sheet) {
    // the height the sheet is heading for (it may be on its way there)
    const styled = panel === true && el?.hidden ? NaN : parseFloat(el?.style.height || '');
    out.bottom = Number.isFinite(styled) ? styled : m.height * SHEET;
  } else {
    const dock = q('#era-bar') || q('#monsoon-bar') || q('#lens-dock');
    if (dock) out.bottom = m.bottom - dock.top;
    if (open) { const r = shown(el); out.right = r ? m.right - r.left : Math.min(440, m.width * 0.5); }
    // a full map key on the left (desktop); on phones the key is a strip above the dock
    const key = narrow ? null : q('#bottom-left > .legend:not(.compact)');
    if (key) out.left = Math.min(key.right - m.left, m.width * 0.3);
  }
  for (const k of ['top', 'right', 'bottom', 'left'] as const) out[k] = Math.max(0, Math.round(out[k]));
  return out;
}

/** [minx, miny, maxx, maxy] of a set of hexes, or null when it is empty */
export function boxOf(d: Data, hexes: ArrayLike<number>): [number, number, number, number] | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let k = 0; k < hexes.length; k++) {
    const i = hexes[k];
    x0 = Math.min(x0, d.x[i]); x1 = Math.max(x1, d.x[i]); y0 = Math.min(y0, d.y[i]); y1 = Math.max(y1, d.y[i]);
  }
  return Number.isFinite(x0) ? [x0, y0, x1, y1] : null;
}

function targetBox(d: Data, t: FrameTarget): [number, number, number, number] | null {
  if ('box' in t) return t.box;
  if ('point' in t) return [t.point[0], t.point[1], t.point[0], t.point[1]];
  if ('hexes' in t) return boxOf(d, t.hexes);
  if ('district' in t) return boxOf(d, d.districtHexes.get(t.district) || []);
  const c = d.cityById.get(t.city);
  if (!c) return null;
  // a city's territory, not only its centre
  const own: number[] = [];
  for (let i = 0; i < d.n; i++) if (d.owner[i] === c.id) own.push(i);
  const b = boxOf(d, own);
  return b ? [Math.min(b[0], c.x), Math.min(b[1], c.y), Math.max(b[2], c.x), Math.max(b[3], c.y)] : [c.x, c.y, c.x, c.y];
}

/** the camera (map centre and zoom) that shows `t` in the free part of a W × H map */
export function cameraFor(d: Data, t: FrameTarget, W: number, H: number, ins: Insets, maxZoom = 5, minZoom = 0): { x: number; y: number; s: number } | null {
  const b = targetBox(d, t);
  if (!b) return null;
  // two bars that together cover nearly everything (a tiny window): give up on them rather than on the place
  const w = W - ins.left - ins.right, h = H - ins.top - ins.bottom;
  const okW = w >= 80, okH = h >= 80;
  const fw = okW ? w : W, fh = okH ? h : H;
  // 60 km is about three hexes: room for the outline and a little land around it
  // not further out than the map goes: the offsets below only hold for the zoom that is really used
  const s = Math.max(minZoom, 'point' in t ? maxZoom : Math.min(maxZoom, (fw * 0.84) / (b[2] - b[0] + 60), (fh * 0.84) / (b[3] - b[1] + 60)));
  return {
    x: (b[0] + b[2]) / 2 + (okW ? (ins.right - ins.left) / 2 / s : 0),
    y: (b[1] + b[3]) / 2 + (okH ? (ins.top - ins.bottom) / 2 / s : 0),
    s,
  };
}
