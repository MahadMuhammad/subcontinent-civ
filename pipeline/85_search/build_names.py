#!/usr/bin/env python3
"""Names that search understands: app/src/search/names.json.

Two lists, loaded by the app only when someone starts to type:
  * cities: every mapped city's name in the scripts of the region, plus old and other well-known spellings;
  * towns: places that are not mapped cities but are published birthplaces in features.json, each with its own
    position, state or province, country and local-script names.

Source: Wikidata (https://www.wikidata.org), labels, aliases and "instance of", through the query service
https://query.wikidata.org/sparql. Licence: CC0 1.0 (public domain), see DATA_LICENSE.md.
Positions, city list and birthplace names come from the app's own published files; nothing about people is written.
Which town a birthplace is (its Wikidata id) comes from data/interim/culture/points_great_people.parquet.

Run from the repository root (network needed, about two minutes):  python3 pipeline/85_search/build_names.py
"""
import collections
import json
import pathlib
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
DATA = ROOT / 'app/public/data'
OUT = ROOT / 'app/src/search/names.json'
SEVEN = {'IND', 'PAK', 'BGD', 'NPL', 'BTN', 'LKA', 'MDV'}

# the largest cities are found in all of these; a town only in the languages of its own state or country
LANGS = ['bn', 'hi', 'ur', 'ta', 'si', 'ne', 'dz', 'dv', 'pa', 'pnb', 'mr', 'te', 'kn', 'ml', 'gu', 'or', 'as', 'sd', 'ps', 'ks', 'sat', 'mni', 'bo', 'sa']
COUNTRY_LANGS = {'PAK': ['ur', 'pnb', 'sd', 'ps'], 'BGD': ['bn'], 'NPL': ['ne'], 'LKA': ['si', 'ta'], 'BTN': ['dz'], 'MDV': ['dv']}
STATE_LANGS = {
    'West Bengal': ['bn'], 'Tripura': ['bn'], 'Assam': ['as', 'bn'], 'Punjab': ['pa'], 'Chandigarh': ['pa'], 'Haryana': ['pa'], 'Maharashtra': ['mr'], 'Goa': ['mr'],
    'Gujarat': ['gu'], 'Odisha': ['or'], 'Telangana': ['te'], 'Andhra Pradesh': ['te'], 'Karnataka': ['kn'], 'Kerala': ['ml'], 'Lakshadweep': ['ml'],
    'Tamil Nadu': ['ta'], 'Puducherry': ['ta'], 'Jammu and Kashmir': ['ks'], 'Ladakh': ['bo'], 'Sikkim': ['ne'], 'Manipur': ['mni', 'bn'],
}
# well-known names that share a spelling with another mapped city, or that Wikidata does not list
EXTRA = {
    'Chhatrapati Sambhajinagar': ['Aurangabad', 'Sambhajinagar'], 'Ahilyanagar': ['Ahmednagar', 'Ahmadnagar'], 'Osmanabad': ['Dharashiv'],
    'Dharashiv': ['Osmanabad'], 'Morbi': ['Morvi'],
    'Srivijayapuram': ['Port Blair', 'Sri Vijaya Puram'], 'Narmadapuram': ['Hoshangabad'], 'Medininagar': ['Daltonganj'], 'Murwara': ['Katni'],
    'Rajamahendravaram': ['Rajahmundry'], 'Thanesar': ['Kurukshetra'], 'Berhampore': ['Baharampur'], 'Berhampur': ['Brahmapur'], 'Prayagraj': ['Allahabad', 'Ilahabad'],
    'Bhimdatta': ['Mahendranagar'], 'Birendranagar': ['Surkhet'], 'Nawabshah': ['Shaheed Benazirabad'],
    'Addu City': ['Hithadhoo', 'Addu', 'Gan'], 'Bijapur': ['Vijayapura'], 'Hubli–Dharwad': ['Hubballi', 'Dharwad'], 'Nanded Waghala': ['Nanded'],
}
EXTRA_TOWNS = {('Lalitpur', 'NPL'): ['Patan'], ('Gurgaon', 'IND'): ['Gurugram'], ('Hugli-Chuchura', 'IND'): ['Hooghly'], ('Kanniyakumari', 'IND'): ['Kanyakumari']}
# home towns people look for that are neither a mapped city nor a published birthplace; written by hand from the Wikidata
# item named beside each (position and labels), so they need no query: `build_names.py --home` renews them alone
HOME_TOWNS = [  # name, lon, lat, country, state or province, local-script names, other names
    ['Batticaloa', 81.7, 7.7167, 'LKA', 'Eastern Province', ['மட்டக்களப்பு', 'මඩකලපුව'], ['Mattakkalappu', 'Madakalapuwa']],  # Q810963
    ['Vavuniya', 80.4833, 8.75, 'LKA', 'Northern Province', ['வவுனியா', 'වවුනියාව'], []],  # Q1191330
    ['Kilinochchi', 80.4086, 9.3833, 'LKA', 'Northern Province', ['கிளிநொச்சி', 'කිලිනොච්චිය'], []],  # Q303317
    ['Mullaitivu', 80.8, 9.2833, 'LKA', 'Northern Province', ['முல்லைத்தீவு', 'මුලතිව්'], []],  # Q507144
    ['Mannar', 79.9138, 8.9772, 'LKA', 'Northern Province', ['மன்னார்', 'මන්නාරම'], []],  # Q1280127
    ['Bandarban', 92.2183, 22.1953, 'BGD', 'Chattogram Division', ['বান্দরবান'], ['Chittagong Hill Tracts']],  # Q806261
    ['Khagrachhari', 91.97, 23.1078, 'BGD', 'Chattogram Division', ['খাগড়াছড়ি'], ['Chittagong Hill Tracts', 'Khagrachari']],  # Q1740472
    ['Mawsynram', 91.5814, 25.2989, 'IND', 'Meghalaya', ['मौसिनराम', 'ماوسینرام', 'মৌচিনৰাম'], []],  # Q2708616
    ['Churachandpur', 93.6972, 24.3458, 'IND', 'Manipur', ['चुराचांदपुर', 'ꯆꯨꯔꯆꯥꯟꯄꯧꯔ'], []],  # Q11680729
    ['Ukhrul', 94.37, 25.12, 'IND', 'Manipur', ['उखरुल', 'اوکھارول', 'ꯎꯈ꯭ꯔꯨꯜ', 'উখরুল'], []],  # Q1025291
    ['Dimapur', 93.80, 25.86, 'IND', 'Nagaland', ['दीमापुर', 'دیماپور'], []],  # Q867111, moved 8 km along its own road: the map's square under the station lies in Assam
    ['Gwadar', 62.3225, 25.1264, 'PAK', 'Balochistan', ['گوادر'], ['Gwadur']],  # Q580533
    ['Aliabad', 74.6178, 36.3078, 'PAK', 'Gilgit-Baltistan', ['علی آباد'], ['Hunza']],  # Q3611632
]
# nicknames, offices and slips in the alias lists: not names anyone would look for, or not this place's
NOT_A_NAME = re.compile(
    r'\b(of|the|capital|city|municipality|nagar ?palika|upmahanagarpalika|gaunpalika|nagarasabha|gram|grama|tehsil|panchayat|gramapanchayath|mahanagar|mandal|hospital|nawab|sharef|'
    r'district|town|township|area|presidency|road|union|cum|corporation|urban|india|pakistan|nepal|andhra paris)\b', re.I)
SLIPS = set((
    'bhatkal ddun hellobass helobas kabal kabbal mailsiwaheedarainwahin jetpur chootamanali banitia rojhanwali arawakforest abadbinjaiyad strupermador ophirpatanam rajkumaar bangla combaconum '
    'coombaconum haidrabad challakere jabalipura jalor mbdin hedona sangla bandar kukintan kukintana yala patana nagau nangaon pokkhar budhni katampur batana crotchey cadmendu catmeduour '
    'kadmendu iionpoor jionpoor gheend velu bangalorecity deer meghana kirana ghens salatura devanur dadasara kovilpathu rangamati pindidadan').split())
AREA = re.compile(r'\b(District|Division|Upazila|Tehsil|Taluk|State|Province|County|Presidency|Region)\b|\d|,', re.I)
OFFICE = re.compile(r'\s+(Grama Panchayat|Municipality|Rural Municipality|Thana|tehsil)$|\s*\([^)]*\)$', re.I)
SETTLEMENT = re.compile(
    r'settlement|^village|^city$|^city or town|^big city|^large city|^largest city|^border city|^town|town of|town in|^census town|^suburb|^neighbou?rhood|^municipality|municipality of|'
    r'^cantonment|^hill station|^megacity|^metropolis|^union council|^gram panchayat|Nagar Panchayat|Municipal|municipal|^island$|^locality|^hamlet|^planned community|^twin cities|'
    r'^old town|^satellite city|^new town|^port city|^holy city|^fortified town|^gewog|^ancient city|^state capital|^sub-capital|^thana|^notified area', re.I)
NOT_A_TOWN = re.compile(r'country|kingdom|civilization|province|presidency|^state |princely|river$|mountain|museum|hospital|university|^palace|^building|temple', re.I)
ADMIN_WORDS = re.compile(
    r'\s*(नगर निगम|महानगरपालिका|महानगर|नगरपालिका|जिला|ज़िला|जिल्हा|जिल्ला|তহশিল|জেলা|মহানগর|পৌরসভা|ضلع|سٹی|شہر|மாவட்டம்|மாநகரம்|జిల్లా|ಜಿಲ್ಲೆ|ജില്ല|જિલ્લો|ଜିଲ୍ଲା|ਜ਼ਿਲ੍ਹਾ|දිස්ත්‍රික්කය)\s*$')


def norm(s):
    s = unicodedata.normalize('NFD', s.lower())
    return re.sub(r'[^a-z0-9]+', '', ''.join(c for c in s if not unicodedata.combining(c)))


def ask(query):
    req = urllib.request.Request(
        'https://query.wikidata.org/sparql', data=urllib.parse.urlencode({'query': query}).encode(),
        headers={'Accept': 'application/sparql-results+json', 'User-Agent': 'CityNamesBuild/1.0 (python-urllib)'})
    for k in range(6):
        try:
            return json.load(urllib.request.urlopen(req, timeout=120))['results']['bindings']
        except Exception as e:  # rate limits and timeouts: wait and try again
            print('  retry', e)
            time.sleep(6 * (k + 1))
    raise SystemExit('query.wikidata.org did not answer')


def batches(qids, n=150):
    for i in range(0, len(qids), n):
        yield ' '.join('wd:' + q for q in qids[i:i + n])


def names_of(qids, langs):
    """{qid: {lang: [label, alias, …]}}"""
    out = collections.defaultdict(lambda: collections.defaultdict(list))
    ls = ','.join(f'"{x}"' for x in langs)
    for vs in batches(qids):
        for prop in ('rdfs:label', 'skos:altLabel'):
            for b in ask(f'SELECT ?p ?n WHERE {{ VALUES ?p {{ {vs} }} ?p {prop} ?n . FILTER(lang(?n) IN ({ls})) }}'):
                out[b['p']['value'][31:]][b['n']['xml:lang']].append(b['n']['value'])
    return out


def native(names, langs, aliases):
    """local-script names, first spelling of each language first, no repeats, no "… District" forms"""
    got = []
    for lang in langs:
        for k, n in enumerate(sorted(set(names.get(lang, [])), key=names.get(lang, []).index)):
            if k and not aliases:
                break
            n = ADMIN_WORDS.sub('', re.sub(r'[,(،].*$', '', n)).strip(' .')
            if not 2 <= len(n) <= 32 or re.search(r'[A-Za-z0-9]', n) or n in got:
                continue
            got.append(n)
    return got


# slips in the published labels, each checked in the place's Wikipedia article
RESPELL = {'ཐིམ་ཕུུུུ': 'ཐིམ་ཕུ'}  # Thimphu District
NOT_THE_CITY = {228: ['مانسہرہ', 'ضلع مانسہرہ']}  # Abbottabad under Mansehra's name


def respell(cities):
    return {i: [other, [RESPELL.get(n, n) for n in nat if n not in NOT_THE_CITY.get(int(i), [])]] for i, (other, nat) in cities.items()}


def with_home(doc):
    """the document with the hand-written towns in place"""
    from pyproj import Transformer
    proj = Transformer.from_crs('EPSG:4326', json.load(open(DATA / 'meta.json'))['hex']['proj'], always_xy=True)
    home = {(t[0], t[3], t[4]) for t in HOME_TOWNS}
    names = sorted(set(doc['admin1']) | {t[4] for t in HOME_TOWNS})
    rows = [[*t[:4], names.index(doc['admin1'][t[4]]), *t[5:]] for t in doc['towns'] if (t[0], t[3], doc['admin1'][t[4]]) not in home]
    for name, lon, lat, cc, a1, nat, other in HOME_TOWNS:
        x, y = proj.transform(lon, lat)
        rows.append([name, round(x / 1000), round(y / 1000), cc, names.index(a1), nat, other])
    for t in rows:
        if t[0] == 'Rangamati' and t[3] == 'BGD':
            t[6] = ['Chittagong Hill Tracts']
    return {**doc, 'cities': respell(doc['cities']), 'admin1': names, 'towns': sorted(rows, key=lambda t: (t[0], t[1]))}


def write(doc):
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    import gzip
    print(OUT, OUT.stat().st_size, 'bytes,', len(gzip.compress(OUT.read_bytes(), 9)), 'gzipped')


def main():
    if '--home' in sys.argv:
        return write(with_home(json.load(open(OUT, encoding='utf-8'))))
    cities = json.load(open(DATA / 'cities.json'))
    hexes = json.load(open(DATA / 'hexes.json'))['cols']
    districts = json.load(open(DATA / 'districts.json'))['cols']
    people = json.load(open(DATA / 'features.json'))['layers']['great_people']['items']
    at = {h: i for i, h in enumerate(hexes['id'])}

    import pandas as pd
    # published birthplaces: id from the interim table, position from the published file
    src = pd.read_parquet(ROOT / 'data/interim/culture/points_great_people.parquet')
    qid_of = {}
    for r in src[src.birthplace_qid.notna()].itertuples():
        qid_of[(r.name, r.birthplace)] = r.birthplace_qid
    spots = collections.defaultdict(list)
    for it in people:
        b = it['props'].get('birthplace')
        q = qid_of.get((it['name'], b))
        if q and b:
            spots[q].append((b, it['x'], it['y'], it['hex']))

    kinds = collections.defaultdict(list)
    for vs in batches(sorted(spots), 400):
        for b in ask(f'SELECT ?p ?l WHERE {{ VALUES ?p {{ {vs} }} ?p wdt:P31 ?c . ?c rdfs:label ?l FILTER(lang(?l)="en") }}'):
            kinds[b['p']['value'][31:]].append(b['l']['value'])

    city_q = {c.get('wikidata') for c in cities}
    city_xy = {norm(c['name']): (c['x'], c['y']) for c in cities}
    towns, dropped = [], collections.Counter()
    for q, ps in sorted(spots.items()):
        name = collections.Counter(p[0] for p in ps).most_common(1)[0][0]
        x, y = sorted(p[1] for p in ps)[len(ps) // 2], sorted(p[2] for p in ps)[len(ps) // 2]
        if q in city_q:
            dropped['a mapped city'] += 1; continue
        near = city_xy.get(norm(name))
        if near and (near[0] - x) ** 2 + (near[1] - y) ** 2 < 40 ** 2:
            dropped['a mapped city by name'] += 1; continue
        if not any(SETTLEMENT.search(k) for k in kinds[q]) or any(NOT_A_TOWN.search(k) for k in kinds[q]):
            dropped['not a settlement'] += 1; continue
        if max(abs(p[1] - x) + abs(p[2] - y) for p in ps) > 25:
            dropped['more than one position'] += 1; continue
        name = OFFICE.sub('', name)
        name = name[0].upper() + name[1:]
        if AREA.search(name) or len(name) > 34:
            dropped['name of an area'] += 1; continue
        i = at.get(collections.Counter(p[3] for p in ps).most_common(1)[0][0])
        cc = hexes['admin'][i] if i is not None else None
        d = hexes['district'][i] if i is not None else None
        a1 = districts['admin1'][d] if d is not None and d >= 0 else None
        if cc not in SEVEN or not a1:
            dropped['no state or province'] += 1; continue
        # a different place filed under a mapped city's name in the same state
        if any(norm(c['name']) == norm(name) and c.get('admin1') == a1 for c in cities):
            dropped['another place under a city name'] += 1; continue
        towns.append({'q': q, 'name': name, 'x': round(x), 'y': round(y), 'cc': cc, 'a1': a1, 'n': len(ps)})
    print(len(towns), 'towns;', dict(dropped))

    # ---- names
    cn = names_of([c['wikidata'] for c in cities if c.get('wikidata')], LANGS + ['en'])
    taken = collections.Counter(norm(c['name']) for c in cities)
    english = collections.defaultdict(list)
    owners = collections.defaultdict(set)
    for c in cities:
        for n in cn.get(c.get('wikidata'), {}).get('en', []):
            n = re.sub(r'\s*[(,].*$', '', n).strip()
            k = norm(n)
            if len(k) < 4 or len(n) > 30 or n.isupper() or not re.fullmatch(r"[A-Za-zÀ-ɏḀ-ỿ'’. \-]+", n) or NOT_A_NAME.search(n) or k in SLIPS or '.' in n:
                continue
            if taken[k] or k == norm(c['name']):
                continue
            owners[k].add(c['id'])
            if k not in {norm(x) for x in english[c['id']]}:
                english[c['id']].append(n)
    big = {c['id'] for c in sorted(cities, key=lambda c: -(c.get('pop') or 0))[:160]}
    first = collections.defaultdict(set)
    for c in cities:
        for lang, v in cn.get(c.get('wikidata'), {}).items():
            if v:
                first[v[0]].add(c['id'])
    out_c = {}
    for c in cities:
        ns = cn.get(c.get('wikidata'), {})
        al = [n for n in english[c['id']] if len(owners[norm(n)]) == 1][:8]
        al = EXTRA.get(c['name'], []) + [n for n in al if n not in EXTRA.get(c['name'], [])]
        own = COUNTRY_LANGS.get(c['country']) or ['hi', 'ur'] + STATE_LANGS.get(c.get('admin1'), [])
        # the largest cities in every script; the others in the widest-read ones and their own
        nat = native(ns, LANGS if c['id'] in big else [x for x in LANGS if x in ('bn', 'hi', 'ur', 'ta', 'pa', 'te', 'ml') or x in own], False)
        # old and other spellings in the place's own languages, unless they are another city's name
        nat += [n for n in native({k: ns[k] for k in own if k in ns}, own, True) if not first[n] - {c['id']}][:8]
        out_c[str(c['id'])] = [al, list(dict.fromkeys(nat))]

    tn = names_of([t['q'] for t in towns], LANGS + ['en'])
    admin = sorted({t['a1'] for t in towns})
    out_t = []
    for t in sorted(towns, key=lambda t: (t['name'], t['x'])):
        langs = COUNTRY_LANGS.get(t['cc']) or (['hi', 'ur'] + STATE_LANGS.get(t['a1'], []))
        nat = native(tn.get(t['q'], {}), langs, False)
        al = []
        for n in tn.get(t['q'], {}).get('en', []):
            n = re.sub(r'\s*[(,].*$', '', n).strip()
            if len(norm(n)) >= 4 and len(n) <= 26 and norm(n) != norm(t['name']) and not taken[norm(n)] and re.fullmatch(r"[A-Za-zÀ-ɏḀ-ỿ'’. \-]+", n) and not n.isupper() and not NOT_A_NAME.search(n) and norm(n) not in SLIPS and norm(n) not in map(norm, al):
                al.append(n)
        out_t.append([t['name'], t['x'], t['y'], t['cc'], admin.index(t['a1']), nat, (EXTRA_TOWNS.get((t['name'], t['cc']), []) + al)[:4]])
    doc = {'source': 'Wikidata labels and aliases, CC0 1.0 (pipeline/85_search/build_names.py)', 'admin1': admin, 'cities': out_c, 'towns': out_t}
    write(with_home(doc))


if __name__ == '__main__':
    main()
