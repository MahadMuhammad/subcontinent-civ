import { reducedMotion } from './prefs';

export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
export const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll(sel)] as T[];

/** rAF-driven tween (works with Playwright's fake clock). Instant under prefers-reduced-motion. */
export function tween(ms: number, fn: (t: number) => void): Promise<void> {
  if (reducedMotion()) ms = 0;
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

/** take an element out of the page after it has moved away (look.css moves whatever gets `hidden`) */
export function leave(el: HTMLElement) {
  el.hidden = true;
  el.inert = true;
  window.setTimeout(() => el.remove(), reducedMotion() ? 0 : 180);
}

export function show(el: HTMLElement, on: boolean) { el.hidden = !on; }

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** visible, focusable descendants in DOM order */
export function focusables(root: HTMLElement): HTMLElement[] {
  return $$(FOCUSABLE, root).filter((el) => !el.closest('[hidden]') && el.getClientRects().length > 0);
}

/** modal focus handling: remembers the focused element, keeps Tab / Shift+Tab inside `root`, and returns
 *  a release() that removes the trap and gives focus back. `initial` is focused first (else the first
 *  focusable, else the root itself). */
export function trapFocus(root: HTMLElement, initial?: HTMLElement | null): () => void {
  const prev = document.activeElement as HTMLElement | null;
  if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const f = focusables(root);
    if (!f.length) { e.preventDefault(); root.focus(); return; }
    const first = f[0], last = f[f.length - 1];
    const a = document.activeElement as HTMLElement | null;
    if (e.shiftKey && (a === first || !root.contains(a))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (a === last || !root.contains(a))) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener('keydown', onKey, true);
  const target = initial || focusables(root)[0] || root;
  try { target.focus({ preventScroll: true }); } catch { /* detached */ }
  return () => {
    document.removeEventListener('keydown', onKey, true);
    if (prev && prev !== document.body && prev.isConnected) { try { prev.focus({ preventScroll: true }); } catch { /* gone */ } }
  };
}
