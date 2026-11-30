"""Helpers to locate & download Census of India 2011 tables from the ORGI NADA catalogue
(https://www.censusindia.gov.in/nada).  Catalogue search via the NADA JSON API, file id via
the study's related-materials page.  Downloads cached under data/interim/districts/india/raw/."""
import json
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa: E402

BASE = "https://www.censusindia.gov.in/nada/index.php"
RAW = H.INTERIM / "districts" / "india" / "raw"


def _get(url: str, tries: int = 5) -> str:
    import time
    for i in range(tries):
        r = subprocess.run(["curl", "-sSL", "-f", "-m", "120", "--retry", "3", "--retry-all-errors", url],
                           capture_output=True, text=True)
        if r.returncode == 0:
            return r.stdout
        time.sleep(5 * (i + 1))
    raise RuntimeError(f"failed: {url}")


def search(keyword: str, title_prefix: str, year_suffix: str = "- 2011"):
    """Return {state_title: catalog_id} for titles starting with prefix and ending with year."""
    from urllib.parse import quote
    d = json.loads(_get(f"{BASE}/api/catalog/search?sk={quote(keyword)}&ps=3000"))["result"]
    out = {}
    for r in d["rows"]:
        t = r["title"].strip()
        if t.startswith(title_prefix) and t.endswith(year_suffix):
            state = t[len(title_prefix):].rsplit(year_suffix, 1)[0].strip().strip(",").strip()
            state = state.split(",")[-1].strip()
            out[state] = int(r["id"])
    return out


def download_table(table: str, keyword: str, title_prefix: str):
    """Download every state's file for a table; returns list of (state, path). Cached + manifest."""
    d = RAW / f"census_{table}"
    d.mkdir(parents=True, exist_ok=True)
    man_p = d / "manifest.json"
    man = json.loads(man_p.read_text()) if man_p.exists() else {}
    if not man:
        for state, cid in sorted(search(keyword, title_prefix).items()):
            html = _get(f"{BASE}/catalog/{cid}/related-materials")
            links = sorted(set(re.findall(r'/catalog/%d/download/(\d+)' % cid, html)))
            fn = re.findall(r'([A-Za-z0-9_\-]+\.(?:xlsx|xls|XLSX|XLS))', html)
            man[state] = {"catalog_id": cid, "download_ids": links, "filenames": sorted(set(fn))}
        man_p.write_text(json.dumps(man, indent=1))
    files = []
    for state, m in man.items():
        for did in m["download_ids"]:
            p = d / f"{m['catalog_id']}_{did}.bin"
            H.fetch(f"{BASE}/catalog/{m['catalog_id']}/download/{did}", p, min_bytes=1000)
            files.append((state, p))
    return files


if __name__ == "__main__":
    t = sys.argv[1]
    cfg = {"b18": ("division", "B-18: Industrial classification of main workers and marginal workers other than cultivators and agricultural labourers by sex and by section, division and class (total)"),
           "c16": ("mother tongue", "C-16: Population by mother tongue")}[t]
    for s, p in download_table(t, *cfg):
        print(s, p.name, p.stat().st_size)
