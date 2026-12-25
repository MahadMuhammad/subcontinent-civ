# Baked light: notes

Three small pictures give the map light that would be far too slow to compute in a browser. They are made once, here,
and only drawn there (`app/src/map/light.ts`).

| file | content | size | drawn with |
|---|---|---|---|
| `app/public/light/day.webp` | sun, cast shadows, open sky, two bounces; 50 % grey = flat open ground | 1812 x 1752, 136 KB | `hard-light` |
| `app/public/light/snow.webp` | lasting snow, colour with opacity | 1244 x 528, 19 KB | `source-atop` |
| `app/public/light/night.webp` | light of the cities and its spill, colour with opacity; fetched only when it is dark | 1760 x 2064, 174 KB | `source-atop` |

2 km per pixel in the map's own plane (Albers, as `pipeline/lib/hexgrid.py`). Frames: `app/src/map/light-frames.ts`, written
by the bake.

## Run
```
python3 pipeline/85_light/01_dem.py                    # 597 range reads, about 1 min
python3 pipeline/85_light/02_ground.py                 # about 1 min
nice -n 19 python3 pipeline/85_light/03_bake.py        # 2 threads, 4 to 5 min, about 4 GB
python3 pipeline/85_light/03_bake.py --encode          # only the look (contrast, colour, quality), 20 s
```
Needs `numba` and `Pillow` besides `requirements.txt`. `02_ground.py` reads the night-light file fetched by
`pipeline/20_people/03_nightlights.py`, `data/interim/terrain/hex_terrain.parquet` and the Blue Marble picture described in
`data/raw/bluemarble/NOTES.md`. Working arrays go to `data/interim/light/cache/` (not kept in git).

## Sources
| what | source | licence |
|---|---|---|
| heights | Copernicus DEM GLO-90, AWS open data, read at 1/240 degree and averaged into 0.67 km cells | Copernicus DEM licence, attribution |
| lasting snow | ESA WorldCover 2021 v200, share per hex (`lc_snow`) | CC BY 4.0 |
| ground colour for the bounce | NASA Blue Marble, 0.09 degree | public domain |
| city light | NPP-VIIRS-like V2, 2024, about 500 m (Chen et al., doi:10.7910/DVN/YGIVCD) | CC0 |

## Method, and what is not literal
* **Heights are exaggerated**, about 6 times at 200 m, 3 at 1,500 m, 2 at 5,000 m, as on any relief map. No ridge is
  invented: everything visible is in the heights. Finer detail than 2 km is not there and is not suggested.
* **The lamp turns.** The base bearing is 328 degrees. Where land at a scale of 100 km faces away from it (above all the
  southern face of the Himalaya) it turns by up to 62 degrees, to about west at the most. The sun is never really there.
* **Exposure adapts**: 55 % of the average loss of light over 22 km is given back, and the shape of whole ranges is added
  from the same lamp on smoothed land, so that they read from afar.
* **Sky and bounce**: 16 directions, distances to 37 km; the light of the terrain in view is gathered twice.
* **Snow** keeps the measured share of each 20 km hex and is put on its highest ground first. It is a downscaling, not an
  observation of each ridge (mean height of the result 5,370 m, lowest twentieth below 4,620 m).
* **Night**: the lamps are only the measured lights. The spill (to 37 km, weaker with distance, blocked by ridges except for
  12 % that comes over in the air) is modelled. Brightness is on a logarithmic scale, so small towns can be seen.

## Checks
* Rivers against heights: of 5,089 river points above 800 m, the mean height is lowest at zero shift (tested in steps of 2 km to 10 km in
  every direction), so valleys and drawn rivers agree to within one pixel.
* Neighbouring tiles overlap identically (mean difference below 0.02 of 255 levels, from glyphs).

A better result at close zoom would need a sharper picture, not a better source: GLO-90 already holds 20 times the detail
used, and GLO-30 is open too. Sharper pictures cost memory on phones, which is why this stops at 2 km.
