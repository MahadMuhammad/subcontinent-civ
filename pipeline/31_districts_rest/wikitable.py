"""Minimal MediaWiki table parser (for Wikipedia mirrors of census tables)."""
import re


def clean(cell):
    c = re.sub(r"<ref[^>]*/>", "", cell)
    c = re.sub(r"<ref[^>]*>.*?</ref>", "", c, flags=re.S)
    c = re.sub(r"\{\{(?:nts|sort|formatnum)\|([^|}]*)(?:\|[^}]*)?\}\}", r"\1", c)
    c = re.sub(r"\{\{change\|([^|}]*)\|[^}]*\}\}", r"\1", c)
    c = re.sub(r"\{\{efn[^{}]*(\{\{[^{}]*\}\}[^{}]*)*\}\}", "", c)
    c = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", c)
    c = re.sub(r"'''?", "", c)
    c = re.sub(r"<[^>]+>", " ", c)
    if re.match(r'^\s*[a-z\-]+\s*=\s*"[^"]*"\s*\|', c):          # attribute prefix e.g. align="right" |
        c = c.split("|", 1)[1]
    c = re.sub(r'^\s*(rowspan|colspan|scope|style|align)\s*=\s*"?[^|"]*"?\s*\|', "", c)
    return re.sub(r"\s+", " ", c).strip()


def tables(wikitext):
    out = []
    for m in re.finditer(r"\{\|", wikitext):
        end = wikitext.find("\n|}", m.start())
        body = wikitext[m.start(): end]
        rows = []
        for raw in re.split(r"\n\|-[^\n]*", body)[1:]:
            cells = []
            for line in raw.split("\n"):
                if not line or line[0] not in "|!":
                    if cells and line.strip():
                        cells[-1] += " " + line
                    continue
                parts = re.split(r"\|\||!!", line[1:])
                cells.extend(parts)
            rows.append([clean(c) for c in cells])
        out.append(rows)
    return out


def num(s):
    s = re.sub(r"[^\d.\-]", "", s or "")
    try:
        return float(s)
    except ValueError:
        return float("nan")
