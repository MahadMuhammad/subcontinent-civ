"""Wikitext -> plain text, infobox parsing and sentence helpers (cityinfo domain)."""
from __future__ import annotations

import re

import mwparserfromhell as mw
from mwparserfromhell.nodes import Comment, Heading, Tag, Template, Text, Wikilink, ExternalLink, HTMLEntity

DROP_TPL = re.compile(r"^(cite|citation|sfn|harvnb|efn|refn|reflist|notelist|main|see also|further|"
                      r"citation needed|cn|clarify|when|who|which|dubious|vague|according to whom|"
                      r"short description|use dmy|use indian|use british|engvarb|pp-|coord|infobox|"
                      r"multiple image|image|gallery|pie chart|bar box|bar chart|historical populations|"
                      r"weather box|climate|navbox|portal|commons|wikivoyage|authority control|"
                      r"good article|featured article|redirect|about|distinguish|other uses|for|"
                      r"rp|r|ref|webarchive|dead link|update|more citations|unreferenced|sic|"
                      r"listen|audio|ipa|respell|pronunciation|toc|clear|wide image|panorama|"
                      r"location map|osm|maplink|graph|chart|quote box|cquote|blockquote|"
                      r"census|religion|indian|pakistan|bangladesh|nepal|sri lanka|cities|largest|"
                      r"tl|sidebar|col-|div col|columns-list|hlist|flatlist|plainlist|"
                      r"unbulleted list|lang-rtl|nbsp|spaces|anchor|vs|nowrap begin|end|"
                      r"verify|failed verification|better source|page needed|full citation|"
                      r"self-published|primary source|irrelevant citation|by whom|where|year needed)",
                      re.I)
FIRST_ARG_TPL = re.compile(r"^(nowrap|nobr|small|big|smaller|larger|em|strong|abbr|lang-rtl|transl|"
                           r"transliteration|ill|interlanguage link|illm|ill2|w|wikt|noitalic|nastaliq|"
                           r"script|font|resize|sc|smallcaps|ublist|ubl|linktext|hindi|urdu|bengali|"
                           r"sanskrit|tamil|nepali|sinhala|keep together|mvar|math|iast|translit|"
                           r"angbr|ism|plainlink|lj|lang-ur|ruby)$", re.I)


def _tpl_text(t: Template) -> str:
    name = str(t.name).strip()
    low = name.lower().replace("_", " ")
    pos = [p for p in t.params if not p.showkey]

    def arg(i):
        return render(pos[i].value).strip() if len(pos) > i else ""

    if low in ("convert", "cvt", "convert/2"):
        if len(pos) >= 2:
            v, u = arg(0), arg(1)
            if u in ("-", "to", "and", "–") and len(pos) >= 4:
                return f"{v}–{arg(2)} {arg(3)}"
            return f"{v} {u}"
        return ""
    if low in ("circa", "c.", "c", "ca", "ca."):
        return "c. " + arg(0) if pos else "c."
    if low in ("bce", "bc", "b.c.", "b.c.e."):
        return (arg(0) + " BCE").strip()
    if low in ("ce", "ad", "a.d.", "c.e."):
        return (arg(0) + " CE").strip()
    if low in ("floruit", "fl.", "fl"):
        return "fl. " + arg(0)
    if low in ("reign", "r.", "r"):
        return "r. " + "–".join(x for x in (arg(0), arg(1)) if x)
    if low in ("as of",):
        return "As of " + " ".join(x for x in (arg(0), arg(1), arg(2)) if x)
    if low in ("inrconvert", "inr", "₹"):
        return "₹" + arg(0) + ((" " + arg(1)) if len(pos) > 1 and arg(1) in ("crore", "lakh", "b", "m") else "")
    if low in ("lang", "langx"):
        return arg(1)
    if low.startswith("lang-"):
        return arg(0)
    if low in ("snd", "spaced ndash", "spnd", "ndash", "–"):
        return " – "
    if low in ("mdash", "--", "spaced mdash"):
        return " — "
    if low in ("'", "' \"", "\" '", "'s"):
        return "'"
    if low in ("frac",):
        return "/".join(arg(i) for i in range(len(pos)))
    if low in ("ordinal",):
        return arg(0)
    if low in ("increase", "decrease", "steady", "nbsp", "-", "·", "dot", "middot"):
        return " " if low == "nbsp" else ""
    if low in ("sup", "sub"):
        return arg(0)
    if low in ("lit", "literally"):
        return "lit. " + arg(0)
    if low in ("start date", "start date and age", "end date", "birth date", "death date"):
        return "-".join(x for x in (arg(0), arg(1), arg(2)) if x and x.isdigit())
    if low in ("val",):
        return arg(0)
    if FIRST_ARG_TPL.match(low):
        return arg(0)
    if DROP_TPL.match(low):
        return ""
    return ""


def render(code) -> str:
    if isinstance(code, str):
        code = mw.parse(code)
    out = []
    for n in code.nodes:
        if isinstance(n, Text):
            out.append(str(n))
        elif isinstance(n, Wikilink):
            title = str(n.title).strip()
            tl = title.lower()
            if tl.startswith(("file:", "image:", "category:", "media:")) or re.match(r"^[a-z]{2,3}:", tl):
                continue
            out.append(render(n.text) if n.text is not None else title.split("#")[0] or title)
        elif isinstance(n, ExternalLink):
            if n.title is not None:
                out.append(render(n.title))
        elif isinstance(n, Template):
            out.append(_tpl_text(n))
        elif isinstance(n, Tag):
            tg = str(n.tag).lower()
            if tg in ("ref", "references", "gallery", "table", "timeline", "math", "score", "imagemap",
                      "mapframe", "graph", "syntaxhighlight", "templatestyles", "noinclude"):
                continue
            if tg == "br":
                out.append(" ")
                continue
            if n.wiki_markup and n.wiki_markup.startswith("{|"):
                continue
            if tg in ("li", "dd", "dt"):
                out.append("\n")
                continue
            if n.contents is not None:
                out.append(render(n.contents))
        elif isinstance(n, Heading):
            out.append("\n\n" + "=" * n.level + " " + render(n.title).strip() + " " + "=" * n.level + "\n")
        elif isinstance(n, HTMLEntity):
            out.append(n.normalize())
        elif isinstance(n, Comment):
            continue
        else:
            out.append(str(n))
    return "".join(out)


def tidy(s: str) -> str:
    s = re.sub(r"\[\d+\]|\[[a-z]\]|\[citation needed\]", "", s)
    s = s.replace(" ", " ")
    s = re.sub(r"'{2,}", "", s)
    s = re.sub(r"\(\s*[;,]?\s*\)", "", s)
    s = re.sub(r"\(\s*[;,]\s*", "(", s)
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r" +([,.;:)])", r"\1", s)
    s = re.sub(r"\( +", "(", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def wikitext_to_text(wt: str) -> str:
    # drop tables entirely ({| ... |}) before parsing
    wt = re.sub(r"(?ms)^\{\|.*?^\|\}", "", wt)
    return tidy(render(mw.parse(wt)))


def sections(text: str):
    """Split rendered text into [(heading_path, level, body)] ; lead has heading ''."""
    parts = re.split(r"\n(={2,6}) (.+?) ={2,6}\n", "\n" + text)
    out = [("", 1, parts[0].strip())]
    stack = []
    for i in range(1, len(parts), 3):
        lvl = len(parts[i]); title = parts[i + 1].strip(); body = parts[i + 2].strip()
        stack = [s for s in stack if s[0] < lvl] + [(lvl, title)]
        out.append((" > ".join(t for _, t in stack), lvl, body))
    return out


def infobox(wt: str):
    """{param: rendered text} of the first Infobox template ('' if none)."""
    code = mw.parse(wt)
    for t in code.filter_templates(recursive=False):
        if str(t.name).strip().lower().startswith("infobox"):
            d = {"_name": str(t.name).strip()}
            for p in t.params:
                k = str(p.name).strip().lower()
                d[k] = tidy(render(p.value))
                d["_raw_" + k] = str(p.value)
            return d
    return {}


ABBR = r"(?:c|ca|St|Dr|Mr|Mrs|Ms|Jr|Sr|Lt|Col|Gen|Capt|Prof|Sir|No|Nos|vs|approx|est|Ltd|Co|Inc|Govt|i\.e|e\.g|lit|viz|al|cf|fl|r|b|d|Mt|Ft|Pt|Rs|U\.S|U\.K|B\.C|A\.D|Hon|Smt|Sri|Shri|Rev|Bros|etc|incl|Jan|Feb|Mar|Apr|Aug|Sept|Sep|Oct|Nov|Dec|[A-Z])"
_SPLIT = re.compile(r"(?<=[.!?])[\"')\]]?\s+(?=[A-Z0-9\"'(ऀ-෿])")


def split_sentences(text: str):
    text = re.sub(r"\s+", " ", text or "").strip()
    if not text:
        return []
    raw = _SPLIT.split(text)
    out = []
    for s in raw:
        if out and (re.search(r"(?:^|[\s(])" + ABBR + r"\.$", out[-1]) or re.search(r"\b\d{1,2}\.$", out[-1]) and False):
            out[-1] = out[-1] + " " + s
        else:
            out.append(s)
    return [s.strip() for s in out if s.strip()]


def first_sentences(text: str, n=3, maxchars=700):
    ss = split_sentences(text)
    out = []
    for s in ss:
        if out and len(" ".join(out + [s])) > maxchars:
            break
        out.append(s)
        if len(out) >= n:
            break
    return " ".join(out)
