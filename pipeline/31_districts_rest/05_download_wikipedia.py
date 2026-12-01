"""Cache Wikipedia wikitext (action=raw) for pages whose census tables we use as mirrors.
Wikipedia is only a mirror: the originating census is cited in sources json."""
import re, subprocess, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H

RAW = H.INTERIM / "districts" / "rest" / "raw" / "wikipedia"
UA = "subcontinent-civ-research/0.1 (open-data pipeline; contact via project)"
BASE_PAGES = ["Districts_of_Bhutan", "List_of_districts_of_Nepal", "Azad_Kashmir", "Gilgit-Baltistan"]


def nepal_district_pages():
    """English Wikipedia titles of the 77 Nepal district articles read by 15_nepal.py (needs 01_download_hdx.py)."""
    from npl_names import title
    import pyogrio
    zp = H.INTERIM / "districts" / "rest" / "raw" / "hdx" / "npl" / "npl_admin_boundaries.shp.zip"
    names = pyogrio.read_dataframe(f"zip://{zp}!npl_admin2.shp", columns=["adm2_name"], read_geometry=False).adm2_name
    return [title(n).replace(" ", "_") for n in names]


def get(title, tries=6):
    dest = RAW / f"{title}.wikitext"
    if dest.exists() and dest.stat().st_size > 500 and not dest.read_text()[:50].lstrip().startswith("<!DOCTYPE"):
        return dest
    RAW.mkdir(parents=True, exist_ok=True)
    url = f"https://en.wikipedia.org/w/index.php?title={title}&action=raw"
    for i in range(tries):
        out = subprocess.run(["curl", "-sS", "-L", "-m", "60", "-A", UA, url], capture_output=True)
        txt = out.stdout.decode("utf-8", "replace")
        m = re.match(r"\s*#REDIRECT\s*\[\[([^\]#]+)", txt, re.I)
        if out.returncode == 0 and m:
            url = "https://en.wikipedia.org/w/index.php?title=" + m.group(1).strip().replace(" ", "_") + "&action=raw"
            continue
        if out.returncode == 0 and len(txt) > 200 and not txt.lstrip().startswith("<!DOCTYPE") \
                and "too many requests" not in txt[:300].lower():
            dest.write_text(txt)
            return dest
        time.sleep(5 * (i + 1))
    raise RuntimeError(f"wikipedia fetch failed: {title}")


if __name__ == "__main__":
    PAGES = sys.argv[1:] or BASE_PAGES + nepal_district_pages()
    failed = []
    for p in PAGES:
        cached = (RAW / f"{p}.wikitext").exists()
        try:
            d = get(p); print("ok", p, d.stat().st_size)
        except RuntimeError as e:
            print("FAIL", p, e)
            failed.append(p)
        if not cached:
            time.sleep(2)   # be polite to en.wikipedia (shared IPs get HTTP 429)
    if failed:
        sys.exit(f"{len(failed)} Wikipedia page(s) failed: " + ", ".join(failed))
