"""Night-time lights per hex: global NPP-VIIRS-like NTL Version 2 (Chen, Yu et al.; Harvard
Dataverse doi:10.7910/DVN/YGIVCD, CC0), annual 2024 composite, ~500 m (15 arc-sec-ish).
The 12 GB GeoTIFF is read straight out of the 98 MB zip via GDAL /vsizip/ (forward streaming).
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from _common import H, RAW, OUT, grid, save_part

YEAR = 2024
FILE_ID = 14085059   # 2024_Version2.zip
ZIP = RAW / "ntl_viirslike_v2" / f"{YEAR}_Version2.zip"
TIF = f"/vsizip/{ZIP}/nppviirs_like_V2_{YEAR}.tif"


def main():
    H.fetch(f"https://dataverse.harvard.edu/api/access/datafile/{FILE_ID}", ZIP, min_bytes=10_000_000)
    r = H.raster_to_hex(TIF, how="sum", window_rows=512)
    g = grid()
    out = pd.DataFrame({"hex_id": r.index.values})
    s = r["value"].fillna(0).clip(lower=0)
    out["ntl_sum"] = s.values
    out["ntl_mean"] = np.where(r.n_px > 0, s / r.n_px.clip(lower=1), np.nan)
    out = out[(r.n_px > 0).values]
    meta = {
        "ntl_sum": {"label": "Night lights (sum)", "unit": "nW/cm²/sr × pixels", "year": YEAR,
                    "desc": "Sum of NPP-VIIRS-like annual radiance over ~500 m pixels in the hex (Chen et al. V2).",
                    "sources": ["ntl_viirslike_v2"]},
        "ntl_mean": {"label": "Night lights (mean radiance)", "unit": "nW/cm²/sr", "year": YEAR,
                     "desc": "Mean annual NPP-VIIRS-like radiance of pixels in the hex.", "sources": ["ntl_viirslike_v2"]},
    }
    save_part(out, "ntl", meta)


if __name__ == "__main__":
    main()
