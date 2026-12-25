// Baked light for the ground: sun with cast shadows, open sky and light thrown between slopes for the day, the
// glow of the cities for the night, and lasting snow. The pictures are made once, offline, from real terrain
// (pipeline/85_light) in the map's own plane; here they are only fetched and drawn into tiles. Nothing depends
// on them: every paint function returns false until its picture is there, and the caller keeps its own shading.
import { LIGHT_FRAMES } from './light-frames';

export type LightName = keyof typeof LIGHT_FRAMES; // 'day' | 'night' | 'snow'
type Ctx = CanvasRenderingContext2D;
type Pic = HTMLImageElement | HTMLCanvasElement;
/** pictures of one layer, finest first; km = km per pixel */
interface Sheet { levels: { pic: Pic; km: number; w: number; h: number }[] }

const sheets = new Map<LightName, Sheet>();
const asked = new Map<LightName, Promise<boolean>>();

function shrunk(src: Pic, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w / 2); c.height = Math.ceil(h / 2);
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = true; // at exactly one half, plain smoothing is the average of four pixels
  g.drawImage(src, 0, 0, w / 2, h / 2);
  return c;
}

/** Fetch one layer (once). Call it after the map is usable, and repaint the tiles when it resolves to true.
 *  Resolves to false, never rejects, when the picture cannot be had. */
export function loadLight(name: LightName): Promise<boolean> {
  let p = asked.get(name);
  if (p) return p;
  p = (async () => {
    try {
      const f = LIGHT_FRAMES[name], img = new Image();
      img.decoding = 'async';
      img.src = `light/${name}.webp`;
      await img.decode();
      if (img.naturalWidth !== f.w || img.naturalHeight !== f.h) return false; // a picture from another release
      const half = shrunk(img, f.w, f.h), low = { pic: half, km: f.km * 2, w: f.w / 2, h: f.h / 2 };
      const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
      // little memory: keep the half-size picture only (a quarter of the pixels)
      sheets.set(name, { levels: mem && mem <= 4 ? [low] : [{ pic: img, km: f.km, w: f.w, h: f.h }, low] });
      return true;
    } catch { return false; }
  })();
  asked.set(name, p);
  return p;
}
export const hasLight = (name: LightName) => sheets.has(name);

/** draw the part of a layer that a tile shows. s = tile px per km; (ox, oy) = tile origin in px, y down */
function lay(ctx: Ctx, name: LightName, s: number, ox: number, oy: number, T: number): boolean {
  const sh = sheets.get(name);
  if (!sh) return false;
  const f = LIGHT_FRAMES[name];
  // a coarser picture where several pixels would fall on one (far out), or it would sparkle
  const L = sh.levels.length > 1 && s * sh.levels[0].km < 0.75 ? sh.levels[1] : sh.levels[0];
  const k = s * L.km, x = f.x0 * s - ox, y = -f.y1 * s - oy; // tile px per picture px, picture corner in the tile
  // whole picture pixels with two to spare, so neighbouring tiles blend the same pixels at their common edge
  const u0 = Math.max(0, Math.floor(-x / k) - 2), u1 = Math.min(Math.floor(L.w), Math.ceil((T - x) / k) + 2);
  const v0 = Math.max(0, Math.floor(-y / k) - 2), v1 = Math.min(Math.floor(L.h), Math.ceil((T - y) / k) + 2);
  if (u1 <= u0 || v1 <= v0) return true;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'low';
  ctx.drawImage(L.pic, u0, v0, u1 - u0, v1 - v0, x + u0 * k, y + v0 * k, (u1 - u0) * k, (v1 - v0) * k);
  return true;
}

/** Strength of the day light by tile scale: full from afar, easing off close in, where it is only the lie of
 *  the land under drawn mountains and towns. */
export const dayAmount = (s: number) => Math.min(1, Math.max(0.5, 1.12 - 0.1 * Math.log2(Math.max(1, s * 2))));

/** Day light on land that is already painted (opaque), before rivers, glyphs, borders and names.
 *  Keep the caller's clip to the coast: over nothing this would paint grey. Flat ground stays exactly as it is. */
export function paintDay(ctx: Ctx, s: number, ox: number, oy: number, T: number, amount = dayAmount(s)): boolean {
  if (!sheets.has('day')) return false;
  ctx.save();
  ctx.globalAlpha = amount;
  ctx.globalCompositeOperation = 'hard-light';
  lay(ctx, 'day', s, ox, oy, T);
  ctx.restore();
  return true;
}

/** Lasting snow on the high ranges, under the day light. */
export function paintSnow(ctx: Ctx, s: number, ox: number, oy: number, T: number, amount = 0.8): boolean {
  if (!sheets.has('snow')) return false;
  ctx.save();
  ctx.globalAlpha = amount;
  ctx.globalCompositeOperation = 'source-atop';
  lay(ctx, 'snow', s, ox, oy, T);
  ctx.restore();
  return true;
}

/** Night over whatever the tile holds: the ground sinks into dark blue and the cities light it. Works on land,
 *  sea and the thinning edge of the map alike (it never paints where the tile is empty).
 *  t = 0 day .. 1 full night: the dark comes first, the lamps in the second half. */
export function paintNight(ctx: Ctx, s: number, ox: number, oy: number, T: number, t = 1): boolean {
  if (!sheets.has('night') || t <= 0) return false;
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = `rgba(9,15,33,${0.8 * t})`;
  ctx.fillRect(0, 0, T, T);
  ctx.globalAlpha = Math.min(1, Math.max(0, t * 2 - 1));
  if (ctx.globalAlpha > 0) lay(ctx, 'night', s, ox, oy, T);
  ctx.restore();
  return true;
}
