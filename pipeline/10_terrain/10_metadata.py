"""Write data/interim/terrain/columns.json (column dictionary for the terrain outputs)."""
import json
import importlib
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import OUT  # noqa: E402

T = importlib.import_module("09_classify").THRESH
DEM, WC, CLIM, HR, NE = ["copernicus_dem_glo90"], ["esa_worldcover_2021"], ["worldclim_2_1"], ["hydrorivers_v10"], ["naturalearth_10m"]


def c(label, unit, desc, sources, year=None):
    return {"label": label, "unit": unit, "desc": desc, "year": year, "sources": sources}


LC = {"tree": "Tree cover", "shrub": "Shrubland", "grass": "Grassland", "crop": "Cropland",
      "built": "Built-up", "bare": "Bare / sparse vegetation", "snow": "Snow and ice",
      "water": "Permanent water bodies (incl. sea)", "wetland": "Herbaceous wetland",
      "mangrove": "Mangroves", "moss": "Moss and lichen"}
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

cols = {
    "hex_id": c("Hex id", "", "Axial q_r grid id (see CONTRACT.md)", []),
    "elev_mean_m": c("Mean elevation", "m", "Mean of ~360 m block means of Copernicus GLO-90 DSM inside the hex (0 over sea; DSM = top of canopy/buildings).", DEM, 2021),
    "elev_min_m": c("Min elevation", "m", "Minimum 90 m DEM pixel in hex.", DEM, 2021),
    "elev_max_m": c("Max elevation", "m", "Maximum 90 m DEM pixel in hex (90 m smoothing: Everest hex = 8726 m vs 8849 m true summit).", DEM, 2021),
    "elev_std_m": c("Ruggedness (elevation std)", "m", "Standard deviation of ~360 m block-mean elevations inside the hex.", DEM, 2021),
    "slope_mean_deg": c("Mean slope", "deg", "Mean slope computed at 90 m resolution.", DEM, 2021),
    "dem_n_samples": c("DEM samples", "count", "Number of ~360 m DEM blocks aggregated (0 = no DEM tile, open sea).", DEM, 2021),
    "lc_n_px": c("Land-cover samples", "count", "Number of ~320 m WorldCover overview pixels in hex (0 = outside WorldCover tiles).", WC, 2021),
    "temp_mean_c": c("Mean annual temperature", "°C", "WorldClim bio1, 1970-2000 normal, mean of 2.5' pixels.", CLIM, 1985),
    "temp_max_warm_c": c("Max temp of warmest month", "°C", "WorldClim bio5 (mean daily max of the warmest month).", CLIM, 1985),
    "temp_min_cold_c": c("Min temp of coldest month", "°C", "WorldClim bio6 (mean daily min of the coldest month).", CLIM, 1985),
    "precip_mm": c("Annual precipitation", "mm", "WorldClim bio12. Interpolated normals smooth extremes (Mawsynram hex ~6800 mm vs ~11,800 mm gauge).", CLIM, 1985),
    "precip_seasonality": c("Precipitation seasonality", "CV %", "WorldClim bio15: coefficient of variation of monthly precipitation.", CLIM, 1985),
    "monsoon_share": c("Monsoon share of rain", "0-1", "Share of annual precipitation falling June-September (WorldClim monthly normals).", CLIM, 1985),
    "precip_wettest_month_mm": c("Wettest month precip", "mm", "Max of 12 monthly normals.", CLIM, 1985),
    "precip_driest_month_mm": c("Driest month precip", "mm", "Min of 12 monthly normals.", CLIM, 1985),
    "climate_filled": c("Climate gap-filled", "bool", "True when the hex had no WorldClim pixel (open sea, tiny atolls) and climate values were copied from the nearest hex with data (<300 km).", CLIM),
    "dist_coast_km": c("Distance to coast", "km", "Distance from hex centre to nearest Natural Earth 10m coastline (land + minor islands).", NE),
    "has_reef": c("Reef", "bool", "Hex intersects a Natural Earth 10m reef line (only Maldives & Lakshadweep atoll rims are mapped by NE).", NE),
    "region_name": c("Natural region", "", "Most specific Natural Earth 10m geography-region polygon covering the hex centre or >=25% of the hex (e.g. Thar Desert, Western Ghats, Sundarbans).", NE),
    "region_type": c("Natural region type", "", "Natural Earth FEATURECLA of region_name (Range/mtn, Desert, Plateau, Plain, Delta, ...).", NE),
    "region_broad": c("Broad natural region", "", "Least specific such NE region (e.g. Himalayas, Ganges Plain, Deccan Plateau).", NE),
    "marine_name": c("Sea name", "", "Most specific Natural Earth marine polygon containing the hex centre (nearest for water hexes otherwise); set for any hex whose centre is at sea, null for lakes.", NE),
    "river_dis_max_cms": c("Max river discharge", "m³/s", "Max long-term average discharge (DIS_AV_CMS) of HydroRIVERS reaches (>=1 m³/s) crossing the hex.", HR, 2019),
    "river_ord_max": c("Max Strahler order", "", "Max Strahler stream order (ORD_STRA) of reaches in hex.", HR, 2019),
    "river_ord_clas_min": c("River class", "", "Min HydroRIVERS ORD_CLAS in hex (1 = main stem reaching the sea, 2 = its tributaries, ...).", HR, 2019),
    "river_name": c("River", "", "Name of the highest-discharge named reach in the hex (names attached to HydroRIVERS main stems by seed tracing; see NOTES.md).", HR + NE, 2019),
    "has_major_river": c("Major river", "bool", "river_dis_max_cms >= 150 m³/s (same threshold as lines_rivers.geojson unnamed reaches).", HR, 2019),
    "aridity_dm": c("De Martonne aridity index", "", "precip_mm / (temp_mean_c + 10). <10 arid, 10-20 semi-arid, 20-30 sub-humid, >30 humid.", CLIM, 1985),
    "civ_terrain": c("Civ terrain", "", "Proposed terrain: grassland / plains / desert / tundra / snow (land); coast / ocean / lake (water). Rules in NOTES.md.", DEM + WC + CLIM),
    "civ_relief": c("Civ relief", "", "flat / hills / mountains from elevation std & range. Rules in NOTES.md.", DEM),
    "civ_feature": c("Civ feature", "", "forest / jungle / marsh / mangrove / floodplains / oasis / glacier / reef / none. Rules in NOTES.md.", DEM + WC + CLIM + HR + NE),
    "appeal_natural": c("Natural appeal", "-2..+4", "Civ-VI-style appeal inputs: +1 mountain in/adjacent, +1 coastal (or >15% water), +1 forest/jungle/mangrove/glacier, +1 adjacent lake/reef, -1 marsh/floodplains, -1 built-up >25%. Land only.", DEM + WC + NE),
    "is_coastal_land": c("Coastal land", "bool", "Land hex adjacent to a grid water hex.", []),
}
for k, v in LC.items():
    cols[f"lc_{k}"] = c(f"Land cover: {v}", "share 0-1", f"Share of WorldCover 2021 pixels (~320 m overview sample) in the hex classed '{v}'. Shares are of all valid pixels, so coastal hexes include sea in lc_water.", WC, 2021)
for i, m in enumerate(MONTHS, 1):
    cols[f"precip_{i:02d}_mm"] = c(f"Precipitation {m}", "mm", f"WorldClim 2.1 monthly precipitation normal for {m}.", CLIM, 1985)

df = pd.read_parquet(OUT / "hex_terrain.parquet")
missing = [x for x in df.columns if x not in cols]
assert not missing, missing
lines = {
    "name": c("River name", "", "Name attached by seed tracing (null for unnamed major reaches).", HR + NE),
    "main_riv": c("HydroRIVERS main river id", "", "MAIN_RIV of the reaches (id of the most downstream reach of the basin).", HR, 2019),
    "dis_max_cms": c("Max discharge", "m³/s", "Max DIS_AV_CMS along the feature.", HR, 2019),
    "dis_mouth_cms": c("Discharge at downstream end", "m³/s", "DIS_AV_CMS of the most downstream reach of the feature.", HR, 2019),
    "ord_stra_max": c("Max Strahler order", "", "", HR, 2019),
    "length_km": c("Length", "km", "Sum of reach lengths.", HR, 2019),
    "n_reaches": c("Reaches", "count", "", HR, 2019),
    "source": c("Source", "", "", HR),
}
out = {"hex_terrain.parquet": {k: cols[k] for k in df.columns},
       "lines_rivers.geojson": lines}
json.dump(out, open(OUT / "columns.json", "w"), indent=1, ensure_ascii=False)
json.dump(T, open(OUT / "civ_thresholds.json", "w"), indent=1)
print("wrote columns.json with", len(df.columns), "hex columns")
