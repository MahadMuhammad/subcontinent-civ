"""Download Pakistan Census 2023 district-wise Excel tables from PBS (www.pbs.gov.pk/result-excel/).
Tables: 1 (area/pop/sex/urban/hh), 9 (religion), 12 (literacy), 14 (employment),
22 (lighting/fuel), 23 (drinking water), 24 (toilet)."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H

RAW = H.INTERIM / "districts" / "rest" / "raw" / "pbs2023"
BASE = "https://www.pbs.gov.pk/wp-content/uploads/2020/07/"
TABLES = ["1", "9", "12", "14", "22", "23", "24", "21"]
FAILED = []
UNITS = ["punjab_districts", "sindh_districts", "kp_districts", "balochistan_districts", "islamabad"]
for t in TABLES:
    for u in UNITS:
        f = f"table_{t}_{u}.xlsx"
        try:
            H.fetch(BASE + f, RAW / f, min_bytes=1000)
            print("ok", f)
        except Exception as e:
            print("FAIL", f, e)
            FAILED.append(f)
# national table 1 for validation
for f in ["table_1_national.xlsx"]:
    H.fetch(BASE + f, RAW / f, min_bytes=1000)

if FAILED:   # every table above is used downstream: stop the run instead of failing later with a missing file
    sys.exit(f"{len(FAILED)} download(s) failed: " + ", ".join(FAILED))
