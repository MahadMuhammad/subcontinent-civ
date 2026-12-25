// What a place's page says first: where it is, its name, and two or three lines that are true and warm. The
// same lines go into the picture that is sent to a friend.
import type { App } from './app';
import { esc } from '../format';
import { cityGroundNow, ownLine, pastLine, realmName, theRealm, yearsShown, type Ground } from './ground';
import { filmAnswer, proudLine, warmLine } from './lines';
import { placeColor, whereOf, type Spot } from './spot';
import { cityInfoFor, fmtYear } from './v2data';

export interface Opening { view: string | null; proud: string | null; past: string; warm: string | null }

// a film ends on a question; the first place opened after it answers, on the way there and on its page
let film: string | null = null, asked: string | null = null;
window.addEventListener('film:ended', (e) => { film = String((e as CustomEvent<{ id?: string }>).detail?.id ?? '') || null; asked = null; });
export function filmFor(s: Spot): string | null {
  if (!film || !s.city) return null;
  asked ??= String(s.city.id);
  return asked === String(s.city.id) ? film : null;
}

/** `ground`: for a town, read beforehand (a city's is looked up here once the history is loaded) */
export function openingOf(app: App, s: Spot, ground?: Ground | null): Opening {
  const g = ground ?? (s.city ? cityGroundNow(app.d, s.city) : null);
  const info = s.city ? cityInfoFor(s.city) : null;
  const proud = s.city ? proudLine(s.city as never, info, app.d.cities as never) : null, past = pastLine(g) || (s.city ? ownLine(s.city) : ''), warm = warmLine(info);
  const f = filmFor(s), rain = s.hex >= 0 ? app.d.cols.monsoon_onset?.[s.hex] : null;
  const said = f ? filmAnswer(f, s.city as never, info, typeof rain === 'string' && rain !== 'none' ? rain : null, past) : null;
  return { view: viewLine(app, s, g) ?? (said && ![proud, past, warm].includes(said) ? said : null), proud, past, warm };
}

/** a view is on: the page answers in it first */
function viewLine(app: App, s: Spot, g: Ground | null): string | null {
  if (s.hex < 0) return null;
  if (app.eras.active && app.eras.year != null) {
    const p = app.eras.polityAt(s.hex);
    const y = app.eras.year;
    if (!p || y >= 1947 || (g?.own && !g.reigns.some((r) => r.polity === p))) return null;
    const n = theRealm(realmName(p));
    return `${s.name} in ${fmtYear(y)}: ${n.startsWith('the ') && p.type !== 'culture' ? 'ruled by' : 'part of'} ${n}.`;
  }
  if (app.monsoon.active) {
    const m = app.d.cols.monsoon_onset?.[s.hex];
    return typeof m === 'string' && m !== 'none' ? `The rain reaches ${s.name} in ${m}.` : null;
  }
  return null;
}

export function linesHTML(o: Opening): string {
  const p = (cls: string, t: string | null) => (t ? `<p class="${cls}">${esc(t)}</p>` : '');
  return `${p('ol-view', o.view)}${p('ol-proud', o.proud)}${p('ol-past', o.past)}${p('ol-warm', o.warm)}`;
}

/** the top of a place's page. `ready` false: the lines are on their way, their room is kept */
export function openingHTML(app: App, s: Spot, o: Opening, ready: boolean, extra = ''): string {
  const col = placeColor(app.d, s.country, s.hex);
  return `<div class="ph place-ph"><div class="stripe" style="background:${esc(col)}"></div>
    <div class="ph-main"><div class="kicker">${esc(whereOf(app.d, s))}</div>
    <h2>${esc(s.name)}</h2>${s.native ? `<div class="ol-native">${esc(s.native)}</div>` : ''}
    <div class="ol-lines${ready ? '' : ' waiting'}" id="opening-lines">${linesHTML(o)}</div>
    <div class="ol-do"><button type="button" class="send-btn" data-send>${sendIcon}<span>Send ${esc(s.name)}</span></button>${app.been.button(s)}${s.hexes.length ? `<button type="button" class="roll-btn" data-roll>${yearsShown(s.city ?? s) ? 'Roll back time here' : 'Watch it light up'}</button>` : ''}${app.been.row(s)}</div>${extra}
    </div></div>`;
}

export const sendIcon = '<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M17.5 2.5 9 11m8.5-8.5L12 17.5 9 11 2.5 8z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg>';
