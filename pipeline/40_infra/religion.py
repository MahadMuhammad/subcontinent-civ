"""Name/category based religion classifier for places of worship."""
import re
import numpy as np, pandas as pd

NAME_RULES = [  # order matters: specific minority keywords first
    ("bahai", r"bah[aá]['’]?[ií]|lotus temple"),
    ("jain", r"\bjain|derasar|digambar|shwetambar|svetambar|jinalaya|basadi|\bbasti\b.*jain|parshvanath|mahavir swami"),
    ("sikh", r"gurud?wara|gurdwara|gurudwara|\bgurdwar|sri guru|takht"),
    ("jewish", r"synagog|\bjewish|\bjudah\b|beth el"),
    ("zoroastrian", r"fire temple|agiary|atash|parsi"),
    ("buddhist", r"vihar[ae]?|viharaya|buddh|gomp?a\b|gonpa|monastery|stupa|pagoda|lhakhang|chorten|dzong|bodhi|dagoba|chaitya|dhamma"),
    ("christian", r"church|cathedral|chapel|basilica|\bst\.? |saint |ministr(y|ies)|parish|\bcsi\b|\bcni\b|mission|assembly of god|evangel|catholic|jesus|christ|mar thoma|syro"),
    ("muslim", r"masjid|mosque|musjid|jam[ae]'? |eidgah|idgah|dargah|imambar|imambargah|khanqah|mazar|ziarat|darbar shareef|sharif\b|islamic"),
    ("hindu", r"mandir|temple|devasthan|kovil|koil|\bdevi\b|\bshiv|shiva|\bram\b|krishna|hanuman|ganesh|ganapati|amman|perumal|durga|kali|\bmata\b|\bmaa\b|\bbaba\b|balaji|vishnu|narayan|venkateswara|sai baba|jagannath|thakur|math\b|devalaya|gudi\b|kshetra|dham\b|sabarimala|ayyappa|murugan"),
]
CAT_RULES = {
    "hindu_place_of_worship": "hindu", "muslim_place_of_worship": "muslim", "sikh_place_of_worship": "sikh",
    "buddhist_place_of_worship": "buddhist", "jewish_place_of_worship": "jewish", "christian_place_of_worship": "christian",
    "roman_catholic_place_of_worship": "christian", "pentecostal_place_of_worship": "christian", "baptist_place_of_worship": "christian",
    "anglican_or_episcopal_place_of_worship": "christian", "protestant_place_of_worship": "christian",
    "jehovahs_witness_place_of_worship": "christian", "methodist_place_of_worship": "christian", "orthodox_place_of_worship": "christian",
}
_RX = [(r, re.compile(p, re.I)) for r, p in NAME_RULES]


def by_name(name):
    if not isinstance(name, str):
        return None
    for r, rx in _RX:
        if rx.search(name):
            return r
    return None


def classify(names, cats=None, country=None):
    """Religion label: specific name keyword (jain/sikh/jewish/zoroastrian) > category > other name keyword.
    'temple' alone in Sri Lanka/Bhutan/Nepal-Buddhist contexts is left to category."""
    names = pd.Series(names).reset_index(drop=True)
    nm = names.map(by_name)
    cat = pd.Series(cats).reset_index(drop=True).map(CAT_RULES) if cats is not None else pd.Series([None] * len(names))
    strong = nm.isin(["bahai", "jain", "sikh", "jewish", "zoroastrian", "buddhist"])
    out = np.where(strong, nm, np.where(cat.notna(), cat, nm))
    out = pd.Series(out).where(pd.Series(out).notna(), "unknown")
    if country is not None:
        c = pd.Series(country).reset_index(drop=True)
        # 'temple' in Sri Lanka / Bhutan with no category is far more often Buddhist
        weak_temple = (out == "hindu") & cat.isna() & c.isin(["LK", "BT", "LKA", "BTN"]) & ~names.fillna("").str.contains(r"kovil|koil|amman|hindu|murugan|pillaiyar|sivan", case=False)
        out[weak_temple] = "buddhist"
    return out.values
