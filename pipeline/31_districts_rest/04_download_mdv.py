"""Download Maldives Census 2022 tables (Maldives Bureau of Statistics, statisticsmaldives.gov.mv)."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H

RAW = H.INTERIM / "districts" / "rest" / "raw" / "mdv_census2022"
B = "https://statisticsmaldives.gov.mv/mbs/wp-content/uploads/"
files = ["2023/09/Atoll-Level-Indicator-Sheet-Population.xlsx", "2023/09/Definitions-Population.xlsx",
         "2023/10/Atoll-Level-Indicator-Sheet-Emp.xlsx", "2023/09/Definitions-Employment.xlsx",
         "2023/07/P4.xlsx", "2023/07/H1.xlsx", "2023/07/H7.xlsx", "2023/07/H8.xlsx", "2023/09/ED2.xlsx",
         "2023/09/EC4_090423.xlsx", "2023/09/EC1_090423.xlsx", "2023/07/P2.xlsx"]
FAILED = []
for f in files:
    try:
        H.fetch(B + f, RAW / f.split("/")[-1], min_bytes=2000)
        print("ok", f)
    except Exception as e:
        print("FAIL", f, e)
        FAILED.append(f)

if FAILED:   # every table above is used downstream: stop the run instead of failing later with a missing file
    sys.exit(f"{len(FAILED)} download(s) failed: " + ", ".join(FAILED))
