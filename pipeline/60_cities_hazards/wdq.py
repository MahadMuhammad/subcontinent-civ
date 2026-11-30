"""Cached Wikidata SPARQL -> DataFrame (CSV), with retries / backoff (shared IP is rate-limited)."""
import subprocess, io, time, hashlib
from pathlib import Path
import pandas as pd
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H
RAW_WD = H.RAW / "wikidata"

def sparql_df(q: str, name: str) -> pd.DataFrame:
    dest = RAW_WD / f"{name}.csv"
    if dest.exists() and dest.stat().st_size > 0:
        return pd.read_csv(dest)
    RAW_WD.mkdir(parents=True, exist_ok=True)
    qf = RAW_WD / f"{name}.rq"; qf.write_text(q)
    for i in range(6):
        r = subprocess.run(["curl", "-sS", "-m", "290", "-A", "SubcontinentCiv-data-pipeline/0.1 (research)",
                            "-H", "Accept: text/csv", "--data-urlencode", f"query@{qf}",
                            "https://query.wikidata.org/sparql"], capture_output=True, text=True)
        t = r.stdout
        if r.returncode == 0 and t and "<html" not in t[:500].lower() and "Exception" not in t[:2000] and t.count("\n") > 0 and "," in t.split("\n")[0]:
            dest.write_text(t)
            return pd.read_csv(io.StringIO(t))
        print("sparql retry", name, i, t[:200].replace("\n", " "), file=sys.stderr)
        time.sleep(20 * (i + 1))
    raise RuntimeError("sparql failed " + name)
