// Small environment helpers shared by the UI: user preferences that must never throw (storage can be
// disabled, full or sandboxed), prefers-reduced-motion (live), and automation detection.

const mq = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

/** the user asked the OS for reduced motion (checked live, so a change applies without a reload) */
export const reducedMotion = (): boolean => !!mq?.matches;

/** browser driven by automation (Playwright / WebDriver): no sound, no first-run cards by default */
export const automatedBrowser = (): boolean => { try { return navigator.webdriver === true; } catch { return false; } };

export function storeGet(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

/** false when storage is unavailable (private mode, blocked cookies, quota) */
export function storeSet(key: string, value: string | null): boolean {
  try {
    if (value == null) window.localStorage.removeItem(key); else window.localStorage.setItem(key, value);
    return true;
  } catch { return false; }
}

export function storeJSON<T extends object>(key: string, fallback: T): T {
  const s = storeGet(key);
  if (!s) return { ...fallback };
  try { const v = JSON.parse(s); return v && typeof v === 'object' ? { ...fallback, ...v } : { ...fallback }; } catch { return { ...fallback }; }
}

/** touch-first device (coarse pointer, no hover) */
export const coarsePointer = (): boolean => { try { return window.matchMedia('(pointer: coarse)').matches; } catch { return false; } };
/** what this visitor does to the map: "Tap" with a finger, "Click" with a mouse */
export const touchWord = (): string => (coarsePointer() ? 'Tap' : 'Click');
