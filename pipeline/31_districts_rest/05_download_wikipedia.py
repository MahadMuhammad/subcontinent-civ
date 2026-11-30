"""Cache Wikipedia wikitext (action=raw) for pages whose census tables we use as mirrors.
Wikipedia is only a mirror: the originating census is cited in sources json."""
import re, subprocess, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H

RAW = H.INTERIM / "districts" / "rest" / "raw" / "wikipedia"
UA = "subcontinent-civ-research/0.1 (open-data pipeline; contact via project)"
PAGES = sys.argv[1:] or ["Districts_of_Bhutan", "List_of_districts_of_Nepal", "Azad_Kashmir", "Gilgit-Baltistan"]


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
    for p in PAGES:
        try:
            d = get(p); print("ok", p, d.stat().st_size)
        except Exception as e:
            print("FAIL", p, e)
        time.sleep(2)
