// Display-safety relabels applied to published text when it loads. The data files are hash-pinned by the deploy
// gate, so wording that must not appear on the site is corrected here until the pipeline output is regenerated.
//
// "Prophet": the Wikidata-derived Great People class lumped founders, preachers, militant clerics and the Buddha
// under one word that is a religious claim in itself (and legally fraught for some communities); it is shown as
// "Religious figure" instead.
const FILES = new Set(['cities.json', 'features.json', 'advisors.json', 'encyclopedia.json']);

export function relabel(name: string, text: string): string {
  const file = name.replace(/^.*\//, '');
  if (!FILES.has(file) || !text.includes('Prophet')) return text;
  return text
    .replace(/"Prophet"/g, '"Religious figure"')
    .replace(/"Prophet \(/g, '"Religious figure (')
    .replace(/(\\u2014|—) Prophet,/g, '$1 Religious figure,');
}
