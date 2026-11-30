"""hex_wildlife.parquet — GBIF occurrence counts of flagship species per hex.

Reads cache/gbif_occ/<key>.parquet (from 10_gbif_fetch.py), drops records whose coordinate
uncertainty exceeds 40 km (keeps iNaturalist "obscured" records of threatened species, ~31 km), maps points to hexes with H.lonlat_to_hex.
Columns: hex_id, sp_<key> (records), gbif_occ_total (sum over flagship species), n_species
(flagship species with >= 1 record).  Also writes gbif_summary.json (licence mix, datasets,
basis of record per species) used in NOTES/sources.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import CACHE, H, OUT, write_json  # noqa: E402
from species_list import SPECIES  # noqa: E402

MAX_UNC_M = 40000   # keeps iNaturalist records of threatened taxa, obscured to a ~0.2 deg cell (uncertainty ~31 km)


def lic(u):
    u = (u or "").lower()
    if "publicdomain/zero" in u or "cc0" in u:
        return "CC0 1.0"
    if "by-nc" in u:
        return "CC BY-NC 4.0"
    if "licenses/by/" in u or u.endswith("cc_by_4_0"):
        return "CC BY 4.0"
    return u or "unspecified"


def main():
    meta = json.loads((CACHE / "gbif_occ" / "meta.json").read_text())
    counts, summ, lic_all = [], {}, {}
    for s in SPECIES:
        f = CACHE / "gbif_occ" / f"{s['key']}.parquet"
        if not f.exists():
            print("missing", s["key"]); continue
        df = pd.read_parquet(f)
        n0 = len(df)
        unc = pd.to_numeric(df.coordinateUncertaintyInMeters, errors="coerce")
        df = df[unc.isna() | (unc <= MAX_UNC_M)]
        df = df.assign(hex_id=H.lonlat_to_hex(df.decimalLongitude.values, df.decimalLatitude.values))
        df = df[df.hex_id.notna()]
        c = df.groupby("hex_id").size().rename(f"sp_{s['key']}")
        counts.append(c)
        L = df.license.map(lic).value_counts().to_dict()
        for k, v in L.items():
            lic_all[k] = lic_all.get(k, 0) + int(v)
        summ[s["key"]] = {"records_fetched": n0, "records_used": int(len(df)), "dropped_uncertainty_or_offgrid": n0 - len(df),
                          "hexes": int(c.size), "licenses": {k: int(v) for k, v in L.items()},
                          "basis_of_record": {k: int(v) for k, v in df.basisOfRecord.value_counts().items()},
                          "n_datasets": int(df.datasetKey.nunique()),
                          "top_datasets": {k: int(v) for k, v in df.datasetKey.value_counts().head(5).items()},
                          "years": [int(df.year.min()) if len(df) else None, int(df.year.max()) if len(df) else None],
                          "gbif_total_in_bbox": meta[s["key"]]["gbif_total"], "sampled": meta[s["key"]]["sampled"],
                          "taxon_key": meta[s["key"]]["taxon_key"], "query_date": meta[s["key"]]["query_date"]}
        print(f"{s['key']:22s} fetched {n0:6d} used {len(df):6d} hexes {c.size:5d}", flush=True)
    hx = pd.concat(counts, axis=1).fillna(0).astype("int32")
    spcols = list(hx.columns)
    hx["gbif_occ_total"] = hx[spcols].sum(axis=1).astype("int32")
    hx["n_species"] = (hx[spcols] > 0).sum(axis=1).astype("int16")
    hx = hx.reset_index().rename(columns={"index": "hex_id"})
    g = H.load_grid()[["hex_id"]]
    hx = g.merge(hx, on="hex_id", how="inner")
    hx = hx[["hex_id", "gbif_occ_total", "n_species"] + spcols]
    hx.to_parquet(OUT / "hex_wildlife.parquet", index=False)
    write_json(OUT / "gbif_summary.json", {"max_coordinate_uncertainty_m": MAX_UNC_M, "license_mix_all": lic_all,
                                           "species": summ})
    print(len(hx), "hexes with records; licence mix", lic_all)


if __name__ == "__main__":
    main()
