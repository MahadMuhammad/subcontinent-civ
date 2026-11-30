"""Spot checks of hex_eras.parquet (written to data/interim/history/spot_checks.json)."""
import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa: E402

OUT = H.INTERIM / "history"
CHECKS = [  # (place, lon, lat, year, expected polity_id)
    ("Pataliputra (Patna)", 85.137, 25.594, -250, "maurya"),
    ("Delhi", 77.209, 28.614, 1650, "mughal"),
    ("Lahore", 74.344, 31.550, 1830, "sikh_empire"),
    ("Kandy", 80.636, 7.291, 1700, "kandy"),
    ("Kathmandu", 85.324, 27.717, 1800, "nepal_kingdom"),
    ("Dhaka", 90.399, 23.811, 1965, "pakistan"),
    ("Dhaka", 90.399, 23.811, 1972, "bangladesh"),
    ("Dhaka", 90.399, 23.811, 1975, "bangladesh"),
    ("Thanjavur", 79.137, 10.787, 1000, "chola"),
    ("Mohenjo-daro", 68.138, 27.329, -2200, "indus_valley"),
    ("Harappa", 72.866, 30.631, -2200, "indus_valley"),
    ("Ujjain (Avanti)", 75.784, 23.179, -500, "avanti"),
    ("Taxila", 72.830, 33.746, -320, "macedonian"),
    ("Mathura", 77.674, 27.492, 150, "kushan"),
    ("Pataliputra (Patna)", 85.137, 25.594, 400, "gupta"),
    ("Kannauj", 79.918, 27.055, 640, "harsha"),
    ("Badami", 75.678, 15.918, 640, "chalukya_badami"),
    ("Manyakheta", 77.147, 17.200, 900, "rashtrakuta"),
    ("Hampi (Vijayanagara)", 76.460, 15.335, 1500, "vijayanagara"),
    ("Gaur (Bengal)", 88.133, 24.867, 1500, "bengal_sultanate"),
    ("Gulbarga", 76.834, 17.329, 1400, "bahmani"),
    ("Agra", 78.008, 27.177, 1600, "mughal"),
    ("Pune", 73.856, 18.520, 1760, "maratha"),
    ("Sivasagar (Ahom)", 94.640, 26.985, 1700, "ahom"),
    ("Malé", 73.509, 4.175, 1700, "maldives_sultanate"),
    ("Malé", 73.509, 4.175, 2024, "maldives"),
    ("Punakha", 89.863, 27.591, 1900, "bhutan"),
    ("Colombo", 79.861, 6.927, 1900, "british_ceylon"),
    ("Goa (Panaji)", 73.828, 15.490, 1950, "portuguese_india"),
    ("Kolkata", 88.364, 22.573, 1900, "british_raj"),
    ("Kathmandu", 85.324, 27.717, 2024, "nepal"),
    ("Karachi", 67.010, 24.861, 2024, "pakistan"),
]


def main():
    e = pd.read_parquet(OUT / "hex_eras.parquet").set_index("hex_id")
    rows = []
    for place, lon, lat, y, exp in CHECKS:
        h = H.lonlat_to_hex([lon], [lat])[0]
        got = e.at[h, f"y_{y}"] if h in e.index else None
        rows.append({"place": place, "lon": lon, "lat": lat, "year": y, "hex_id": h, "expected": exp,
                     "got": got, "ok": got == exp})
        print(f"{'OK ' if got == exp else 'BAD'} {place:24s} {y:6d} {h:10s} expected {exp:20s} got {got}")
    (OUT / "spot_checks.json").write_text(json.dumps(rows, indent=1))
    print(sum(r["ok"] for r in rows), "/", len(rows), "ok")


if __name__ == "__main__":
    main()
