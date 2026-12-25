// Compare the committed data on a reference git revision (default: prod) with app/public/data and prove that the
// invariants scripts/pages/prepare-coverage.mjs and prepare-features.mjs depend on still hold. Prints the SHA-256 of
// every changed file (the approvedBlobs entries to update after a reviewed data change). It also proves that the faults
// listed in pipeline/corrections/*.json, and others of the same kinds, are not in the published files.
//
// Usage: node scripts/pages/check-data-invariants.mjs [reference revision] [data directory]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [, , ref = 'prod', dir = 'app/public/data'] = process.argv;
const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const dataDir = resolve(root, dir);
const gitDir = 'app/public/data';

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const old = (name) => execFileSync('git', ['-C', root, 'show', `${ref}:${gitDir}/${name}`], { maxBuffer: 1 << 30 });
const cur = (name) => readFileSync(join(dataDir, name));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let failed = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failed += 1;
};

const oldFiles = execFileSync('git', ['-C', root, 'ls-tree', '--name-only', `${ref}:${gitDir}`], { encoding: 'utf8' })
  .split('\n').filter(Boolean).sort();
const newFiles = readdirSync(dataDir).sort();
check(same(oldFiles, newFiles), `data file list unchanged (${newFiles.length} files)`);

const J = (buf) => JSON.parse(buf);
const fo = J(old('features.json'));
const fn = J(cur('features.json'));
for (const layer of ['protected', 'wildlife']) {
  check(same(fo.layers[layer], fn.layers[layer]),
    `features.layers.${layer} identical (${fn.layers[layer]?.items?.length} items, order and content)`);
}
check(same(fo.layers.airports, fn.layers.airports), 'features.layers.airports identical (civil-airports.json manifest)');
check(same(fo.layers.military, fn.layers.military), 'features.layers.military identical');

const ho = J(old('hexes.json'));
const hn = J(cur('hexes.json'));
check(ho.n === hn.n, `hexes.n unchanged (${hn.n})`);
for (const col of ['appeal', 'protected', 'id', 'q', 'r', 'admin', 'scope', 'water', 'terrain', 'feature', 'forest', 'relief', 'elev']) {
  check(same(ho.cols[col], hn.cols[col]), `hexes.cols.${col} identical`);
}
const changedCols = Object.keys(hn.cols).filter((c) => !same(ho.cols[c], hn.cols[c]));
console.log(`      hex columns that differ from ${ref}: ${changedCols.length ? changedCols.join(', ') : 'none'}`);

const dn = J(cur('districts.json'));
check(dn.cols && 'protected' in dn.cols, 'districts.cols.protected present');
const facts = J(cur('facts.json'));
check(facts.some((f) => f.text.startsWith('The Wildlife layer marks ')), "facts.json keeps 'The Wildlife layer marks …'");
console.log(`      'The largest named protected area on the map is …' present: ${facts.some((f) => f.text.startsWith('The largest named protected area on the map is '))}`);
const adv = J(cur('advisors.json'));
const env = adv.advisors.find((a) => a.key === 'environment');
check(Boolean(env?.insights.find((i) => i.text.startsWith('Protected areas cover '))), "advisors.json environment keeps 'Protected areas cover …'");
check(Boolean(adv.advisors.find((a) => a.key === 'military')), 'advisors.json keeps the military advisor (prepare-features.mjs)');
const cols = J(cur('columns.json'));
check(Boolean(cols.appeal) && Boolean(cols.protected), 'columns.json keeps appeal and protected');
const lenses = J(cur('lenses.json'));
check(Boolean(lenses.find((l) => l.key === 'appeal')), 'lenses.json keeps the appeal lens');
const meta = J(cur('meta.json'));
check(Boolean(meta.rules?.appeal), 'meta.json keeps rules.appeal');
const srcs = J(cur('sources.json'));
check(['wdpa_2026_11', 'infra_protected_areas'].every((id) => srcs.some((s) => s.id === id)), 'sources.json keeps the WDPA source ids the gate removes');
const legend = readFileSync(join(root, 'app/src/map/legend.ts'), 'utf8');
check(legend.split('Woods with ≥ 50% tree cover, worked by a city and < 30% protected').length === 2, 'app/src/map/legend.ts wording unchanged');

// ---- the approved index lists of prepare-coverage.mjs still select the same records
const coverage = readFileSync(join(root, 'scripts/pages/prepare-coverage.mjs'), 'utf8');
for (const layer of ['protected', 'wildlife']) {
  const list = JSON.parse(`[${coverage.match(new RegExp(`\\n    ${layer}: \\[([\\d,\\s]+?),?\\s*\\]`))[1]}]`);
  check(list.length > 0 && same(list.map((i) => fo.layers[layer].items[i]), list.map((i) => fn.layers[layer].items[i])),
    `keep.${layer} selects the same ${list.length} records as in ${ref}`);
}

// ---- corrected faults stay corrected (pipeline/corrections/*.json is the list of what was fixed)
const none = (bad, label) => {
  check(bad.length === 0, label);
  for (const b of bad.slice(0, 10)) console.log(`        ${typeof b === 'string' ? b : JSON.stringify(b)}`);
};
const corrections = (name) => J(readFileSync(join(root, 'pipeline/corrections', name)));
const cg = corrections('great_people.json');
const cc = corrections('cities.json');
const cities = J(cur('cities.json'));
const info = J(cur('cityinfo.json'));
const people = fn.layers.great_people.items;
const encyclopedia = J(cur('encyclopedia.json'));
const encPeople = encyclopedia.topics.find((t) => t.key === 'great_people').sections.flatMap((x) => x.items);
const cityPeople = cities.flatMap((c) => c.great_people ?? []);
const extraPeople = Object.values(info).flatMap((c) => c.notable_people_extra ?? []);

// removed people: by name in the lists without ids (a namesake who is still listed has to be told apart by description), by id elsewhere
const gone = new Set(cg.drop.filter((d) => !d.namesake).map((d) => d.name));
const goneIds = new Set(cg.drop.map((d) => d.wikidata));
none([...people, ...encPeople, ...cityPeople].filter((p) => gone.has(p.name)).map((p) => p.name), `none of the ${gone.size} removed people is listed`);
none(encPeople.filter((p) => goneIds.has(p.url?.split('/').pop())).map((p) => p.name), 'no removed person in the encyclopedia, by item id');
none(extraPeople.filter((p) => goneIds.has(p.qid)).map((p) => p.name), 'no removed person in the city chronicles');

// corrected names and descriptions
none(extraPeople.filter((p) => cg.name.some((f) => f.wikidata === p.qid && f.name !== p.name)).map((p) => p.name), 'corrected names are used in the city chronicles');
const nameOf = new Map(cg.name.map((f) => [f.wikidata, f.name]));
const shown = new Map();
for (const p of people) shown.set(p.name, [...(shown.get(p.name) ?? []), p.props.description]);
none(cg.description.filter((f) => shown.has(nameOf.get(f.wikidata) ?? f.name) && !shown.get(nameOf.get(f.wikidata) ?? f.name).includes(f.description))
  .map((f) => `${f.name}: ${shown.get(nameOf.get(f.wikidata) ?? f.name)}`), 'corrected descriptions are the ones shown');

// kinds of fault that must not come back in any list of people
const text = (p) => p.props?.description ?? p.desc ?? p.text ?? '';
const everyone = [...people, ...encPeople, ...cityPeople, ...extraPeople];
const nonLatin = /[\u0600-\u06FF\u0900-\u0DFF\u0F00-\u0FFF]/;
const contact = /(?<!\d)\+?\d(?:[ -]?\d){8,}(?!\d)|\S+@\S+\.\w+|https?:|www\./;
none(everyone.filter((p) => /^Q\d+$/.test(p.name) || nonLatin.test(p.name) || p.name.length > 60).map((p) => p.name), 'names of people are readable (no ids, other scripts or paragraphs)');
none(everyone.filter((p) => contact.test(text(p)) || nonLatin.test(text(p))).map((p) => `${p.name}: ${text(p)}`), 'no contact details or other scripts in descriptions of people');
// who is left out is decided by name only: everyone reviewed and kept is on the map, and nobody else is missing against the reference
const shownAs = (f) => nameOf.get(f.wikidata) ?? f.name;
none(cg.reviewed_keep.filter((f) => !f.unplaced && !everyone.some((p) => p.name === shownAs(f))).map((f) => f.name), `the ${cg.reviewed_keep.filter((f) => !f.unplaced).length} people reviewed and kept are listed`);
none(cg.drop.filter((d) => !d.kind || !d.why).map((d) => d.name), 'every removal names its rule and its reason');
none(cg.drop.filter((d) => cg.reviewed_keep.some((k) => k.wikidata === d.wikidata)).map((d) => d.name), 'nobody is both removed and kept');
const yearOf = (p) => p.props?.birth_year ?? p.born ?? null;
const years = cg.birth_year.flatMap((f) => everyone
  .filter((p) => (p.qid ? p.qid === f.wikidata : p.name === shownAs(f)) && yearOf(p) !== null && yearOf(p) !== f.birth_year && yearOf(p) === f.was)
  .map((p) => `${p.name}: ${yearOf(p)}`));
none(years, `${cg.birth_year.length} corrected birth years are used, and none is shown where the source has only a decade or a century`);
none(everyone.filter((p) => /\b(Sir Lankan|criketer|insian|pakastani|bangledeshi|playwrite)\b/i.test(text(p))).map((p) => `${p.name}: ${text(p)}`), 'known misspellings are corrected');
none(everyone.filter((p) => /\b(current|currently|incumbent)\b.*\b(minister|president|governor|justice|judge|mayor|speaker|chief|MP|MLA|member|leader|chair\w*|CEO|secretary|ambassador)\b/i.test(text(p))).map((p) => `${p.name}: ${text(p)}`), 'no description claims a "current" or "incumbent" office');

// cities
const at = (f) => cities.find((c) => c.name === f.name && c.country === f.country);
const chronicle = (f) => info[String(at(f)?.id)];
none(cc.renames.filter((f) => cities.some((c) => c.name === f.name && c.country === f.country) || !at({ ...f, name: f.to })).map((f) => f.name), 'renamed cities carry their current name');
none(cc.alt_names.filter((f) => !same(at(f)?.alt_names, f.alt_names)).map((f) => f.name), 'alternative city names are searchable (alt_names)');
const nameById = new Map(cities.map((c) => [String(c.id), c.name]));
none(Object.entries(info).filter(([id, c]) => c.name !== nameById.get(id)).map(([id, c]) => `${c.name} / ${nameById.get(id)}`), 'every city chronicle carries the name of its city (the app hides it otherwise)');
const oldNames = new Set(cc.renames.map((f) => `${f.name}|${f.country}`));
none([...facts, ...J(cur('tour.json')).stops].filter((x) => cc.renames.some((f) => new RegExp(`\\b${f.name}\\b`).test(x.text ?? ''))).map((x) => x.text), 'facts and tour use the current city names');
none(Object.values(info).filter((c) => oldNames.has(`${c.name}|${c.country}`)).map((c) => c.name), 'no chronicle under a former city name');
none([...cities.filter((c) => c.admin1 === 'Kerala').map((c) => c.name), ...dn.cols.admin1.filter((x) => x === 'Kerala')], 'the state is named Keralam for cities and districts');
none(cc.epithets.filter((f) => (at(f)?.epithet ?? null) !== f.epithet).map((f) => f.name), 'hand-set epithets are the ones shown');
none(cc.nicknames.filter((f) => !same(chronicle(f)?.nicknames ?? [], f.nicknames)).map((f) => `${f.name}: ${chronicle(f)?.nicknames}`), 'hand-set nicknames are the ones shown');
const flat = (v) => (Array.isArray(v) ? v.join('\n') : v ?? '');
none(cc.text_edits.filter((f) => flat(chronicle(f)?.[f.field]).includes(f.find) && !f.replace.includes(f.find)).map((f) => `${f.name}: ${f.find.slice(0, 60)}`), `${cc.text_edits.length} repaired passages stay repaired`);
none(cc.known_for_drop.flatMap((f) => f.lines.filter((l) => (chronicle(f)?.known_for ?? []).some((k) => k.startsWith(l))).map((l) => `${f.name}: ${l}`)), "removed 'known for' lines stay out");
none(cc.landmarks_drop.flatMap((f) => f.items.filter((i) => (chronicle(f)?.landmarks ?? []).some((l) => l.qid === i.qid)).map((i) => `${f.name}: ${i.name}`)), 'removed landmarks stay out');
const lists = Object.values(info).flatMap((c) => [...(c.known_for ?? []), ...(c.nicknames ?? [])].map((t) => `${c.name}: ${t}`));
none(lists.filter((t) => /\[\[|\]\]|\{\{|\}\}|\b(are|is|the|of|and|by|from|with|including|includes?)\s*\.?$/i.test(t)), "no wiki markup or cut-off sentence in nicknames and 'known for'");
none(Object.values(info).flatMap((c) => ['summary', 'history'].filter((k) => /\[\[|\]\]|\{\{|(^|\s)@\w+|\bon Twitter\b|https?:/.test(c[k] ?? '')).map((k) => `${c.name} ${k}`)), 'no wiki markup, links or social-media text in city summaries and histories');
none(Object.values(info).flatMap((c) => (c.landmarks ?? []).filter((l) => /^Category:|^Q\d+$|\b(earthquake|massacre|bombing|collapse|riots?|Lashkar|Jamaat-ud-Dawa|Markaz)\b/i.test(l.name) || nonLatin.test(l.name)).filter((l) => !/\b(memorial|museum)\b/i.test(l.name)).map((l) => `${c.name}: ${l.name}`)), 'landmarks are places, not events, categories or organisations');
none(cities.filter((c) => /^(University|Factory|Kiln|Engineering) (Town|City)$/.test(c.epithet ?? '') && ['Tirupati', 'Nashik', 'Srinagar', 'Sialkot', 'Faisalabad', 'Agartala', 'Morbi'].includes(c.name)).map((c) => c.name), 'reviewed epithets do not fall back to the rule');

// about.md credits sources and artists; it does not describe tools used to make the site
const about = cur('about.md').toString('utf8');
check(/Kevin MacLeod/.test(about) && !/\b(Claude|Anthropic|AI|agents?)\b/.test(about), 'about.md keeps the music credit and does not describe how the site was built');

// facts, tour and advisors tell one story
const khorana = facts.find((f) => f.text.includes('Khorana') && f.text.includes('born in'));
check(!khorana || (/now in Pakistan/.test(khorana.text) && cities.find((c) => c.id === khorana.ref?.id)?.name === 'Khanewal'), 'Har Gobind Khorana is born in Raipur, Punjab, and the fact opens Khanewal');
check(cities.find((c) => c.name === 'Raipur' && c.country === 'IND').great_people.some((p) => p.name === 'Ramesh Bais') && !everyone.some((p) => p.name === 'Jishnu Dev Varma'), 'the Raipur politician is Ramesh Bais');
const advText = adv.advisors.flatMap((a) => [a.intro, ...a.insights.map((i) => i.text), ...a.rankings.map((r) => r.title)]);
const richest = [facts.map((f) => f.text).join('\n').match(/single richest hex[^$]*\$([\d,]+)/)?.[1],
  advText.join('\n').match(/richest patch of land[^$]*\$([\d,]+)/)?.[1]];
check(Boolean(richest[1]) && new Set(richest.filter(Boolean)).size === 1, `the richest patch of land has one figure in facts and advisors ($${richest.filter(Boolean).join(' B, $')} B)`);
check(facts.some((f) => f.text === 'District main languages here are written in 19 different scripts.'), 'scripts are counted once each (19), not once per style of the same script');
none(facts.filter((f) => /^Delhi is nicknamed/.test(f.text)).map((f) => f.text), "no 'nickname' that is only the name of the city in another language");

// the tour is a story: plain words, at most two short sentences a stop, all seven countries, one neutral stop on borders
const tour = J(cur('tour.json'));
const technical = /\b(hex(es)?|tiles?|GBIF|OpenAlex|Wikidata|Wikipedia editions?|MapSPAM|WorldPop|WorldClim|GHSL|PPP|GDP|real data|lens(es)?|worldview|slider|menu|button|click|civilopedia|yields?|census|adherents|de facto|Admin\. by)\b|int\$/i;
none(tour.stops.filter((s) => technical.test(`${s.title} ${s.text}`)).map((s) => `${s.id}: ${s.text}`), 'tour: no technical word and no name of a control');
const sentences = (t) => t.split(/(?<=[.!?])\s+/).filter(Boolean);
none(tour.stops.filter((s) => sentences(s.text).length > 2 || sentences(s.text).some((x) => x.split(/\s+/).length > 26)).map((s) => `${s.id}: ${s.text}`), 'tour: at most two short sentences a stop');
const keys = ['id', 'title', 'text', 'x', 'y', 'zoom', 'lens', 'era', 'city', 'pedia', 'layers', 'worldview', 'dwell'];
check(typeof tour.title === 'string' && tour.stops.every((s) => same(Object.keys(s), keys)), `tour: the shape the app reads (${tour.stops.length} stops)`);
const land = hn.cols.x.map((x, i) => i).filter((i) => hn.cols.scope[i] && !hn.cols.water[i]);
const nearest = (s) => land.reduce((a, i) => {
  const d = Math.hypot(hn.cols.x[i] - s.x, hn.cols.y[i] - s.y);
  return d < a[0] ? [d, i] : a;
}, [Infinity, -1])[1];
const visited = new Set(tour.stops.filter((s) => s.zoom > 0.2).map((s) => hn.cols.admin[nearest(s)]));
check(['IND', 'PAK', 'BGD', 'NPL', 'BTN', 'LKA', 'MDV'].every((c) => visited.has(c)), `tour: a stop in each of the seven countries (${[...visited].join(', ')})`);
check(tour.stops.filter((s) => s.worldview || /border|claim|disput/i.test(s.text)).length <= 1, 'tour: at most one stop about borders');
// a phone of 390 x 844 px, with the tour's card on the top 315 px
const fits = (s) => land.every((i) => Math.abs(hn.cols.x[i] - s.x) * s.zoom < 195 && 422 - (hn.cols.y[i] - s.y) * s.zoom > 315 && 422 - (hn.cols.y[i] - s.y) * s.zoom < 844);
check([tour.stops[0], tour.stops.at(-1)].every(fits), 'tour: the first and the last stop show the whole land, on a phone too');

// advisors: plain words, and no faith is counted or ranked against another
none(advText.filter((t) => technical.test(t)), 'advisors: no technical word');
none(advText.filter((t) => /\b(largest faith|most (muslim|hindu|christian|buddhist|sikh|jain)|followers|(muslims?|hindus?|christians?|buddhists?|sikhs?|jains?): )/i.test(t)), 'advisors: no faith is ranked, and no followers are counted against each other');
const faithTitles = adv.advisors.find((a) => a.key === 'religion').rankings.map((r) => r.title);
check(same(faithTitles, [...faithTitles].sort((a, b) => a.localeCompare(b, 'en'))), `advisors: the places of ${faithTitles.length} faiths are listed in alphabetical order`);

// history maps: the corrected realms (pipeline/corrections/eras.json)
const eras = J(cur('eras.json'));
const polity = new Map(eras.polities.map((p) => [p.id, p.key]));
const realm = (year, where) => {
  const b = Buffer.from(eras.grid[String(year)], 'base64');
  return new Set(land.filter(where).map((i) => polity.get(b.readInt16LE(i * 2)) ?? null));
};
const state = (name) => (i) => dn.cols.admin1[hn.cols.district[i]] === name;
check(!realm(1800, state('Ladakh')).has('durrani') && !realm(1830, state('Ladakh')).has('emirate_afghanistan'), 'history: no Afghan rule in Ladakh in 1800 and 1830');
check(!realm(1830, state('Balochistan')).has('talpur'), 'history: the Talpurs of Sindh do not rule Balochistan in 1830');
check([1000, 1100].every((y) => !realm(y, (i) => hn.cols.admin[i] === 'BTN').has('kamarupa')), 'history: Kamarupa does not rule Bhutan in 1000 and 1100');

console.log('\nChanged data files (approvedBlobs):');
for (const name of newFiles) {
  const a = sha(old(name));
  const b = sha(cur(name));
  if (a !== b) console.log(`    "${name}": "${b}",`);
}
if (failed) {
  console.error(`\n${failed} invariant(s) failed`);
  process.exit(1);
}
console.log('\nAll invariants hold.');
