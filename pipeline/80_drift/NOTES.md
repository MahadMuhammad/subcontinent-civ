# 80_drift: data for the continental-drift intro film

`make_drift_hexes.py` writes `app/public/intro/drift.json`, the data the continental-drift prologue of every intro
film draws (`app/src/ui/intro/drift.ts`). The trailer's hook cut draws the same film (`civ.driftFrame`).

```bash
bash pipeline/run_all.sh drift                       # or: python3 pipeline/80_drift/make_drift_hexes.py
python3 pipeline/80_drift/make_drift_hexes.py --debug drift_debug.png   # also writes a contact sheet of key poses
```

## Inputs

| Input | Where it comes from | Licence |
|---|---|---|
| `data/raw/naturalearth/ne_10m_admin_0_countries/` | Natural Earth 1:10m admin-0 countries. Downloaded by `pipeline/00_grid.py` (the `grid` stage). | Public domain |
| `data/raw/bluemarble/earth-blue-marble.jpg` (4096×2048, equirectangular), `earth-topology.png` (2048×1024 grayscale relief), `earth-water.png` (1600×800 water mask) | NASA Visible Earth "Blue Marble" (NASA Earth Observatory). **Manual download**, see below. | Public domain (NASA imagery). Credit: "Blue Marble imagery: NASA Earth Observatory". |
| `app/public/data/hexes.json`, `meta.json` | The app data (`pipeline/90_build_app.py`, the `app` stage) | See `DATA_LICENSE.md` |

`data/raw/` is git-ignored, so the Blue Marble textures are not in the repository.

### Getting the Blue Marble textures

The NASA host (`eoimages.gsfc.nasa.gov`) reset connections from the build environment, so the three files were
taken from the npm package `three-globe@2.31.1` (MIT), directory `package/example/img/`, which redistributes the
NASA images unchanged. Either source works:

```bash
mkdir -p data/raw/bluemarble && cd data/raw/bluemarble
curl -sL https://registry.npmjs.org/three-globe/-/three-globe-2.31.1.tgz | tar xz --strip-components=3 \
  package/example/img/earth-blue-marble.jpg package/example/img/earth-topology.png package/example/img/earth-water.png
```

Original source: <https://visibleearth.nasa.gov/collection/1484/blue-marble>.

## Method (short)

* The world outside the Indian plate (Africa with Madagascar, Arabia, Eurasia, South-East Asia) is hexed from
  Natural Earth on a coarse 72 km grid in the app's Albers plane; each hex's terrain class comes from the Blue
  Marble colours and relief.
* The Indian slab is the app's own land hexes aggregated onto the coarse grid, with the app's terrain, features and
  relief, so the film resolves into the real map at the end.
* Plate motion is simplified: Africa and Eurasia stay fixed; India, Antarctica and Australia move as rigid blocks,
  with keyframes kept from the trailer's earlier photoreal globe (`trailer/drift/make_drift.py`; Gondwana fit after
  Reeves 2014 and Seton et al. 2012, positions after USGS "This Dynamic Earth"). India docks into its present-day
  outline; Greater India and crustal shortening are not modelled. The docstring of `make_drift_hexes.py` has the
  details.

## Credits

Shown in README.md, DATA_LICENSE.md, the guide and on the hook trailer's end card: "Blue Marble imagery: NASA Earth
Observatory" (public domain); outlines from Natural Earth (public domain).
