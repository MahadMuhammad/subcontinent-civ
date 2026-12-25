// Data contract types (see CONTRACT.md "App data"). Everything is optional-tolerant:
// the front end must keep working while the pipeline fills in more fields.

export type Scalar = string | number | null;

export interface Columnar {
  n: number;
  cols: Record<string, Scalar[]>;
}

export interface Country {
  name: string;
  color: string;
  capital?: string;
  [k: string]: unknown;
}

export interface Dispute {
  dispute_id: string;
  name: string;
  administered_by: string | null;
  claimed_by: string[];
  note?: string;
  area_km2?: number;
  n_hexes?: number;
}

export interface YieldType {
  key: string;
  name: string;
  color: string;
  icon: string;
}

export interface Worldview {
  key: string;
  name: string;
  column: string;
}

export interface Meta {
  title?: string;
  subtitle?: string;
  hex: { d_km: number; orientation: string; area_km2: number; proj?: string };
  bounds: { minx: number; maxx: number; miny: number; maxy: number };
  countries: Record<string, Country>;
  scope: string[];
  disputes: Dispute[];
  terrain: Record<string, { name: string; color: string }>;
  features: Record<string, { name: string; color?: string }>;
  yields: YieldType[];
  relief: string[];
  water: string[];
  worldviews: Worldview[];
  totals?: Record<string, Record<string, number>>;
  [k: string]: unknown;
}

export interface ColumnInfo {
  label?: string;
  unit?: string;
  format?: string;
  desc?: string;
  year?: number | string;
  sources?: string[];
  group?: string;
  table?: string;
  enum?: string[];
  [k: string]: unknown;
}

export interface Lens {
  /** its description is the app's own sentence (ui/names.ts) */
  said?: boolean;
  key: string;
  name: string;
  group?: string;
  icon?: string;
  column: string;
  table?: 'hex' | 'district' | string;
  scale: 'seq' | 'div' | 'cat' | 'log' | string;
  palette?: string;
  domain?: number[];
  categories?: Record<string, { label: string; color: string }>;
  legend?: unknown;
  desc?: string;
  rule?: string;
  sources?: string[];
  unit?: string;
  format?: string;
}

export interface CityDistrict {
  type: string;
  name?: string;
  reason?: string;
  [k: string]: unknown;
}

export interface Citizen {
  label: string;
  share: number | null;
  nat_share?: number | null;
  workers?: number | null;
  [k: string]: unknown;
}

export interface City {
  id: number;
  name: string;
  country: string;
  admin1?: string | null;
  x: number;
  y: number;
  hex: string;
  pop: number | null;
  pop_year?: number | null;
  pop_source?: string | null;
  size: number;
  capital?: string | null;
  districts?: CityDistrict[];
  citizens?: Citizen[];
  yields?: Record<string, number>;
  wonders?: unknown[];
  great_people?: unknown;
  companies?: unknown[];
  epithet?: string | null;
  epithet_why?: string | null;
  facts?: unknown[];
  hazards?: unknown[];
  [k: string]: unknown;
}

export interface FeatureItem {
  name: string;
  x: number;
  y: number;
  hex?: string;
  props?: Record<string, unknown>;
}

export interface FeatureLayer {
  name: string;
  icon?: string;
  group?: string;
  color?: string;
  desc?: string;
  sources?: string[];
  default?: boolean;
  items: FeatureItem[];
}

export interface LineItem {
  name?: string;
  props?: Record<string, unknown>;
  coords: [number, number][];
}

export interface Wonder {
  id: string | number;
  name: string;
  category?: string;
  icon?: string;
  x: number;
  y: number;
  hex?: string;
  country?: string | null;
  rule?: string;
  metric?: string | number;
  desc?: string;
  city?: number;
  sources?: string[];
  [k: string]: unknown;
}

export interface Ref {
  type: 'city' | 'district' | 'hex' | 'wonder' | string;
  id: string | number;
}

export interface Advisor {
  key: string;
  name: string;
  title?: string;
  icon?: string;
  intro?: string;
  insights?: { text: string; ref?: Ref | null }[];
  rankings?: {
    title: string;
    table?: string;
    column?: string;
    format?: string;
    unit?: string;
    rows: { name: string; value: Scalar; ref?: Ref | null }[];
  }[];
}

export interface Source {
  id: string;
  name: string;
  publisher?: string;
  url?: string;
  license?: string;
  year?: number | string;
  used_for?: string;
  notes?: string;
  domain?: string;
}
