"""Language metadata: census/label -> ISO 639-3 (for Glottolog family) and script in the
country context.  Families come from Glottolog (classification path), not from this table.

Script choices follow each language's Wikipedia article ("writing system" in infobox) and
official usage in the given country (e.g. Punjabi: Gurmukhi in India, Shahmukhi in Pakistan).
"""

# label -> (iso639-3, default script, wikipedia article)
LANGS = {
    # --- Indo-Aryan
    "Hindi": ("hin", "Devanagari", "Hindi"),
    "Marathi": ("mar", "Devanagari", "Marathi language"),
    "Bengali": ("ben", "Bengali-Assamese", "Bengali language"),
    "Odia": ("ory", "Odia", "Odia language"),
    "Gujarati": ("guj", "Gujarati", "Gujarati language"),
    "Punjabi": ("pan", "Gurmukhi", "Punjabi language"),
    "Assamese": ("asm", "Bengali-Assamese", "Assamese language"),
    "Bhili/Bhilodi": ("bhb", "Devanagari", "Bhili language"),
    "Dogri": ("dgo", "Devanagari", "Dogri language"),
    "Nepali": ("npi", "Devanagari", "Nepali language"),
    "Maithili": ("mai", "Devanagari", "Maithili language"),
    "Konkani": ("gom", "Devanagari", "Konkani language"),
    "Halabi": ("hlb", "Devanagari", "Halbi language"),
    "Khandeshi": ("khn", "Devanagari", "Khandeshi language"),
    "Urdu": ("urd", "Perso-Arabic (Nastaliq)", "Urdu"),
    "Sindhi": ("snd", "Perso-Arabic (Sindhi)", "Sindhi language"),
    "Saraiki": ("skr", "Perso-Arabic (Shahmukhi)", "Saraiki language"),
    "Hindko": ("hno", "Perso-Arabic (Shahmukhi)", "Hindko"),
    "Mewati": ("wtm", "Perso-Arabic (Nastaliq)", "Mewati language"),
    "Pahari-Pothwari": ("phr", "Perso-Arabic (Shahmukhi)", "Pahari-Pothwari"),
    "Gujari": ("gju", "Perso-Arabic (Nastaliq)", "Gujari language"),
    "Bhojpuri": ("bho", "Devanagari", "Bhojpuri language"),
    "Bajjika": ("bho", "Devanagari", "Bajjika"),        # no ISO code; Glottolog classes it with Bihari (Bhojpuri used for family)
    "Awadhi": ("awa", "Devanagari", "Awadhi language"),
    "Tharu": ("thl", "Devanagari", "Tharu languages"),
    "Khash": ("npi", "Devanagari", "Khas people"),      # Nepal 2021 census 'Khash' = Khas (Karnali) speech, Nepali-related
    "Doteli": ("dty", "Devanagari", "Doteli language"),
    "Chakma": ("ccp", "Chakma (Ajhapat)", "Chakma language"),
    "Sinhala": ("sin", "Sinhala", "Sinhala language"),
    "Dhivehi": ("div", "Thaana", "Maldivian language"),
    # --- Dardic (within Indo-Aryan)
    "Kashmiri": ("kas", "Perso-Arabic (Nastaliq)", "Kashmiri language"),
    "Shina": ("scl", "Perso-Arabic (Nastaliq)", "Shina language"),
    "Khowar": ("khw", "Perso-Arabic (Nastaliq)", "Khowar language"),
    "Kalasha": ("kls", "Latin / Perso-Arabic", "Kalasha language"),
    "Kohistani": ("mvy", "Perso-Arabic (Nastaliq)", "Indus Kohistani language"),
    # --- Iranian
    "Pashto": ("pbu", "Perso-Arabic (Pashto)", "Pashto"),
    "Balochi": ("bgp", "Perso-Arabic (Nastaliq)", "Balochi language"),
    # --- Dravidian
    "Tamil": ("tam", "Tamil", "Tamil language"),
    "Telugu": ("tel", "Telugu", "Telugu language"),
    "Kannada": ("kan", "Kannada", "Kannada"),
    "Malayalam": ("mal", "Malayalam", "Malayalam"),
    "Tulu": ("tcy", "Kannada", "Tulu language"),
    "Gondi": ("gon", "Devanagari", "Gondi language"),
    "Brahui": ("brh", "Perso-Arabic (Nastaliq)", "Brahui language"),
    # --- Sino-Tibetan
    "Lushai/Mizo": ("lus", "Latin", "Mizo language"),
    "Nissi/Dafla": ("njz", "Latin", "Nyishi language"),
    "Adi": ("adi", "Latin", "Adi language"),
    "Manipuri": ("mni", "Meitei (Meetei Mayek)", "Meitei language"),
    "Khasi": ("kha", "Latin", "Khasi language"),
    "Bhotia": ("sip", "Tibetan", "Bhotia"),
    "Garo": ("grt", "Latin", "Garo language"),
    "Bodo": ("brx", "Devanagari", "Boro language"),
    "Kinnauri": ("kfk", "Devanagari", "Kinnauri language"),
    "Mishmi": ("clk", "Latin", "Mishmi languages"),
    "Thado": ("tcz", "Latin", "Thadou language"),
    "Tibetan": ("bod", "Tibetan", "Lhasa Tibetan"),
    "Lepcha": ("lep", "Lepcha (Róng)", "Lepcha language"),
    "Wancho": ("nnp", "Latin", "Wancho language"),
    "Konyak": ("nbe", "Latin", "Konyak language"),
    "Ao": ("njo", "Latin", "Ao language"),
    "Lotha": ("njh", "Latin", "Lotha language"),
    "Chakru/Chokri": ("nri", "Latin", "Chokri language"),
    "Chang": ("nbc", "Latin", "Chang language"),
    "Phom": ("nph", "Latin", "Phom language"),
    "Sangtam": ("nsa", "Latin", "Sangtam language"),
    "Angami": ("njm", "Latin", "Angami language"),
    "Zeliang": ("nzm", "Latin", "Zeliang language"),
    "Mao": ("nbi", "Latin", "Mao language (Sino-Tibetan)"),
    "Kabui": ("nbu", "Latin", "Rongmei language"),
    "Tangkhul": ("nmf", "Latin", "Tangkhul language"),
    "Lakher": ("mrh", "Latin", "Mara language"),
    "Karbi/Mikir": ("mjw", "Latin", "Karbi language"),
    "Dimasa": ("dis", "Latin", "Dimasa language"),
    "Balti": ("bft", "Perso-Arabic (Nastaliq)", "Balti language"),
    "Limbu": ("lif", "Limbu (Sirijonga)", "Limbu language"),
    "Tamang": ("taj", "Tibetan / Devanagari", "Tamang language"),
    "Gurung": ("gvr", "Devanagari", "Gurung language"),
    "Dzongkha": ("dzo", "Tibetan (Dzongkha)", "Dzongkha"),
    "Tshangla": ("tsj", "Tibetan (Dzongkha)", "Tshangla language"),
    "Bumthangkha": ("kjz", "Tibetan (Dzongkha)", "Bumthang language"),
    "Kurtöp": ("xkz", "Tibetan (Dzongkha)", "Kurtöp language"),
    "Khengkha": ("xkf", "Tibetan (Dzongkha)", "Khengkha language"),
    "Dzala": ("dzl", "Tibetan (Dzongkha)", "Dzala language"),
    "Nyenkha": ("neh", "Tibetan (Dzongkha)", "Nyenkha language"),
    # --- Austroasiatic
    "Mundari": ("unr", "Devanagari", "Mundari language"),
    "Ho": ("hoc", "Warang Citi / Devanagari", "Ho language"),
    "Nicobarese": ("caq", "Latin", "Nicobarese languages"),
    "Santali": ("sat", "Ol Chiki", "Santali language"),
    "Kurukh/Oraon": ("kru", "Devanagari", "Kurukh language"),
    # --- isolate
    "Burushaski": ("bsk", "Perso-Arabic (Nastaliq)", "Burushaski"),
}

# Pakistan Census-2023 Table 11 column -> label
PAK_COLS = {"URDU": "Urdu", "PUNJABI": "Punjabi", "SINDHI": "Sindhi", "PUSHTO": "Pashto", "BALOCHI": "Balochi",
            "KASHMIRI": "Kashmiri", "SARAIKI": "Saraiki", "HINDKO": "Hindko", "BRAHVI": "Brahui", "SHINA": "Shina",
            "BALTI": "Balti", "MEWATI": "Mewati", "KALASHA": "Kalasha", "KOHIOSTANI": "Kohistani", "OTHERS": "Others"}

# script override by country (label -> script)
COUNTRY_SCRIPT = {
    ("PAK", "Punjabi"): "Perso-Arabic (Shahmukhi)",
    ("PAK", "Kashmiri"): "Perso-Arabic (Nastaliq)",
}

# Dardic: Glottolog 'Eastern Dardic' + Chitral group (Khowar, Kalasha) + Kashmiri
DARDIC_ISO = {"kas", "scl", "khw", "kls", "mvy"}

# Glottolog codes used to derive families
GL_INDOARYAN, GL_IRANIAN, GL_NURISTANI = "indo1321", "iran1269", "nuri1243"
GL_DRAVIDIAN, GL_SINOTIBETAN, GL_AUSTROASIATIC = "drav1251", "sino1245", "aust1305"
GL_MUNDA = "mund1335"
