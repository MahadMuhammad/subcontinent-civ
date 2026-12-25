// Glyph pictures kept per tile level. Tiles are painted at a fixed set of scales, so a tree clump or a
// mountain can be drawn once per scale and stamped after that: richer art for less work per tile.

export interface Sprite { c: HTMLCanvasElement; ax: number; ay: number }

export class Sprites {
  private m = new Map<string, Sprite>();
  private old = new Map<string, Sprite>();
  private px = 0;
  /** @param cap pixels (4 bytes each) after which the pictures not used since the last time are let go */
  constructor(private cap = 1.5e6) {}

  /** picture `key` at radius R, drawn on first use. The box reaches l / t / r / b hex radii from the centre. */
  get(key: string, R: number, l: number, t: number, r: number, b: number, draw: (g: CanvasRenderingContext2D) => void): Sprite {
    const k = `${key}@${R | 0}`;
    let s = this.m.get(k);
    if (s) return s;
    s = this.old.get(k);
    if (!s) {
      const ax = Math.ceil(l * R) + 1, ay = Math.ceil(t * R) + 1;
      const c = document.createElement('canvas');
      c.width = ax + Math.ceil(r * R) + 1; c.height = ay + Math.ceil(b * R) + 1;
      const g = c.getContext('2d', { willReadFrequently: true })!; // small and read often: keep it off the GPU
      g.translate(ax, ay);
      draw(g);
      s = { c, ax, ay };
    }
    const area = s.c.width * s.c.height;
    if (this.px + area > this.cap) { this.old = this.m; this.m = new Map(); this.px = 0; }
    this.px += area;
    this.m.set(k, s);
    return s;
  }
}

/** stamp on whole pixels: neighbouring tiles round the same way, so a glyph that spans two tiles lines up */
export function stamp(ctx: CanvasRenderingContext2D, s: Sprite, x: number, y: number) {
  ctx.drawImage(s.c, Math.round(x) - s.ax, Math.round(y) - s.ay);
}
