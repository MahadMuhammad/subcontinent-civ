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

/** what each view shows, in a sentence. The published descriptions, with the names of their sources, are in lenses.json;
 *  the sources stand in the key on the map and the exact rules in the Civilopedia. */
const SAYS: Record<string, string> = {
  political: 'Each place in the colour of the country that runs it today. Striped land is disputed: Show → Whose borders draws it as each government does.',
  terrain: 'Plains, desert, forest, hills and mountains, from satellite pictures.', resources: 'What each piece of land is richest in: a mine, a crop or a herd.',
  y_food: 'How much food grows on each piece of land.', y_prod: 'Where things are made: power, mines and industry.', y_gold: 'How much is earned on each piece of land. One step more means twice as much.',
  y_sci: 'How much research is written at each place.', y_cul: 'World Heritage Sites, museums, and the artists and writers born at each place.', y_faith: 'How many places of worship there are, and how widely the best known is written about.',
  appeal: 'How lovely the land itself is: forest, coast and mountains.', elevation: 'How high the land stands above the sea.', rainfall: 'How much rain falls in an ordinary year.',
  monsoon: 'How much of the year’s rain falls from June to September.', heat: 'How hot an ordinary day gets in the hottest month.', forest: 'How much of the land is under trees.', protected: 'How much of the land is protected for nature.',
  language: 'The language most people in each district grew up with, where people were asked.', density: 'How many people live on each square kilometre, in 2025.',
  religion: 'The faith most people in each district follow; the stronger the colour, the larger the share. Counted in India in 2011, Pakistan 2023, Bangladesh 2022, Nepal 2021 and Sri Lanka 2012; for the Maldives, as its constitution says.',
  literacy: 'How many people can read and write, in each district. Each country counts it in its own way, mostly from the age of 7 or 10.', women_lit_gap: 'How far women are behind men in reading, in points out of 100.',
  sex_ratio: 'How many women and girls there are for every 1,000 men and boys.', urban: 'How many of the people live in towns.', hdi: 'Health, schooling and income together, by region, in 2022.', lifeexp: 'How long a child born in 2022 can expect to live, by region.',
  gdp: 'Everything made and earned on each piece of land in 2025, in dollars that buy the same everywhere.', gdp_pc: 'What is made and earned in 2025, shared out per person, in dollars that buy the same everywhere.',
  lights: 'The light that satellites see at night, in 2024.', crops: 'The crop that is worth the most on each piece of land.', power: 'How much electricity the power stations on each piece of land can make.',
  electricity: 'How many homes had electricity when people were last counted. India was counted in 2011, and has far more today.', rail: 'How many kilometres of railway cross each piece of land.',
  research: 'How many research papers and books come from the universities and institutes here.', great_people: 'How many well-known people were born here.', hazard: 'Earthquakes, cyclones, floods and tsunamis, taken together.',
  quakes: 'Earthquakes of magnitude 5 or more within 50 km since 1900.', cyclones: 'Cyclones that passed within 100 km since 1970.', lang_family: 'The family that each district’s main language belongs to.', script: 'The alphabet that each district’s main language is written in.',
  wildlife: 'How many of the great animals (tiger, elephant, rhino, snow leopard…) have been seen here since 1990. Where more people look, more are seen.', wild_flagship: 'The great animal seen most often here since 1990.',
  city_age: 'When the city nearby was founded, or first written about. A minus sign means BCE.',
};

/** rename in place, once, when the data arrives */
export function plainNames(lenses: Lens[]) {
  for (const l of lenses) {
    if (NAMES[l.key]) l.name = NAMES[l.key];
    if (SAYS[l.key]) { l.desc = SAYS[l.key]; l.said = true; }
    if (l.group) l.group = plainLabel(l.group);
    if (l.unit) l.unit = plainLabel(l.unit);
  }
}

/** The same for the short names of rows, groups and units in the published files. Sentences are not touched. */
const LABELS: [RegExp, string][] = [
  [/^GDP \(PPP\) of territory$/, 'Economy, the city and around it'], [/^GDP \(PPP\)/, 'Economy,'], [/\(GDP-PPP, \$ B\)/, '($ billion)'],
  [/GDP per person, PPP \$/, 'income per person'], [/^GDP per person( \(PPP\))?$/, 'Income per person'], [/^GDP$/, 'Economy'],
  [/^(Civ )?yields?$/i, 'What the land gives'], [/^Production yield/, 'Work'], [/ yield by city$/, ', city by city'], [/^int\$( PPP)?$/, '$'],
  [/ \((census districts|census)\)$/, ''], [/^Census year$/, 'Year people were counted'], [/^Census 2011 (district|state) code$/, 'Official $1 number, 2011'],
  [/^Religion data year$/, 'Year faiths were counted'], [/^Household data scope$/, 'Which homes were counted'], [/ at the census$/, ' when people were counted'],
  [/^Hexes$/, 'Tiles on the map'], [/^De facto \(lines of control\)$/, 'As they stand today'], [/^pp$/, 'points'], [/^F per 1000 M$/, 'women for every 1,000 men'], [/ \((WorldPop|GHSL|Wikidata|see Disasters lens)\)/, ''], [/farm hexes/, 'farmland'], [/ or census city/, ''],
];
/** when and how a city's people were counted: "counted in 2011, carried forward to 2025" */
export function countedSaid(s: string): string {
  const y = /^Census (\d{4}).*projected to (\d{4})/.exec(s), incl = /\(incl\. (.+)\)/.exec(s);
  if (y) return `counted in ${y[1]}, carried forward to ${y[2]}${incl ? `, with ${incl[1]}` : ''}`;
  return /^GHSL/.test(s) ? 'the whole built-up city' : /hex/.test(s) ? 'the town and the land around it' : s;
}
export function plainLabel(s: string): string { for (const [from, to] of LABELS) s = s.replace(from, to); return s; }

/** the few words under the buttons at the bottom of the map */
export const DOCK_NAMES: Record<string, string> = { '': 'Land', history: 'History', monsoon_months: 'Rain', political: 'Nations', density: 'People', religion: 'Faiths', literacy: 'Reading', gdp_pc: 'Income' };

/** how a touch is answered, where the name of the view is not a sentence's worth ("Most spoken: Marathi") */
export const ANSWERS: Record<string, string> = {
  religion: 'Most common faith', language: 'Most spoken language', lang_family: 'Language family', script: 'Written in', crops: 'Main crop', density: 'People living here',
  literacy: 'People who can read', urban: 'Living in towns', gdp_pc: 'Income per person', forest: 'Covered by trees', elevation: 'Height above the sea', rainfall: 'Rain in a year',
  electricity: 'Homes with electricity', wild_flagship: 'Great animal here', terrain: 'Kind of land', city_age: 'City founded', monsoon: 'Rain that falls in the monsoon',
};
