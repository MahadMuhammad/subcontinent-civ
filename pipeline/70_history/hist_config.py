"""Configuration for the history (Eras) domain.

* SNAPSHOTS: the years sampled for hex_eras.parquet (negative = BCE).
* CLIO_MAP: Cliopatria polity Name -> stable polity_id (several dynasties of one state
  can share an id, e.g. the five Delhi Sultanate dynasties).  Names not listed get a
  slug of their name (only neighbour-context polities fall through to that).
* ADMIN_RULES: (Cliopatria name, modern admin ISO3 of the hex, year range) -> polity_id,
  used where Cliopatria lumps territories that historians treat separately (e.g. Ceylon
  under the VOC / the British Crown vs. India).
* BASEMAP_FILL: historical-basemaps (aourednik, GPL-3) NAME -> polity_id, used ONLY to fill
  hexes Cliopatria leaves empty, only for polities absent from that Cliopatria snapshot,
  and only inside the polity's historical date window (POLITY_WINDOWS).
* MANUAL_LAYERS: documented hand-built extents (Ahom, Maldives, Kandy, Bangladesh 1972).
"""

SNAPSHOTS = [-2200, -1000, -500, -320, -250, -100, 150, 400, 500, 640, 800, 900, 1000, 1100,
             1200, 1300, 1400, 1500, 1550, 1600, 1650, 1700, 1760, 1800, 1830, 1850, 1900,
             1946, 1950, 1965, 1972, 1975, 2024]

# historical-basemaps file used for gap filling / overrides at each snapshot (None = none)
BASEMAP_FOR = {
    -1000: -1000, -500: -500, -320: -323, -250: -300, -100: -100, 150: 100, 400: 400, 500: 500,
    640: 600, 800: 800, 900: 900, 1000: 1000, 1100: 1100, 1200: 1200, 1300: 1300, 1400: 1400,
    1500: 1500, 1550: 1530, 1600: 1600, 1650: 1650, 1700: 1700, 1760: 1783, 1800: 1800,
    1830: 1815,
}

CLIO_MAP = {
    "Indus Valley Civilization": "indus_valley",
    # Mahajanapadas (c. 600-350 BCE)
    "Janapada of Magadha": "magadha", "Magadha - Haryanka Dynasty": "magadha",
    "Magadha - Shaishunaga Dynasty": "magadha", "Janapada of Kuru": "kuru",
    "Janapada of Pañcāla": "panchala", "Janapada of Kosala": "kosala", "Janapada of Kāśī": "kashi",
    "Janapada of Vatsa": "vatsa", "Janapada of Avanti": "avanti", "Janapada of Surasena": "surasena",
    "Janapada of Matsya": "matsya", "Janapada of Malla": "malla", "Janapada of Vajji": "vajji",
    "Janapada of Cedī": "chedi", "Janapada of Aśmaka": "ashmaka", "Janapada of Gandhāra": "gandhara",
    "Janapada of Kamboja": "kamboja", "Janapada of Anga": "anga", "Mahajanapadas": "mahajanapadas",
    "Achaemenid Empire": "achaemenid", "Nanda Empire": "nanda", "Macedonian Empire": "macedonian",
    "Maurya Empire": "maurya", "Kalinga": "kalinga", "Mahameghavahana Dynasty": "mahameghavahana",
    "Seleucid Empire": "seleucid", "Early Pandyas": "early_pandyas", "Early Cholas": "early_cholas",
    "Early Cheras": "early_cheras", "Anurādhapura": "anuradhapura",
    "Greco-Bactrian Kingdom": "greco_bactrian", "Parthian Empire": "parthian",
    "Satavahana Dynasty": "satavahana", "Shunga Empire": "shunga", "Indo-Scythians": "indo_scythians",
    "Indo-Greeks": "indo_greeks", "Kanva Dynasty": "kanva", "Indo-Parthians": "indo_parthians",
    "Kushan Empire": "kushan", "Western Kushans": "kushan", "Eastern Kushans": "kushan",
    "Western Satraps": "western_satraps", "Sasanian Empire": "sasanian",
    "Indo-Sasanian Empire": "kushano_sasanian", "Vakataka Kingdom": "vakataka",
    "Late Pallava Empire": "pallava", "Gupta Empire": "gupta", "Kalabhra Dynasty": "kalabhra",
    "Kadamba Empire": "kadamba", "Kamarupa Kingdom": "kamarupa", "Kidarites": "kidarites",
    "Hephthalites": "hephthalites", "Maitraka Dynasty": "maitraka", "Chalukya Dynasty": "chalukya_badami",
    "Maukhari Dynasty": "maukhari", "Turk Shahis": "turk_shahis", "Pandya Dynasty": "pandya",
    "Pandya Empire": "pandya", "Karkota Dynasty": "karkota", "Gauda Kingdom": "gauda",
    "Harsha's Empire": "harsha", "Tibetan Empire": "tibetan_empire", "Tibetans": "tibet_fragmented",
    "Tibet": "tibet", "Kashmir": "kashmir_kingdom", "Utpala Dynasty": "utpala", "Lohara Dynasty": "lohara",
    "Rashtrakuta Dynasty": "rashtrakuta", "Gurjara-Pratihara Dynasty": "gurjara_pratihara",
    "Pala Empire": "pala", "Abbasid Caliphate": "abbasid", "Umayyad Caliphate": "umayyad",
    "Rashidun Caliphate": "rashidun", "Chola Empire": "chola", "Sind-Habbari Dynasty": "habbari",
    "Samanid Empire": "samanid", "Saffarid Dynasty": "saffarid", "Chandra Dynasty": "chandra",
    "Chaulukya Dynasty": "chaulukya", "Chandela Kingdom": "chandela", "Ghaznavid Empire": "ghaznavid",
    "Chauhan Dynasty": "chahamana", "Western Chalukya Empire": "chalukya_kalyani",
    "Paramara Dynasty": "paramara", "Eastern Ganga Kingdom": "eastern_ganga", "Sena Dynasty": "sena",
    "Kingdom of Polonnaruwa": "polonnaruwa", "Gahadavala Dynasty": "gahadavala",
    "Hoysala Kingdom": "hoysala", "Ghurid Dynasty": "ghurid", "Kakatiya Dynasty": "kakatiya",
    "Yadava Dynasty": "seuna_yadava", "Kathmandu": "nepal_malla",
    "Mamluk Dynasty": "delhi_sultanate", "Khalji Dynasty": "delhi_sultanate",
    "Tughlaq Dynasty": "delhi_sultanate", "Sayyid Dynasty": "delhi_sultanate",
    "Lodi Dynasty": "delhi_sultanate", "(Delhi Sultanate)": "delhi_sultanate",
    "Ceylon kingdoms": "sinhala_transitional", "Kingdom of Dambadeniya": "sinhala_transitional",
    "Kingdom of Gampola": "gampola", "Kingdom of Kotte": "kotte", "Jaffna kingdom": "jaffna",
    "Kampili Kingdom": "kampili", "Ilkhanate": "ilkhanate", "Chagatai Khanate": "chagatai",
    "Yuan Dynasty": "yuan", "Mongol Empire": "mongol", "Sind-Samma Dynasty": "samma",
    "Vijayanagara Empire": "vijayanagara", "Sultanate of Bengal": "bengal_sultanate",
    "Hussain Shahi Dynasty": "bengal_sultanate", "Kashmiri Sultanate": "kashmir_sultanate",
    "Bahmani Sultanate": "bahmani", "Jaunpur Sultanate": "jaunpur", "Timurid Empire": "timurid",
    "Ahmadnagar Sultanate": "ahmadnagar", "Berar Sultanate": "berar", "Bidar Sultanate": "bidar",
    "Bijapur Sultanate": "bijapur", "Golconda Sultanate": "golconda",
    "Portuguese Empire": "portuguese_india", "Portuguese Colonies": "portuguese_india",
    "Estado Novo": "portuguese_india", "Kingdom of Portugal": "portuguese_india",
    "Iberian Union": "portuguese_india", "Spanish Empire": "portuguese_india",
    "Portuguese Republic": "portuguese_india", "Portuguese Ceylon": "portuguese_ceylon",
    "Mughal Empire": "mughal", "Sur Empire": "sur", "Nayaks of Madurai": "madurai_nayaks",
    "Nayaks of Thanjavur": "thanjavur_nayaks", "Kingdom of Mysore": "mysore", "Gorkha Kingdom": "gorkha",
    "Kingdom of Nepal": "nepal_kingdom", "Nepal": "nepal",
    "Dutch East India Company": "dutch_india", "Dutch Ceylon": "dutch_ceylon",
    "Kingdom of Bhutan": "bhutan",
    "English Colonial Empire": "east_india_company", "British East India Company": "east_india_company",
    "British Colonial Empire": "british_burma", "British Ceylon": "british_ceylon",
    "British Raj": "british_raj", "British Empire": "british_empire",
    "French India": "french_india", "Kingdom of France": "french_india",
    "French First Republic": "french_india", "French Second Republic": "french_india",
    "Second French Empire": "french_india", "Danish India": "danish_india",
    "Thanjavur Maratha Kingdom": "thanjavur_maratha", "Maratha Empire": "maratha",
    "Sikhs": "sikh_khalsa_1710", "Sikh Confederacy": "sikh_confederacy", "Sikh Empire": "sikh_empire",
    "Carnatic Sultanate": "carnatic", "Nawabs of Bengal": "bengal_nawabs", "Nawab of Awadh": "awadh",
    "Hyderabad State": "hyderabad", "Durrani Empire": "durrani", "Durrani Dynasty": "durrani",
    "Talpur Dynasty": "talpur", "Emirate of Afghanistan": "emirate_afghanistan",
    "Kashmir and Jammu": "jammu_kashmir", "Republic of India": "india",
    "Islamic Republic of Pakistan": "pakistan", "Sri Lanka": "sri_lanka",
    "People's Republic of Bangladesh": "bangladesh",
    # neighbours (context)
    "Safavid Dynasty": "safavid", "Qing Dynasty": "qing", "People's Republic of China": "prc",
    "Republic of China": "roc", "Burma": "myanmar", "Union of Myanmar": "myanmar",
    "Kingdom of Mrauk U": "mrauk_u", "Afghanistan": "afghanistan", "Republic of Afghanistan": "afghanistan",
    "Kingdom of Afghanistan": "kingdom_afghanistan", "Pahlavi Dynasty": "pahlavi_iran",
    "Islamic Republic of Iran": "iran", "Qajar Dynasty": "qajar", "Afsharid Iran": "afsharid",
    "Zand Dynasty": "zand", "Hotaki Dynasty": "hotaki", "Kara-Khanids": "kara_khanids",
    "Eastern Kara-Khanids": "kara_khanids", "Western Karakhanid Khanate": "kara_khanids",
    "Union of Soviet Socialist Republics": "ussr", "Great Seljuk Empire": "seljuk",
    "Seljuk Dynasty": "seljuk", "Konbaung Dynasty": "konbaung", "Toungoo Dynasty": "toungoo",
}

# (cliopatria name, admin ISO3, from_year, to_year) -> polity_id
ADMIN_RULES = [
    ("Dutch East India Company", "LKA", 1600, 1800, "dutch_ceylon"),
    ("Portuguese Colonies", "LKA", 1500, 1700, "portuguese_ceylon"),
    ("Portuguese Empire", "LKA", 1500, 1700, "portuguese_ceylon"),
    ("Spanish Empire", "LKA", 1500, 1700, "portuguese_ceylon"),
    ("British East India Company", "LKA", 1802, 1948, "british_ceylon"),
    ("British Raj", "LKA", 1802, 1948, "british_ceylon"),
]

# historical-basemaps NAME -> polity_id (gap filling only; see module docstring)
BASEMAP_FILL = {
    "Simhala": "anuradhapura",
    "Zhangzhung Kingdom": "zhangzhung",
    "Rajput kingdoms": "rajput_states", "Rajastan": "rajput_states", "Rajputana": "rajput_states",
    "Rajputs": "rajput_states", "Rajput Clans and Small States": "rajput_states",
    "Hindu Shahis": "hindu_shahi",
    "Somvamsis": "somavamshi",
    "Vengi": "eastern_chalukya",
    "Klachuris": "kalachuri_tripuri",
    "Kalinga": "eastern_ganga",
    "Orissa": "gajapati",
    "Vijayanagara": "vijayanagara",
    "Assam": "ahom",
    "Travancore": "travancore",
    "Cochin": "cochin",
    "Sind": "kalhora",
    "Multan": "multan_emirate",
    "Sikkim (Indian princely state)": "sikkim",
    "Kandy": "kandy",
    "Vedic Aryans": "vedic_culture",
    "Gandhara grave culture": "gandhara_grave",
}

# historical date windows (inclusive) used to accept basemap fills; c. dates from Wikipedia
POLITY_WINDOWS = {
    "anuradhapura": (-437, 1017), "zhangzhung": (-500, 644), "rajput_states": (700, 1818),
    "hindu_shahi": (822, 1026), "somavamshi": (882, 1110), "eastern_chalukya": (624, 1075),
    "kalachuri_tripuri": (675, 1212), "eastern_ganga": (493, 1434), "gajapati": (1434, 1541),
    "vijayanagara": (1336, 1646), "ahom": (1228, 1826), "travancore": (1729, 1949),
    "cochin": (1500, 1949), "kalhora": (1701, 1783), "multan_emirate": (855, 1010),
    "sikkim": (1642, 1975), "kandy": (1469, 1815), "vedic_culture": (-1500, -500),
    "gandhara_grave": (-1200, -800),
}

# Manual layers ---------------------------------------------------------------------------
# Ahom kingdom extents approximated with 2011 Assam districts (see NOTES.md for reasoning):
AHOM_CORE = ["Sivasagar", "Dibrugarh", "Jorhat"]
AHOM_1500 = AHOM_CORE + ["Golaghat"]
AHOM_1550 = AHOM_1500 + ["Tinsukia", "Lakhimpur", "Dhemaji", "Sonitpur", "Nagaon", "Morigaon",
                         "Darrang", "Udalguri"]
AHOM_1700 = AHOM_1550 + ["Kamrup", "Kamrup Metropolitan", "Nalbari", "Baksa"]
AHOM_BY_YEAR = {1300: AHOM_CORE, 1400: AHOM_CORE, 1500: AHOM_1500, 1550: AHOM_1550,
                1600: AHOM_1550, 1650: AHOM_1550, 1700: AHOM_1700, 1760: AHOM_1700, 1800: AHOM_1700}

# Kingdom of Kandy (interior of Sri Lanka) - basemap polygon used as an OVERRIDE inside LKA
KANDY_BASEMAP = {1600: 1650, 1650: 1650, 1700: 1700, 1760: 1783, 1800: 1800}

# Maldives (not covered by Cliopatria or historical-basemaps): all MDV hexes
MALDIVES = [(1153, 1968, "maldives_sultanate"), (1968, 9999, "maldives")]

# Gorkha kingdom proper before Nepal's unification (see 02_eras.py step 2b)
GORKHA_TOWN = (84.629, 28.000)
GORKHA_RADIUS_M = 35_000
