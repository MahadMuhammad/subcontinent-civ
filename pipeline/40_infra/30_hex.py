"""Assemble data/interim/infra/hex_infra.parquet (one row per in-scope hex) from parts/ and points_*."""
import numpy as np, pandas as pd
import common as C
H = C.H
OUT = C.OUT
PARTS = OUT / "parts"


def cnt(df, mask=None, name=None, val=None, how="size"):
    d = df if mask is None else df[mask]
    if how == "size":
        return d.groupby("hex_id").size().rename(name)
    return d.groupby("hex_id")[val].agg(how).rename(name)


def main():
    g = C.grid()
    g = g[g["in_scope"]][["hex_id", "admin"]].set_index("hex_id")
    cols = []
    a = pd.read_parquet(OUT / "points_airports.parquet")
    civ = a["kind"].isin(["large_airport", "medium_airport", "small_airport"])
    cols += [cnt(a, civ, "n_airports"), cnt(a, a["kind"].eq("large_airport"), "n_airports_large"),
             cnt(a, a["kind"].eq("medium_airport"), "n_airports_medium"),
             cnt(a, a["scheduled_service"] & civ, "n_airports_scheduled"), cnt(a, a["military"], "n_airbases_military"),
             cnt(a, None, "airport_pax_annual", "pax_annual", "sum")]
    p = pd.read_parquet(OUT / "points_ports.parquet")
    rank = p["harbor_size"].map({"very_small": 1, "small": 2, "medium": 3, "large": 4})
    p = p.assign(hs=rank)
    cols += [cnt(p, None, "n_seaports"), cnt(p, None, "port_cargo_mt", "cargo_mt", "sum"), cnt(p, None, "port_harbor_size_max", "hs", "max")]
    w = pd.read_parquet(OUT / "points_power.parquet")
    cols += [cnt(w, None, "n_power_plants"), cnt(w, None, "power_capacity_mw", "capacity_mw", "sum"),
             cnt(w, None, "power_generation_gwh", "generation_gwh", "sum")]
    fuel = w["fuel"].str.lower().replace({"waste": "other", "storage": "other", "geothermal": "other", "petcoke": "oil", "cogeneration": "other"})
    for f in ["coal", "gas", "oil", "hydro", "nuclear", "solar", "wind", "biomass", "other"]:
        cols.append(cnt(w, fuel.eq(f), f"power_mw_{f}", "capacity_mw", "sum"))
    m = pd.read_parquet(OUT / "points_mines.parquet")
    usgs = m["source"].str.startswith("usgs")
    cols += [cnt(m, usgs & m["kind"].isin(["mine", "oil_gas"]), "n_mines_usgs"), cnt(m, usgs & m["kind"].eq("plant"), "n_mineral_plants_usgs"),
             cnt(m, m["source"].eq("osm_overture") & m["kind"].eq("quarry_or_mine"), "n_quarries_osm")]
    # main commodity per hex (USGS first, then OSM by area)
    mm = m[~m["commodity_group"].isin(["unknown", "other", "clay_brick", "aggregate", "unspecified_quarry"])].copy()
    mm["w"] = np.where(mm["source"].str.startswith("usgs"), 10.0, mm["area_km2"].fillna(0.1))
    main = mm.groupby(["hex_id", "commodity_group"])["w"].sum().reset_index().sort_values("w").groupby("hex_id").tail(1).set_index("hex_id")["commodity_group"].rename("mine_commodity_main")
    cols.append(main)
    for cg in ["coal", "iron", "bauxite_aluminium", "limestone_cement", "oil_gas"]:
        cols.append(cnt(mm, mm["commodity_group"].eq(cg), f"n_mines_{cg}"))
    mil = pd.read_parquet(OUT / "points_military.parquet")
    cols.append(cnt(mil, None, "n_military_sites"))
    pa = pd.read_parquet(OUT / "points_protected_areas.parquet")
    cols.append(cnt(pa, None, "n_protected_areas"))
    for name in ["universities", "stadiums", "museums", "worship", "dams"]:
        d = pd.read_parquet(OUT / f"points_{name}.parquet")
        cols.append(cnt(d, None, f"n_pts_{name}"))
    wor = pd.read_parquet(OUT / "points_worship.parquet")
    cols.append(cnt(wor, None, "worship_notable_sitelinks", "sitelinks", "sum"))
    hx = pd.concat(cols, axis=1)
    for part in ["hex_lines", "hex_places", "hex_landuse", "hex_protected"]:
        f = PARTS / f"{part}.parquet"
        if f.exists():
            hx = hx.join(pd.read_parquet(f).set_index("hex_id"), how="outer")
    hx = hx.drop(columns=[c for c in hx.columns if c in ("osm_protected_area_km2",) or c.startswith("roadall_km_")], errors="ignore")
    out = g.join(hx, how="left")
    # categorical stays object; everything else numeric 0 where no feature (known zero: source covers the hex)
    for c in out.columns:
        if c in ("admin", "mine_commodity_main"):
            continue
        out[c] = pd.to_numeric(out[c], errors="coerce").fillna(0.0)
    for c in ["port_harbor_size_max"]:
        out[c] = out[c].replace(0, np.nan)
    intcols = [c for c in out.columns if c.startswith("n_")]
    out[intcols] = out[intcols].astype("int32")
    for c in out.columns:
        if out[c].dtype == "float64":
            out[c] = out[c].round(3)
    out = out.reset_index()
    out.to_parquet(OUT / "hex_infra.parquet", index=False)
    print(out.shape)
    print(out.drop(columns=["hex_id", "admin", "mine_commodity_main"]).sum().round().to_string())


if __name__ == "__main__":
    main()
