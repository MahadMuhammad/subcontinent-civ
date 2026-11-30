"""Print terrain values for well-known places (used for NOTES.md spot checks)."""
import pandas as pd

from _common import H, OUT

PLACES = [("Mt Everest", 86.925, 27.988), ("K2", 76.513, 35.881), ("Nanga Parbat", 74.589, 35.237),
          ("Kangchenjunga", 88.147, 27.703), ("Leh", 77.58, 34.16), ("Jaisalmer (Thar)", 70.91, 26.91),
          ("Cholistan", 71.8, 28.5), ("Jacobabad", 68.44, 28.28), ("Quetta", 67.0, 30.18),
          ("Mawsynram", 91.58, 25.30), ("Cherrapunji", 91.73, 25.27), ("Shillong", 91.88, 25.57),
          ("Delhi", 77.21, 28.61), ("Ludhiana", 75.85, 30.90), ("Lahore", 74.34, 31.55),
          ("Patna", 85.14, 25.6), ("Kolkata", 88.36, 22.57), ("Dhaka", 90.41, 23.81),
          ("Sundarbans", 89.2, 21.95), ("Mumbai", 72.88, 19.08), ("Pune (Deccan)", 73.86, 18.52),
          ("Hyderabad IN", 78.47, 17.38), ("Nagpur", 79.09, 21.15), ("Bengaluru", 77.59, 12.97),
          ("Chennai", 80.27, 13.08), ("Agumbe (W Ghats)", 75.09, 13.51), ("Kathmandu", 85.32, 27.71),
          ("Thimphu", 89.64, 27.47), ("Colombo", 79.86, 6.93), ("Nuwara Eliya", 80.78, 6.97),
          ("Jaffna", 80.01, 9.66), ("Malé", 73.51, 4.17), ("Kavaratti (Lakshadweep)", 72.64, 10.57),
          ("Port Blair", 92.73, 11.62), ("Rann of Kutch", 70.0, 23.9), ("Karachi", 67.01, 24.86),
          ("Hyderabad PK (Indus)", 68.37, 25.39), ("Srinagar", 74.8, 34.08), ("Gilgit", 74.31, 35.92)]
COLS = ["elev_mean_m", "elev_max_m", "elev_std_m", "temp_mean_c", "temp_max_warm_c", "temp_min_cold_c",
        "precip_mm", "monsoon_share", "dist_coast_km", "civ_terrain", "civ_relief", "civ_feature",
        "region_name", "river_name", "river_dis_max_cms"]


def main():
    d = pd.read_parquet(OUT / "hex_terrain.parquet").set_index("hex_id")
    names, lons, lats = zip(*PLACES)
    ids = H.lonlat_to_hex(list(lons), list(lats))
    rows = []
    for n, i in zip(names, ids):
        r = d.loc[i, [c for c in COLS if c in d.columns]] if i is not None else pd.Series(dtype=object)
        rows.append(pd.Series({"place": n, "hex_id": i, **r.to_dict()}))
    t = pd.DataFrame(rows)
    pd.set_option("display.width", 300); pd.set_option("display.max_columns", 30)
    print(t.round(2).to_string(index=False))
    return t


if __name__ == "__main__":
    main()
