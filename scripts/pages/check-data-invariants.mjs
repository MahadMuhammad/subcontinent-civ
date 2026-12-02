// Compare the committed data on a reference git revision (default: prod) with app/public/data and prove that the
// invariants scripts/pages/prepare-coverage.mjs and prepare-features.mjs depend on still hold. Prints the SHA-256 of
// every changed file (the approvedBlobs entries to update after a reviewed data change).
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
