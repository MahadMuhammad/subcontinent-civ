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
      img.fetchPriority = 'low'; // never ahead of anything the page needs
      img.src = `light/${name}.webp`;
      await img.decode();
      if (img.naturalWidth !== f.w || img.naturalHeight !== f.h) return false; // a picture from another release
      const half = shrunk(img, f.w, f.h), low = { pic: half, km: f.km * 2, w: f.w / 2, h: f.h / 2 };
      const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
      // little memory: keep the half-size picture only (a quarter of the pixels). iPhones and iPads do not tell, so they
      // count as little; so does any other touch device that keeps quiet
      const small = mem ? mem <= 4 : navigator.maxTouchPoints > 0;
      sheets.set(name, { levels: small ? [low] : [{ pic: img, km: f.km, w: f.w, h: f.h }, low] });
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

/** Strength of the day light by tile scale: full until a picture pixel covers four of the tile's, then easing to
 *  0.3, where it is only a soft unevenness under drawn mountains and towns (the picture holds no finer detail). */
export const dayAmount = (s: number) => Math.min(1, Math.max(0.3, 1 - 0.27 * Math.log2(Math.max(2, s) / 2)));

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

/** Share of the baked glow by tile scale: all of it from afar, none close in, where it would be a haze over the
 *  streets and drawn pools of light do better. */
export const glowAmount = (s: number) => Math.min(1, Math.max(0, 1.25 - 0.42 * Math.log2(Math.max(1, s))));

/** The glow of the cities alone, for a tile that is already dark: measured light, spilled over the land and water
 *  around it. Never paints where the tile is empty. Lay it under any drawn lamps. t = 0 .. 1 how lit the lamps are.
 *  `mask` is needed only while dusk crosses the tile: it fills the canvas with the opacity wanted at each point. */
export function paintGlow(ctx: Ctx, s: number, ox: number, oy: number, T: number, t = 1, mask?: (g: Ctx) => void): boolean {
  if (!sheets.has('night')) return false;
  const a = t * glowAmount(s);
  if (a <= 0) return true;
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = a;
  if (!mask) lay(ctx, 'night', s, ox, oy, T);
  else {
    scratch ||= document.createElement('canvas');
    if (scratch.width !== T) scratch.width = scratch.height = T;
    const g = scratch.getContext('2d')!;
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, T, T);
    lay(g, 'night', s, ox, oy, T);
    g.globalCompositeOperation = 'destination-in';
    mask(g);
    ctx.drawImage(scratch, 0, 0);
  }
  ctx.restore();
  return true;
}
let scratch: HTMLCanvasElement | null = null;

/** Night over whatever the tile holds: the ground sinks into dark blue and the cities light it. For maps without a
 *  night of their own. t = 0 day .. 1 full night: the dark comes first, the lamps in the second half. */
export function paintNight(ctx: Ctx, s: number, ox: number, oy: number, T: number, t = 1): boolean {
  if (!sheets.has('night') || t <= 0) return false;
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = `rgba(9,15,33,${0.8 * t})`;
  ctx.fillRect(0, 0, T, T);
  ctx.restore();
  if (t > 0.5) paintGlow(ctx, s, ox, oy, T, t * 2 - 1);
  return true;
}
