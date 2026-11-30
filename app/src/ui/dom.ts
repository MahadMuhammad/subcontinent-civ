export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
export const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll(sel)] as T[];

/** rAF-driven tween (works with Playwright's fake clock). */
export function tween(ms: number, fn: (t: number) => void): Promise<void> {
  return new Promise((resolve) => {
    let start: number | null = null;
    const step = (ts: number) => {
      if (start === null) start = ts;
      const t = ms <= 0 ? 1 : Math.min(1, (ts - start) / ms);
      fn(1 - Math.pow(1 - t, 3));
      if (t < 1) requestAnimationFrame(step); else resolve();
    };
    requestAnimationFrame(step);
  });
}

export function show(el: HTMLElement, on: boolean) { el.hidden = !on; }
