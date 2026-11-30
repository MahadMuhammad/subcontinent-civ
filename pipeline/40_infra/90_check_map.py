"""Quick-look PNG: rails + major roads + airports + power plants (+ ports)."""
import sys
import numpy as np, pandas as pd, geopandas as gpd
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
import common as C

out = sys.argv[1] if len(sys.argv) > 1 else str(C.OUT / "parts/infra_check.png")
g = C.grid()
fig, ax = plt.subplots(figsize=(13, 14), dpi=110)
s = g[g["in_scope"]]
ax.scatter(s["lon"], s["lat"], s=1.2, c="#e9e4d8", marker="h", linewidths=0)
roads = gpd.read_file(C.OUT / "lines_roads.geojson")
for cls, col, lw in [("primary", "#e0b080", 0.25), ("trunk", "#d07a30", 0.45), ("motorway", "#b02020", 0.8)]:
    roads[roads["road_class"] == cls].plot(ax=ax, color=col, linewidth=lw)
rail = gpd.read_file(C.OUT / "lines_rail.geojson")
rail[rail["status"] == "active"].plot(ax=ax, color="#222222", linewidth=0.35)
pw = pd.read_parquet(C.OUT / "points_power.parquet")
cols = {"Coal": "#4d4d4d", "Gas": "#9467bd", "Oil": "#8c564b", "Hydro": "#1f77b4", "Nuclear": "#d62728", "Solar": "#ffbf00", "Wind": "#2ca02c", "Biomass": "#7f7f00"}
for f, c in cols.items():
    d = pw[pw["fuel"] == f]
    ax.scatter(d["lon"], d["lat"], s=np.clip(d["capacity_mw"] / 25, 2, 200), c=c, alpha=0.6, edgecolors="none", label=f"{f} ({d.capacity_mw.sum()/1000:.0f} GW)")
ap = pd.read_parquet(C.OUT / "points_airports.parquet")
a = ap[ap["kind"].isin(["large_airport", "medium_airport"])]
ax.scatter(a["lon"], a["lat"], s=np.clip(a["pax_annual"].fillna(2e5) / 3e5, 6, 260), facecolors="none", edgecolors="#00a0c0", linewidths=1.0, marker="o", label="Airports (size=pax)")
ax.scatter(ap[ap["military"]]["lon"], ap[ap["military"]]["lat"], s=10, c="#006400", marker="^", label="Military airfields")
pt = pd.read_parquet(C.OUT / "points_ports.parquet")
ax.scatter(pt["lon"], pt["lat"], s=np.clip(pt["cargo_mt"].fillna(5) * 1.2, 10, 300), c="#0050ff", marker="s", alpha=0.7, label="Seaports (size=cargo)")
for _, r in a.nlargest(8, "pax_annual").iterrows():
    ax.annotate(r["iata"], (r["lon"], r["lat"]), fontsize=7, color="#006080", xytext=(3, 3), textcoords="offset points")
for _, r in pw.nlargest(6, "capacity_mw").iterrows():
    ax.annotate(str(r["name"])[:18], (r["lon"], r["lat"]), fontsize=6, xytext=(3, -8), textcoords="offset points")
ax.set_xlim(60, 98); ax.set_ylim(-1, 37.5); ax.set_aspect(1 / np.cos(np.radians(20)))
ax.legend(loc="lower left", fontsize=8, markerscale=0.6)
ax.set_title("Subcontinent Civ - infra check: rail (black), roads (motorway red / trunk orange / primary tan), airports, ports, power plants")
plt.tight_layout(); plt.savefig(out); print(out)
