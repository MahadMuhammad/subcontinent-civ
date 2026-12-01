"""Render docs/HOW_IT_WAS_BUILT.md from docs/how_template.md + the actual repo (sources, scripts, rules, stats)."""
import argparse
import ast
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "app" / "public" / "data"
GENERATED = ROOT / "docs" / "HOW_IT_WAS_BUILT.md"  # not counted in its own statistics (keeps --check stable)


# only source and text files count as lines (globs like trailer/overlay/* also match JPEGs and PNGs)
TEXT_EXT = {".py", ".ts", ".css", ".html", ".js", ".cjs", ".mjs", ".sh", ".md"}


def loc(globs):
    n = 0
    for g in globs:
        for p in ROOT.glob(g):
            if (p.is_file() and p.suffix in TEXT_EXT and "node_modules" not in p.parts and "__pycache__" not in p.parts
                    and "build" not in p.relative_to(ROOT).parts and p != GENERATED):
                try:
                    n += sum(1 for _ in p.open(encoding="utf-8", errors="ignore"))
                except OSError:
                    pass
    return n


def stats():
    py = loc(["pipeline/**/*.py", "scripts/*.py"])
    rq = len(list(ROOT.glob("pipeline/**/*.rq")))
    ts = loc(["app/src/**/*.ts", "app/src/**/*.css", "app/index.html"])
    tr = loc(["trailer/*.cjs", "trailer/*.js", "trailer/*.sh", "trailer/*.py", "trailer/overlay/*.js", "trailer/overlay/*.css",
              "trailer/drift/*.py", "trailer/drift/*.cjs"])
    sh = loc(["pipeline/**/*.sh"])
    md = loc(["*.md", "docs/**/*.md", "data/interim/**/NOTES.md", "pipeline/about.md", "pipeline/**/NOTES.md",
              "app/*.md", "trailer/*.md"])
    src = json.loads((DATA / "sources.json").read_text())
    meta = json.loads((DATA / "meta.json").read_text())
    nh = json.loads((DATA / "hexes.json").read_text())["n"] if (DATA / "hexes.json").exists() else 0
    cities = len(json.loads((DATA / "cities.json").read_text()))
    wonders = len(json.loads((DATA / "wonders.json").read_text()))
    lenses = len(json.loads((DATA / "lenses.json").read_text()))
    d = json.loads((DATA / "districts.json").read_text())
    rows = [
        ("Lines of code", f"{py + ts + tr + sh:,} (Python pipeline {py:,} + {rq} SPARQL queries; TypeScript/CSS front end {ts:,}; trailer {tr:,}; shell {sh:,})"),
        ("Documentation & notes", f"{md:,} lines"),
        ("Data sources", f"{len(src)} registry entries ({len([s for s in src if not str(s.get('id','')).startswith('tc_ref')])} excluding individual cyclone references)"),
        ("Hexes", f"{nh:,} total ({sum(v['hexes'] for v in meta['national'].values()):,} in the 7 countries)"),
        ("Census districts", f"{d['n']:,} with {len(d['cols'])} columns"),
        ("Cities / wonders / lenses", f"{cities} / {wonders} / {lenses}"),
    ]
    return "| | |\n|---|---|\n" + "\n".join(f"| **{a}** | {b} |" for a, b in rows)


def sources_table():
    src = json.loads((DATA / "sources.json").read_text())
    by = {}
    for s in src:
        if str(s.get("id", "")).startswith("tc_ref"):
            continue
        by.setdefault(s.get("domain", "other"), []).append(s)
    names = {"base": "Base map", "terrain": "Terrain & climate", "people": "Population, economy, agriculture", "districts_india": "India census",
             "districts_rest": "Pakistan, Bangladesh, Nepal, Sri Lanka, Bhutan, Maldives censuses", "infra": "Infrastructure",
             "culture": "Culture, wonders, great people", "cities": "Cities", "hazards": "Hazards", "history": "History & empires",
             "cityinfo": "City encyclopedia", "nature": "Nature & wildlife", "society": "Languages, culture, world impact", "trailer": "Trailer"}
    out = []
    for dom, items in by.items():
        out.append(f"\n### {names.get(dom, dom)}\n\n| Source | Publisher | Year | Licence | Used for |\n|---|---|---|---|---|")
        for s in items:
            nm = str(s.get("name", "")).replace("|", "/")
            url = s.get("url") or ""
            if url and not url.startswith(("http://", "https://", "/", "#", "../")):
                url = "../" + url  # repo-relative path (e.g. pipeline/...): the guide is rendered inside docs/
            out.append(f"| {'[' + nm + '](' + url + ')' if url else nm} | {str(s.get('publisher', '')).replace('|', '/')} | {s.get('year', '')} | "
                       f"{str(s.get('license', '')).replace('|', '/')} | {str(s.get('used_for', '')).replace('|', '/')} |")
    nref = len([s for s in src if str(s.get("id", "")).startswith("tc_ref")])
    out.append(f"\n*Plus {nref} individual references for cyclone death tolls (listed in the app).*")
    return "\n".join(out)


def doc1(p):
    try:
        m = ast.parse(p.read_text(encoding="utf-8", errors="ignore"))
        d = ast.get_docstring(m)
        return (d or "").strip().split("\n")[0][:160]
    except (OSError, SyntaxError, ValueError):
        return ""


def scripts():
    out = []
    for d in sorted((ROOT / "pipeline").iterdir()):
        if d.is_dir() and d.name[:2].isdigit():
            out.append(f"\n**`pipeline/{d.name}/`**\n")
            for p in sorted(d.glob("*.py")):
                out.append(f"* `{p.name}` — {doc1(p) or '(helper)'}")
            for p in sorted(d.glob("*.sh")):
                out.append(f"* `{p.name}` — run script")
    for p in ["00_grid.py", "rules.py", "advisors.py", "90_build_app.py"]:
        out.append(f"* `pipeline/{p}` — {doc1(ROOT / 'pipeline' / p)}")
    out.append("\nEach domain folder in `data/interim/` has a `NOTES.md` (method, spot checks, caveats) and a `columns.json` (every column's label, unit, year and sources).")
    return "\n".join(out)


def rules():
    meta = json.loads((DATA / "meta.json").read_text())
    return "\n".join(f"* **{k.replace('_', ' ').title()}** — {v}" for k, v in meta.get("rules", {}).items())


LIMITS = """* Census years differ: India's latest census is 2011 (its 2021 census was postponed), Pakistan 2023, Bangladesh 2022, Nepal 2021, Sri Lanka 2024, Bhutan 2017, Maldives 2022.
* Crops come from MapSPAM 2010 (the 2020 release requires registration), livestock from GLW4 (2015), population and GDP for 2025.
* Bhutan districts have population only. City workforce ("citizens") is available for India and Bangladesh only.
* OpenStreetMap/Overture point coverage is India-heavy, so counts of museums and colleges are less comparable across borders.
* GBIF wildlife occurrences reflect where people record sightings, not true ranges.
* Pre-modern borders in the Eras view are approximate (Seshat Cliopatria); boundaries of pre-modern states were often fluid.
* Floods cover 1985–2019 (Dartmouth Flood Observatory). There is no landslide or heatwave layer.
* China-administered disputed areas carry terrain only. Neighbouring countries are not drawn (unexplored fog).
* The continental-drift intro simplifies plate motion: Africa and Eurasia are fixed, India, Antarctica and Australia move as rigid blocks, and India docks into its present outline (no Greater India, no crustal shortening). It is an illustration, not a reconstruction.
* City founding dates: {{FOUNDED}} of the {{N_CITIES}} cities on the map have one in the city encyclopedia; ancient dates are approximate and carry a confidence label (archaeological, first mention, documented founding, municipal status, estimated)."""


def counts():
    rd = lambda f: json.loads((DATA / f).read_text())
    src = rd("sources.json"); meta = rd("meta.json"); h = rd("hexes.json")
    nsrc = len([x for x in src if not str(x.get("id", "")).startswith("tc_ref")])  # the same count as the header and SUMMARY
    return {"N_SRC": f"{nsrc}", "N_HEX": f"{h['n']:,}", "N_HEX_IN": f"{sum(v['hexes'] for v in meta['national'].values()):,}",
            "N_DIST": f"{rd('districts.json')['n']:,}", "N_CITIES": f"{len(rd('cities.json'))}", "N_WONDERS": f"{len(rd('wonders.json'))}",
            "FOUNDED": f"{sum(1 for v in rd('cityinfo.json').values() if isinstance(v, dict) and v.get('founded_year') is not None)}",
            "N_LENSES": f"{len(rd('lenses.json'))}", "N_LAYERS": f"{len(rd('features.json')['layers'])}", "N_ADVISORS": f"{len(rd('advisors.json')['advisors'])}"}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, default=ROOT / "docs" / "HOW_IT_WAS_BUILT.md", help="output path")
    ap.add_argument("--check", action="store_true", help="do not write; exit 1 if the output file is out of date")
    a = ap.parse_args()
    t = (ROOT / "docs" / "how_template.md").read_text()
    t = t.replace("{{STATS}}", stats()).replace("{{SOURCES_TABLE}}", sources_table()).replace("{{SCRIPTS}}", scripts())
    t = t.replace("{{RULES}}", rules()).replace("{{LIMITS}}", LIMITS)
    for k, v in counts().items():
        t = t.replace("{{" + k + "}}", v)
    left = sorted(set(re.findall(r"\{\{[A-Z_]+\}\}", t)))
    if left:
        sys.exit(f"unfilled placeholders in docs/how_template.md: {left}")
    if a.check:
        same = a.out.exists() and a.out.read_text() == t
        print(f"{a.out}: {'up to date' if same else 'OUT OF DATE (run python3 scripts/make_docs.py)'}")
        sys.exit(0 if same else 1)
    a.out.write_text(t)
    print("wrote", a.out, len(t.splitlines()), "lines")


if __name__ == "__main__":
    main()
