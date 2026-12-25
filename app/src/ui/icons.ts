// District, great-people and hazard signs: named by emoji here and in the published data, drawn below.
const DISTRICTS: Record<string, { icon: string; color: string }> = {
  campus: { icon: '🔬', color: '#4fa3e0' },
  'industrial zone': { icon: '🏭', color: '#d9822b' },
  'commercial hub': { icon: '💰', color: '#f2c230' },
  harbor: { icon: '⚓', color: '#2a9db3' },
  harbour: { icon: '⚓', color: '#2a9db3' },
  'holy site': { icon: '🛕', color: '#e8e3c8' },
  'theater square': { icon: '🎭', color: '#c47ae0' },
  'theatre square': { icon: '🎭', color: '#c47ae0' },
  encampment: { icon: '🛡', color: '#c0392b' },
  aerodrome: { icon: '✈', color: '#9fb4cc' },
  'entertainment complex': { icon: '🎡', color: '#5cb85c' },
  'water park': { icon: '🌊', color: '#3ab0d8' },
  dam: { icon: '🌊', color: '#3b6fb6' },
  spaceport: { icon: '🚀', color: '#b8c4d0' },
  neighborhood: { icon: '🏘', color: '#a08a6a' },
  aqueduct: { icon: '🚰', color: '#7fb8d8' },
  'government plaza': { icon: '🏛', color: '#d9b65c' },
  preserve: { icon: '🌳', color: '#5ea85e' },
  'diplomatic quarter': { icon: '🕊', color: '#9fd0e0' },
  canal: { icon: '⛵', color: '#3a9ad9' },
  mine: { icon: '⛏', color: '#9a7d4e' },
  'oil well': { icon: '🛢', color: '#555' },
};

export function districtStyle(type: string): { icon: string; color: string } {
  return DISTRICTS[(type || '').toLowerCase()] || { icon: '🏛', color: '#c9a64a' };
}

const GP: Record<string, string> = {
  scientist: '🔭', writer: '✒', artist: '🎨', musician: '🎵', prophet: '🙏', general: '⚔', admiral: '⚓',
  merchant: '💼', engineer: '⚙', leader: '👑', sport: '🏏', athlete: '🏏', actor: '🎬', film: '🎬', statesman: '👑',
};

export function greatPersonIcon(cat: string): string {
  const c = (cat || '').toLowerCase();
  for (const [k, v] of Object.entries(GP)) if (c.includes(k)) return v;
  return '⭐';
}

const HAZ: Record<string, string> = { flood: '🌊', cyclone: '🌀', earthquake: '💥', quake: '💥', heat: '🔥', drought: '🏜', landslide: '⛰', tsunami: '🌊', fire: '🔥', storm: '⛈', sea: '🌊', air: '🌫', pollution: '🌫', volcano: '🌋' };
export function hazardIcon(t: string): string {
  const c = (t || '').toLowerCase();
  for (const [k, v] of Object.entries(HAZ)) if (c.includes(k)) return v;
  return '⚠';
}

// ---------------------------------------------------------------- drawn icons
// One family for the whole interface: a 24 grid, one 1.7 stroke, round ends, drawn from things of the region where a
// thing says it as well (a clay lamp, a cusped arch, a jaali tile, a banyan with its hanging roots, a painted water
// pot, the four-bossed shield). Each icon is one path, so the same drawing works as SVG and, through Path2D, on a
// canvas. Every faith shares one sign: the arch with a lamp in it.
//
// Published data and older code name an icon by its emoji. Those stay as they are: EMOJI turns them into a drawing
// when they are shown (dressIcons / watchIcons).
const ring = (x: number, y: number, r: number) => `M${x + r} ${y}a${r} ${r} 0 1 1-${2 * r} 0 ${r} ${r} 0 0 1 ${2 * r} 0z`;
const dot = (x: number, y: number) => `M${x} ${y}h.01`;

const DRAWN = {
  // moving about
  close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  menu: 'M4 7h16M4 12h16M4 17h10',
  play: 'M8.2 5.3v13.4a.5.5 0 0 0 .77.42l10.3-6.7a.5.5 0 0 0 0-.84L8.97 4.88a.5.5 0 0 0-.77.42z',
  pause: 'M8.7 5.5v13M15.3 5.5v13',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  down: 'M6.5 9.3l5.5 5.5 5.5-5.5',
  up: 'M6.5 14.7l5.5-5.5 5.5 5.5',
  left: 'M14.6 6.5L9.1 12l5.5 5.5',
  right: 'M9.4 6.5l5.5 5.5-5.5 5.5',
  arrow: 'M4.5 12h15M14 6.5l5.5 5.5-5.5 5.5',
  back: 'M19.5 12h-15M10 6.5L4.5 12l5.5 5.5',
  out: 'M8.5 6H18v9.5M18 6L6.5 17.5',
  check: 'M5 12.8l4.4 4.4L19 7.6',
  swap: 'M4.5 8.5h14.5M15.5 5L19 8.5 15.5 12M19.5 15.5H5M8.5 12L5 15.5 8.5 19',
  again: 'M19.6 12a7.6 7.6 0 1 1-2.2-5.4l2.2 2.2M19.6 4.3v4.5h-4.5',
  turnback: 'M9 6l-4.5 4.5L9 15M5 10.5h9.2a4.8 4.8 0 0 1 0 9.6H11.5',
  search: `${ring(10.6, 10.6, 7.1)}M15.9 15.9L20.8 20.8`,
  home: 'M3.5 12L12 4.5l8.5 7.5M6 10v10h12V10M10 20v-3.7a2 2 0 0 1 4 0V20',
  pin: `M12 21.3c4.4-4.9 6.7-8.3 6.7-11.6a6.7 6.7 0 0 0-13.4 0c0 3.3 2.3 6.7 6.7 11.6z${ring(12, 9.7, 2.3)}`,
  // sending and saving
  share: 'M12 15.2V3.6M7.9 7.6L12 3.5l4.1 4.1M7 11H5v9.5h14V11h-2',
  send: 'M20.8 3.2L3 10.3l7.2 3.5 3.5 7.2zM20.8 3.2L10.2 13.8',
  copy: 'M8.7 8.7h11.8v11.8H8.7zM15.3 8.7V3.5H3.5v11.8h5.2',
  save: 'M12 3.5v11.7M7.6 10.8l4.4 4.4 4.4-4.4M4.5 20.3h15',
  // sound
  sound: 'M3.5 9.4v5.2h3.6L12 18.8V5.2L7.1 9.4zM15.5 9.2a4 4 0 0 1 0 5.6M18.2 6.6a7.6 7.6 0 0 1 0 10.8',
  mute: 'M3.5 9.4v5.2h3.6L12 18.8V5.2L7.1 9.4zM16 9.6l4.8 4.8M20.8 9.6L16 14.4',
  music: `M9 17.3V6.2l10.3-2.4v11.1${ring(6.6, 17.3, 2.4)}${ring(16.9, 14.9, 2.4)}`,
  // telling
  help: `${ring(12, 12, 8.8)}M9.4 9.6a2.7 2.7 0 1 1 3.9 2.4c-.9.5-1.3 1-1.3 1.9${dot(12, 16.9)}`,
  warning: `M12 3.8L2.8 19.7h18.4zM12 10v4.3${dot(12, 16.9)}`,
  star: 'M12 3.3l2.7 5.5 6 .9-4.4 4.2 1.1 6-5.4-2.8-5.4 2.8 1.1-6-4.4-4.2 6-.9z',
  keys: `M2.8 6.3h18.4v11.4H2.8z${dot(6.8, 10.2)}${dot(10.3, 10.2)}${dot(13.7, 10.2)}${dot(17.2, 10.2)}M8 14h8`,
  tag: `M3.5 4h7.8l9.4 9.2-7.5 7.5-9.7-9.4z${dot(7.8, 8.2)}`,
  // ways of seeing
  jaali: 'M12 3l4.5 4.5L12 12 7.5 7.5zM12 12l4.5 4.5L12 21l-4.5-4.5zM7.5 7.5L12 12l-4.5 4.5L3 12zM16.5 7.5L21 12l-4.5 4.5L12 12z',
  layers: 'M12 3.2l9 4.6-9 4.6-9-4.6zM3 12.2l9 4.6 9-4.6M3 16.4l9 4.6 9-4.6',
  land: `M2.8 19.5h18.4M4 19.5l6-10.8 3.9 7M11.6 19.5l4.2-6.3 4.4 6.3${ring(17.4, 6.4, 1.9)}`,
  peak: 'M2.6 19.5l7.7-14.6 4.5 8.3 1.7-2.6 4.9 8.9zM7.5 10.3l2 1.6 1.5-1.4 2 1.4',
  hourglass: 'M6.3 3.5h11.4M6.3 20.5h11.4M8 3.5v3c0 2.4 4 3.6 4 5.5s-4 3.1-4 5.5v3M16 3.5v3c0 2.4-4 3.6-4 5.5s4 3.1 4 5.5v3',
  rain: 'M7.3 14.2a4 4 0 0 1-.4-8 5.3 5.3 0 0 1 10.2 1.2 3.5 3.5 0 0 1 .2 6.8zM8.6 17.2l-1.1 3.3M12.7 17.2l-1.1 3.3M16.8 17.2l-1.1 3.3',
  canopy: 'M12 2.8v1.7M3 13.2a9 8.7 0 0 1 18 0c-1.5-1.5-3-1.5-4.5 0-1.5-1.5-3-1.5-4.5 0-1.5-1.5-3-1.5-4.5 0-1.5-1.5-3-1.5-4.5 0zM12 13.2v5.6a1.9 1.9 0 0 0 3.8 0',
  flag: 'M5.3 21V3.3M5.3 4.6c4.2-2 7.4 2 13.6 0v8.7c-6.2 2-9.4-2-13.6 0',
  people: `${ring(9.2, 8, 3.3)}M2.9 20v-1.3a4.2 4.2 0 0 1 4.2-4.2h4.2a4.2 4.2 0 0 1 4.2 4.2V20M15.6 4.9a3.3 3.3 0 0 1 0 6.2M21.1 20v-1.3a4.2 4.2 0 0 0-3-4`,
  advisor: `${ring(12, 8.2, 4.2)}M4.8 20.6v-.8a5 5 0 0 1 5-5h4.4a5 5 0 0 1 5 5v.8M7.9 7.3c2.9 1.2 5.6.7 7.6-1.5`,
  faith: 'M4.6 20.5v-9.3c2 0 2.6-1.2 2.9-2.7C9.2 8.4 10.7 6.7 12 3.5c1.3 3.2 2.8 4.9 4.5 5 .3 1.5.9 2.7 2.9 2.7v9.3zM12 17.9c-1.4 0-2.2-.8-2.2-2 0-1.5 1.5-2 2.2-3.5.7 1.5 2.2 2 2.2 3.5 0 1.2-.8 2-2.2 2z',
  lamp: 'M3.4 13.4h17.2c-.4 4.2-3.9 7-8.6 7s-8.2-2.8-8.6-7zM12 10.6c-1.8 0-2.9-1.1-2.9-2.7 0-2 1.9-2.7 2.9-4.9 1 2.2 2.9 2.9 2.9 4.9 0 1.6-1.1 2.7-2.9 2.7z',
  book: 'M12 6.6C10 5.1 7 4.5 3 4.7v13.5c4-.2 7 .4 9 1.9 2-1.5 5-2.1 9-1.9V4.7c-4-.2-7 .4-9 1.9zM12 6.6v13.5',
  books: 'M3.7 4.2h4.2v15.6H3.7zM7.9 7h4.2v12.8H7.9zM13.4 7.5l3.8-1 3.3 12.3-3.8 1zM3.7 8h4.2',
  scroll: 'M6.3 15.6V6.2A2.2 2.2 0 0 0 4.1 4h11.6a2.3 2.3 0 0 1 2.3 2.3v9.3M9.5 8.3h5.2M9.5 11.8h5.2M3.2 15.6h12v2.2a2.3 2.3 0 0 0 4.6 0v-2.2H18M17.5 20.1H5.6a2.4 2.4 0 0 1-2.4-2.4v-2.1',
  coin: `${ring(12, 12, 8.7)}M12 7.8l4.2 4.2-4.2 4.2L7.8 12z`,
  purse: 'M8.6 3.6h6.8l-1.8 3.7c4 1.5 6 4.6 6 7.8 0 3.4-2.6 5.4-7.6 5.4s-7.6-2-7.6-5.4c0-3.2 2-6.3 6-7.8zM10.4 7.3h3.2M8.8 14.6h6.4',
  gem: 'M7 4.5h10l4 5.2-9 10.8L3 9.7zM3 9.7h18M8.8 9.7L12 20.5l3.2-10.8L12 4.5z',
  hammer: 'M4.2 20.4l8.6-8.6M9.6 7.8l4.8-4.8 6.6 6.6-4.8 4.8z',
  grain: 'M12 21V8.8M12 8.8c-1.8-1.3-1.8-4 0-6 1.8 2 1.8 4.7 0 6zM12 13.3c-2.7.2-4.6-1.3-4.9-4 2.7-.2 4.6 1.3 4.9 4zM12 13.3c2.7.2 4.6-1.3 4.9-4-2.7-.2-4.6 1.3-4.9 4zM12 18c-2.7.2-4.6-1.3-4.9-4 2.7-.2 4.6 1.3 4.9 4zM12 18c2.7.2 4.6-1.3 4.9-4-2.7-.2-4.6 1.3-4.9 4z',
  microscope: 'M5.5 20.5h13M9 17.3h4.4a5 5 0 0 0 1.2-9.8M10.6 3.5l3.2 1.2-2.9 8-3.2-1.2zM6.2 14.6h5.4',
  telescope: 'M3.4 13.4L5.2 9l12.9-5.1 2.2 5.4-12.9 5.1zM10.7 13.2l-3.4 7.4M12.3 12.5l4.2 8.1M8.2 7.8l2.2 5.4',
  mask: 'M4.4 4.4c5 1.8 10.2 1.8 15.2 0v6.7c0 5-3 8.2-7.6 9.8-4.6-1.6-7.6-4.8-7.6-9.8zM7.8 10.2c1-1 2.1-1 3.1 0M13.1 10.2c1-1 2.1-1 3.1 0M9 14.6c2 1.8 4 1.8 6 0',
  lotus: 'M12 19.2c-2.4-2.3-3.6-4.8-3.6-7.4S9.6 6.7 12 4.3c2.4 2.4 3.6 4.9 3.6 7.5s-1.2 5.1-3.6 7.4zM8.5 10.2c-1.8-.9-3.7-1.1-5.7-.6.3 5.6 3.6 9.3 9.2 9.6M15.5 10.2c1.8-.9 3.7-1.1 5.7-.6-.3 5.6-3.6 9.3-9.2 9.6',
  heat: 'M14.6 13.4V5.9a2.6 2.6 0 0 0-5.2 0v7.5a4.4 4.4 0 1 0 5.2 0zM12 9.2v7.6',
  banyan: 'M12 21v-7.6M5.6 13.4a3.8 3.8 0 0 1 .3-7.3 6.6 5.4 0 0 1 12.2 0 3.8 3.8 0 0 1 .3 7.3zM7.7 13.4v4.4M16.3 13.4v4.4M12 17.2l2-2',
  leaf: 'M6.6 17.5C3.5 11 9 4.3 20 4.5c.4 11-7 16.4-13.4 13zM4 20.7c2.2-5 5.6-8.7 10-11',
  paw: 'M12 12.4c2.9 0 5.1 2.6 5.1 5 0 1.8-1.4 2.8-2.9 2.5-1.5-.3-2.9-.3-4.4 0-1.5.3-2.9-.7-2.9-2.5 0-2.4 2.2-5 5.1-5zM6.7 11.4a1.6 2 0 1 1-3.2 0 1.6 2 0 0 1 3.2 0zM10.6 6.3a1.6 2.1 0 1 1-3.2 0 1.6 2.1 0 0 1 3.2 0zM16.6 6.3a1.6 2.1 0 1 1-3.2 0 1.6 2.1 0 0 1 3.2 0zM20.5 11.4a1.6 2 0 1 1-3.2 0 1.6 2 0 0 1 3.2 0z',
  speech: 'M3 4h12.4v8.4H9.2L5.8 15.6v-3.2H3zM18.4 8.6H21V17h-1.8v3.2L15.8 17H10v-1.6',
  scales: 'M12 3.5v17M8 20.5h8M4.9 7.2L12 6l7.1 1.2M4.9 7.2l-2.5 6.5a2.6 2.6 0 0 0 5 0zM19.1 7.2l-2.5 6.5a2.6 2.6 0 0 0 5 0z',
  woman: `${ring(12, 8.7, 5)}M12 13.7v7.1M8.9 17.5h6.2`,
  city: `M2.7 20.5h18.6M4.4 20.5v-8.7h4.5M8.9 20.5V4.7h5.4v15.8M14.3 13.8a2.8 3 0 0 1 5.4 0v6.7M17 10.8V9.2${dot(11.6, 8.5)}${dot(11.6, 12)}${dot(11.6, 15.5)}`,
  houses: 'M2.7 12.2l4.9-4.4 4.9 4.4M4.2 10.9v9.1h6.8v-9.1M11 20h8.8V9.7M11.4 8.2l3.9-3.7 6 5.6M13.9 20v-4.3h2.8V20',
  compass: `${ring(12, 12, 8.8)}M15.7 8.3l-2.1 5.3-5.3 2.1 2.1-5.3z`,
  heart: 'M12 20.3C6 16 3.1 12.8 3.1 9.1A4.7 4.7 0 0 1 12 6.9a4.7 4.7 0 0 1 8.9 2.2c0 3.7-2.9 6.9-8.9 11.2z',
  night: 'M20 14.4A8.4 8.4 0 1 1 9.6 4a6.8 6.8 0 0 0 10.4 10.4zM17 3.4v4.2M14.9 5.5h4.2',
  bolt: 'M13.4 3L5 13.6h6l-.4 7.4L19 10.4h-6z',
  bulb: 'M9.6 17.8h4.8M10.4 20.8h3.2M9.3 15c-2-1-3.2-2.9-3.2-5.2a5.9 5.9 0 0 1 11.8 0c0 2.3-1.2 4.2-3.2 5.2z',
  engine: `M3.6 16.3v-5.2h8.6V4.9h7.6v11.4zM6.6 11.1V7.6M5 7.6h3.2M14.6 8.1h2.8${ring(7.3, 18.2, 1.9)}${ring(16, 18.2, 1.9)}`,
  tremor: 'M2.6 12.6h3.8l2.2-6.3 3.4 12.4 2.9-9.1 1.6 3h4.9',
  cyclone: `${ring(12, 12, 2.5)}M18.8 5C12 2.2 5.2 6 5.2 12M5.2 19c6.8 2.8 13.6-1 13.6-7`,
  pen: 'M4 20l1.1-4.6L16.4 4.1 20 7.7 8.6 18.9zM13.8 6.7l3.6 3.6M13 20.4h7.2',
  pot: 'M8.8 3.5h6.4M10 3.5v2.3C6.7 7 4.4 9.7 4.4 13c0 4.4 3.3 7.5 7.6 7.5s7.6-3.1 7.6-7.5c0-3.3-2.3-6-5.6-7.2V3.5M4.8 11.2c1.2 1.4 2.4 1.4 3.6 0 1.2 1.4 2.4 1.4 3.6 0 1.2 1.4 2.4 1.4 3.6 0 1.2 1.4 2.4 1.4 3.6 0',
  // kinds of place
  monument: 'M2.9 20.4h18.2M4.6 17.3h14.8M4 8.6h16L12 3.5zM6.3 8.6v8.7M10.1 8.6v8.7M13.9 8.6v8.7M17.7 8.6v8.7',
  arch: 'M3.6 20.4h16.8M5.8 20.4v-9.3M18.2 20.4v-9.3M4 11.1h16M6.6 11.1C6.8 8 10 7.1 12 4.2c2 2.9 5.2 3.8 5.4 6.9M12 4.2V2.6M9 20.4v-3.7c1.1-.1 2-1 3-2.6 1 1.6 1.9 2.5 3 2.6v3.7',
  khatam: 'M6 6h12v12H6zM12 3.5l8.5 8.5-8.5 8.5L3.5 12z',
  anchor: `${ring(12, 5.4, 2.2)}M12 7.6v13M8.4 11h7.2M3.8 13.4c.3 4.3 3.6 7.2 8.2 7.2s7.9-2.9 8.2-7.2`,
  plane: 'M20.2 3.8c-1.1-1.1-2.9-.8-4 .3l-2.9 2.9-8.5-2.4-1.5 1.5 6.8 4.1-3.4 3.4-2.5-.4-1.2 1.2 3.8 2.6 2.6 3.8 1.2-1.2-.4-2.5 3.4-3.4 4.1 6.8 1.5-1.5L16.8 10.5l2.9-2.9c1.1-1.1 1.6-2.7.5-3.8z',
  rocket: `M12 2.8c3 2.3 4.4 5.6 4.4 9.2v4H7.6v-4c0-3.6 1.4-6.9 4.4-9.2zM7.6 11.8l-3.1 3v3.5l3.1-2.3M16.4 11.8l3.1 3v3.5L16.4 16M10.4 18.8l1.6 2.4 1.6-2.4${ring(12, 9.4, 1.6)}`,
  shield: `${ring(12, 12, 8.8)}${dot(12, 7.7)}${dot(16.3, 12)}${dot(12, 16.3)}${dot(7.7, 12)}${ring(12, 12, 1.3)}`,
  wheel: `${ring(12, 10.4, 7.2)}M12 3.2v14.4M4.8 10.4h14.4M6.9 5.3l10.2 10.2M17.1 5.3L6.9 15.5M9.3 17.1l-2 3.7M14.7 17.1l2 3.7`,
  chakra: `${ring(12, 12, 8.8)}${ring(12, 12, 2)}M12 3.2V10M12 14v6.8M3.2 12H10M14 12h6.8M5.8 5.8l4.8 4.8M13.4 13.4l4.8 4.8M18.2 5.8l-4.8 4.8M10.6 13.4l-4.8 4.8`,
  waves: 'M2.7 8.2c2.3-2.2 4.6-2.2 6.9 0s4.6 2.2 6.9 0c1.5-1.5 3.1-2 4.8-1.5M2.7 13.2c2.3-2.2 4.6-2.2 6.9 0s4.6 2.2 6.9 0c1.5-1.5 3.1-2 4.8-1.5M2.7 18.2c2.3-2.2 4.6-2.2 6.9 0s4.6 2.2 6.9 0c1.5-1.5 3.1-2 4.8-1.5',
  drop: 'M12 3.3c3.8 4.3 6 7.6 6 10.8a6 6 0 0 1-12 0c0-3.2 2.2-6.5 6-10.8zM9.1 14.4a3 3 0 0 0 2.6 2.8',
  dove: `M2.9 19.4c2.7.1 4.6-.6 6-2.2 5.6.5 9.2-2.6 9.6-8.2L21 6.9l-2.8-.9a2.9 2.9 0 0 0-5.3 1.6v1.7C9.4 9.4 6.6 7.6 5 4.4c-1.5 3.9-.2 7.6 3.1 9.5-1.3 2.4-3 4.2-5.2 5.5z${dot(15.9, 7.6)}`,
  boat: 'M2.8 15.6h18.4c-1 3-3.4 4.8-6.8 4.8H9.6c-3.4 0-5.8-1.8-6.8-4.8zM12.6 15.6V3.2c4 2 6.3 5.2 6.8 9.6h-6.8M10 12.8H5.4c.5-2.9 2-5.2 4.6-6.8z',
  pick: 'M4.4 20.4L14.6 9.2M7.6 4.2c5.4-.2 10.2 3.1 12.2 8.4-1.7-2-3.4-3.3-5.2-4C12.7 7.3 10.5 5.8 7.6 4.2z',
  barrel: 'M6.2 4.3h11.6c1.5 5.1 1.5 10.3 0 15.4H6.2c-1.5-5.1-1.5-10.3 0-15.4zM5.3 9h13.4M5.3 15h13.4',
  bag: 'M3.3 8h17.4v11.8H3.3zM8.8 8V4.8h6.4V8M3.3 12.8h17.4M12 11.6v2.5',
  crown: `M4.7 19.8L3 8.2l5 3.9L12 4.5l4 7.6 5-3.9-1.7 11.6zM5.2 16.4h13.6`,
  bat: `M20.6 3.4L16.7 7.3M13.9 6.3l3.8 3.8-8.7 8.7a2.7 2.7 0 0 1-3.8-3.8z${ring(17.9, 18, 2.1)}`,
  film: 'M3.5 10.3h17v9.9h-17zM3.5 10.3L2.9 6.8l16.7-2.9.6 3.5zM8 5.9l2.6 3.1M13.2 5l2.6 3.1',
  cup: 'M7.4 3.9h9.2v5.5a4.6 4.6 0 0 1-9.2 0zM7.4 5.5H4c.1 3 1.4 4.7 3.8 5M16.6 5.5H20c-.1 3-1.4 4.7-3.8 5M12 14v3.2M8.3 20.4c.2-2 1.5-3.2 3.7-3.2s3.5 1.2 3.7 3.2z',
  stadium: 'M2.9 20.4h18.2M4.4 20.4v-5.8c0-1.6 3.4-2.9 7.6-2.9s7.6 1.3 7.6 2.9v5.8M5.9 12.6V4.2M18.1 12.6V4.2M3.6 4.2h4.6M15.8 4.2h4.6M9.6 20.4v-2.6a2.4 2.2 0 0 1 4.8 0v2.6',
  cap: 'M12 4.8L2.6 9.4 12 14l9.4-4.6zM6.4 11.4v5.2c3.1 2.5 8.1 2.5 11.2 0v-5.2M21.4 9.4v5.8',
  bowl: 'M2.9 11.6h18.2c-.1 4.3-2.6 7.7-6.3 8.9H9.2c-3.7-1.2-6.2-4.6-6.3-8.9zM8.3 8.4c-1.2-1.7 1.2-2.8 0-4.7M12.3 8.4c-1.2-1.7 1.2-2.8 0-4.7M16.3 8.4c-1.2-1.7 1.2-2.8 0-4.7',
  spool: 'M6 3.9h12M6 20.1h12M8 3.9v16.2M16 3.9v16.2M8 9l8-1.9M8 13l8-1.9M8 17l8-1.9M16 18.2c2.8.2 4.5-.8 4.5-3',
  globe: `${ring(12, 12, 8.8)}M3.2 12h17.6M12 3.2c-4.7 5-4.7 12.6 0 17.6 4.7-5 4.7-12.6 0-17.6z`,
  flame: 'M12 20.9c-4.1 0-6.7-2.5-6.7-6.2 0-4.6 4.8-5.7 5-11.7 4.2 2.4 8.4 6.8 8.4 11.7 0 3.7-2.6 6.2-6.7 6.2zM12 20.9c-1.7 0-2.8-1.1-2.8-2.7 0-1.9 1.9-2.5 2.8-4.7.9 2.2 2.8 2.8 2.8 4.7 0 1.6-1.1 2.7-2.8 2.7z',
  dunes: `M2.7 15c3.5-4.3 7-4.3 10.3 0M10.8 12.7c3.1-2.3 6.7-1.5 10.5 2.3M4.5 19.7c3.9-2.5 8.2-2.5 13 0${ring(16.8, 6.2, 2.3)}`,
  storm: 'M7.3 13.2a4 4 0 0 1-.4-8 5.3 5.3 0 0 1 10.2 1.2 3.5 3.5 0 0 1 .2 6.8M12.9 10.5l-3.3 5.2h4.2l-2.3 5',
  mist: 'M4 7.5h11M18.4 7.5h1.9M3.2 12h2.5M9.2 12h11.6M4.8 16.5h9.4M17.7 16.5h2.5',
  volcano: 'M2.9 20.4L9 10.6h6l6.1 9.8zM9 10.6c1 1.7 2 1.7 3 .6 1-1.1 2-1.1 3-.6M12 7.5V3.2M8.4 6.7L6.9 4.5M15.6 6.7l1.5-2.2',
  swords: 'M3.8 3.8l12.7 12.7M20.2 3.8L7.5 16.5M14 19l5-5M10 19l-5-5M16.9 16.9l3.4 3.4M7.1 16.9l-3.4 3.4',
  factory: `M3.2 20.4V9.6l5.5 3.7V9.6l5.5 3.7V3.8h6.6v16.6z${dot(7, 16.8)}${dot(12, 16.8)}${dot(17, 16.8)}`,
  setsquare: 'M4 20.2V4.3l15.9 15.9zM7.9 16.3v-3.1l3.1 3.1z',
  bars: 'M3 20.5h18M5.9 20.5v-7.3M12 20.5V4.2M18.1 20.5V9.3',
  tile: 'M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z',
  city6: `M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z${ring(12, 12, 2.6)}`,
  diamond: 'M12 5.2l6.8 6.8-6.8 6.8L5.2 12z',
  palette: `M12 3.4c-5 0-8.8 3.8-8.8 8.6s3.8 8.6 8.5 8.6c1.7 0 2.1-1.2 1.5-2.3-.7-1.3 0-2.8 1.6-2.8h2.6c2 0 3.4-1.4 3.4-3.4 0-4.9-3.9-8.7-8.8-8.7z${dot(7.6, 12)}${dot(9.8, 8)}${dot(14.4, 7.7)}`,
  map: 'M3.3 6.1L9 4l6 2.1L20.7 4v13.9L15 20l-6-2.1L3.3 20zM9 4v13.9M15 6.1V20',
  // the site's own mark: the tile with the eight-pointed star in it
  mark: 'M12 2.2l8.5 4.9v9.8L12 21.8l-8.5-4.9V7.1zM8.7 8.7h6.6v6.6H8.7zM12 7.3l4.7 4.7-4.7 4.7L7.3 12z',
} as const;

export type IconName = keyof typeof DRAWN;

/** An icon as markup. It takes the size and the colour of the text around it and is silent to screen readers, whose
 *  words come from the control it stands in; `label` is for the rare icon that stands for words by itself. */
export function icon(name: IconName, label?: string): string {
  const say = label ? `role="img" aria-label="${label.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)}"` : 'aria-hidden="true"';
  return `<svg class="i" viewBox="0 0 24 24" ${say} focusable="false"><path d="${DRAWN[name]}"/></svg>`;
}

/** the same drawing for a canvas: stroke it at 1.7 on a 24 grid with round ends */
export function iconPath(name: IconName): Path2D { return new Path2D(DRAWN[name]); }

const EMOJI: Record<string, IconName> = {};
const add = (name: IconName, chars: string) => { for (const c of chars.split(' ')) EMOJI[c] = name; };
add('close', '✕ ✖ × ❌'); add('menu', '☰'); add('play', '▶ ►'); add('pause', '❚❚ ⏸'); add('down', '▾ ▼'); add('up', '▴ ▲');
add('arrow', '→ ➜'); add('back', '←'); add('out', '↗'); add('check', '✓ ✔ ✅'); add('swap', '⇄ ⇆'); add('again', '↻ ↺ 🔄 🔁'); add('home', '⌂ 🏠');
add('search', '🔎 🔍'); add('pin', '📍 📌'); add('share', '⤴ 📤'); add('send', '✈️‍ 📨'); add('copy', '⧉ 📋'); add('save', '⬇ 💾 📥');
add('sound', '🔊 🔉 🔈'); add('mute', '🔇'); add('music', '🎵 🎶 ♪ ♫ 🥁'); add('help', '❓ ❔ ℹ'); add('warning', '⚠'); add('star', '★ ⭐ 🌟 ☆');
add('keys', '⌨'); add('tag', '🏷'); add('jaali', '◈'); add('layers', '🗂'); add('map', '🗺 🗾'); add('land', '⛰ 🏞'); add('peak', '🏔 🗻');
add('hourglass', '⏳ ⌛ 🕰'); add('rain', '🌧 🌦 🌤 ☁'); add('canopy', '☔ ⛱'); add('storm', '⛈ 🌩'); add('mist', '🌫 💨'); add('flag', '🏳 🚩 🏴 🎌');
add('people', '👥 👪'); add('advisor', '👤 🧑 👨 👩 👳'); add('faith', '🕌 🛕 🕉 🙏 ⛪ 🕍 ☪ ✝ ☸ 🛐 📿'); add('lamp', '🕯 🪔'); add('bulb', '💡 🎲');
add('book', '📖 📕 📘'); add('books', '📚'); add('scroll', '📜 📃'); add('coin', '🪙 💵 💴'); add('purse', '💰 💸'); add('gem', '💎'); add('hammer', '⚒ 🔨 🛠');
add('grain', '🌾 🌽 🍚'); add('microscope', '🔬 🧪'); add('telescope', '🔭 🛰'); add('mask', '🎭'); add('lotus', '🌺 🪷 🌸'); add('heat', '🌡'); add('banyan', '🌲 🌳 🌴 🏕');
add('leaf', '🌿 🍃 🌱 🍵'); add('paw', '🐾 🐅 🐯 🐘 🦏 🐆 🦁'); add('speech', '🗣 💬'); add('scales', '⚖'); add('woman', '♀'); add('city', '🏙 🏢 🌆 🌇'); add('houses', '🏘 🏡 🏚');
add('compass', '🧭'); add('heart', '❤ ♥'); add('night', '🌃 🌙 🌌'); add('bolt', '⚡'); add('engine', '🚂 🚆 🚉 🛤'); add('tremor', '💥'); add('cyclone', '🌀');
add('pen', '✍ ✒ 🖋 📝 ✏'); add('pot', '🏺 🫖'); add('monument', '🏛 🏰 🏯 🗿'); add('arch', '🏗'); add('khatam', '✨ ✦ 💫 🎉'); add('anchor', '⚓ 🚢'); add('plane', '✈ 🛫');
add('rocket', '🚀'); add('shield', '🛡 🎖'); add('wheel', '🎡 🎢'); add('chakra', '⚙'); add('waves', '🌊'); add('drop', '🚰 💧'); add('dove', '🕊'); add('boat', '⛵ 🛶');
add('pick', '⛏'); add('barrel', '🛢'); add('bag', '💼'); add('crown', '👑'); add('bat', '🏏'); add('film', '🎬 🎥 📽'); add('cup', '🏆 🏅 🥇'); add('stadium', '🏟');
add('cap', '🎓 🏫'); add('bowl', '🍛 🍲 🍜 🥘'); add('spool', '🧵 🧶 🪡'); add('globe', '🌍 🌏 🌎 🌐'); add('flame', '🔥'); add('dunes', '🏜'); add('volcano', '🌋'); add('swords', '⚔ 🗡');
add('setsquare', '📐 📏'); add('bars', '📊 📈'); add('tile', '⬡'); add('city6', '⬢'); add('diamond', '◆ 🔷 🔶'); add('palette', '🎨'); add('factory', '🏭');

/** the drawing for an emoji a data file or an older line of code names; `fallback` when it is one nobody has drawn */
export function iconFor(emoji: string | null | undefined, fallback: IconName = 'star'): string {
  const k = String(emoji || '').replace(/[\uFE0E\uFE0F]/g, '').trim();
  return icon(EMOJI[k] || fallback);
}

/** the same as a name, for the signs drawn on the map */
export function signName(emoji: string | null | undefined, fallback: IconName = 'khatam'): IconName { return EMOJI[String(emoji || '').replace(/[\uFE0E\uFE0F]/g, '').trim()] || fallback; }

/** a wonder's sign: what the file names, except where it has one sign for four different things */
export function wonderSign(w: { icon?: string | null; category?: string | null }): IconName {
  const c = w.category || '';
  return /park/i.test(c) ? 'banyan' : /research/i.test(c) ? 'cap' : /film/i.test(c) ? 'film' : /museum/i.test(c) ? 'pot' : signName(w.icon);
}

// ---------------------------------------------------------------- showing them
/** what gets drawn: any pictograph, plus the plain signs used as buttons; not letters, digits, © or ™ */
const SIGN = /(?:❚❚|[✕✖×☰▶▾▼▴▲→←↗✓✔⇄⇆↻↺⌂⤴⧉⬇♪♫★☆◈◆⬡⬢⏳⌛⌨⚠❓♀☔✨✦]|(?![\d#*©®™●•↑↓⇔])\p{Extended_Pictographic})[\uFE0E\uFE0F]?/u;
const SIGNS = new RegExp(SIGN.source, 'gu');
/** the films and the first screen have a look of their own; what is typed, and pictures, stay as they are */
const LEAVE = 'script,style,textarea,select,title,svg,canvas,#loading,[data-plain],'
  + ['[class^="ix-"]', '[class^="ob-"]', '[class*=" ix-"]', '[class*=" ob-"]'].map((c) => `${c}:not(html):not(body):not(#app)`).join(','); // (the page itself wears such a class while a film runs)

function draw(t: Text) {
  const s = t.data;
  if (!SIGN.test(s)) return;
  const p = t.parentElement;
  if (!p || p.closest(LEAVE)) return;
  const holder = document.createElement('template');
  // × between numbers is arithmetic, not a cross
  const html = s.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;')).replace(SIGNS, (m) => (m === '×' && s.trim() !== '×' ? m : iconFor(m)));
  if (!html.includes('<svg')) return;
  holder.innerHTML = html;
  // a sign that is all an element says keeps its meaning for screen readers through the element's title
  const only = !s.replace(SIGNS, '').trim() && !p.closest('button,a,[role="button"],[aria-hidden]') && p.childNodes.length === 1 && p.title;
  if (only) { p.setAttribute('role', 'img'); p.setAttribute('aria-label', p.title); }
  t.replaceWith(holder.content);
}

/** draw every sign inside `root` */
export function dressIcons(root: Node) {
  if (root.nodeType === 3) { draw(root as Text); return; }
  if (root.nodeType !== 1 || (root as Element).closest(LEAVE) || !SIGN.test(root.textContent || '')) return;
  const w = document.createTreeWalker(root, 4 /* text */), all: Text[] = [];
  while (w.nextNode()) all.push(w.currentNode as Text);
  for (const t of all) draw(t);
}

/** and keep doing it for whatever is added later: this runs before the browser paints, so no emoji is ever seen */
export function watchIcons(root: Element) {
  dressIcons(root);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') dressIcons(m.target);
      else for (const n of m.addedNodes) if (n.isConnected) dressIcons(n);
    }
  }).observe(root, { subtree: true, childList: true, characterData: true });
}
