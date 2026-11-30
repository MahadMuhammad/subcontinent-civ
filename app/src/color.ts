export type RGB = [number, number, number];

const cache = new Map<string, RGB>();

export function parseColor(c: string): RGB {
  const hit = cache.get(c);
  if (hit) return hit;
  let out: RGB = [128, 128, 128];
  const s = c.trim();
  if (s[0] === '#') {
    let h = s.slice(1);
    if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    const v = parseInt(h.slice(0, 6), 16);
    out = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  } else {
    const m = /rgba?\(([^)]+)\)/.exec(s);
    if (m) {
      const p = m[1].split(',').map((x) => parseFloat(x));
      out = [p[0], p[1], p[2]];
    }
  }
  cache.set(c, out);
  return out;
}

export const rgb = (c: RGB, a = 1) =>
  a >= 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

export function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function scale(a: RGB, f: number): RGB {
  return [Math.min(255, a[0] * f), Math.min(255, a[1] * f), Math.min(255, a[2] * f)];
}

export function desaturate(a: RGB, t: number): RGB {
  const g = 0.3 * a[0] + 0.59 * a[1] + 0.11 * a[2];
  return mix(a, [g, g, g], t);
}

export function lighten(a: RGB, t: number): RGB {
  return mix(a, [255, 255, 255], t);
}

export function luminance(a: RGB) {
  return (0.299 * a[0] + 0.587 * a[1] + 0.114 * a[2]) / 255;
}
