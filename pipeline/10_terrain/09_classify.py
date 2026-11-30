"""Merge terrain parts and derive the proposed Civ classification.

Inputs : data/interim/terrain/parts/{dem,landcover,climate,geo,rivers}.parquet
Outputs: data/interim/terrain/hex_terrain.parquet
         (+ a check map PNG if TERRAIN_PNG env var is set)
All thresholds are in THRESH below and documented in NOTES.md / columns.json.
"""
import os

import numpy as np
import pandas as pd

from _common import H, OUT, PARTS

THRESH = dict(
    snow_temp_c=-6.0,          # mean annual temp at/below -> snow (permanent cold)
    snow_frac=0.30,            # WorldCover snow/ice share of land at/above -> snow
    glacier_frac=0.40,         # snow/ice share -> feature glacier
    tundra_temp_c=3.0,         # mean annual temp below -> tundra (alpine / cold plateau)
    desert_precip_mm=300.0,    # arid if annual precip below ...
    desert_crop_max=0.60,      # ... unless cropland (irrigated) share >= this
    desert_tree_max=0.25,
    bare_desert_frac=0.60,     # or bare/sparse share >= this and precip < bare_desert_precip
    bare_desert_precip=500.0,
    humid_dm=30.0,             # De Martonne index P/(T+10) >= -> grassland
    alluvial_dm=14.0,          # flat irrigated alluvium: DM >= this and ...
    alluvial_crop=0.60,        # ... crop share of non-built land >= this, elev_std < alluvial_std, elev < alluvial_elev
    alluvial_std=10.0,
    alluvial_elev=350.0,
    mtn_std=300.0,             # elev_std (m) >= -> mountains
    mtn_std_high=200.0,        # or elev_std >= this and elev_max >= mtn_high_max
    mtn_high_max=3000.0,
    hill_std=55.0,             # elev_std >= -> hills
    hill_range=500.0,          # or elev range (max-min) >= -> hills
    forest_tree=0.40,          # tree share of land >= -> forest / jungle
    jungle_temp_c=18.0,        # jungle: tree + temp_mean >= and precip >= jungle_precip
    jungle_precip=1800.0,
    jungle_tmin_c=5.0,         # and coldest-month min temp >= (frost-free)
    mangrove_frac=0.12,        # mangrove share of hex (incl. water) >= -> mangrove
    marsh_frac=0.08,           # herbaceous wetland share of hex >= -> marsh
    flood_dis=1000.0,          # floodplains: max discharge in hex >= (m3/s) ...
    flood_std=15.0,            # ... and elev_std < this and elev_mean < flood_elev
    flood_elev=300.0,
    urban_built=0.30,          # built-up share >= -> terrain = majority of non-urban land neighbours
    oasis_veg=0.20,            # desert hex with crop+tree+water+wetland share >= -> oasis ...
    oasis_dis_max=150.0,       # ... not on a major river (max discharge < this) ...
    oasis_max_cluster=3,       # ... and isolated: connected clusters of candidates <= this many hexes
)


def _small_components(q, r, mask, max_size):
    """Keep only mask hexes whose 6-connected cluster of mask hexes has <= max_size members."""
    pos = {(a, b): i for i, (a, b) in enumerate(zip(q, r)) if mask[i]}
    keep = np.zeros(len(mask), bool)
    seen = set()
    for start in pos:
        if start in seen:
            continue
        comp, stack = [], [start]
        seen.add(start)
        while stack:
            c = stack.pop(); comp.append(c)
            for n in H.neighbors(*c):
                if n in pos and n not in seen:
                    seen.add(n); stack.append(n)
        if len(comp) <= max_size:
            for c in comp:
                keep[pos[c]] = True
    return keep


def classify(d):
    T = THRESH
    land = ~d.is_water.values
    lw = d.lc_water.fillna(0).values
    denom = np.clip(1 - lw, 0.05, 1)
    f = {c: (d[f"lc_{c}"].fillna(0).values / denom) for c in
         ["tree", "shrub", "grass", "crop", "built", "bare", "snow", "wetland", "mangrove", "moss"]}
    lb = d.lc_built.fillna(0).values
    crop_nb = d.lc_crop.fillna(0).values / np.clip(1 - lw - lb, 0.05, 1)   # crop share of non-built land
    P = d.precip_mm.values; Tm = d.temp_mean_c.values; Tmin = d.temp_min_cold_c.values
    dm = P / (Tm + 10.0).clip(min=1.0)
    d["aridity_dm"] = np.where(np.isfinite(dm), dm, np.nan)
    std = d.elev_std_m.fillna(0).values; emax = d.elev_max_m.fillna(0).values
    emean = d.elev_mean_m.fillna(0).values
    rng = (d.elev_max_m - d.elev_min_m).fillna(0).values

    # ---- terrain (land)
    snow = (Tm <= T["snow_temp_c"]) | (f["snow"] >= T["snow_frac"])
    cold = Tm < T["tundra_temp_c"]
    arid = (P < T["desert_precip_mm"]) & (crop_nb < T["desert_crop_max"]) & (f["tree"] < T["desert_tree_max"])
    bare = (f["bare"] >= T["bare_desert_frac"]) & (P < T["bare_desert_precip"])
    desert = (arid | bare) & ~cold
    humid = dm >= T["humid_dm"]
    alluvial = ((dm >= T["alluvial_dm"]) & (crop_nb >= T["alluvial_crop"]) &
                (std < T["alluvial_std"]) & (emean < T["alluvial_elev"]))
    terr = np.where(snow, "snow", np.where(cold, "tundra", np.where(desert, "desert",
                    np.where(humid | alluvial, "grassland", "plains"))))
    # cities: built-up land hides the underlying terrain -> take the most common terrain of
    # the land neighbours (e.g. Delhi, Karachi, Dhaka hexes)
    urban = land & (lb >= T["urban_built"])
    if urban.any():
        pos = {(a, b): i for i, (a, b) in enumerate(zip(d.q.values, d.r.values)) if land[i]}
        for i in np.nonzero(urban)[0]:
            nb = [terr[pos[n]] for n in H.neighbors(d.q.values[i], d.r.values[i]) if n in pos and not urban[pos[n]]]
            if nb:
                vals, cnt = np.unique(nb, return_counts=True)
                terr[i] = vals[np.argmax(cnt)]
    # ---- water
    g = d
    is_lake = g.is_lake.values
    qr = set(zip(g.q[~g.is_water].values, g.r[~g.is_water].values))
    adj_land = np.array([any(n in qr for n in H.neighbors(q, r)) for q, r in zip(g.q.values, g.r.values)])
    wat = np.where(is_lake, "lake", np.where(adj_land, "coast", "ocean"))
    d["civ_terrain"] = np.where(land, terr, wat)
    # grid lake hexes (is_lake) are flagged as land in grid.parquet; propose "lake" for them
    d.loc[is_lake, "civ_terrain"] = "lake"
    d["adj_land"] = adj_land

    # ---- relief
    mtn = (std >= T["mtn_std"]) | ((std >= T["mtn_std_high"]) & (emax >= T["mtn_high_max"]))
    hil = (std >= T["hill_std"]) | (rng >= T["hill_range"])
    d["civ_relief"] = np.where(~land, "flat", np.where(mtn, "mountains", np.where(hil, "hills", "flat")))

    # ---- feature (first match wins)
    lcm = d.lc_mangrove.fillna(0).values; lcw = d.lc_wetland.fillna(0).values
    dis = d["river_dis_max_cms"].fillna(0).values if "river_dis_max_cms" in d else np.zeros(len(d))
    trees = f["tree"] >= T["forest_tree"]
    jungle = trees & (Tm >= T["jungle_temp_c"]) & (P >= T["jungle_precip"]) & (Tmin >= T["jungle_tmin_c"])
    flood = (dis >= T["flood_dis"]) & (std < T["flood_std"]) & (emean < T["flood_elev"])
    veg = d[["lc_crop", "lc_tree", "lc_water", "lc_wetland"]].fillna(0).sum(axis=1).values
    oasis = (terr == "desert") & (veg >= T["oasis_veg"]) & ~flood & (dis < T["oasis_dis_max"])
    oasis = _small_components(g.q.values, g.r.values, oasis, T["oasis_max_cluster"])
    glacier = f["snow"] >= T["glacier_frac"]
    reef = d.has_reef.fillna(False).values
    feat = np.select(
        [~land & reef, ~land,
         land & glacier,
         land & (lcm >= T["mangrove_frac"]),
         land & (lcw >= T["marsh_frac"]),
         land & flood,
         land & jungle,
         land & trees,
         land & oasis],
        ["reef", "none", "glacier", "mangrove", "marsh", "floodplains", "jungle", "forest", "oasis"],
        default="none")
    feat = np.where(is_lake, "none", feat)
    d["civ_feature"] = feat

    # ---- natural appeal (Civ-VI style inputs, clipped to -2..+4)
    reliefm = pd.Series(d.civ_relief.values == "mountains", index=list(zip(g.q, g.r)))
    mt_set = set(reliefm.index[reliefm.values])
    adj_mtn = np.array([((q, r) in mt_set) or any(n in mt_set for n in H.neighbors(q, r)) for q, r in zip(g.q, g.r)])
    wq = set(zip(g.q[g.is_water].values, g.r[g.is_water].values))
    lake_or_reef = set(zip(g.q[g.is_lake | g.has_reef.fillna(False)].values, g.r[g.is_lake | g.has_reef.fillna(False)].values))
    adj_water = np.array([any(n in wq for n in H.neighbors(q, r)) for q, r in zip(g.q, g.r)])
    adj_lr = np.array([any(n in lake_or_reef for n in H.neighbors(q, r)) for q, r in zip(g.q, g.r)])
    ap = (adj_mtn.astype(int) + (adj_water | (lw > 0.15)).astype(int)
          + np.isin(feat, ["forest", "jungle", "mangrove", "glacier"]).astype(int)
          + adj_lr.astype(int)
          - np.isin(feat, ["marsh", "floodplains"]).astype(int)
          - ((d.lc_built.fillna(0).values > 0.25)).astype(int))
    d["appeal_natural"] = np.where(land, np.clip(ap, -2, 4), np.nan)
    d["is_coastal_land"] = land & adj_water
    return d


def main():
    g = H.load_grid()[["hex_id", "q", "r", "lon", "lat", "is_water", "is_lake", "in_scope", "admin"]]
    d = g.copy()
    for part in ["dem", "landcover", "climate", "geo", "rivers"]:
        p = PARTS / f"{part}.parquet"
        if p.exists():
            d = d.merge(pd.read_parquet(p), on="hex_id", how="left")
        else:
            print("missing part", part)
    d = classify(d)
    drop = ["q", "r", "lon", "lat", "is_water", "is_lake", "in_scope", "admin", "adj_land"]
    out = d.drop(columns=[c for c in drop if c in d])
    for c in out.columns:
        if out[c].dtype == "float64" and c not in ("lc_tree",):
            pass
    out.to_parquet(OUT / "hex_terrain.parquet", index=False)
    print("rows", len(out), "cols", len(out.columns))
    for c in ["civ_terrain", "civ_relief", "civ_feature"]:
        print(d.groupby([c, "is_water"]).size().unstack(fill_value=0).to_string(), "\n")
    print("in-scope land:")
    s = d[d.in_scope]
    for c in ["civ_terrain", "civ_relief", "civ_feature"]:
        print(s[c].value_counts().to_string(), "\n")
    if os.environ.get("TERRAIN_PNG"):
        render(d, os.environ["TERRAIN_PNG"])


COL_T = {"grassland": "#6aa84f", "plains": "#c9b458", "desert": "#f1dca4", "tundra": "#9aa58f",
         "snow": "#ffffff", "coast": "#7ab8d8", "ocean": "#2f5f8a", "lake": "#4f8fc0"}
COL_F = {"forest": "#1f4f1f", "jungle": "#00a050", "marsh": "#6c8f7a", "mangrove": "#7a3f8f",
         "floodplains": "#d58a2b", "oasis": "#00c0a0", "reef": "#ff6f91", "glacier": "#b0e0ff", "none": None}


def render(d, path):
    """Write three PNGs: <path> (terrain + feature overlay), <path>_relief.png, <path>_feature.png."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.patches import Patch
    x, y = H.hex_center_xy(d.q.values, d.r.values)
    base = path[:-4]
    rc = {"flat": "#f4f4f4", "hills": "#c8a165", "mountains": "#5a3b1c"}
    panels = [
        (path, "civ_terrain (dots = feature)", [COL_T[t] for t in d.civ_terrain], COL_T, True),
        (base + "_relief.png", "civ_relief", [rc[t] if not w else "#2f5f8a" for t, w in zip(d.civ_relief, d.is_water)], rc, False),
        (base + "_feature.png", "civ_feature", [COL_F[f] or ("#e8e8e8" if not w else "#2f5f8a") for f, w in zip(d.civ_feature, d.is_water)],
         {k: v for k, v in COL_F.items() if v}, False),
    ]
    for fn, title, cols, leg, dots in panels:
        fig, ax = plt.subplots(figsize=(13, 13))
        ax.scatter(x, y, c=cols, s=16, marker="h", linewidths=0)
        if dots:
            m = (d.civ_feature != "none").values
            ax.scatter(x[m], y[m], c=[COL_F[f] for f in d.civ_feature[m]], s=2.5)
        if "river_name" in d and not dots:
            m = d.river_name.notna().values
            ax.scatter(x[m], y[m], c="#1060ff", s=1.2)
        ax.set_title(title); ax.set_facecolor("#bbbbbb")
        ax.set_aspect("equal"); ax.set_xticks([]); ax.set_yticks([])
        ax.legend(handles=[Patch(color=v, label=k) for k, v in leg.items()], loc="lower left")
        plt.tight_layout(); plt.savefig(fn, dpi=75); plt.close(fig)
        print("wrote", fn)


if __name__ == "__main__":
    main()
