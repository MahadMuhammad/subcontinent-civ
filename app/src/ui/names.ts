// Plain words for the ways of colouring the land. lenses.json is published data and keeps its own names; what
// people read comes from here. The keys (?lens=…) never change.
import type { Lens } from '../types';

const NAMES: Record<string, string> = {
  political: 'Nations', terrain: 'Kinds of land', y_food: 'Food', y_prod: 'Making things', y_gold: 'Wealth of the land', y_sci: 'Learning',
  y_cul: 'Culture', y_faith: 'Sacred places', appeal: 'Beauty', elevation: 'Height of the land', rainfall: 'Rain in a year', monsoon: 'How much rain is monsoon',
  forest: 'Trees', language: 'Languages', density: 'Where people live', religion: 'Faiths', literacy: 'Who can read', women_lit_gap: 'Reading: men and women',
  sex_ratio: 'Women and men', urban: 'Town and country', hdi: 'Quality of life', lifeexp: 'Length of life', gdp: 'Economy', gdp_pc: 'Income per person',
  lights: 'Lights at night', crops: 'Main crops', power: 'Power stations', electricity: 'Homes with electricity', research: 'Research', great_people: 'Great people',
  hazard: 'Natural dangers', lang_family: 'Language families', script: 'Alphabets', wildlife: 'Great animals', wild_flagship: 'Which great animal', city_age: 'Age of the cities',
};

/** rename in place, once, when the data arrives */
export function plainNames(lenses: Lens[]) { for (const l of lenses) if (NAMES[l.key]) l.name = NAMES[l.key]; }

/** the few words under the buttons at the bottom of the map */
export const DOCK_NAMES: Record<string, string> = { '': 'Land', history: 'History', monsoon_months: 'Rain', political: 'Nations', density: 'People', religion: 'Faiths', literacy: 'Reading', gdp_pc: 'Income' };

/** how a touch is answered, where the name of the view is not a sentence's worth ("Most spoken: Marathi") */
export const ANSWERS: Record<string, string> = {
  religion: 'Most common faith', language: 'Most spoken language', lang_family: 'Language family', script: 'Written in', crops: 'Main crop', density: 'People living here',
  literacy: 'People who can read', urban: 'Living in towns', gdp_pc: 'Income per person', forest: 'Covered by trees', elevation: 'Height above the sea', rainfall: 'Rain in a year',
  electricity: 'Homes with electricity', wild_flagship: 'Great animal here', terrain: 'Kind of land', city_age: 'City founded', monsoon: 'Rain that falls in the monsoon',
};
