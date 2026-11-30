// "What the hex art shows" — the rule behind every glyph the painter draws (mirrors derive.ts).
export const MAP_KEY: [string, string][] = [
  ['Fields', 'Crop value ≥ $4M (MapSPAM); share of the hex in fields grows with value; colour = dominant crop (paddy, wheat, mustard, cotton, cane, pulses, orchards…)'],
  ['Plantations', 'Hex resource Tea, Coffee, Rubber, Spices, Coconut, Bananas, Dates or Mangoes (top-12% producers)'],
  ['Pastures', 'Resource Cattle / Goats & sheep, or ≥ 50,000 livestock units (GLW4) where cropping is light'],
  ['Mines & quarries', 'A mapped mine, quarry or plant (USGS / OSM) or resource Coal, Iron, Aluminum, Marble'],
  ['Salt pans, oil wells', 'Mapped salt pans / oil-gas fields, or resource Salt / Oil'],
  ['Fishing boats', 'Resource Fish on coastal water'],
  ['Log piles', 'Woods with ≥ 50% tree cover, worked by a city and < 30% protected'],
  ['Factories', 'OSM industrial land ≥ 3 km² or a mapped processing plant (steel, cement, refinery…)'],
  ['Power, ports, airports, dams', 'Plants ≥ 100 MW by fuel; seaports; large & medium airports; dams (features layers)'],
  ['Houses & blocks', 'Built-up share (GHSL) and population density; city centres scale with city size'],
  ['District buildings', 'Each city’s districts (cities.json), placed on hexes around its centre'],
  ['Dashed lines', 'State / province borders; dotted: census-district borders (closer in)'],
];

export function mapKeyHTML(esc: (s: string) => string): string {
  return `<details class="map-key"><summary>What the hex art shows</summary><dl>${MAP_KEY.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    <div class="small muted">Only the seven countries and their seas are mapped; beyond them lies unexplored fog. Nothing is drawn without data.</div></details>`;
}
