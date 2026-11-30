"""Writes curated.json: hand-checked overrides for founding dates of ancient / famous cities, culinary
associations of major cities, and the extended Lahore entry.  Every founding override restates what the
city's English Wikipedia article says (sections cited in founded_source); edit here, not in the JSON.

Run: python3 pipeline/71_cityinfo/make_curated.py
"""
import json
from pathlib import Path

W = "wikipedia_en"


def F(year, text, conf, src, first=None):
    d = {"founded_year": year, "founded_text": text, "confidence": conf, "founded_source": src}
    return d


C = {}
# ---------------------------------------------------------------- founding (ancient + flagship cities)
C["IND-031"] = F(-800, "c. 800 BCE (artefacts from excavations in the city); nearby Aktha and Ramnagar sites go back to c. 1800 BCE; capital of the Kashi kingdom by the 6th century BCE",
                 "archaeological", "wikipedia_en:Varanasi#Ancient period")
C["PAK-008"] = F(-500, "c. 5th century BCE (likely a small village near the Gandharan capital Pushkalavati); grew into the Kushan city of Purushapura after c. 100 CE",
                 "estimated", "wikipedia_en:Peshawar#Ancient history")
C["PAK-006"] = F(-3000, "c. 3000 BCE (early Harappan sites around the city, Wikipedia infobox 'Settled'); identified with the Malli capital besieged by Alexander in 326 BCE",
                 "archaeological", "wikipedia_en:Multan#Origin")
C["IND-077"] = F(-700, "c. 700 BCE (early urbanisation as capital of Avanti); political centre of Malwa by c. 600 BCE",
                 "archaeological", "wikipedia_en:Ujjain#Prehistoric era")
C["IND-017"] = F(-490, "490 BCE (Pataliputra, founded by the Magadha king Ajatashatru's line per Buddhist tradition)",
                 "documented founding", "wikipedia_en:Patna#Ancient Era")
C["IND-030"] = F(-300, "3rd century BCE (mentioned by Megasthenes and Kautilya); the Sangam-era site of Keeladi 12 km away dates to the 6th century BCE",
                 "first mention", "wikipedia_en:Madurai#Early and medieval history")
C["LKA-006"] = F(-437, "437 BCE (traditional founding as capital per the Mahavamsa); excavations show Iron Age settlement from c. 900 BCE",
                 "documented founding", "wikipedia_en:Anuradhapura#History")
C["NPL-001"] = F(185, "2nd century CE (oldest dated find, a statue of 185 CE; Licchavi era from c. 400 CE); one of the oldest continuously inhabited places in the world",
                 "archaeological", "wikipedia_en:Kathmandu#History")
C["IND-109"] = F(-1100, "c. 1100 BCE (Painted Grey Ware settlement, Wikipedia infobox 'Settled')",
                 "archaeological", "wikipedia_en:Mathura#Ancient history")
C["IND-242"] = F(-300, "c. 3rd century BCE (earliest references by Patanjali and in Sangam literature); Pallava capital 4th–9th centuries",
                 "first mention", "wikipedia_en:Kanchipuram#History")
C["IND-001"] = F(1052, "1052 CE (Lal Kot built by the Tomara king Anangpal); the area is traditionally linked to the epic city of Indraprastha",
                 "documented founding", "wikipedia_en:Delhi#Ancient and early medieval")
C["IND-003"] = F(1690, "1690 (English East India Company settlement; the village of Kalikata is first mentioned in 1495)",
                 "documented founding", "wikipedia_en:Kolkata#History")
C["IND-002"] = F(1276, "late 13th century (King Bhima's capital Mahikawati, present-day Mahim); Portuguese from 1535, British from 1661 — islands inhabited since the Stone Age",
                 "documented founding", "wikipedia_en:Mumbai#History")
C["IND-004"] = F(1639, "1639 (Fort St George; the area's older settlements such as Mylapore date back 2,000 years)",
                 "documented founding", "wikipedia_en:Chennai#History")
C["IND-006"] = F(1591, "1591 (founded by Muhammad Quli Qutb Shah beyond Golconda)", "documented founding", "wikipedia_en:Hyderabad#History")
C["IND-005"] = F(1537, "1537 (mud fort of Kempe Gowda I)", "documented founding", "wikipedia_en:Bengaluru#History")
C["PAK-001"] = F(1729, "1729 (fortified village of Kolachi-jo-Goth); the region has been inhabited for millennia",
                 "documented founding", "wikipedia_en:Karachi#Kolachi settlement")
C["PAK-003"] = F(1960, "1960s (master plan 1960, built as a planned capital; formally established 1967)",
                 "modern planned city", "wikipedia_en:Islamabad#History")
C["IND-035"] = F(1952, "1952 (Le Corbusier master plan; inaugurated as Punjab's capital on 7 October 1953)",
                 "modern planned city", "wikipedia_en:Chandigarh#History")
C["LKA-001"] = F(1301, "14th century (Ibn Battuta's 'Kalanpu'); Portuguese fort begun 1517, later Dutch and British colonial capital",
                 "first mention", "wikipedia_en:Colombo#History")
C["BTN-001"] = F(1955, "1955 (replaced Punakha as seat of government; officially capital in 1961)",
                 "documented founding", "wikipedia_en:Thimphu#History")
C["PAK-002"] = F(1, "between the 1st and 7th centuries CE (Wikipedia estimate); first named in the Hudud al-'Alam (982 CE); legend credits Lava (Loh), son of Rama",
                 "estimated", "wikipedia_en:Lahore#Origins")

C["IND-016"] = F(1401, "15th century (earliest documented references, by Ma Huan); the Kingdom of Cochin dates from the early 12th century; first European settlement in India 1500",
                 "first mention", "wikipedia_en:Kochi#History")
C["IND-025"] = F(1101, "12th century (conquered by Venad); capital of Travancore from 1795 — the region's trade traditions go back to c. 1000 BCE",
                 "first mention", "wikipedia_en:Thiruvananthapuram#History")
C["IND-028"] = F(-200, "c. 2nd century BCE (Buddhist Pandavleni caves); associated with Panchavati of the Ramayana",
                 "archaeological", "wikipedia_en:Pandavleni Caves; wikipedia_en:Nashik")
C["IND-011"] = F(1750, "c. 1750 (attributed to Raja Hindu Singh Chandel; British cantonment from 1778)",
                 "documented founding", "wikipedia_en:Kanpur (infobox founder; History)")
C["PAK-010"] = F(1903, "1903 (British canal colony, originally 'Sargoda')", "documented founding", "wikipedia_en:Sargodha#History")
C["NPL-002"] = F(1750, "mid-18th century (developed as a trading town by the King of Kaski with Newar merchants from Bhaktapur); valley settled from the mid-14th century",
                 "documented founding", "wikipedia_en:Pokhara#History")
C["BGD-008"] = F(-300, "3rd century BCE (identified with Pundranagara/Mahasthangarh, capital of Pundravardhana, 13 km north); municipality 1876",
                 "archaeological", "wikipedia_en:Bogra#History")
C["IND-020"] = F(-1000, "c. 1000 BCE (prehistoric megaliths); capital of the Kingdom of Cochin under Sakthan Thampuran (1769–1805)",
                 "archaeological", "wikipedia_en:Thrissur#History")

# ---------------------------------------------------------------- famous food (common culinary associations)
FOOD = {
    "PAK-002": ["Nihari", "Halwa puri", "Siri paye", "Lahori chargha", "Lahori fish", "Kulfi falooda", "Lassi", "Haleem", "Seekh kebab"],
    "PAK-001": ["Karachi biryani", "Bun kebab", "Nihari", "Haleem", "Seekh kebab (Burns Road)", "Chaat"],
    "PAK-008": ["Chapli kebab", "Namak mandi (rosh, tikka)", "Kabuli pulao", "Kahwa", "Peshawari ice cream"],
    "PAK-009": ["Sajji", "Rosh", "Kahwa"],
    "PAK-006": ["Sohan halwa", "Chaunsa mango"],
    "IND-001": ["Chole bhature", "Butter chicken", "Parathas (Paranthe Wali Gali)", "Chaat", "Nihari", "Kebabs", "Daulat ki chaat"],
    "IND-002": ["Vada pav", "Pav bhaji", "Bhel puri", "Misal pav", "Bombay duck", "Irani chai and bun maska"],
    "IND-003": ["Rosogolla", "Sandesh", "Mishti doi", "Kathi roll", "Kolkata biryani", "Phuchka", "Macher jhol"],
    "IND-004": ["Idli", "Masala dosa", "Sambar", "Filter coffee", "Pongal", "Murukku"],
    "IND-005": ["Masala dosa", "Rava idli", "Bisi bele bath", "Ragi mudde", "Filter coffee"],
    "IND-006": ["Hyderabadi biryani", "Haleem", "Irani chai", "Osmania biscuit", "Double ka meetha", "Qubani ka meetha", "Mirchi ka salan"],
    "IND-007": ["Dhokla", "Khaman", "Fafda-jalebi", "Thepla", "Undhiyu", "Gujarati thali"],
    "IND-008": ["Misal pav", "Puran poli", "Bhakarwadi", "Mastani"],
    "IND-009": ["Locho", "Ghari", "Undhiyu", "Surti khaman"],
    "IND-010": ["Dal baati churma", "Ghevar", "Pyaaz kachori", "Laal maas", "Ker sangri"],
    "IND-012": ["Galouti kebab", "Tunday kababi", "Awadhi biryani", "Kakori kebab", "Sheermal", "Makhan malai"],
    "IND-022": ["Petha", "Bedmi puri", "Dalmoth"],
    "IND-031": ["Banarasi paan", "Kachori sabzi", "Tamatar chaat", "Malaiyyo", "Lassi", "Langra mango"],
    "IND-042": ["Amritsari kulcha", "Amritsari fish", "Lassi", "Golden Temple langar", "Sarson da saag and makki di roti"],
    "IND-109": ["Mathura peda"],
    "IND-014": ["Poha-jalebi", "Bhutte ka kees", "Sarafa night-market snacks"],
    "IND-013": ["Saoji cuisine", "Nagpur oranges"],
    "IND-074": ["Kolhapuri misal", "Tambda and pandhra rassa"],
    "IND-055": ["Mysore pak", "Mysore masala dosa"],
    "IND-053": ["Dharwad pedha"],
    "IND-030": ["Jigarthanda", "Kari dosa", "Idli"],
    "IND-085": ["Tirunelveli halwa"],
    "IND-018": ["Kozhikode halwa", "Malabar biryani", "Banana chips"],
    "IND-364": ["Thalassery biryani"],
    "IND-016": ["Karimeen pollichathu", "Appam with stew", "Puttu", "Kerala sadya"],
    "IND-025": ["Kerala sadya", "Puttu and kadala curry", "Appam"],
    "IND-382": ["Goan fish curry", "Vindaloo", "Xacuti", "Bebinca", "Feni"],
    "IND-037": ["Wazwan", "Rogan josh", "Gushtaba", "Kashmiri kahwa"],
    "IND-043": ["Mirchi vada", "Mawa kachori", "Makhaniya lassi"],
    "IND-065": ["Bikaneri bhujia", "Rasgulla"],
    "IND-059": ["Dalma", "Chhena poda", "Pakhala"],
    "IND-192": ["Mahaprasad of the Jagannath Temple", "Khaja"],
    "IND-017": ["Litti chokha", "Khaja", "Thekua"],
    "IND-107": ["Shahi litchi"],
    "IND-051": ["Masor tenga", "Assam tea", "Pitha"],
    "IND-279": ["Jadoh", "Smoked pork"],
    "IND-362": ["Momo", "Thukpa"],
    "IND-310": ["Darjeeling tea", "Momo"],
    "BGD-001": ["Kacchi biryani", "Bakarkhani", "Morog polao", "Borhani", "Fuchka", "Jhalmuri"],
    "BGD-002": ["Mezban", "Kala bhuna", "Shutki (dried fish)"],
    "BGD-007": ["Satkora beef", "Sylhet tea", "Akhni pulao"],
    "BGD-008": ["Bogura doi"],
    "BGD-006": ["Mangoes", "Kalai roti"],
    "BGD-010": ["Rosh malai"],
    "BGD-016": ["Porabari chomchom"],
    "BGD-015": ["Tilkhaja"],
    "BGD-005": ["Muktagachha monda"],
    "BGD-003": ["Chui jhal", "Golda chingri (prawn)"],
    "NPL-001": ["Momo", "Dal bhat", "Samay baji", "Yomari", "Chatamari", "Juju dhau"],
    "NPL-002": ["Thakali thali", "Momo"],
    "BTN-001": ["Ema datshi", "Red rice", "Suja (butter tea)", "Momo"],
    "LKA-001": ["Kottu", "Hoppers", "Lamprais", "Rice and curry", "Isso vadai"],
    "LKA-003": ["Rice and curry", "Kiribath"],
    "LKA-005": ["Jaffna crab curry", "Odiyal kool"],
    "MDV-001": ["Mas huni", "Garudhiya", "Hedhikaa", "Bis keemiya"],
}
for k, v in FOOD.items():
    C.setdefault(k, {})["famous_food"] = v

NICK = {
    "PAK-002": ["The Heart of Pakistan", "City of Gardens", "Paris of the East", "UNESCO City of Literature"],
    "IND-003": ["City of Joy"], "IND-006": ["City of Pearls"], "IND-005": ["Garden City of India", "Silicon Valley of India"],
    "IND-002": ["City of Dreams"], "IND-010": ["Pink City"], "IND-043": ["Blue City", "Sun City"], "IND-089": ["City of Lakes"],
    "PAK-001": ["City of Lights"], "PAK-004": ["Manchester of Pakistan"], "PAK-008": ["City of Flowers"],
    "PAK-006": ["City of Saints"], "PAK-005": ["City of Wrestlers"], "BGD-001": ["City of Mosques"],
}
for k, v in NICK.items():
    C.setdefault(k, {})["nicknames"] = v

LANGS = {"PAK-001": ["Urdu", "Pashto", "Sindhi", "Punjabi", "Saraiki", "Balochi", "Hindko"],
         "LKA-001": ["Sinhala", "Tamil", "English"], "BTN-001": ["Dzongkha", "English", "Nepali"],
         "MDV-001": ["Dhivehi", "English"]}
for k, v in LANGS.items():
    C.setdefault(k, {})["languages"] = v
KF = {
    "BTN-001": ["Capital and largest city of Bhutan", "Tashichho Dzong, seat of the government and the central monastic body",
                "Buddha Dordenma, one of the largest Buddha statues in the world", "Memorial Chorten (1974)",
                "Thimphu Tsechu masked-dance (cham) festival", "Famous for having no traffic lights at its main junction"],
    "MDV-001": ["Capital of the Maldives and one of the most densely populated cities in the world",
                "Hukuru Miskiy (Old Friday Mosque), a 17th-century coral-stone mosque",
                "Gateway to the resort islands via Velana International Airport on Hulhulé",
                "Sinamalé Bridge links the island to Hulhulé and Hulhumalé"],
    "LKA-001": ["Commercial capital and largest city of Sri Lanka (Sri Jayawardenepura Kotte is the legislative capital)",
                "Port of Colombo, one of the busiest ports in South Asia", "Galle Face Green seafront promenade",
                "Gangaramaya Temple and the colonial Fort and Pettah districts",
                "Lotus Tower, the tallest self-supported structure in South Asia"],
}
for k, v in KF.items():
    C.setdefault(k, {})["known_for"] = v

# ---------------------------------------------------------------- LAHORE (extended entry)
L = C["PAK-002"]
L["history"] = (
    "Lahore's site has been inhabited for over two millennia, but the city is first named in the Hudud al-'Alam of 982 CE "
    "and rose to prominence after the Ghaznavid conquest in the 11th century, becoming the Ghaznavids' eastern capital in 1152. "
    "It was the first capital of the Mamluk dynasty of the Delhi Sultanate (1206) and reached its zenith under the Mughals, when Akbar "
    "held court here (1584–1598) and Jahangir, Shah Jahan and Aurangzeb endowed it with the fort, gardens and mosques that survive today. "
    "After 18th-century decline it became the capital of Maharaja Ranjit Singh's Sikh Empire (1799–1849), then of British Punjab. "
    "The All-India Muslim League passed the Lahore Resolution here on 23 March 1940, and at Partition in 1947 the city went to Pakistan "
    "amid mass migration; it is now the capital of Punjab and Pakistan's second-largest city.")
L["history_long"] = [
    {"era": "Origins (before 1000 CE)", "text": "Hindu legend credits the founding to Lava (Loh), son of Rama, and a small shrine to him stands inside Lahore Fort. Alexander the Great's historians mention no city here in 326 BCE. Wikipedia dates the founding to between the 1st and 7th centuries CE; the first document to name Lahore is the Persian geography Hudud al-'Alam (982 CE), which describes a town with 'impressive temples, large markets and huge orchards', then ruled by the Hindu Shahis."},
    {"era": "Ghaznavid Lahore (11th–12th c.)", "text": "Mahmud of Ghazni's armies took Lahore in the early 11th century. The city became a centre of Persian learning and Sufism: the mystic Ali Hujwiri (Data Ganj Bakhsh) settled here and wrote the Kashf al-Mahjub, and his shrine, Data Darbar, is still one of South Asia's most visited. Under Khusrau Shah (1152) Lahore was formally the eastern capital of the Ghaznavid Empire, until the Ghurids took it in 1186."},
    {"era": "Delhi Sultanate (1206–1524)", "text": "After Muhammad of Ghor's assassination in 1206, Qutb ud-Din Aibak ruled from Lahore, making it the first capital of the Mamluk dynasty; he died here in 1210 and his tomb is in Anarkali. The city was sacked by the Mongols in 1241 and by Timur's forces in 1398, and passed among the Khaljis, Tughlaqs, Sayyids and Lodis."},
    {"era": "Mughal capital (1524–1752)", "text": "Babur captured Lahore in 1525. Akbar made it his capital from 1584 to 1598, rebuilt Lahore Fort in brick and enclosed the Walled City with its thirteen gates. Jahangir is buried at Shahdara (tomb completed 1637), Shah Jahan—born in Lahore in 1592—added the Sheesh Mahal and the Shalimar Gardens (1641–42), his governor Wazir Khan built the tiled Wazir Khan Mosque (1634–41), and Aurangzeb built the Badshahi Mosque (1671–73), for centuries the largest mosque in the world. Lahore Fort and the Shalimar Gardens became a UNESCO World Heritage Site in 1981."},
    {"era": "Sikh Empire (1799–1849)", "text": "Weakened by Nader Shah's invasion (1739) and the Durrani–Sikh wars, Lahore was taken by Ranjit Singh on 7 July 1799; he proclaimed himself Maharaja in 1801 and ruled the Sikh Empire from the fort. His samadhi stands between the fort and the Badshahi Mosque, beside the Hazuri Bagh baradari (1818) and the Gurdwara Dera Sahib marking the martyrdom site of Guru Arjan."},
    {"era": "British Punjab (1849–1947)", "text": "After the Anglo-Sikh wars the East India Company annexed the Punjab in 1849 and Lahore became its capital. The Raj built the Mall, Anarkali's colonial quarter and Mughal-Gothic landmarks—Lahore Museum, the High Court, the GPO—and founded King Edward Medical College (1860), Government College (1864), the Mayo School of Arts (1875) and the University of the Punjab (1882). Rudyard Kipling worked at the Civil and Military Gazette, and his father was curator of the Lahore Museum. Lahore was a centre of the freedom movement: Congress declared Purna Swaraj on the banks of the Ravi here (1929), and Bhagat Singh was hanged in Lahore Central Jail in 1931."},
    {"era": "Lahore Resolution (1940)", "text": "At the All-India Muslim League session at Minto Park (now Iqbal Park), the Lahore Resolution was adopted on 23 March 1940, calling for independent states for Muslims in north-western and eastern British India. The site is marked by the Minar-e-Pakistan (completed 1968) and 23 March is celebrated as Pakistan Day."},
    {"era": "Partition and modern Lahore (1947–)", "text": "The Radcliffe Line awarded Lahore to Pakistan in August 1947; communal violence and the departure of most Hindus and Sikhs, with the arrival of Muslim refugees from East Punjab, transformed the city. Lahore became capital of West Punjab (Punjab province), hosted the 1974 Islamic Summit, the 1996 Cricket World Cup final at Gaddafi Stadium, and opened Pakistan's first metro line (Orange Line) in 2020."},
]
L["culture_text"] = (
    "Lahore is Pakistan's cultural capital and was named a UNESCO City of Literature in 2019. Its Punjabi Sufi heritage lives on at the shrines of "
    "Data Ganj Bakhsh, Mian Mir and Shah Hussain (whose Mela Chiraghan festival of lights is held near the Shalimar Gardens), with qawwali and dhamaal. "
    "Basant, the spring kite-flying festival, was the city's signature celebration until bans over dangerous kite strings from the late 2000s. "
    "The poet-philosopher Muhammad Iqbal lived and is buried here, as do the memories of Faiz Ahmed Faiz and Saadat Hasan Manto; the Lahore Literary Festival has run since 2013, "
    "and Kipling's 'Kim' opens on the Zamzama gun outside Lahore Museum. Lollywood, Pakistan's Urdu and Punjabi film industry, is named after the city. "
    "Food culture centres on the Walled City—Gawalmandi and the Fort Road Food Street facing the Badshahi Mosque—with nihari, siri paye and halwa puri breakfasts, "
    "chargha, fried Lahori fish and kulfi falooda. Cricket at Gaddafi Stadium (home of the Lahore Qalandars) and the Wagah border ceremony nearby are popular draws.")
L["known_for"] = [
    "Mughal monuments: Lahore Fort, Badshahi Mosque, Shalimar Gardens (UNESCO World Heritage, 1981) and Wazir Khan Mosque",
    "Minar-e-Pakistan, marking the 1940 Lahore Resolution",
    "Data Darbar, shrine of the 11th-century Sufi saint Ali Hujwiri",
    "Capital of Ranjit Singh's Sikh Empire and of British Punjab",
    "UNESCO City of Literature (2019) and home of Lollywood, Pakistan's film industry",
    "Food streets of the Walled City (nihari, siri paye, halwa puri, kulfi falooda)",
    "Leading universities: University of the Punjab, GC University, LUMS, King Edward Medical University, NCA",
    "Basant kite festival and Gaddafi Stadium cricket",
]
L["landmarks_pin_qids"] = ["Q613720", "Q330872", "Q499527", "Q2352054", "Q996962", "Q3399894", "Q4751726", "Q1678536",
                           "Q1640876", "Q3694662", "Q3383698", "Q7492519", "Q7818633", "Q1490881", "Q3694552", "Q27528619",
                           "Q2027173", "Q1777292", "Q27437575", "Q39053987"]
L["institutions_titles"] = ["University of the Punjab", "Government College University, Lahore", "Lahore University of Management Sciences",
                            "King Edward Medical University", "National College of Arts", "University of Engineering and Technology, Lahore",
                            "Forman Christian College", "Kinnaird College for Women", "Aitchison College", "Lahore School of Economics"]
L["people_titles"] = [
    ("Imran Khan", "Cricketer and Prime Minister of Pakistan (2018–2022), born in Lahore"),
    ("Subrahmanyan Chandrasekhar", "Nobel laureate astrophysicist, born in Lahore (1910)"),
    ("Shah Jahan", "Mughal emperor, born in Lahore (1592), builder of the Shalimar Gardens"),
    ("Guru Ram Das", "Fourth Sikh Guru, born in Lahore (1534)"),
    ("Ranjit Singh", "Maharaja of the Sikh Empire, ruled from Lahore 1799–1839"),
    ("Muhammad Iqbal", "Poet-philosopher, lived and buried in Lahore"),
    ("Ali Hujwiri", "11th-century Sufi saint (Data Ganj Bakhsh), shrine in Lahore"),
    ("Shah Hussain", "16th-century Punjabi Sufi poet born in Lahore"),
    ("Faiz Ahmed Faiz", "Urdu poet, studied and worked in Lahore"),
    ("Saadat Hasan Manto", "Short-story writer, lived and died in Lahore"),
    ("Noor Jehan", "Singer and actress, 'Queen of Melody', worked in Lahore's film industry"),
    ("Nawaz Sharif", "Three-time Prime Minister of Pakistan, born in Lahore"),
    ("Asma Jahangir", "Human-rights lawyer, born in Lahore"),
    ("Abdus Salam", "Nobel laureate physicist, studied and taught at Government College Lahore"),
    ("Bhagat Singh", "Revolutionary, tried and executed in Lahore (1931)"),
    ("Rudyard Kipling", "Writer, journalist in Lahore 1882–87; 'Kim' opens in Lahore"),
    ("Wasim Akram", "Cricketer, born in Lahore"),
    ("Mohsin Hamid", "Novelist, born in Lahore"),
]
L["demonym"] = "Lahori"
L["languages"] = ["Punjabi", "Urdu", "English"]
L["fun_facts"] = [
    "The Badshahi Mosque (1673) was the largest mosque in the world for over 300 years.",
    "Lahore Fort's Picture Wall is one of the largest tile-and-fresco murals in the world.",
    "Lahore's Walled City once had 13 gates; Delhi Gate, Lohari Gate and Roshnai Gate survive among them.",
    "The Zamzama gun ('Kim's Gun') on the Mall features in the first lines of Kipling's novel Kim.",
    "Pakistan's first metro line, the Orange Line, opened in Lahore in 2020.",
]

out = Path(__file__).resolve().parent / "curated.json"
out.write_text(json.dumps(C, indent=1, ensure_ascii=False))
print("wrote", out, len(C))
