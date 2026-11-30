// Civ district / great-people / hazard icon vocabulary (emoji are rendered with Noto Color Emoji).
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
