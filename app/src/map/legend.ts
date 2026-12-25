// "What is drawn on the land": the rule behind every sign the painter draws (mirrors derive.ts), in plain words.
export const MAP_KEY: [string, string][] = [
  ['Fields', 'Where crops worth 4 million dollars a year or more grow. The more they are worth, the more of the tile is field; the colour is the main crop (rice, wheat, mustard, cotton, sugar cane, pulses, orchards…)'],
  ['Plantations', 'Where the most tea, coffee, rubber, spices, coconuts, bananas, dates or mangoes grow'],
  ['Pastures', 'Where cattle, goats and sheep are many and crops are few'],
  ['Mines & quarries', 'A real mine, quarry or works: coal, iron, bauxite, marble'],
  ['Salt pans, oil wells', 'Real salt pans, and oil and gas fields'],
  ['Fishing boats', 'Coasts where much fish is landed'],
  ['Log piles', 'Woods with ≥ 50% tree cover, worked by a city and < 30% protected'],
  ['Factories', 'Three square kilometres of industry or more, or a real steel, cement or oil works'],
  ['Power, ports, airports, dams', 'Power stations of 100 megawatts or more, by what they burn; seaports; large and medium airports; dams'],
  ['Houses & blocks', 'How much is built up and how many people live there; the middle of a city grows with the city'],
  ['District buildings', 'What each city is known for, set around its middle'],
  ['Dashed lines', 'Borders of states and provinces; dotted, closer in: borders of districts'],
];

export function mapKeyHTML(esc: (s: string) => string): string {
  return `<details class="map-key"><summary>What is drawn on the land</summary><dl>${MAP_KEY.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    <div class="small muted">Only the seven countries and their seas are drawn; beyond them lies fog. Every sign stands for something real.</div></details>`;
}
