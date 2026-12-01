"""Download Sri Lanka Census of Population and Housing 2024 district tables (DCS, www.statistics.gov.lk)."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H

RAW = H.INTERIM / "districts" / "rest" / "raw" / "lka_cph2024"
B = "https://www.statistics.gov.lk/Population/StaticalInformation/CPH2024/"
items = [f"PopulationA/A{i}" for i in range(1, 8)] + [f"HousingA/A{i}" for i in range(1, 17)] + \
        ["HH_DS_excel", "OHU_DS_excel", "GNLevel/GN_Level_Population_by_Sector"]
FAILED = []
for it in items:
    dest = RAW / (it.replace("/", "_") + ".xlsx")
    try:
        H.fetch(B + it, dest, min_bytes=2000)
        print("ok", dest.name, dest.stat().st_size)
    except Exception as e:
        print("FAIL", it, e)
        FAILED.append(it)
for pdf in ["CPH2024_Final_Eng.pdf"]:
    try:
        H.fetch("https://www.statistics.gov.lk//Resource/en/Population/CPH_2024/" + pdf, RAW / pdf, min_bytes=10000)
    except Exception as e:
        print("FAIL", pdf, e)
        FAILED.append(pdf)

if FAILED:   # every table above is used downstream: stop the run instead of failing later with a missing file
    sys.exit(f"{len(FAILED)} download(s) failed: " + ", ".join(FAILED))
