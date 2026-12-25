// How this visit began. The app keeps the address bar in step with the map (App.syncURL), so an address with
// ?view=… is not always a link somebody sent: after a reload, or when the phone restores yesterday's tab, it is
// the app's own. Entries the app writes carry a mark in history.state, which survives both; a link that is
// opened, pasted or typed has none.

/** the state object of every history entry the app writes */
export const OWN_ENTRY = { own: 1 } as const; // ui/back.ts adds the camera and what is open

/** this address was written by the app itself (a reload, a restored tab) */
export const own = ((): boolean => {
  try { return !!(history.state && (history.state as { own?: number }).own === 1); } catch { return false; }
})();

/** what an address can name besides the camera and the look of the map */
const OPENS = ['city', 'place', 'advisor', 'explorer', 'panel', 'district', 'hex', 'polity', 'pedia', 'era', 'compare', 'tour', 'been', 'clue'];
const LOOKS = ['view', 'lens'];

/** The visitor came for something in particular (a shared link, or a reload with something open), so nothing
 *  may greet them over it. False for a bare address and for the app's own address with only a camera or a view
 *  in it: those keep their camera and still count as an ordinary visit (Today shows). */
export function cameForSomething(p: URLSearchParams): boolean {
  return OPENS.some((k) => p.has(k)) || (!own && LOOKS.some((k) => p.has(k)) && !wholeLand(p));
}

/** older addresses always carried a camera. One that shows the whole land and nothing else is a plain visit. */
export function wholeLand(p: URLSearchParams): boolean {
  if (LOOKS.concat(OPENS).some((k) => k !== 'view' && p.has(k))) return false;
  const v = (p.get('view') || '').split(',').map(Number);
  return v.length === 3 && v.every(Number.isFinite) && v[2] < 0.26;
}
