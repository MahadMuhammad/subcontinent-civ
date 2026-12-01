import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';

if (process.argv.length !== 3) throw new Error('Usage: node prepare-features.mjs <staged data directory>');
const dataDirectory = resolve(process.argv[2]);

const load = (file) => JSON.parse(readFileSync(join(dataDirectory, `${file}.json`), 'utf8'));
const changes = new Map();
const save = (file, value) => changes.set(file, value);
const tally = {};
const bump = (key, n = 1) => { tally[key] = (tally[key] || 0) + n; };
const removeRows = (rows, predicate, count) => rows.filter((row) => {
  if (!predicate(row)) return true;
  bump(count);
  return false;
});

const siteTerm = /\b(?:military (?:areas?|airfields?|installations?|bases?|stations?|camps?|land|sites?|hospitals?|schools?|training grounds?)|army (?:bases?|camps?|headquarters|training grounds?)|naval (?:air|bases?|stations?|dockyards?)|air[- ]?bases?|air force stations?|(?:air|naval) stations?|firing ranges?|cantonments?|cantt|barracks|garrisons?)\b/i;
const siteLink = /\b(?:air[ _%-]+base|airbase|air[ _%-]+force|naval[ _%-]+base|army[ _%-]+base|military[ _%-]+base|firing[ _%-]+range|cantonment|barracks)(?:s|\b)/i;
const normalize = (value = '') => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const explicitlyHistoric = /\b(?:museum|archaeological site|former|ruins?|historic fort)\b/i;

const features = load('features');
const military = features.layers.military?.items;
if (!Array.isArray(military) || !military.length) throw new Error('Expected the unfiltered military feature layer');

// The public JSON omits the aviation classification. This allowlist was joined
// against the exact classification in the committed source parquet.
const manifest = JSON.parse(readFileSync(new URL('./civil-airports.json', import.meta.url), 'utf8'));
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const airportID = ({ name, hex, props }) => hash([name, hex, props.kind, props.iata ?? null]);
const airportIDs = features.layers.airports.items.map(airportID);
if (hash(airportIDs) !== manifest.inputSha256) {
  throw new Error('Aviation data changed. Regenerate the civilian allowlist from the matching source.');
}
const civilAirports = new Set(manifest.civilAirports);
const excludedTransportNames = new Set();
const explicitSiteNames = new Set(military
  .filter((row) => siteTerm.test(row.name) && !explicitlyHistoric.test(row.name))
  .map((row) => normalize(row.name))
  .filter((name) => name.length >= 12 && !/^(?:military area|military airfield|military base|military school|naval base|firing range|training area|military hospital)$/.test(name)));

bump('dedicated military features', military.length);
delete features.layers.military;
for (const [layer, { items }] of Object.entries(features.layers)) {
  features.layers[layer].items = removeRows(items, (item) => {
    const restricted = layer === 'airports'
      ? !civilAirports.has(airportID(item))
      : !explicitlyHistoric.test(item.name) &&
        (siteTerm.test(item.name) || explicitSiteNames.has(normalize(item.name)));
    if (!restricted) return false;
    if (layer === 'airports' || layer === 'ports') excludedTransportNames.add(normalize(item.name));
    return true;
  }, `removed ${layer} features`);
}
save('features', features);

const namedSites = [...new Set([...explicitSiteNames, ...excludedTransportNames])].filter((name) => name.length >= 12);
const namesMentioned = (text) => {
  const normalized = ` ${normalize(text)} `;
  return namedSites.some((name) => normalized.includes(` ${name} `));
};
const siteInText = (text) => siteTerm.test(text) || namesMentioned(text) || siteLink.test(text);
const cleanText = (value) => value
  .split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}“"'(])|\n+/u)
  .filter((sentence) => !siteInText(sentence))
  .join(' ').trim();
function scrubTextFields(row, fields, count) {
  for (const key of fields) {
    if (typeof row[key] !== 'string' || !siteInText(row[key])) continue;
    row[key] = cleanText(row[key]);
    bump(count);
  }
}

const advisors = load('advisors');
const bordersAdvisor = advisors.advisors.find(({ key }) => key === 'military');
if (!bordersAdvisor) throw new Error('Expected the border and military advisor');
bordersAdvisor.name = 'Borders Advisor';
bordersAdvisor.intro = 'The map shows de facto administration, marks disputed areas, and offers alternative worldviews.';
bordersAdvisor.rankings = removeRows(bordersAdvisor.rankings, (ranking) => {
  if (!siteTerm.test(ranking.title)) return false;
  bump('military ranking rows', ranking.rows.length);
  return true;
}, 'military rankings');
for (const advisor of advisors.advisors) {
  advisor.insights = removeRows(advisor.insights, (item) => siteInText(item.text), 'other advisor insights');
  for (const ranking of advisor.rankings) {
    ranking.rows = removeRows(ranking.rows, (row) => siteInText(row.name), 'other advisor ranking rows');
  }
}
save('advisors', advisors);

const cities = load('cities');
for (const city of cities) {
  if (Array.isArray(city.districts)) {
    city.districts = removeRows(city.districts, (district) =>
      district.type === 'Encampment' || siteInText(district.reason), 'installation-based city district badges');
  }
  if (siteInText(city.epithet) || siteInText(city.epithet_why)) {
    delete city.epithet;
    delete city.epithet_why;
    bump('installation-based city epithets');
  }
}
save('cities', cities);

const cityinfo = load('cityinfo');
for (const city of Object.values(cityinfo)) {
  if (Array.isArray(city.known_for)) {
    city.known_for = removeRows(city.known_for, siteInText, 'city highlight rows');
  }
  for (const key of ['landmarks', 'institutions']) {
    if (!Array.isArray(city[key])) continue;
    city[key] = removeRows(city[key], (row) => !explicitlyHistoric.test(row.name) &&
      [row.name, row.type, row.url].some(siteInText), `city ${key}`);
  }
  scrubTextFields(city, ['summary', 'history', 'founded_text', 'founded_source', 'founded_evidence'], 'city article fields');
  for (const history of [...city.history_long ?? [], ...city.founding_candidates ?? []]) {
    scrubTextFields(history, ['text'], 'city history entries');
  }
}
save('cityinfo', cityinfo);

const wonders = load('wonders');
const retainedWonders = removeRows(wonders, (item) => !explicitlyHistoric.test(item.name) && siteInText(item.name), 'wonder rows');
for (const wonder of retainedWonders) scrubTextFields(wonder, ['desc', 'rule'], 'wonder prose');
save('wonders', retainedWonders);

const encyclopedia = load('encyclopedia');
for (const topic of encyclopedia.topics) {
  // Historical polities, rulers and boundaries have their own source files and are retained.
  if (topic.group === 'History') continue;
  for (const section of topic.sections ?? []) {
    if (typeof section.body === 'string' && siteInText(section.body)) {
      section.body = section.body.split('\n').filter((line) => !siteInText(line)).join('\n');
      bump('encyclopedia section bodies');
    }
    for (const item of section.items ?? []) {
      scrubTextFields(item, ['sub', 'text'], 'encyclopedia article fields');
      if (typeof item.url === 'string' && siteLink.test(item.url)) {
        delete item.url;
        bump('encyclopedia site links');
      }
    }
  }
}
save('encyclopedia', encyclopedia);

const lines = load('lines');
for (const line of lines.rail) {
  if (!siteInText(line.name)) continue;
  line.name = 'Railway';
  bump('military-associated railway labels');
}
save('lines', lines);

for (const [file, value] of changes) {
  writeFileSync(join(dataDirectory, `${file}.json`), JSON.stringify(value) + '\n');
}
console.log(JSON.stringify(tally, null, 2));
