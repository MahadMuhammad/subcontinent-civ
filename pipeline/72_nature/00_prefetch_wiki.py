"""Patiently pre-fetch (cache) the en.wikipedia pages this domain parses.

en.wikipedia.org rate-limits the shared egress IP (HTTP 429), so this walks the page list
slowly with long back-offs; everything lands in data/interim/nature/cache/wphtml/ and later
scripts read from the cache.  Safe to re-run (cached pages are skipped).
"""
from __future__ import annotations

import importlib
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402

SYMBOL_PAGES = ["National symbols of India", "National symbols of Pakistan", "National symbols of Bangladesh",
                "National symbols of Nepal", "National symbols of Bhutan", "National symbols of Sri Lanka",
                "National symbols of the Maldives", "List of Indian state symbols", "List of Indian state animals",
                "List of Indian state birds", "List of Indian state flowers", "List of Indian state trees",
                "List of Pakistani provincial symbols", "Provincial symbols of Pakistan"]


def titles():
    out = list(SYMBOL_PAGES)
    peaks = importlib.import_module("01_peaks")
    rivers = importlib.import_module("02_rivers")
    out += [r[2] for r in rivers.RIVERS]
    try:
        df = peaks.parse_list()
        out += [t for t in df.wiki_title.dropna()]
    except Exception as e:  # noqa: BLE001
        print("peak list not cached yet", e)
    out += [t for t, _ in peaks.EXTRA]
    return list(dict.fromkeys(out))


def main():
    common.TRIES_HTML = 1
    todo = titles()
    done = 0
    while todo:
        t = todo.pop(0)
        try:
            common.wiki_html(t)
            done += 1
            print("ok", t, flush=True)
        except RuntimeError as e:
            if "404" in str(e):
                print("404", t, flush=True)
                continue
            todo.append(t)
            print("429 wait", t, len(todo), flush=True)
            time.sleep(90)
    print("done", done)


if __name__ == "__main__":
    main()
