"""Minimal Wikidata SPARQL helper (cached CSV, curl so the proxy/CA are honoured)."""
import subprocess, time
from pathlib import Path
import pandas as pd

UA = "subcontinent-civ-research-pipeline/0.1 (data pipeline)"


def sparql(query, dest, retries=3, timeout=300):
    dest = Path(dest)
    if dest.exists() and dest.stat().st_size > 100:
        return pd.read_csv(dest)
    dest.parent.mkdir(parents=True, exist_ok=True)
    for i in range(retries):
        tmp = dest.with_suffix(".part")
        rc = subprocess.call(["curl", "-sS", "-f", "-m", str(timeout), "-A", UA, "-H", "Accept: text/csv",
                              "--data-urlencode", f"query={query}", "https://query.wikidata.org/sparql", "-o", str(tmp)])
        if rc == 0 and tmp.exists() and tmp.stat().st_size > 50:
            tmp.rename(dest)
            return pd.read_csv(dest)
        time.sleep(10 * (i + 1))
    raise RuntimeError(f"wikidata query failed -> {dest}")
