import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

// The record indexes and derived appeal values below belong to this exact
// data snapshot. Verify the input hashes before applying either.
const { approvedBlobs, keep } = {
  approvedBlobs: {
    "about.md": "9833ed2d39a2640218cf21af294353b517bed207ae79f885fdcdde013fcfd0e3",
    "advisors.json": "434cae6f33978987938b8bd5c599651b222fdb33ff3ee586ed651c79218c90da",
    "cities.json": "2405319b39b70ff551f4c7658a0b89557cfccc71a0108e68dfe70afd9e769566",
    "cityinfo.json": "d735fac9435e8065b15351f548a8a32542d0204941d412035b27b7ede78a6812",
    "columns.json": "d052d337b82c5d1eb1f220e5524eac8b6a36717f578feb345abadec4c670111c",
    "districts.json": "4f29cb505457ece5906ce0dda229ee934fd20caea031ce66ed1907ef1e3a6f4a",
    "encyclopedia.json": "bbbfd0f315ffe5370a2f0beb94311ffb85be72d99ff6d8347f832eded9497cc9",
    "eras.json": "bef573dda01bb3a3b7d966237b317fe1ad2f2a40555b56b5330b5f6ad5794d98",
    "facts.json": "bc4694c2447127f83e44c962ffb30943135463c3be122e86903aaf864045452c",
    "features.json": "9230c1d5a83f63abb98107dfe0bb74d52f2cf823311b7e013efad054f9a88365",
    "hexes.json": "75a5d06c98a2cfd9cd22498dba968a1c17dc87c6297bd48a3b729c0cd709efa0",
    "lenses.json": "1b35621ceb48f06b1d3dec434007487e935339377d0f69526ba16ef740b28f31",
    "lines.json": "d82edc29df63a87f09847e8a1d30bb7b0e62a7adc86b29fcaf9d2fa6e306a21b",
    "meta.json": "fe49ed329d749b9a24651d95f4fece4df5dbf4964520790b42b6d3eb2e024d5f",
    "monsoon.json": "f7006846f9f293f4d6f91e1a3a69ee84637840c394efbf231513515bd1044c7d",
    "sources.json": "5f01e264d061dc9095ce6cd7de18d605227468654d90fa4c1ccceac777f18ba2",
    "tour.json": "d3e18c6c97ac711bae1c1868c94abf295547e9426a08b79f23c2d1b6a2e4fee0",
    "wonders.json": "529fbe1890c1691b0b666d2e17107928bed6a068be4705257c96e84595d37dac"
  },
  keep: {
    protected: [
      0, 2, 3, 9, 12, 17, 18, 19, 22, 26, 28, 30, 31, 34, 35, 43,
      45, 46, 47, 48, 51, 53, 55, 56, 57, 59, 60, 61, 62, 66, 72, 73,
      75, 79, 81, 84, 85, 86, 87, 90, 94, 96, 99, 106, 108, 109, 111, 112,
      113, 114, 116, 117, 120, 126, 127, 129, 130, 132, 134, 135, 136, 139, 140, 141,
      145, 148, 149, 150, 152, 153, 154, 158, 161, 163, 164, 165, 166, 167, 168, 169,
      172, 174, 178, 179, 181, 183, 184, 185, 186, 187, 188, 190, 191, 195, 198, 201,
      202, 203, 205, 206, 209, 210, 211, 215, 216, 217, 218, 222, 224, 225, 228, 232,
      235, 237, 238, 241, 242, 243, 244, 245, 246, 248, 249, 250, 251, 252, 254, 256,
      257, 260, 262, 266, 267, 268, 269, 270, 272, 274, 276, 277, 280, 281, 283, 284,
      285, 286, 287, 289, 290, 295, 297, 298, 299, 301, 302, 303, 304, 307, 308, 309,
      310, 315, 317, 320, 321, 324, 326, 327, 328, 331, 332, 333, 334, 335, 336, 337,
      341, 342, 343, 346, 347, 349, 350, 356, 357, 362, 365, 367, 368, 371, 373, 375,
      376, 381, 384, 385, 386, 387, 388, 389, 390, 392, 396, 398, 399, 405, 407, 408,
      410, 413, 415, 416, 418, 420, 421, 422, 424, 425, 426, 429, 430, 432, 434, 435,
      437, 438, 442, 443, 444, 445, 447, 448, 451, 452, 453, 459, 460, 461, 462, 463,
      465, 466, 470, 472, 476, 479, 482, 484, 486, 487, 489, 490, 491, 492, 493, 494,
      497, 499, 500, 502, 503, 504, 510, 511, 512, 516, 517, 518, 519, 520, 527, 528,
      529, 530, 534, 535, 538, 541, 543, 546, 548, 551, 552, 553, 555, 556, 557, 558,
      559, 560, 561, 562, 564, 570, 572, 574, 575, 578, 579, 583, 584, 585, 586, 587,
      589, 590, 593, 594, 595, 597, 599, 600, 602, 608, 610, 611, 612, 614, 615, 617,
      618, 619, 620, 621, 623, 624, 626, 627, 629, 631, 632, 633, 634, 637, 641, 643,
      645, 646, 652, 654, 655, 656, 657, 659, 661, 664, 665, 666, 668, 671, 672, 673,
      674, 676, 677, 679, 680, 683, 688, 689, 691, 693, 694, 695, 696, 697, 698, 703,
      704, 712, 715, 716, 717, 720, 725, 726, 728, 729, 730, 731, 734, 736, 737, 738,
      742, 744, 746, 748, 749, 750, 752, 756, 759, 761, 762, 763, 765, 766, 769, 772,
      773, 776, 778, 779, 780, 784, 787, 789, 791, 798, 799, 802, 803, 805, 807, 808,
      809, 812, 818, 819, 822, 823, 827, 828, 829, 830, 831, 835, 836, 837, 839, 840,
      841, 842, 843, 845, 846, 847, 848, 849, 850, 851, 857, 858, 860, 863, 864, 866,
      869, 874, 875, 880, 886, 887, 892, 896, 899,
    ],
    wildlife: [
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
      16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 31, 35, 39, 51,
    ],
  },
};
const independentAppeal = [
  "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",
  "Hv73f/fAfC8MiwAA",
].join('');

const [, , target, sourceDirectory] = process.argv;
if (target === '--prepare-source') {
  if (!sourceDirectory) throw new Error('Usage: --prepare-source <app/src>');
  const legendPath = join(sourceDirectory, 'map/legend.ts');
  const source = readFileSync(legendPath, 'utf8');
  const original = 'Woods with ≥ 50% tree cover, worked by a city and < 30% protected';
  const replacement = 'Woods with ≥ 50% tree cover worked by a city. This release omits protected-area screening.';
  if (source.split(original).length !== 2) {
    throw new Error('The Log piles legend changed. Review its public-build wording.');
  }
  writeFileSync(legendPath, source.replace(original, replacement));
  console.log('Prepared the public-build Log piles legend');
} else {
  filterData(target);
}

function filterData(dataDirectory) {
  if (!dataDirectory) throw new Error('Usage: node prepare-coverage.mjs <staged data directory>');
  const actualEntries = readdirSync(dataDirectory).sort();
  const expectedEntries = Object.keys(approvedBlobs).sort();
  if (JSON.stringify(actualEntries) !== JSON.stringify(expectedEntries)) {
    throw new Error('Published data file list changed. Review new data before publishing.');
  }

  const approved = new Map();
  for (const name of expectedEntries) {
    const bytes = readFileSync(join(dataDirectory, name));
    const digest = createHash('sha256').update(bytes).digest('hex');
    if (digest !== approvedBlobs[name]) {
      throw new Error(`${name} changed. Review its publication provenance before publishing.`);
    }
    approved.set(name, bytes);
  }
  const load = (name) => JSON.parse(approved.get(name));
  const updates = new Map();

  const features = load('features.json');
  for (const [name, indices] of Object.entries(keep)) {
    const layer = features.layers[name];
    layer.items = indices.map((index) => layer.items[index]);
  }
  features.layers.protected.desc = 'Protected areas mapped by OpenStreetMap contributors via Overture Maps.';
  features.layers.protected.sources = ['osm'];
  features.layers.wildlife.sources = [...new Set([...features.layers.wildlife.sources, 'osm', 'wikidata'])];
  const wildlifeCount = features.layers.wildlife.items.length;
  updates.set('features.json', features);

  const facts = load('facts.json')
    .filter((fact) => !fact.text.startsWith('The largest named protected area on the map is '));
  const wildlifeFact = facts.find((fact) => fact.text.startsWith('The Wildlife layer marks '));
  wildlifeFact.text = `The Wildlife layer marks ${wildlifeCount} famous sanctuaries and national parks known for their flagship species.`;
  wildlifeFact.sources = features.layers.wildlife.sources;
  updates.set('facts.json', facts);

  // Rounded original appeal mixes protected coverage into its value. Replace
  // that whole column with the independently recomputed terrain-based values.
  const hexes = load('hexes.json');
  const appeal = JSON.parse(gunzipSync(Buffer.from(independentAppeal, 'base64')));
  if (appeal.length !== hexes.n) throw new Error('Public appeal values do not match the reviewed hex table.');
  delete hexes.cols.protected;
  hexes.cols.appeal = appeal;
  updates.set('hexes.json', hexes);
  const districts = load('districts.json');
  delete districts.cols.protected;
  updates.set('districts.json', districts);

  const appealRule = 'Appeal reflects forest, coast, mountains, lakes and reefs. A hex loses one point if mines and industrial land cover at least 5 km².';
  const coverageSources = new Set(['wdpa_2026_11', 'infra_protected_areas']);
  const appealSources = ['esa_worldcover_2021', 'copernicus_dem_glo90', 'osm'];
  const columns = load('columns.json');
  delete columns.protected;
  for (const column of Object.values(columns)) {
    if (column.sources) column.sources = column.sources.filter((source) => !coverageSources.has(source));
  }
  columns.appeal.desc = appealRule;
  columns.appeal.sources = appealSources;
  updates.set('columns.json', columns);
  const lenses = load('lenses.json').filter((lens) => lens.key !== 'protected');
  const appealLens = lenses.find((lens) => lens.key === 'appeal');
  appealLens.rule = appealRule;
  appealLens.sources = appealSources;
  updates.set('lenses.json', lenses);
  const meta = load('meta.json');
  meta.rules.appeal = appealRule;
  updates.set('meta.json', meta);
  updates.set('sources.json', load('sources.json').filter((source) => !coverageSources.has(source.id)));

  const advisors = load('advisors.json');
  const environment = advisors.advisors.find((advisor) => advisor.key === 'environment');
  const coverageInsight = environment.insights.find((insight) => insight.text.startsWith('Protected areas cover '));
  coverageInsight.text = 'Tree cover averages 24%.';
  updates.set('advisors.json', advisors);

  const about = approved.get('about.md').toString('utf8')
    .replace('USGS, WDPA, Wikidata', 'USGS, Wikidata')
    .replace('WorldClim, HydroSHEDS, WDPA, Meta', 'WorldClim, HydroSHEDS, Meta');
  const parkCredits = [
    '## Map layers in this release',
    '',
    'Protected-area and wildlife map points include data from © OpenStreetMap contributors via Overture Maps.',
    'Wildlife points also use Wikidata. This release omits protected-area coverage statistics.',
  ].join('\n');

  for (const [name, value] of updates) {
    writeFileSync(join(dataDirectory, name), JSON.stringify(value));
  }
  writeFileSync(join(dataDirectory, 'about.md'), `${about.trimEnd()}\n\n${parkCredits}\n`);
  console.log(`Reviewed map data: ${features.layers.protected.items.length} protected-area points, ${wildlifeCount} wildlife sites, ${lenses.length} lenses, ${hexes.n} appeal values and ${facts.length} facts`);
}
