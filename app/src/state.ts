type Fn = (...a: any[]) => void;

class Emitter {
  private m = new Map<string, Set<Fn>>();
  on(e: string, f: Fn) { if (!this.m.has(e)) this.m.set(e, new Set()); this.m.get(e)!.add(f); return () => this.m.get(e)!.delete(f); }
  emit(e: string, ...a: unknown[]) { this.m.get(e)?.forEach((f) => { try { f(...a); } catch (err) { console.warn('handler error', e, err); } }); }
}

export const bus = new Emitter();

export const state = {
  lens: null as string | null,
  worldview: 'defacto',
  /** feature layers (features.json) that are visible */
  featureLayers: new Set<string>(),
  /** line layers (lines.json) that are visible */
  lineLayers: new Set<string>(['rivers']),
  showYields: true,
  showWonders: true,
  showGrid: true,
  hover: -1,
  selectedHex: -1,
  selectedCity: -1,
  /** 0..1: how strongly the selected city's territory is spotlit (the rest of the map dims) */
  spotlight: 0,
  highlightDistrict: -1,
  /** generic hex set highlight (explorer brushing etc.) */
  highlightHexes: null as number[] | null,
  /** explorer choropleth (column on district table) */
  explorerLens: null as string | null,
  country: null as string | null,
  uiVisible: true,
};
