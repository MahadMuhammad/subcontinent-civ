// Back closes the top thing that is open (a page, a view such as History, a menu, a small card) and only leaves
// the site when nothing is. Every opening adds one entry to the browser's history; closing by any other means
// steps back over that entry again, so Back never re-opens what was just closed.
//
// What is open is a list of short parts ("city=3", "look=1", OVER for a menu or small card). Each entry carries
// the lists of the entries before it (`trail`), which survives a reload.

export type Open = string[];
/** part name for things the address cannot name: menus, popups, the share card, a view's answer */
export const OVER = 'over';

interface Entry { own: 1; view?: string; open: Open; trail: Open[] }

const same = (a: Open, b: Open) => a.length === b.length && a.every((x) => b.includes(x));
const within = (a: Open, b: Open) => a.length < b.length && a.every((x) => b.includes(x));
const plain = (a: Open) => a.filter((x) => x !== OVER);

export class Back {
  private open: Open | null = null;
  private trail: Open[] = [];
  private stepping = 0;

  /** `sync` writes the address again; `closeOver` closes menus and small cards; `apply` re-opens what an
   *  address names, with the camera it had */
  constructor(private o: { sync(): void; closeOver(): void; apply(p: URLSearchParams): void }) {
    back = this;
    const s = this.entry();
    if (s) this.trail = Array.isArray(s.trail) ? s.trail : [];
    window.addEventListener('popstate', () => this.popped());
  }

  private entry(): Entry | null {
    try { const s = history.state as Entry | null; return s && s.own === 1 ? s : null; } catch { return null; }
  }

  /** write the current entry. `mayPush` false (start-up, the tour, automation): nothing is added or stepped over. */
  record(url: string, view: string, open: Open, mayPush: boolean) {
    if (this.stepping || leaving) return; // written when the step has landed
    const was = this.open;
    let push = false;
    if (was && mayPush && !same(was, open)) {
      if (open.length < was.length) {
        // something closed: the entries that had it open are gone over
        const j = this.trail.findIndex((t) => !within(t, open));
        if (j >= 0) { this.step(j, open); return; }
      } else push = !was.includes(OVER); // what a menu or card opened takes the card's entry
    }
    this.open = open;
    if (push) this.trail = [...this.trail, was!];
    const state: Entry = { own: 1, view, open, trail: this.trail };
    const now = this.entry();
    if (!push && url === location.href && now && now.view === view && Array.isArray(now.open) && same(now.open, open)) return;
    try { if (push) history.pushState(state, '', url); else history.replaceState(state, '', url); } catch { /* sandboxed */ }
  }

  get busy() { return !!this.stepping; }
  sync() { this.o.sync(); }

  private step(to: number, open: Open) {
    const n = this.trail.length - to;
    this.trail = this.trail.slice(0, to);
    this.open = open;
    // a browser that does not answer must not stop the address for good
    this.stepping = window.setTimeout(() => this.landed(), 600);
    try { history.go(-n); } catch { this.landed(); }
  }

  private landed() {
    window.clearTimeout(this.stepping);
    this.stepping = 0;
    this.o.sync();
  }

  private popped() {
    if (this.stepping) { this.landed(); return; }
    const s = this.entry(), was = this.open || [];
    const target = plain(s && Array.isArray(s.open) ? s.open : []);
    this.trail = s && Array.isArray(s.trail) ? s.trail : [];
    this.open = target;
    // only a menu or a small card was open: close it, and leave the map where it is
    if (was.includes(OVER) && same(plain(was), target)) { this.o.closeOver(); this.o.sync(); return; }
    const p = new URLSearchParams(location.search);
    if (s?.view && !p.has('view')) p.set('view', s.view);
    this.o.apply(p);
  }
}

// ---- a film. Back ends it as Skip does, and stays here. It has an entry of its own from the tap that starts it (the map
// may not be there yet, so this part needs no App); an ending by any other way steps back over that entry.
let back: Back | null = null;
let film: (() => void) | null = null;
/** the film's entry is on top of the history */
let filed = false;
/** stepping back over a film's entry (a timer, for a browser that does not answer) */
let leaving = 0;

const isFilm = () => { try { return !!(history.state as { film?: 1 } | null)?.film; } catch { return false; } };

/** a film starts: `end` ends it. Only from the visitor's own tap or key: without one a browser jumps over the entry */
export function openFilm(end: () => void) {
  const ua = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  if (film || (ua && !ua.isActive)) return;
  film = end;
  const enter = () => {
    if (film !== end || filed) return;
    if (leaving || back?.busy) { window.setTimeout(enter, 60); return; } // (what was open is just being closed)
    try {
      if (!isFilm()) history.pushState({ ...(history.state || {}), film: 1 }, '', location.href);
      filed = true;
    } catch { /* sandboxed */ }
  };
  enter();
}

/** the film is over, by any way but Back */
export function closeFilm() {
  const step = filed;
  film = null;
  filed = false;
  if (!step) return;
  leaving = window.setTimeout(left, 600);
  try { history.back(); } catch { left(); }
}

function left() {
  window.clearTimeout(leaving);
  leaving = 0;
  back?.sync();
}

window.addEventListener('popstate', (e) => {
  if (leaving) { e.stopImmediatePropagation(); left(); return; }
  if (!film || !filed) return;
  e.stopImmediatePropagation();
  const end = film;
  film = null;
  filed = false;
  end();
  back?.sync();
});

/** the camera this entry had when it was last on screen (a reload, a restored tab): "x,y,zoom" */
export function entryView(): string | null {
  try { const s = history.state as Entry | null; return s && s.own === 1 && s.view ? s.view : null; } catch { return null; }
}
