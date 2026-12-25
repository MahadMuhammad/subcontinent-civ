// Written by pipeline/85_light/03_bake.py: where each light picture lies on the map (km, north up).
export const LIGHT_FRAMES = {
  "day": {
    "x0": -1942.0,
    "y1": 1918.0,
    "km": 2.0,
    "w": 1812,
    "h": 1752
  },
  "night": {
    "x0": -1942.0,
    "y1": 1838.0,
    "km": 2.0,
    "w": 1760,
    "h": 2064
  },
  "snow": {
    "x0": -806.0,
    "y1": 1918.0,
    "km": 2.0,
    "w": 1244,
    "h": 528
  }
} as const;
