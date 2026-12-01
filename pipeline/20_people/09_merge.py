"""Merge parts -> data/interim/people/hex_people.parquet + columns.json; print spot checks
(national sums, city densities, crop hot-spots) and render check PNGs to the scratch dir ($SCC_SCRATCH, default <tmp>/subcontinent-civ)."""
from __future__ import annotations

import json
import sys

import numpy as np
import pandas as pd

from _common import H, OUT, PARTS, SCRATCH, grid

ORDER = ["pop", "gdp", "ntl", "rwi", "crops", "livestock", "gdl"]
CITIES = {"Mumbai City": (72.83, 18.96), "Mumbai": (72.8777, 19.0760), "Chennai": (80.27, 13.08), "Delhi": (77.2090, 28.6139), "Karachi": (67.0011, 24.8607),
          "Dhaka": (90.4125, 23.8103), "Kolkata": (88.3639, 22.5726), "Lahore": (74.3587, 31.5204),
          "Bengaluru": (77.5946, 12.9716), "Colombo": (79.8612, 6.9271), "Kathmandu": (85.3240, 27.7172),
          "Thimphu": (89.6386, 27.4728), "Male": (73.5093, 4.1755), "Srinagar": (74.7973, 34.0837),
          "Muzaffarabad": (73.4710, 34.3700), "Gilgit": (74.3080, 35.9208)}


def merge():
    g = grid()
    df = g[["hex_id"]].copy()
    cols_meta = {}
    for name in ORDER:
        p = PARTS / f"{name}.parquet"
        if not p.exists():
            print("missing part", name); continue
        d = pd.read_parquet(p)
        df = df.merge(d, on="hex_id", how="left")
        mp = PARTS / f"{name}.columns.json"
        if mp.exists():
            cols_meta.update(json.loads(mp.read_text()))
    # keep hexes that have any data
    data_cols = [c for c in df.columns if c != "hex_id"]
    df = df[df[data_cols].notna().any(axis=1)].reset_index(drop=True)
    # known zeros: GDP is population-based (0 people -> 0 GDP); livestock/crop layers cover all
    # land, so in-scope land hexes without a value have none
    g2 = df[["hex_id"]].merge(g[["hex_id", "in_scope"]], on="hex_id", how="left")
    has_pop = df.pop_2025.notna()
    for c in ["gdp_ppp_2025", "gdp_usd_2025"]:
        df.loc[has_pop & df[c].isna(), c] = 0.0
    zero_cols = [c for c in df.columns if c.startswith(("lv_", "prod_t_", "harv_", "cg_harv_ha_"))] + ["crop_value_usd", "crop_value_per_km2"]
    for c in zero_cols:
        df.loc[g2.in_scope.values & df[c].isna().values, c] = 0.0
    df.to_parquet(OUT / "hex_people.parquet", index=False)
    meta = {"hex_people.parquet": {"hex_id": {"label": "Hex id", "unit": "q_r", "desc": "Axial hex id (grid contract)."}}}
    meta["hex_people.parquet"].update({c: cols_meta.get(c, {}) for c in df.columns if c != "hex_id"})
    meta["gdl_regions.parquet"] = {
        "gdlcode": {"label": "GDL region code", "unit": "code", "desc": "Global Data Lab code (ISO3 + r### / t = national total)", "sources": ["gdl_shdi"]},
        "gdl_region": {"label": "Region name", "unit": "", "desc": "GDL region name", "sources": ["gdl_shdi"]},
        "iso3": {"label": "Country", "unit": "ISO3", "desc": "", "sources": ["gdl_shdi"]},
        "level": {"label": "Level", "unit": "", "desc": "national / subnational", "sources": ["gdl_shdi"]},
        "year": {"label": "Data year", "unit": "year", "desc": "Latest year with SHDI (2022 for all regions here)", "sources": ["gdl_shdi"]},
        **{k: v for k, v in cols_meta.items() if k in ["shdi", "health_index", "edu_index", "income_index", "life_exp",
                                                         "mean_school_years", "expected_school_years", "gnic_pc", "shdi_rel_national"]},
        "lgnic": {"label": "log GNI per capita", "unit": "ln(2017 PPP $)", "desc": "GDL lgnic", "sources": ["gdl_shdi"]},
        "shdi_2010": {"label": "SHDI 2010", "unit": "index 0-1", "desc": "SHDI in 2010 (for trends)", "sources": ["gdl_shdi"]},
        "gdl_pop": {"label": "Population (GDL)", "unit": "people", "desc": "GDL region population (thousands × 1000) in the data year", "sources": ["gdl_shdi"]},
        "has_polygon": {"label": "Has polygon", "unit": "bool", "desc": "Region has a polygon in GDL Shapefiles V6.7 small", "sources": ["gdl_shapes"]},
    }
    (OUT / "columns.json").write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    print(f"hex_people.parquet: {df.shape}")
    missing_meta = [c for c in df.columns if c != "hex_id" and not cols_meta.get(c)]
    if missing_meta:
        print("columns without meta:", missing_meta)
    return df


def checks(df):
    g = grid()
    d = df.merge(g[["hex_id", "admin", "in_scope", "lon", "lat", "x", "y", "dispute_id"]], on="hex_id", how="left")
    s = d[d.in_scope]
    lines = []
    P = lambda *a: (print(*a), lines.append(" ".join(str(x) for x in a)))  # noqa: E731
    nat = s.groupby("admin").agg(pop=("pop_2025", "sum"), pop_admin=("pop_admin_2025", "sum"), gdp_ppp=("gdp_ppp_2025", "sum"),
                                 gdp_ppp_admin=("gdp_ppp_admin_2025", "sum"), gdp_usd=("gdp_usd_2025", "sum"),
                                 crop_val=("crop_value_usd", "sum"), rice=("prod_t_rice", "sum"), wheat=("prod_t_wheat", "sum"),
                                 sugarcane=("prod_t_sugarcane", "sum"), cotton=("prod_t_cotton", "sum"), tea=("prod_t_tea", "sum"),
                                 cattle=("lv_cattle", "sum"), rwi=("rwi_mean", "mean"))
    with pd.option_context("display.width", 250, "display.float_format", "{:,.2f}".format):
        t = nat.copy()
        t["pop"] /= 1e6; t["pop_admin"] /= 1e6; t["gdp_ppp_admin"] /= 1e9; t["gdp_ppp"] /= 1e9; t["gdp_usd"] /= 1e9; t["crop_val"] /= 1e9
        for c in ["rice", "wheat", "sugarcane", "cotton", "tea", "cattle"]:
            t[c] /= 1e6
        P("NATIONAL (in-scope hexes by admin; pop M, GDP bn, crop value bn I$, crops Mt, cattle M)")
        P(t.to_string())
    P("\nCITY HEXES")
    for name, (lon, lat) in CITIES.items():
        h = H.lonlat_to_hex([lon], [lat])[0]
        r = d[d.hex_id == h]
        if not len(r):
            P(name, h, "no row"); continue
        r = r.iloc[0]
        P(f"{name:12s} {h:9s} pop={r.pop_2025:>12,.0f} own={r.pop_admin_2025:>12,.0f} wp_raw={r.pop_worldpop_raw_2025:>12,.0f} dens={r.pop_density_km2:>8,.0f}/km2 urb={r.urban_class} "
          f"gdp_pc_ppp={r.gdp_pc_ppp_2025:>8,.0f} ntl={r.ntl_mean:6.1f} rwi={r.rwi_mean:5.2f} shdi={r.shdi} ({r.gdl_region})")
    P("\nTOP-5 hexes by population")
    P(d.nlargest(5, "pop_2025")[["hex_id", "admin", "lon", "lat", "pop_2025", "pop_density_km2"]].round(2).to_string())
    P("\nCROPS by GDL region (Mt)")
    reg = s.groupby("gdl_region")[["prod_t_wheat", "prod_t_rice", "prod_t_sugarcane", "prod_t_cotton", "prod_t_tea",
                                   "prod_t_other_fibres_jute", "cg_harv_ha_tea"]].sum()
    for crop, regions in {"prod_t_wheat": ["Punjab", "Haryana", "Uttar Pradesh"],
                          "prod_t_rice": ["West Bengal", "Uttar Pradesh", "Punjab", "Dhaka", "Naogaon, Nawabganj, Rajshahi", "Kurigram, Lalmonirhat, Rangpur"],
                          "prod_t_tea": ["Assam", "West Bengal", "Kerala", "Tamil Nadu", "Total"],
                          "prod_t_sugarcane": ["Uttar Pradesh", "Maharashtra", "Karnataka", "Sindh"],
                          "prod_t_cotton": ["Gujarat", "Maharashtra", "Telangana", "Punjab", "Sindh"],
                          "prod_t_other_fibres_jute": ["West Bengal", "Dhaka", "Natore, Pabna, Sirajganj", "Jessore, Magura, Narail"]}.items():
        vals = {r: round(reg.loc[r, crop] / 1e6, 2) for r in regions if r in reg.index}
        P(crop, vals)
    P("\n(Punjab = IND and PAK Punjab summed; GDL region names are not unique across countries)")
    reg2 = s.groupby(["admin", "gdl_region"])[["prod_t_wheat", "prod_t_rice", "prod_t_tea"]].sum().div(1e6).round(2)
    P(reg2.loc[[("IND", "Punjab"), ("PAK", "Punjab"), ("LKA", "Total"), ("BGD", "Naogaon, Nawabganj, Rajshahi")]].to_string())
    P("\nDominant crop counts (in-scope)")
    P(s.dominant_crop.value_counts().head(15).to_string())
    (OUT / "cache" / "spot_checks.txt").write_text("\n".join(lines))
    return d


def plots(d):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    s = d[d.in_scope | (d.pop_2025 > 0)]
    fig, axes = plt.subplots(1, 3, figsize=(27, 10))
    ax = axes[0]
    sc = ax.scatter(s.x / 1e3, s.y / 1e3, c=np.log10(s.pop_2025.clip(lower=1)), s=3, cmap="magma", marker="h")
    plt.colorbar(sc, ax=ax, label="log10 pop 2025"); ax.set_title("WorldPop 2025 per hex"); ax.set_aspect("equal")
    ax = axes[1]
    sc = ax.scatter(s.x / 1e3, s.y / 1e3, c=np.log10(s.gdp_pc_ppp_2025.clip(lower=100)), s=3, cmap="viridis", marker="h", vmin=3.3, vmax=4.6)
    plt.colorbar(sc, ax=ax, label="log10 GDP pc PPP"); ax.set_title("GDP per capita (PPP) 2025"); ax.set_aspect("equal")
    ax = axes[2]
    cs = d[d.dominant_crop.notna() & d.in_scope]
    top = cs.dominant_crop.value_counts().index[:14]
    cmap = plt.get_cmap("tab20")
    for i, c in enumerate(top):
        m = cs.dominant_crop == c
        ax.scatter(cs.x[m] / 1e3, cs.y[m] / 1e3, s=3, color=cmap(i), marker="h", label=f"{c} ({m.sum()})")
    m = ~cs.dominant_crop.isin(top)
    ax.scatter(cs.x[m] / 1e3, cs.y[m] / 1e3, s=3, color="lightgrey", marker="h", label="other")
    ax.legend(markerscale=5, fontsize=9, loc="lower left"); ax.set_title("Dominant crop by value (SPAM 2010)"); ax.set_aspect("equal")
    fig.tight_layout(); fig.savefig(SCRATCH / "people_overview.png", dpi=70); plt.close(fig)

    fig, axes = plt.subplots(1, 3, figsize=(27, 10))
    for ax, col, title, cm in [(axes[0], "ntl_mean", "Night lights 2024 (log)", "inferno"),
                               (axes[1], "rwi_mean", "Relative Wealth Index", "RdYlGn"),
                               (axes[2], "shdi", "Subnational HDI 2022", "viridis")]:
        v = s[col]
        if col == "ntl_mean":
            v = np.log10(v.clip(lower=0.01))
        sc = ax.scatter(s.x / 1e3, s.y / 1e3, c=v, s=3, cmap=cm, marker="h")
        plt.colorbar(sc, ax=ax); ax.set_title(title); ax.set_aspect("equal")
    fig.tight_layout(); fig.savefig(SCRATCH / "people_extras.png", dpi=70); plt.close(fig)

    lux = ["cg_harv_ha_tea", "cg_harv_ha_black_pepper", "cg_harv_ha_cardamom_nutmeg", "cg_harv_ha_jute",
           "cg_harv_ha_chillies", "cg_harv_ha_spices_other_turmeric", "prod_t_cotton", "prod_t_sugarcane",
           "prod_t_wheat", "prod_t_rice", "lv_cattle", "lv_sheep"]
    fig, axes = plt.subplots(3, 4, figsize=(28, 22))
    for ax, col in zip(axes.ravel(), lux):
        v = np.log10(s[col].fillna(0) + 1)
        sc = ax.scatter(s.x / 1e3, s.y / 1e3, c=v, s=2, cmap="YlGn", marker="h")
        plt.colorbar(sc, ax=ax); ax.set_title(f"log10 {col}"); ax.set_aspect("equal")
    fig.tight_layout(); fig.savefig(SCRATCH / "people_resources.png", dpi=55); plt.close(fig)
    print("plots written to", SCRATCH)


if __name__ == "__main__":
    df = merge()
    d = checks(df)
    if "--noplot" not in sys.argv:
        plots(d)
