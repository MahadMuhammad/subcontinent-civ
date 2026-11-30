"""Parse Census 2011 B-18 (NIC-2008 division level, main+marginal non-agricultural workers)."""
import pandas as pd


def parse_b18(path) -> pd.DataFrame:
    """Return long df [census_code, division, main, marginal] for district rows, division level."""
    x = pd.read_excel(path, header=None, dtype=str)
    # locate the header row whose first cell is 'Table'
    x = x[x[0].astype(str).str.match(r"^B\d{4}")]
    x = x[x[5].astype(str).str.strip().isin(["000", "0"]) & x[6].astype(str).str.strip().isin(["0000", "0"])]
    out = pd.DataFrame({
        "state_code": pd.to_numeric(x[1], errors="coerce"),
        "census_code": pd.to_numeric(x[2], errors="coerce"),
        "division": pd.to_numeric(x[4], errors="coerce"),
        "name": x[7].astype(str).str.strip(),
        "main": pd.to_numeric(x[8], errors="coerce"),
        "marginal": pd.to_numeric(x[17], errors="coerce"),
    })
    return out
