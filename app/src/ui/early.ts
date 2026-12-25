// The opening before the map. On a first visit the picture, its buttons and the drift prologue need only this small part
// of the site, so they answer while the map's own files (about 1.3 MB) are still on their way: main.ts puts the gate up
// first and builds the App behind it. The App then takes over the sound and the film already running (App: `opening`).
import type { App } from './app';
import { cinematic } from './intro/director';
import { Onboarding } from './onboarding';
import { Sound } from './sound';

export interface Opening { sound: Sound; onboarding: Onboarding; }

/** the opening running before the App exists; null on a return visit, a shared link, reduced motion or automation */
export let opening: Opening | null = null;

/** what the gate and the prologue ask of the App, while there is none: nothing happens, nothing is on */
function standIn(sound: Sound): App {
  const none = () => { /* no map yet */ }, done = () => Promise.resolve();
  return {
    sound, panel: null, d: { lenses: [], cities: [] },
    map: { film: null, ancientFocus: null, frameGap: 16, holdUntil: 0, invalidate: none, suppressTaps: none, cancelAnim: none, painted: done },
    eras: { active: false, stop: none }, monsoon: { active: false, stop: none }, tour: { active: false },
    closePanels: none, setLens: done, home: done, atHome: () => true, syncURL: none,
  } as unknown as App;
}

/** put the gate up now. False when this visit has none (the caller then opens the ordinary way) */
export function openEarly(film: string | null): boolean {
  if (!cinematic()) return false;
  const sound = new Sound();
  const onboarding = new Onboarding(standIn(sound), true);
  opening = { sound, onboarding };
  // the captions' two faces, right behind the prologue's pictures (the rest of the letters come with the map)
  const letters = () => { for (const f of ["700 20px 'Cinzel'", "600 20px 'Cormorant Garamond'"]) document.fonts?.load(f).catch(() => { /* the fallback face */ }); };
  void onboarding.loaded.then(letters, letters);
  return onboarding.prelude(film);
}
