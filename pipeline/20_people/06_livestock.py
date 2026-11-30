"""Livestock heads per hex: Gridded Livestock of the World v4 (GLW4, FAO; Gilbert et al. 2018,
2015 reference year), 5 arc-min dasymetric ('Da') layers, Harvard Dataverse (CC0)."""
from __future__ import annotations

import numpy as np
import pandas as pd

from _common import H, RAW, OUT, SubpixelMapper, grid, read_window_4326, save_part

D = RAW / "glw4"
LAYERS = {  # name: (dataverse doi suffix, file id, filename)
    "cattle": ("LHBICE", 6769711, "5_Ct_2015_Da.tif"),
    "buffaloes": ("I1WCAB", 6770179, "5_Bf_2015_Da.tif"),
    "goats": ("YYG6ET", 6769696, "5_Gt_2015_Da.tif"),
    "sheep": ("VZOYHM", 6769626, "5_Sh_2015_Da.tif"),
    "chickens": ("SXHLF3", 6786792, "5_Ch_2015_Da.tif"),
    "ducks": ("S9ONXV", 6769700, "5_Dk_2015_Da.tif"),
    "horses": ("JJGCTX", 6769681, "5_Ho_2015_Da.tif"),
    "pigs": ("CIVCPB", 6769654, "5_Pg_2015_Da.tif"),
}


def main():
    g = grid()
    out = pd.DataFrame({"hex_id": g.hex_id.values})
    M = None
    meta = {}
    for name, (doi, fid, fn) in LAYERS.items():
        p = H.fetch(f"https://dataverse.harvard.edu/api/access/datafile/{fid}", D / fn, min_bytes=100_000)
        a, T = read_window_4326(p)
        if M is None:
            M = SubpixelMapper(a.shape, T, k=4)
        out[f"lv_{name}"] = M.sum(a)
        meta[f"lv_{name}"] = {"label": f"{name.capitalize()} (heads)", "unit": "head", "year": 2015,
                              "desc": f"GLW4 dasymetric {name} distribution 2015 (doi:10.7910/DVN/{doi}), summed per hex.",
                              "sources": ["glw4"]}
    # Tropical Livestock Units (FAO South Asia factors: cattle/buffalo 0.5, sheep/goat 0.1,
    # pig 0.2, poultry 0.01, horse 0.65)
    out["lv_tlu"] = (0.5 * (out.lv_cattle + out.lv_buffaloes) + 0.1 * (out.lv_goats + out.lv_sheep)
                     + 0.2 * out.lv_pigs + 0.01 * (out.lv_chickens + out.lv_ducks) + 0.65 * out.lv_horses)
    meta["lv_tlu"] = {"label": "Livestock units (TLU)", "unit": "TLU", "year": 2015,
                      "desc": "Tropical Livestock Units: 0.5 cattle/buffalo, 0.1 sheep/goat, 0.2 pig, 0.01 poultry, 0.65 horse (FAO South-Asia factors).",
                      "sources": ["glw4"]}
    out = out[(out.filter(like="lv_").sum(axis=1) > 0).values]
    save_part(out, "livestock", meta)


if __name__ == "__main__":
    main()
