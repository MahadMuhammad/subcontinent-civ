"""Sri Lanka CPH 2024 Final Report (DCS, CPH2024_Final_Eng.pdf): district tables parsed from text.
Table 7.10 language literacy (aged 10+), Table 7.13 computer/digital literacy (5+),
Table 8.10 employment/unemployment (labour force 15+).  Output: _work/extras_lka.parquet"""
import re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa
import pandas as pd, geopandas as gpd
from pypdf import PdfReader

OUT = H.INTERIM / "districts" / "rest"; RAW = OUT / "raw" / "lka_cph2024"; WORK = OUT / "_work"
ALIAS = {"Moneragala": "Monaragala", "Rathnapura": "Ratnapura"}
NUM = r"([\d,]+(?:\.\d+)?)"


def page_with(reader, key):
    for p in reader.pages[15:]:
        t = p.extract_text() or ""
        if key in t:
            yield t


def rows(text, after, ncols):
    seg = text[text.find(after):]
    out = {}
    for line in seg.split("\n"):
        m = re.match(r"^\s*([A-Z][a-z]+(?: [A-Z][a-z]+)?)\s+" + r"\s+".join([NUM] * ncols) + r"\s*$", line.strip())
        if m and m.group(1) != "Sri Lanka":
            out[ALIAS.get(m.group(1), m.group(1))] = [float(v.replace(",", "")) for v in m.groups()[1:]]
    return out


def main():
    H.fetch("https://www.statistics.gov.lk//Resource/en/Population/CPH_2024/CPH2024_Final_Eng.pdf",
            RAW / "CPH2024_Final_Eng.pdf", min_bytes=10000)
    rd = PdfReader(str(RAW / "CPH2024_Final_Eng.pdf"))
    t710 = next(t for t in page_with(rd, "Table 7.10 : Language Literacy Rate by Language and District"))
    lit = rows(t710, "Table 7.10 :", 5)            # pop10+, at least one language, Sinhala, Tamil, English
    t713 = next(t for t in page_with(rd, "Table 7.13 : Computer and Digital Literacy Rate by District"))
    comp = rows(t713, "Table 7.13 :", 3)           # pop5+, computer, digital
    t810 = next(t for t in page_with(rd, "Table 8.10 : Employment Rate and Unemployment Rate by District"))
    emp = rows(t810, "District Labour Force", 5)   # labour force, employed, %, unemployed, %
    for n, d in [("7.10", lit), ("7.13", comp), ("8.10", emp)]:
        assert len(d) == 25, (n, sorted(d))
    g = gpd.read_file(WORK / "LKA.gpkg", ignore_geometry=True)[["district_id", "name", "pop_total"]]
    assert set(g.name) == set(lit) == set(comp) == set(emp), set(g.name) ^ set(lit)
    g["literacy_rate"] = g.name.map(lambda n: lit[n][1])
    g["x_lit_sinhala"] = g.name.map(lambda n: lit[n][2])
    g["x_lit_tamil"] = g.name.map(lambda n: lit[n][3])
    g["x_lit_english"] = g.name.map(lambda n: lit[n][4])
    g["x_computer_literacy"] = g.name.map(lambda n: comp[n][1])
    g["x_digital_literacy"] = g.name.map(lambda n: comp[n][2])
    g["workers_total"] = g.name.map(lambda n: emp[n][1])
    g["x_labour_force"] = g.name.map(lambda n: emp[n][0])
    g["x_unemployment_rate"] = g.name.map(lambda n: emp[n][4])
    g["work_participation"] = 100 * g.workers_total / g.pop_total
    g.drop(columns=["name", "pop_total"]).to_parquet(WORK / "extras_lka.parquet", index=False)
    print(g.describe().T[["min", "max"]])


if __name__ == "__main__":
    main()
