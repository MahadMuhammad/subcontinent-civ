// All first-screen intros. The director (ui/intro/director.ts) picks a first visit's film by weight from four of them
// (FIRST_VISIT: rewind, wild, gifts-to-the-world, megacities); later,
// "Watch a film you haven't seen" on the Today card picks one not seen yet (the list resets once all have been
// seen). `?intro=<id>` forces one.
import type { IntroVariant } from './types';
import { VARIANTS_A } from './variants-a';
import { VARIANTS_B } from './variants-b';

export const INTROS: IntroVariant[] = [...VARIANTS_A, ...VARIANTS_B];

/** used only when no variant is registered (keeps the first screen alive if the variant files are empty):
 *  the original self-running demo — a city in the spotlight, the land repainted, the monsoon, history. */
export const DEFAULT_INTRO: IntroVariant = {
  id: 'classic',
  name: 'Classic demo',
  music: 'intro-discovery',
  scenes: [
    { kind: 'city', city: 'Lahore', kicker: 'Every city has a story', hit: 'whoosh' },
    { kind: 'lens', lens: 'religion', kicker: 'Repaint the whole land', text: 'Who prays where', at: { home: true }, hit: 'boom' },
    { kind: 'monsoon', kicker: 'Watch a year of rain', text: 'The monsoon sweeps in', from: 4, to: 12, hit: 'riser' },
    { kind: 'history', from: 1500, kicker: 'Five centuries of empires', text: 'Watch them rise and fall', hit: 'braam' },
    { kind: 'cta', kicker: 'Your turn', text: 'Click anything. Explore.' },
  ],
};

/** every playable intro (the registered ones, else the default) */
export const allIntros = (): IntroVariant[] => (INTROS.length ? INTROS : [DEFAULT_INTRO]);
