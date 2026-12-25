// How the years roll in the homecoming (homecoming.ts): which realms are named, how long each stays, and how one
// colour gives way to the next. No imports: tests/flash.mjs runs this very code for every city.
//
// Flashing light: a large area may not flash more than 3 times in any second (WCAG 2.3.1), red least of all. A flash
// is two opposite changes, so no second may hold more than 6 changes. Never more than PASSING colours pass between
// named realms, none faster than STEP: the most a second can hold is those and the one after them.
export const NAMED = 1000, TODAY = 950, PASSING = 4, STEP = 220;
/** the longest a colour takes to come in, and its strength over the land: named realms, and those that pass */
const DISSOLVE = 180;
const FULL = 0.26, SOFT = 0.12;

/** a realm on screen from `from` to `to` (ms); `r` null: today */
export interface Beat<R> { from: number; to: number; r: R | null; named: boolean }

/** first, longest and today by name for about a second each; of the rest, those on the most maps pass as colour */
export function beats<R extends { drawn: number }>(reigns: R[], longest: R | null): Beat<R>[] {
  if (!reigns.length) return [];
  const named = new Set<R>([reigns[0]]);
  if (reigns.length <= 3) reigns.forEach((r) => named.add(r));
  else if (longest) named.add(longest);
  const pass = new Set(reigns.filter((r) => !named.has(r)).sort((a, b) => b.drawn - a.drawn).slice(0, PASSING));
  const out: Beat<R>[] = [];
  let t = 0;
  for (const r of reigns) {
    if (!named.has(r) && !pass.has(r)) continue;
    const ms = named.has(r) ? NAMED : STEP;
    out.push({ from: t, to: t + ms, r, named: named.has(r) });
    t += ms;
  }
  out.push({ from: t, to: t + TODAY, r: null, named: true });
  return out;
}

export type RGB = [number, number, number];
/** a colour over the land: how much of it, and how strongly it covers as well as tints */
export interface Tint { rgb: RGB; a: number; soft: number }
export const tintOf = (rgb: RGB, named: boolean): Tint => ({ rgb, a: 1, soft: named ? FULL : SOFT });
/** `u` of the way from one tint to the next, straight across: the bare ground never flickers up between two of them */
export function between(was: Tint | null, now: Tint | null, u: number): Tint | null {
  if (!was || !now) { const c = was ?? now; return c && { ...c, a: was ? 1 - u : u }; }
  const mix = (p: number, q: number) => p + (q - p) * u;
  return { rgb: [mix(was.rgb[0], now.rgb[0]), mix(was.rgb[1], now.rgb[1]), mix(was.rgb[2], now.rgb[2])], a: 1, soft: mix(was.soft, now.soft) };
}

/** how far beat `b` has come in at `now`: a named realm quickly, a passing one over its whole time */
export const comeIn = <R>(b: Beat<R>, now: number): number => Math.max(0, Math.min(1, (now - b.from) / (b.named ? DISSOLVE : b.to - b.from)));
