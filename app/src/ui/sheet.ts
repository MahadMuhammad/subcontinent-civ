// Phones in portrait: the side panel is a bottom sheet (prod.css). This makes it draggable between three snap
// points (peek ≈ 34 % of the screen, half ≈ 64 %, the default, and full: up to the top bar), and lets a drag
// down past the peek height close it.
//
// Where a drag starts decides what moves, so the sheet never fights the scrolling inside it:
//   * the grip strip at the top (a button: a tap or Enter / Space toggles half ↔ full) always moves the sheet;
//   * inside the content, only a pull *down* that starts while the content is scrolled to the top moves the
//     sheet (as in maps apps); every other touch scrolls the content natively.
// A release snaps to the point nearest to where the sheet was heading (position + velocity). No transition
// under prefers-reduced-motion. Landscape phones and wider screens keep the side panel: nothing here runs.
import { reducedMotion } from './prefs';

/** a third of the screen, and on a small phone enough for a place's lines and what can be done there */
export const peekOf = (vh: number) => Math.max(274, Math.round(vh * 0.34));

type Snap = 'peek' | 'half' | 'full';
const SHEET_MQ = '(max-width: 820px) and (min-height: 501px)';
/** px of movement before a press on the grip counts as a drag (not a tap) */
const SLOP = 6;

export interface Sheet {
  /** phones in portrait: hold the open sheet at its lowest height, so the map stays in view */
  peek(): void;
  /** new content was put in the panel: a sheet that was being flicked away stays */
  opened(): void;
}

export function installSheet(panel: HTMLElement, body: HTMLElement, dismiss: () => void): Sheet {
  let mq: MediaQueryList | null = null;
  try { mq = window.matchMedia(SHEET_MQ); } catch { /* old browser */ }
  const isSheet = () => !!mq?.matches && !panel.hidden;

  const grip = document.createElement('button');
  grip.type = 'button';
  grip.className = 'sheet-grip';
  grip.setAttribute('aria-label', 'Expand the panel');
  panel.insertBefore(grip, body);

  let snap: Snap = 'half';
  let leaving = 0;
  let glide: Animation | null = null;
  const heights = () => {
    const vh = window.innerHeight;
    const tb = document.getElementById('topbar')?.getBoundingClientRect().bottom ?? 56;
    const full = Math.max(200, Math.round(vh - tb - 8));
    const half = Math.min(full, Math.round(vh * 0.64));
    const peek = Math.min(half - 40, peekOf(vh));
    return { peek, half, full };
  };
  const label = () => grip.setAttribute('aria-label', snap === 'full' ? 'Shrink the panel' : 'Expand the panel');

  const clear = () => {
    window.clearTimeout(leaving);
    leaving = 0;
    glide?.cancel();
    glide = null;
    panel.style.height = '';
    panel.style.transition = '';
    panel.classList.remove('sheet-dragging');
    delete panel.dataset.snap;
    snap = 'half';
    label();
  };

  /** the sheet is on its way out: something else opened in it before it left stays */
  let closing: (() => void) | null = null;
  const cancelClose = () => closing?.();

  /** px of the sheet on screen, wherever a movement has taken it */
  const showing = () => Math.max(0, window.innerHeight - panel.getBoundingClientRect().top);

  /** move to a snap point (or away: 'close'). The sheet takes its new height at once and slides to it, so only its
   *  position is animated; look.css draws ink under it while it comes down. */
  const settle = (to: Snap | 'close') => {
    const h = heights();
    const from = showing();
    const target = to === 'close' ? from : h[to];
    cancelClose();
    glide?.cancel();
    panel.classList.remove('sheet-dragging');
    panel.style.transition = 'none';
    panel.style.height = `${target}px`;
    const ms = reducedMotion() ? 0 : 220;
    const ends = to === 'close' ? ['0 0', `0 ${from}px`] : [`0 ${target - from}px`, '0 0'];
    if (ms && typeof panel.animate === 'function') glide = panel.animate({ translate: ends }, { duration: ms, easing: 'cubic-bezier(0.2, 0.75, 0.25, 1)', fill: to === 'close' ? 'forwards' : 'none' });
    if (to === 'close') {
      const end = () => { cancelClose(); if (!panel.hidden) dismiss(); void panel.offsetHeight; clear(); };
      const t = window.setTimeout(end, ms);
      closing = () => { window.clearTimeout(t); closing = null; };
      return;
    }
    snap = to;
    panel.dataset.snap = to;
    label();
  };

  // ---- a drag (from the grip, or a pull-down at the top of the content)
  let drag: { y0: number; h0: number; lastY: number; lastT: number; v: number } | null = null;
  const begin = (y: number) => {
    const h0 = showing();
    glide?.cancel();
    panel.style.height = `${h0}px`;
    drag = { y0: y, h0, lastY: y, lastT: performance.now(), v: 0 };
    panel.classList.add('sheet-dragging');
    panel.style.transition = 'none';
  };
  const move = (y: number) => {
    if (!drag) return;
    const now = performance.now();
    const dt = Math.max(1, now - drag.lastT);
    // velocity in px/ms, upwards (growing) positive, smoothed
    drag.v = 0.7 * ((drag.lastY - y) / dt) + 0.3 * drag.v;
    drag.lastY = y; drag.lastT = now;
    const h = Math.max(0, Math.min(heights().full, drag.h0 + (drag.y0 - y)));
    panel.style.height = `${h}px`;
  };
  const end = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    const h = heights();
    const cur = panel.getBoundingClientRect().height;
    // where the sheet is heading: a flick carries it to the next point
    const aim = cur + Math.max(-1.6, Math.min(1.6, d.v)) * 200;
    if (aim < h.peek * 0.7 || (d.v < -0.8 && cur < h.peek + 20)) { settle('close'); return; }
    const pts: Snap[] = ['peek', 'half', 'full'];
    let best: Snap = 'half', bd = Infinity;
    for (const p of pts) { const dd = Math.abs(h[p] - aim); if (dd < bd) { bd = dd; best = p; } }
    settle(best);
  };

  // the grip: pointer events (touch-action: none in CSS), a tap toggles
  let downY: number | null = null, dragged = false;
  grip.addEventListener('pointerdown', (e) => {
    if (!isSheet() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    downY = e.clientY; dragged = false;
    try { grip.setPointerCapture(e.pointerId); } catch { /* released */ }
  });
  grip.addEventListener('pointermove', (e) => {
    if (downY == null) return;
    if (!dragged && Math.abs(e.clientY - downY) > SLOP) { dragged = true; begin(downY); }
    if (dragged) move(e.clientY);
  });
  const up = () => { if (downY == null) return; downY = null; if (dragged) end(); };
  grip.addEventListener('pointerup', up);
  grip.addEventListener('pointercancel', up);
  grip.addEventListener('click', (e) => {
    if (dragged) { dragged = false; e.preventDefault(); return; }
    if (!isSheet()) return;
    settle(snap === 'full' ? 'half' : snap === 'half' ? 'full' : 'half');
  });

  // the content: only a pull-down that starts at the top moves the sheet; decided on the first move
  let t0: { x: number; y: number; top: boolean } | null = null;
  let claimed = false, decided = false;
  body.addEventListener('touchstart', (e) => {
    claimed = false; decided = false; t0 = null;
    if (!isSheet() || e.touches.length !== 1) return;
    t0 = { x: e.touches[0].clientX, y: e.touches[0].clientY, top: body.scrollTop <= 0 };
  }, { passive: true });
  body.addEventListener('touchmove', (e) => {
    if (!t0 || e.touches.length !== 1) { if (claimed) { claimed = false; end(); } return; }
    const x = e.touches[0].clientX, y = e.touches[0].clientY;
    if (!decided) {
      const dx = x - t0.x, dy = y - t0.y;
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
      decided = true;
      claimed = t0.top && dy > 0 && dy >= Math.abs(dx) && e.cancelable;
      if (claimed) begin(t0.y);
    }
    if (claimed) { if (e.cancelable) e.preventDefault(); move(y); }
  }, { passive: false });
  const touchEnd = () => { t0 = null; if (claimed) { claimed = false; end(); } };
  body.addEventListener('touchend', touchEnd, { passive: true });
  body.addEventListener('touchcancel', touchEnd, { passive: true });

  // a panel that opens starts at the default height; leaving the sheet layout drops the inline sizes
  new MutationObserver(() => {
    if (panel.hidden) { drag = null; if (!leaving) leaving = window.setTimeout(clear, reducedMotion() ? 0 : 200); } // it keeps its height on the way out
    else if (leaving) clear();
  }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  const relayout = () => {
    if (!mq?.matches) { if (panel.style.height) clear(); return; }
    if (panel.dataset.snap && !drag) { panel.style.transition = 'none'; panel.style.height = `${heights()[snap]}px`; }
  };
  try { mq?.addEventListener('change', relayout); } catch { /* Safari < 14: resize below covers it */ }
  window.addEventListener('resize', relayout);
  return {
    peek: () => { if (isSheet() && !drag) settle('peek'); },
    opened: () => { if (closing) { cancelClose(); settle('half'); } },
  };
}
