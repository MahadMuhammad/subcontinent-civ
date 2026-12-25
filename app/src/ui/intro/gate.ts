// The first shot: one picture from the first paint to the tap (index.html #loading, styled in gate.css). The land just
// before sunrise, in the map's own opening framing, one line over it, and the ways in. The picture is part of the page,
// so it is there before any script; on a first visit the IntroDirector puts the buttons on it (openGate) and, when the
// prologue's first frame is ready, sends the land back to where it lay beside Africa (flight). On a return visit, or
// for a shared link, the same picture simply gives way to the map under it.
import './gate.css';
import { trapFocus } from '../dom';
import { ICON_MUTE, ICON_SOUND } from './icons';
import type { Drift } from './drift';

/** the page's own opening screen, kept for a replay (the original leaves when the map takes over) */
const pristine = document.getElementById('loading')?.cloneNode(true) as HTMLElement | undefined;

export interface Gate { el: HTMLElement; release: () => void; }
export interface GateActions { go: (muted: boolean) => void; skip: () => void; }

/** the opening screen becomes the gate. `wait`: only a cover while the prologue loads (a replay): no buttons but the
 *  way out */
export function openGate(act: GateActions, wait: boolean, skipLabel: string): Gate {
  let el = document.getElementById('loading');
  if (!el) {
    el = pristine ? (pristine.cloneNode(true) as HTMLElement) : document.createElement('div');
    el.id = 'loading';
    document.body.appendChild(el);
  }
  el.classList.remove('done');
  el.classList.add('ix-gate', 'has-doors');
  el.classList.toggle('ix-wait', wait);
  const doors = document.createElement('div');
  doors.className = 'gate-doors';
  doors.innerHTML = `<p class="gate-promise">Under a minute. Then find your city.</p>
    <div class="gate-watch"><button type="button" class="ix-gate-go">${ICON_SOUND}<span>Watch with sound</span></button>
      <button type="button" class="ix-gate-quiet">${ICON_MUTE}<span>Watch silently</span></button></div>
    <button type="button" class="ix-gate-skip" aria-label="${skipLabel}">Skip, find my city</button>`;
  (el.querySelector('.gate-foot') ?? el).appendChild(doors);
  const q = (s: string) => doors.querySelector(s) as HTMLElement;
  q('.ix-gate-go').addEventListener('click', (e) => { e.stopPropagation(); act.go(false); });
  q('.ix-gate-quiet').addEventListener('click', (e) => { e.stopPropagation(); act.go(true); });
  q('.ix-gate-skip').addEventListener('click', (e) => { e.stopPropagation(); act.skip(); });
  el.addEventListener('keydown', () => el!.classList.add('keys'), { once: true, capture: true });
  if (wait) return { el, release: () => { /* nothing to release */ } };
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'This land was not always here. A film of under a minute, then the map');
  return { el, release: trapFocus(el, q('.ix-gate-go')) };
}

/** tapped: the buttons go at once; the land brightens a little, and stays, with its line, until the film is here */
export function gateTapped(g: Gate) {
  g.el.classList.add('ix-wait');
  for (const a of ['role', 'aria-modal', 'aria-label']) g.el.removeAttribute(a); // nothing to choose here any more
  g.release();
  g.release = () => { /* released */ };
}

/** the film is here: the line goes too */
export function gateLeaves(g: Gate) { g.el.classList.add('tapped'); }

/** how long the land takes to go back (film seconds) */
export const FLIGHT = 1.15;

/** The match cut: over the prologue's first second the picture's land travels to where the live land lies in the frame
 *  under it (same place, same turn, same size) while the night around it opens, and becomes it. Called every frame
 *  with the film's time; false when it is done. */
export function flight(g: Gate, film: Drift): (t: number, W: number, H: number) => boolean {
  const img = g.el.querySelector('.gate-land') as HTMLElement | null;
  const bg = g.el.querySelector('.loading-bg') as HTMLElement | null;
  g.el.classList.add('flying');
  const ss = (a: number, b: number, x: number) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  return (t, W, H) => {
    const u = t / FLIGHT;
    if (u >= 1 || !img || !bg) return false;
    const from = film.landIn(null, W, H), to = film.landIn(t, W, H);
    const e = ss(0, 0.92, u), k = Math.exp(Math.log(to.s / from.s) * e);
    img.style.transformOrigin = `${(from.x - img.offsetLeft).toFixed(1)}px ${(from.y - img.offsetTop).toFixed(1)}px`;
    img.style.transform = `translate(${((to.x - from.x) * e).toFixed(2)}px, ${((to.y - from.y) * e).toFixed(2)}px) rotate(${(to.a * e).toFixed(5)}rad) scale(${k.toFixed(5)})`;
    img.style.opacity = String(1 - ss(0.5, 1, u));
    bg.style.opacity = String(1 - ss(0.1, 0.72, u));
    return true;
  };
}

/** back from the gate or the prologue to the bare opening picture (the map was asked for before it was there) */
export function closeDoors(): Gate | null {
  const el = document.getElementById('loading');
  if (!el) return null;
  el.querySelector('.gate-doors')?.remove();
  el.classList.remove('gone', 'out', 'tapped', 'ix-wait', 'flying', 'has-doors');
  el.classList.add('ix-gate');
  for (const a of ['role', 'aria-modal', 'aria-label']) el.removeAttribute(a);
  for (const s of ['.gate-land', '.loading-bg']) { const e = el.querySelector(s) as HTMLElement | null; if (e) e.style.transform = e.style.opacity = ''; }
  return { el, release: () => { /* nothing to release */ } };
}
