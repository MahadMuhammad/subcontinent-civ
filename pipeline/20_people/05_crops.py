"""Agriculture per hex.

A) MapSPAM 2010 v2r0 (IFPRI, Harvard Dataverse doi:10.7910/DVN/PRFF8V), 5 arc-min, all
   technologies (_A): production (t) and harvested area (ha) for 42 crops, plus total value of
   production (VP_CROP, international $ at 2004-06 average prices).  SPAM 2020 (doi:10.7910/
   DVN/SWPENT) sits behind a mandatory Dataverse guestbook (name/e-mail form) and could not be
   fetched by the automated pipeline -> see NOTES.md.
   Per-crop value: SPAM only publishes the all-crop VoP, so the per-crop international prices
   are recovered by non-negative least squares of VP_CROP on the 42 production layers over all
   South-Asian pixels (SPAM uses one global price per crop, so the fit is ~exact).
B) CROPGRIDS v1.07 (Tang et al. 2024, ~2020, 0.05°, mirrored on geodata.ucdavis.edu):
   harvested area (ha) for spices / plantation / luxury crops that SPAM lumps together
   (jute, pepper, cardamom, chillies, ginger, turmeric (spices nes), areca, cashew, rubber,
   mango, dates, apples, mustard...).
"""
from __future__ import annotations

import json

import numpy as np
import pandas as pd

from _common import H, RAW, OUT, SubpixelMapper, grid, read_window_4326, save_part

SPAM = RAW / "mapspam2010"
SPAM_FILES = {  # dataverse file ids (doi:10.7910/DVN/PRFF8V)
    "ReadMe_v2r0_Global.txt": 3984174,
    "spam2010v2r0_global_prod.geotiff.zip": 3985009,
    "spam2010v2r0_global_harv_area.geotiff.zip": 3985008,
    "spam2010v2r0_global_val_prod_agg.geotiff.zip": 3985011,
}
CG = RAW / "cropgrids"
CG_URL = "https://geodata.ucdavis.edu/geodata/crops/cropgrids/CROPGRIDSv1.07_{c}.nc"

CROPS = {  # SPAM code -> output name
    "whea": "wheat", "rice": "rice", "maiz": "maize", "barl": "barley", "pmil": "pearl_millet",
    "smil": "small_millet", "sorg": "sorghum", "ocer": "other_cereals", "pota": "potato",
    "swpo": "sweet_potato", "yams": "yams", "cass": "cassava", "orts": "other_roots", "bean": "beans",
    "chic": "chickpea", "cowp": "cowpea", "pige": "pigeonpea", "lent": "lentil", "opul": "other_pulses",
    "soyb": "soybean", "grou": "groundnut", "cnut": "coconut", "oilp": "oil_palm", "sunf": "sunflower",
    "rape": "rapeseed_mustard", "sesa": "sesame", "ooil": "other_oilcrops", "sugc": "sugarcane",
    "sugb": "sugarbeet", "cott": "cotton", "ofib": "other_fibres_jute", "acof": "arabica_coffee",
    "rcof": "robusta_coffee", "coco": "cocoa", "teas": "tea", "toba": "tobacco", "bana": "banana",
    "plnt": "plantain", "trof": "tropical_fruit", "temf": "temperate_fruit", "vege": "vegetables",
    "rest": "rest_of_crops",
}
GROUPS = {"millet": ["pmil", "smil"], "coffee": ["acof", "rcof"],
          "pulses": ["bean", "chic", "cowp", "pige", "lent", "opul"],
          "cereals": ["whea", "rice", "maiz", "barl", "pmil", "smil", "sorg", "ocer"]}
# CROPGRIDS crops (file name -> output column suffix)
CG_CROPS = {"tea": "tea", "coffee": "coffee", "jute": "jute", "jutelikefiber": "jute_like_fibre",
            "pepper": "black_pepper", "nutmeg": "cardamom_nutmeg", "chilleetc": "chillies",
            "ginger": "ginger", "spicenes": "spices_other_turmeric", "aniseetc": "cumin_coriander_anise",
            "cinnamon": "cinnamon", "clove": "clove", "areca": "areca", "cashew": "cashew",
            "rubber": "rubber", "mango": "mango", "coconut": "coconut", "banana": "banana",
            "date": "date_palm", "apple": "apple", "citrusnes": "citrus_other", "orange": "orange",
            "tobacco": "tobacco", "sugarcane": "sugarcane", "cotton": "cotton", "rice": "rice",
            "wheat": "wheat", "mustard": "mustard", "rapeseed": "rapeseed", "millet": "millet",
            "sorghum": "sorghum", "maize": "maize", "chickpea": "chickpea", "lentil": "lentil",
            "pigeonpea": "pigeonpea", "potato": "potato", "onion": "onion", "groundnut": "groundnut",
            "soybean": "soybean", "sesame": "sesame", "vanilla": "vanilla", "silk": None}
SCOPE_BBOX = (60.0, 5.0, 98.0, 37.5)   # pixels used for the price regression


def fetch_inputs():
    for f, fid in SPAM_FILES.items():
        H.fetch(f"https://dataverse.harvard.edu/api/access/datafile/{fid}", SPAM / f, min_bytes=1000)
    for c, name in CG_CROPS.items():
        if name:
            H.fetch(CG_URL.format(c=c), CG / f"CROPGRIDSv1.07_{c}.nc", min_bytes=10_000)


def spam_layer(var, code):
    zipf = {"P": "spam2010v2r0_global_prod.geotiff.zip", "H": "spam2010v2r0_global_harv_area.geotiff.zip"}[var]
    return read_window_4326(f"/vsizip/{SPAM / zipf}/spam2010V2r0_global_{var}_{code.upper()}_A.tif")


def main():
    fetch_inputs()
    g = grid()
    n = len(g)
    codes = list(CROPS)
    P = {}; Hh = {}
    T = None
    for c in codes:
        P[c], T = spam_layer("P", c)
        Hh[c], _ = spam_layer("H", c)
    vp, Tv = read_window_4326(f"/vsizip/{SPAM / 'spam2010v2r0_global_val_prod_agg.geotiff.zip'}/spam2010V2r0_global_V_agg_VP_CROP_A.tif")
    assert vp.shape == P["rice"].shape and np.allclose([T.c, T.f], [Tv.c, Tv.f])

    # ---- recover per-crop international prices (I$/t) by NNLS ------------------------
    from scipy.optimize import nnls
    h, w = vp.shape
    lon = T.c + T.a * (np.arange(w) + 0.5); lat = T.f + T.e * (np.arange(h) + 0.5)
    LON, LAT = np.meshgrid(lon, lat)
    sel = (np.nan_to_num(vp) > 0) & (LON > SCOPE_BBOX[0]) & (LON < SCOPE_BBOX[2]) & (LAT > SCOPE_BBOX[1]) & (LAT < SCOPE_BBOX[3])
    X = np.stack([np.nan_to_num(P[c][sel]) for c in codes], 1)
    y = vp[sel]
    price, resid = nnls(X, y)
    fit = X @ price
    r2 = 1 - ((y - fit) ** 2).sum() / ((y - y.mean()) ** 2).sum()
    print(f"price regression on {sel.sum():,} pixels: R2={r2:.6f}, total fitted/actual={fit.sum() / y.sum():.5f}")
    prices = pd.Series(price, index=codes)
    print((prices.rename(CROPS)).round(1).to_string())
    (OUT / "cache").mkdir(exist_ok=True)
    prices.rename(CROPS).to_csv(OUT / "cache" / "spam2010_recovered_prices_intl_usd_per_t.csv", header=["price_intl_usd_per_t"])

    # ---- aggregate to hexes ----------------------------------------------------------
    M = SubpixelMapper(vp.shape, T, k=4)
    out = pd.DataFrame({"hex_id": g.hex_id.values})
    val = {}
    for c in codes:
        out[f"prod_t_{CROPS[c]}"] = M.sum(P[c])
        val[c] = out[f"prod_t_{CROPS[c]}"].values * prices[c]
    for gname, members in GROUPS.items():
        out[f"prod_t_{gname}"] = sum(out[f"prod_t_{CROPS[c]}"] for c in members)
    harv_tot = sum(M.sum(Hh[c]) for c in codes)
    out["harv_area_ha"] = harv_tot
    for c in ["rice", "whea", "cott", "sugc", "teas"]:
        out[f"harv_ha_{CROPS[c]}"] = M.sum(Hh[c])
    out["crop_value_usd"] = M.sum(vp)
    out["crop_value_per_km2"] = out.crop_value_usd / H.HEX_AREA_KM2
    # dominant crop by value (grouped so arabica+robusta = coffee, millets together)
    dom_keys = {}
    for c in codes:
        if c == "rest":
            continue
        k = {"acof": "coffee", "rcof": "coffee", "pmil": "millet", "smil": "millet",
             "plnt": "banana", "bana": "banana"}.get(c, CROPS[c])
        dom_keys.setdefault(k, np.zeros(n))
        dom_keys[k] = dom_keys[k] + val[c]
    names = np.array(list(dom_keys))
    V = np.stack([dom_keys[k] for k in names], 1)
    tot = V.sum(1)
    out["dominant_crop"] = np.where(tot > 0, names[V.argmax(1)], None)
    out["dominant_crop_share"] = np.where(tot > 0, V.max(1) / np.maximum(tot, 1e-9), np.nan)
    # second crop too (useful for resource placement)
    V2 = V.copy(); V2[np.arange(n), V.argmax(1)] = -1
    out["second_crop"] = np.where((tot > 0) & (V2.max(1) > 0), names[V2.argmax(1)], None)

    # ---- CROPGRIDS harvested areas -----------------------------------------------------
    first = True
    for c, name in CG_CROPS.items():
        if not name:
            continue
        a, Tc = read_window_4326(f'netcdf:{CG / f"CROPGRIDSv1.07_{c}.nc"}:harvarea')
        if first:
            Mc = SubpixelMapper(a.shape, Tc, k=2); first = False
        out[f"cg_harv_ha_{name}"] = Mc.sum(a)

    keep = (out.harv_area_ha > 0) | (out.filter(like="cg_harv_ha_").sum(axis=1) > 0)
    out = out[keep | g.in_scope.values]

    meta = {}
    for c in codes:
        nm = CROPS[c]
        meta[f"prod_t_{nm}"] = {"label": f"{nm.replace('_', ' ').capitalize()} production", "unit": "t", "year": 2010,
                                "desc": f"MapSPAM 2010 v2r0 production of SPAM crop '{c}' (all technologies), area-weighted to hexes.",
                                "sources": ["mapspam2010"]}
    for gname, members in GROUPS.items():
        meta[f"prod_t_{gname}"] = {"label": f"{gname.capitalize()} production", "unit": "t", "year": 2010,
                                   "desc": "Sum of SPAM crops " + ", ".join(members) + ".", "sources": ["mapspam2010"]}
    meta["harv_area_ha"] = {"label": "Harvested area, all crops", "unit": "ha", "year": 2010,
                            "desc": "MapSPAM 2010 harvested area summed over 42 crops (multiple cropping counts twice).", "sources": ["mapspam2010"]}
    for c in ["rice", "whea", "cott", "sugc", "teas"]:
        meta[f"harv_ha_{CROPS[c]}"] = {"label": f"{CROPS[c].capitalize()} harvested area", "unit": "ha", "year": 2010,
                                       "desc": "MapSPAM 2010 harvested area.", "sources": ["mapspam2010"]}
    meta["crop_value_usd"] = {"label": "Value of crop production", "unit": "international $ (2004-06 avg prices)", "year": 2010,
                              "desc": "MapSPAM 2010 VP_CROP (value of production of all 42 crops at constant 2004-06 international prices).",
                              "sources": ["mapspam2010"]}
    meta["crop_value_per_km2"] = {"label": "Crop value density", "unit": "international $ / km²", "year": 2010,
                                  "desc": "crop_value_usd / hex area.", "sources": ["mapspam2010"]}
    meta["dominant_crop"] = {"label": "Dominant crop", "unit": "category", "year": 2010,
                             "desc": "Crop with the largest value of production in the hex (SPAM production × recovered international price; coffee, millets and banana/plantain grouped; 'rest of crops' excluded).",
                             "sources": ["mapspam2010"]}
    meta["dominant_crop_share"] = {"label": "Dominant crop value share", "unit": "0-1", "year": 2010,
                                   "desc": "Share of hex crop value from dominant_crop.", "sources": ["mapspam2010"]}
    meta["second_crop"] = {"label": "Second crop", "unit": "category", "year": 2010,
                           "desc": "Crop with the second-largest value of production.", "sources": ["mapspam2010"]}
    for c, name in CG_CROPS.items():
        if name:
            meta[f"cg_harv_ha_{name}"] = {"label": f"{name.replace('_', ' ').capitalize()} harvested area (CROPGRIDS)", "unit": "ha", "year": 2020,
                                          "desc": f"CROPGRIDS v1.07 harvested area of '{c}' (FAO crop class), ~2020, 0.05° grid summed per hex.",
                                          "sources": ["cropgrids"]}
    save_part(out, "crops", meta)


if __name__ == "__main__":
    main()
