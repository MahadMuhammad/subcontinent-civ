"""Hand-curated metadata for the major polities of the Eras lens.

Written for neutrality: facts stated plainly, approximate dates prefixed "c.", scholarly
uncertainty noted.  Facts follow the English Wikipedia articles named in `wiki` (and the list
articles of rulers linked from them) as read in Nov 2026; QIDs are resolved from those
titles by 03_polities.py.  Ruler tuples: (name, reign, note, wikipedia_title or None=name).
Polities not listed here get an automatic entry (Wikipedia lead extract + Cliopatria years).
"""

P = {}


def add(pid, name, start, end, type_, capital, cap_ll, wiki, summary, impact="", rulers=(), color=None,
        sources=("wikipedia",)):
    P[pid] = dict(name=name, start_year=start, end_year=end, type=type_, capital=capital,
                  capital_lon=cap_ll[0] if cap_ll else None, capital_lat=cap_ll[1] if cap_ll else None,
                  wiki=wiki, summary=summary, impact=impact,
                  rulers=[dict(name=r[0], reign=r[1], note=r[2], wiki=(r[3] if len(r) > 3 else None))
                          for r in rulers],
                  color=color, sources=list(sources))


# ------------------------------------------------------------------ prehistory / ancient
add("indus_valley", "Indus Valley (Harappan) Civilisation", -3300, -1300, "culture",
    "none known (largest cities: Mohenjo-daro, Harappa)", (68.138, 27.329), "Indus Valley Civilisation",
    "A Bronze Age urban civilisation of the Indus and Ghaggar-Hakra river systems, in its mature phase c. 2600–1900 BCE. "
    "Cities such as Mohenjo-daro, Harappa, Dholavira and Rakhigarhi had planned street grids, baked-brick drains, "
    "standardised weights and a script that remains undeciphered. It is mapped as a cultural extent, not a state: no "
    "capital, ruler or political organisation is known.",
    "One of the three earliest urban civilisations of the Old World with Mesopotamia and Egypt; its trade reached "
    "Mesopotamia, where the region is usually identified with 'Meluhha'. Its urban drainage and standardised weights "
    "are among the earliest known.",
    [], color="#b8860b", sources=("cliopatria", "wikipedia"))
add("vedic_culture", "Vedic culture (approximate cultural extent)", -1500, -500, "culture", None, None,
    "Vedic period",
    "The Vedic period (c. 1500–500 BCE) is named after the Vedas, the oldest texts of Hinduism, composed in an early "
    "form of Sanskrit. Early Vedic texts are associated with the north-west (the Punjab), later ones with the "
    "Ganges–Yamuna plain where the Kuru and Panchala polities arose. The shaded area is a rough cultural extent from "
    "historical-basemaps; the dating of the texts and the origins of Indo-Aryan speakers are debated by scholars.",
    "The Vedic corpus, Sanskrit and its ritual and philosophical traditions (the Upanishads) became foundations of "
    "Hinduism and influenced Buddhism and Jainism; Sanskrit became a classical language of learning across South and "
    "Southeast Asia.", [], color="#d2a24c", sources=("historical_basemaps", "wikipedia"))
add("gandhara_grave", "Gandhara grave culture (archaeological)", -1200, -800, "culture", None, None,
    "Gandhara grave culture",
    "An Iron Age archaeological culture of the Swat valley and wider Gandhara region (present-day north-western "
    "Pakistan), known from cemeteries with distinctive burials; dates vary between studies (roughly 1200–800 BCE). "
    "Mapped as an archaeological culture area, not a state.", "", [], sources=("historical_basemaps", "wikipedia"))
add("magadha", "Magadha (Haryanka and Shaishunaga dynasties)", -600, -345, "kingdom", "Rajagriha, later Pataliputra",
    (85.42, 25.03), "Magadha",
    "Magadha, in present-day southern Bihar, was one of the sixteen Mahajanapadas ('great realms') of the 6th–4th "
    "centuries BCE and became the strongest of them. Under the Haryanka kings Bimbisara and Ajatashatru it annexed Anga "
    "and the Vajji confederacy; the capital moved from Rajagriha to Pataliputra. Traditional dates are uncertain by "
    "decades.",
    "Magadha was the political setting of the lives of the Buddha and Mahavira, and the core from which the Nanda and "
    "Maurya empires grew.",
    [("Bimbisara", "c. 544–492 BCE (traditional)", "Haryanka king; patron of the Buddha; annexed Anga"),
     ("Ajatashatru", "c. 492–460 BCE (traditional)", "Defeated the Vajji confederacy; fortified Pataligrama"),
     ("Udayin", "c. 460–444 BCE", "Traditionally credited with making Pataliputra the capital", "Udayin"),
     ("Shishunaga", "c. 413–395 BCE", "Founder of the Shaishunaga dynasty; absorbed Avanti"),
     ("Kalashoka", "c. 395–367 BCE", "Second Buddhist council held at Vaishali in his reign (traditional)")])
add("achaemenid", "Achaemenid Empire", -550, -330, "empire", "Persepolis / Susa / Pasargadae", (52.89, 29.93),
    "Achaemenid Empire",
    "The first Persian empire, founded by Cyrus the Great, stretched from the Aegean to the Indus. Darius I annexed "
    "Gandhara and the lower Indus ('Hindush') around 518 BCE, and these satrapies paid tribute until the empire fell "
    "to Alexander of Macedon in 330 BCE.",
    "Brought the north-west of the subcontinent into a Persian imperial system; Aramaic used in the region is the "
    "likely ancestor of the Kharosthi script, and Achaemenid models may have influenced Mauryan administration and "
    "monumental art (debated).",
    [("Cyrus the Great", "559–530 BCE", "Founder of the empire"),
     ("Darius the Great", "522–486 BCE", "Annexed Gandhara and Hindush c. 518 BCE"),
     ("Xerxes I", "486–465 BCE", "Indian troops served in his army against Greece (Herodotus)"),
     ("Darius III", "336–330 BCE", "Last king; defeated by Alexander")], sources=("cliopatria", "wikipedia"))
add("nanda", "Nanda Empire", -345, -322, "empire", "Pataliputra", (85.137, 25.594), "Nanda Empire",
    "The Nanda dynasty ruled Magadha from Pataliputra in the 4th century BCE and extended control over much of the "
    "Ganges plain. Greek accounts of Alexander's campaign describe a powerful eastern kingdom with a large army, "
    "usually identified with the Nandas. Its chronology is uncertain; it was overthrown by Chandragupta Maurya "
    "c. 322 BCE.",
    "Built the first large Gangetic empire, whose treasury, army and revenue system passed to the Mauryas.",
    [("Mahapadma Nanda", "c. 345 BCE–?", "Founder; Puranas call him a destroyer of the old kshatriya dynasties"),
     ("Dhana Nanda", "?–c. 322 BCE", "Last Nanda king; overthrown by Chandragupta Maurya and Chanakya")],
    color="#9c6644")
add("macedonian", "Macedonian Empire (Alexander)", -336, -323, "empire", "Babylon", (44.42, 32.54),
    "Macedonian Empire",
    "Alexander III of Macedon conquered the Achaemenid Empire and campaigned in the north-western subcontinent in "
    "327–325 BCE, defeating Porus at the Hydaspes (Jhelum) in 326 BCE before his army refused to advance beyond the "
    "Beas. His satrapies in the Indus region collapsed within a few years of his death in 323 BCE.",
    "Opened lasting contact between the Hellenistic world and India, leading to the Indo-Greek kingdoms and "
    "Greco-Buddhist art of Gandhara; Greek writers such as Megasthenes became major early external sources on India.",
    [("Alexander the Great", "336–323 BCE", "Invaded the Indus region 327–325 BCE"),
     ("Philip III Arrhidaeus", "323–317 BCE", "Nominal successor during the wars of the Diadochi")],
    color="#4a6fa5", sources=("cliopatria", "wikipedia"))
add("maurya", "Maurya Empire", -322, -185, "empire", "Pataliputra (Patna)", (85.137, 25.594), "Maurya Empire",
    "Founded by Chandragupta Maurya c. 322 BCE, the Maurya Empire ruled from Pataliputra and, at its height under "
    "Ashoka, covered most of the subcontinent except the far south. It is known from Greek accounts (Megasthenes), the "
    "Arthashastra tradition and Ashoka's edicts—the earliest deciphered written records of South Asia. It declined "
    "after Ashoka and ended c. 185 BCE.",
    "Ashoka's patronage of Buddhism and his missions abroad helped carry Buddhism to Sri Lanka and, over later "
    "centuries, across Central, East and Southeast Asia. His Brahmi and Kharosthi edicts are the first substantial "
    "deciphered texts of the region, and the Lion Capital of Sarnath is India's state emblem today.",
    [("Chandragupta Maurya", "c. 322–298 BCE", "Founder; overthrew the Nandas; treaty with Seleucus I c. 305 BCE"),
     ("Bindusara", "c. 298–273 BCE", "Extended Mauryan rule into the Deccan"),
     ("Ashoka", "c. 268–232 BCE", "Conquered Kalinga c. 261 BCE; promoted dhamma through rock and pillar edicts"),
     ("Dasharatha Maurya", "c. 232–224 BCE", "Grandson of Ashoka; dedicated the Nagarjuni caves to the Ajivikas"),
     ("Samprati", "c. 224–215 BCE", "Remembered in Jain tradition as a patron of Jainism"),
     ("Brihadratha Maurya", "c. 187–185 BCE", "Last emperor; killed by his general Pushyamitra Shunga")],
    color="#c0392b", sources=("cliopatria", "wikipedia"))
add("kalinga", "Kalinga", -400, -261, "kingdom", None, (85.83, 20.25), "Kalinga (historical region)",
    "Kalinga, on the eastern coast (roughly present-day Odisha), was an independent kingdom whose conquest by Ashoka "
    "c. 261 BCE—described in his 13th Rock Edict as causing immense loss of life—is traditionally linked to his embrace "
    "of Buddhist ethics. Cliopatria continues to show the region separately after the conquest.",
    "The Kalinga war is one of the earliest wars whose human cost is described by the victor himself.", [],
    sources=("cliopatria", "wikipedia"))
add("mahameghavahana", "Mahameghavahana dynasty (Kalinga)", -200, 100, "kingdom", "Kalinganagara (Sisupalgarh?)",
    (85.86, 20.22), "Mahameghavahana dynasty",
    "A dynasty of post-Mauryan Kalinga best known from the Hathigumpha inscription of its king Kharavela at Udayagiri "
    "near Bhubaneswar. The inscription's dating (1st or 2nd century BCE) is debated.",
    "Kharavela's Udayagiri–Khandagiri caves are among the oldest Jain rock-cut monuments.",
    [("Kharavela", "c. 1st–2nd century BCE", "Hathigumpha inscription records his campaigns and Jain patronage")])
add("early_pandyas", "Pandya kingdom (Sangam era)", -300, 300, "kingdom", "Madurai (earlier Korkai)",
    (78.119, 9.925), "Early Pandyas",
    "One of the three 'crowned kings' of the Tamil country, attested in Ashoka's edicts, Greek and Roman writers and "
    "Sangam literature (c. 3rd century BCE – 3rd century CE). The Pandyas controlled the south-eastern coast and its "
    "pearl fisheries.",
    "Sangam poetry, among the oldest secular literature in Tamil, is associated with Pandya patronage at Madurai; "
    "Pandya pearls reached Rome.", [], sources=("cliopatria", "wikipedia"))
add("early_cholas", "Chola kingdom (Sangam era)", -300, 300, "kingdom", "Uraiyur / Puhar (Kaveripattinam)",
    (78.68, 10.83), "Early Cholas",
    "The early Cholas of the Kaveri delta are known from Ashoka's edicts and Sangam poetry, which celebrate kings such as "
    "Karikala; their port of Puhar traded across the Bay of Bengal. Chronology is uncertain.",
    "Karikala is traditionally credited with the Kallanai (Grand Anicut) on the Kaveri, one of the oldest water "
    "regulation works still in use (dating debated).",
    [("Karikala", "c. 2nd century CE? (uncertain)", "Celebrated Sangam-era king; Kallanai tradition",
      "Karikala Chola")], sources=("cliopatria", "wikipedia"))
add("early_cheras", "Chera kingdom (Sangam era)", -300, 300, "kingdom", "Vanchi (Karur?)", (78.08, 10.96),
    "Chera dynasty",
    "The early Cheras ruled the western (Malabar) coast and parts of the Kongu region, controlling pepper ports such as "
    "Muziris that traded with the Roman Empire. Their capital Vanchi is variously identified.",
    "Muziris was one of the main ports of the Indo-Roman spice trade (Muziris papyrus, 2nd century CE).", [],
    sources=("cliopatria", "wikipedia"))
add("anuradhapura", "Anuradhapura Kingdom", -437, 1017, "kingdom", "Anuradhapura", (80.403, 8.311),
    "Anuradhapura Kingdom",
    "The first long-lasting Sinhalese state of Sri Lanka, centred on Anuradhapura for over a thousand years. Its "
    "history is known mainly from the Pali chronicles Dipavamsa and Mahavamsa, whose early dates are traditional. It "
    "ended when the Chola Empire conquered the north of the island (993–1017 CE).",
    "A major centre of Theravada Buddhism: the Pali Canon was written down there (c. 1st century BCE according to "
    "tradition), and its monasteries later transmitted Theravada to Myanmar and Thailand. Its great reservoirs (tanks) "
    "are landmarks of ancient hydraulic engineering; the Sacred City of Anuradhapura is a UNESCO World Heritage Site.",
    [("Pandukabhaya", "437–367 BCE (traditional)", "Chronicles credit him with founding Anuradhapura as capital"),
     ("Devanampiya Tissa", "c. 247–207 BCE", "Buddhism introduced by Mahinda, son of Ashoka"),
     ("Dutugamunu", "161–137 BCE (traditional)", "Unified the island per the Mahavamsa; built the Ruwanwelisaya"),
     ("Valagamba", "c. 89–77 BCE", "Pali Canon written down at Aluvihare in his reign (tradition)", "Valagamba of Anuradhapura"),
     ("Mahasena", "277–304 CE", "Built large reservoirs and the Jetavanaramaya stupa", "Mahasena of Anuradhapura"),
     ("Dhatusena", "455–473 CE", "Built the Kala Wewa reservoir; father of Kashyapa I of Sigiriya", "Dhatusena of Anuradhapura"),
     ("Mahinda V", "982–1017 CE", "Last king; captured by the Cholas", "Mahinda V")],
    color="#7d3c98", sources=("cliopatria", "wikipedia"))
add("satavahana", "Satavahana Empire", -100, 225, "empire", "Pratishthana (Paithan); later Amaravati",
    (75.38, 19.48), "Satavahana dynasty",
    "The Satavahanas ruled much of the Deccan from Pratishthana (Paithan) and later the Krishna delta, from about the "
    "1st century BCE (some scholars argue the 3rd century BCE) to the early 3rd century CE. They contested western "
    "India with the Western Satraps.",
    "Patrons of Buddhist monuments such as Amaravati and the Karla and Nashik caves, and of Prakrit literature "
    "(the Gatha Saptashati attributed to King Hala); their ports linked the Deccan to Roman trade.",
    [("Simuka", "c. 1st century BCE (debated)", "Founder of the dynasty"),
     ("Satakarni I", "c. 1st century BCE", "Expanded the kingdom; performed Vedic sacrifices (Naneghat inscription)"),
     ("Hāla", "c. 1st century CE", "Traditionally credited with compiling the Gatha Saptashati", "Hāla"),
     ("Gautamiputra Satakarni", "c. 106–130 CE", "Defeated the Western Satrap Nahapana"),
     ("Vasishthiputra Pulumavi", "c. 130–158 CE", "Ruled from Pratishthana; Amaravati patronage", "Vasishthiputra Pulumavi"),
     ("Yajna Sri Satakarni", "c. 170–199 CE", "Last powerful king of the line")],
    color="#2e86c1", sources=("cliopatria", "wikipedia"))
add("shunga", "Shunga Empire", -185, -73, "empire", "Pataliputra; Vidisha", (85.137, 25.594), "Shunga Empire",
    "Founded by Pushyamitra Shunga, a Maurya general who killed the last Maurya emperor c. 185 BCE, the Shunga dynasty "
    "ruled the central Ganges plain and Malwa and fought the Indo-Greeks to the north-west. It was succeeded by the Kanva "
    "dynasty c. 73 BCE.",
    "The Sanchi and Bharhut stupas were enlarged and decorated in this period; Kalidasa's play Malavikagnimitram is set "
    "at the court of Agnimitra.",
    [("Pushyamitra Shunga", "c. 185–149 BCE", "Founder; overthrew the Mauryas"),
     ("Agnimitra", "c. 149–141 BCE", "Hero of Kalidasa's Malavikagnimitram"),
     ("Devabhuti", "c. 83–73 BCE", "Last Shunga king; killed by his minister Vasudeva Kanva")])
add("indo_greeks", "Indo-Greek Kingdoms", -200, 10, "kingdom", "Taxila; Sagala (Sialkot)", (72.83, 33.746),
    "Indo-Greek Kingdom",
    "Greek kings descended from the Greco-Bactrian kingdom ruled parts of present-day Afghanistan, Pakistan and north-"
    "western India from the early 2nd century BCE to about the turn of the era, in many small and shifting states known "
    "largely from their bilingual Greek–Kharosthi coins.",
    "Their realistic portrait coinage influenced later Indian coins; the Heliodorus pillar at Vidisha and the Buddhist "
    "Milindapanha show Greek engagement with Indian religions, feeding into Gandharan Greco-Buddhist art.",
    [("Demetrius I of Bactria", "c. 200–180 BCE", "Began Greek expansion south of the Hindu Kush"),
     ("Menander I", "c. 165/155–130 BCE", "Identified with King Milinda of the Buddhist Milindapanha"),
     ("Antialcidas", "c. 115–95 BCE", "His envoy Heliodorus erected the Garuda pillar at Vidisha"),
     ("Strato II", "c. 25 BCE–10 CE", "One of the last Indo-Greek kings", "Strato II")])
add("kushan", "Kushan Empire", 30, 375, "empire", "Purushapura (Peshawar); Mathura; Kapisa", (71.578, 34.008),
    "Kushan Empire",
    "Founded by the Kushans, a branch of the Yuezhi from Central Asia, the empire at its height under Kanishka "
    "(2nd century CE) stretched from Bactria to the Ganges plain, ruled from Purushapura (Peshawar) and Mathura. It lay "
    "astride the Silk Road between Han China, Parthia and Rome, and lost its western lands to the Sasanians in the "
    "3rd century.",
    "Kushan patronage and Silk Road trade helped carry Mahayana Buddhism into Central Asia and China; the Gandhara and "
    "Mathura schools produced some of the earliest images of the Buddha in human form. The Shaka era (78 CE), basis of "
    "India's national calendar, is attributed by some scholars to Kanishka and by others to the Western Satraps.",
    [("Kujula Kadphises", "c. 30–80 CE", "United the Yuezhi tribes; founder"),
     ("Vima Takto", "c. 80–95 CE", "Expanded into north-western India"),
     ("Vima Kadphises", "c. 95–127 CE", "Introduced Kushan gold coinage"),
     ("Kanishka", "c. 127–150 CE", "Empire at its height; patron of Buddhism (Fourth Council tradition)"),
     ("Huvishka", "c. 150–190 CE", "Long, prosperous reign; Mathura art flourished"),
     ("Vasudeva I", "c. 190–230 CE", "Last great Kushan emperor")],
    color="#16a085", sources=("cliopatria", "wikipedia"))
add("western_satraps", "Western Satraps (Western Kshatrapas)", 35, 415, "kingdom", "Ujjain", (75.784, 23.179),
    "Western Satraps",
    "Indo-Scythian (Shaka) rulers of western and central India—Gujarat, Malwa and parts of Rajasthan—from the 1st to "
    "the early 5th century CE, rivals of the Satavahanas. They were conquered by the Gupta emperor Chandragupta II.",
    "The Junagadh rock inscription of Rudradaman I (c. 150 CE) is the earliest long inscription in Sanskrit.",
    [("Nahapana", "c. 1st–2nd century CE", "Defeated by Gautamiputra Satakarni"),
     ("Chashtana", "c. 78–130 CE", "Founder of the Kardamaka line at Ujjain"),
     ("Rudradaman I", "c. 130–150 CE", "Junagadh inscription; repaired the Sudarshana lake dam"),
     ("Rudrasimha III", "c. 388–395 CE", "Last ruler; defeated by Chandragupta II")])
add("vakataka", "Vakataka dynasty", 250, 500, "kingdom", "Nandivardhana; Vatsagulma (Washim)", (79.31, 21.27),
    "Vakataka dynasty",
    "The Vakatakas ruled the central Deccan from the mid-3rd to the late 5th century and were closely allied with the "
    "Guptas through the marriage of Rudrasena II and Prabhavatigupta, daughter of Chandragupta II.",
    "Most of the Buddhist caves of Ajanta (UNESCO World Heritage Site), with their celebrated murals, were excavated in "
    "the late Vakataka period under Harishena.",
    [("Vindhyashakti", "c. 250–270", "Founder"),
     ("Pravarasena I", "c. 270–330", "Only Vakataka to take the imperial title samrat"),
     ("Prabhavatigupta", "c. 385–405 (regent)", "Gupta princess who ruled as regent"),
     ("Harishena", "c. 475–500", "Ajanta caves flourished under his ministers")])
add("gupta", "Gupta Empire", 320, 550, "empire", "Pataliputra", (85.137, 25.594), "Gupta Empire",
    "The Gupta dynasty ruled northern India from Pataliputra from the early 4th to the mid-6th century CE, reaching its "
    "greatest extent under Samudragupta and Chandragupta II. It is often called a 'classical' or 'golden' age for "
    "Sanskrit literature, art and science, a label some historians consider overstated. Huna invasions and regional "
    "breakaways fragmented it by c. 550.",
    "Aryabhata's Aryabhatiya (499 CE) used a place-value system, computed π to four decimals and proposed the Earth's "
    "rotation; the decimal place-value notation developed in India in roughly this period (with zero formalised by "
    "Brahmagupta in 628) later reached Europe via Arabic scholars as 'Hindu–Arabic numerals'. Kalidasa's works, the "
    "Sarnath style of sculpture and the early Nalanda monastery date from Gupta times.",
    [("Chandragupta I", "c. 319–335", "Gupta era begins 319/320; marriage alliance with the Licchavis"),
     ("Samudragupta", "c. 335–375", "Campaigns recorded on the Allahabad pillar inscription"),
     ("Chandragupta II", "c. 375–415", "Conquered the Western Satraps; the pilgrim Faxian visited"),
     ("Kumaragupta I", "c. 415–455", "Nalanda monastery founded in his reign (tradition)"),
     ("Skandagupta", "c. 455–467", "Repelled the first Huna invasion"),
     ("Budhagupta", "c. 476–495", "Last emperor to rule a large territory"),
     ("Vishnugupta", "c. 540–550", "Last recognised Gupta ruler", "Vishnugupta (Gupta Empire)")],
    color="#e67e22", sources=("cliopatria", "wikipedia"))
add("kadamba", "Kadamba dynasty", 345, 540, "kingdom", "Banavasi", (75.017, 14.533), "Kadamba dynasty",
    "The Kadambas ruled from Banavasi in present-day Karnataka from the mid-4th to the mid-6th century, until absorbed by "
    "the Chalukyas of Badami.",
    "The Halmidi inscription (c. 450), the oldest known inscription in Kannada, dates from the Kadamba period.",
    [("Mayurasharma", "c. 345–365", "Founder"), ("Kakusthavarma", "c. 405–430", "Kingdom at its height")])
add("kamarupa", "Kamarupa", 350, 1140, "kingdom", "Pragjyotishpura (Guwahati); later Haruppeshvara and Durjaya",
    (91.736, 26.144), "Kamarupa",
    "Kamarupa, in the Brahmaputra valley of present-day Assam, was ruled successively by the Varman, Mlechchha and Pala "
    "dynasties from the 4th to the 12th century.",
    "The Chinese pilgrim Xuanzang visited Bhaskaravarman's court in the 640s, giving one of the earliest outside "
    "descriptions of Assam.",
    [("Pushyavarman", "c. 350–374", "Founder of the Varman dynasty"),
     ("Bhaskaravarman", "c. 600–650", "Ally of Harsha; host of Xuanzang"),
     ("Salastambha", "c. 655–670", "Founder of the Mlechchha dynasty"),
     ("Brahmapala", "c. 900–920", "Founder of the Pala dynasty of Kamarupa", "Brahma Pala")])
add("hephthalites", "Hephthalites and Alchon Huns", 450, 560, "empire", "Sakala (Sialkot) for the Alchon in India",
    (74.53, 32.49), "Alchon Huns",
    "The 'Huna' groups from Central Asia—the Hephthalites and especially the Alchon Huns—invaded north-western India in "
    "the late 5th century. Under Toramana and Mihirakula the Alchon ruled Gandhara, Punjab and parts of central India "
    "before being pushed back by Indian rulers around 528. Cliopatria groups these Hunnic powers together.",
    "Their invasions contributed to the decline of the Gupta Empire and of urban Buddhism in Gandhara; Buddhist sources "
    "portray Mihirakula as a persecutor.",
    [("Toramana", "c. 493–515", "Conquered parts of central India"),
     ("Mihirakula", "c. 515–540", "Defeated by Yashodharman c. 528")])
add("chalukya_badami", "Chalukyas of Badami", 543, 753, "empire", "Vatapi (Badami)", (75.678, 15.918),
    "Chalukya dynasty",
    "The early Chalukyas ruled the western and central Deccan from Vatapi (Badami) in present-day Karnataka. Pulakeshin II "
    "halted Harsha's southward expansion at the Narmada, and the dynasty fought long wars with the Pallavas of Kanchi. "
    "It was overthrown by the Rashtrakutas in 753.",
    "The temples of Badami, Aihole and Pattadakal (Pattadakal is a UNESCO World Heritage Site) are formative for Hindu "
    "temple architecture, combining northern (Nagara) and southern (Dravida) styles. The Aihole inscription (634) is a "
    "key dated Sanskrit poem.",
    [("Pulakeshin I", "c. 543–566", "Founder; fortified Vatapi"),
     ("Kirtivarman I", "566–597", "Expanded the kingdom"),
     ("Pulakeshin II", "c. 610–642", "Defeated Harsha on the Narmada; killed when the Pallavas took Vatapi"),
     ("Vikramaditya I", "655–680", "Restored Chalukya power"),
     ("Vikramaditya II", "733–746", "Took Kanchipuram; Virupaksha temple at Pattadakal built by his queen"),
     ("Kirtivarman II", "746–753", "Last ruler; overthrown by Dantidurga")],
    color="#8e44ad", sources=("cliopatria", "wikipedia"))
add("harsha", "Harsha's empire (Pushyabhuti dynasty)", 606, 647, "empire", "Kanyakubja (Kannauj)", (79.918, 27.055),
    "Harsha",
    "Harshavardhana of the Pushyabhuti dynasty unified much of northern India in the first half of the 7th century, "
    "ruling from Kanyakubja (Kannauj). His reign is unusually well documented by his court poet Banabhatta (Harshacharita) "
    "and the Chinese pilgrim Xuanzang. The empire fragmented after his death in 647.",
    "Harsha patronised Nalanda and wrote Sanskrit plays (Ratnavali, Nagananda); Xuanzang's account, taken back to Tang "
    "China, is one of the most important sources for 7th-century India.",
    [("Prabhakaravardhana", "c. 580–605", "Raised the Pushyabhutis of Thanesar to regional power"),
     ("Rajyavardhana", "605–606", "Killed by Shashanka of Gauda"),
     ("Harsha", "606–647", "Ruled northern India from Kannauj; checked by Pulakeshin II", "Harsha")],
    color="#d4ac0d", sources=("cliopatria", "wikipedia"))
add("pallava", "Pallava dynasty", 275, 897, "kingdom", "Kanchipuram", (79.70, 12.83), "Pallava dynasty",
    "The Pallavas ruled northern Tamil Nadu and southern Andhra from Kanchipuram between the 3rd and 9th centuries, "
    "rivalling the Chalukyas of Badami. They were supplanted by the Cholas at the end of the 9th century.",
    "The monuments of Mahabalipuram (UNESCO World Heritage Site) and Kanchipuram's temples pioneered Dravidian "
    "architecture; the Pallava-Grantha script is an ancestor of many Southeast Asian scripts, reflecting maritime links.",
    [("Simhavishnu", "c. 575–600", "Revived Pallava power"),
     ("Mahendravarman I", "c. 600–630", "Rock-cut temples; author of the farce Mattavilasa Prahasana"),
     ("Narasimhavarman I", "c. 630–668", "Took Vatapi in 642; Mamallapuram named after him"),
     ("Narasimhavarman II", "c. 690–728", "Built the Shore Temple and Kailasanatha temple"),
     ("Nandivarman II", "c. 731–796", "Long reign; Vaikunta Perumal temple"),
     ("Aparajitavarman", "c. 885–897", "Last ruler; defeated by Aditya I Chola", "Aparajita Pallava")],
    color="#a04000", sources=("cliopatria", "wikipedia"))
add("hindu_shahi", "Hindu Shahis (Kabul Shahis)", 822, 1026, "kingdom", "Udabhandapura (Hund)", (72.43, 34.03),
    "Hindu Shahis",
    "The Hindu Shahis ruled the Kabul valley, Gandhara and parts of Punjab from the 9th century, succeeding the Turk "
    "Shahis. They were defeated by the Ghaznavids between 1001 and 1026. Not in Cliopatria; extent from "
    "historical-basemaps.",
    "Their defeat by Mahmud of Ghazni opened Punjab to Ghaznavid rule.",
    [("Kallar", "c. 822–?", "Founder (identified with Lalliya in Kalhana)", "Kallar (Hindu Shahi)"),
     ("Jayapala", "c. 964–1001", "Defeated by Mahmud of Ghazni at Peshawar (1001)"),
     ("Anandapala", "1001–1010", "Continued resistance to Mahmud"),
     ("Trilochanapala", "1011–1021", "Last effective ruler")], sources=("historical_basemaps", "wikipedia"))
add("pandya", "Pandya dynasty (medieval)", 590, 1345, "kingdom", "Madurai", (78.119, 9.925), "Pandya dynasty",
    "After the Sangam era the Pandyas re-emerged around Madurai in the late 6th century, were eclipsed by the Cholas in "
    "the 10th–12th centuries, and again became the dominant power of the far south in the 13th century. Civil war and "
    "Delhi Sultanate raids (1311) ended their imperial phase.",
    "The Pandya coast was famed for pearls and horse imports; Marco Polo described the kingdom ('Maabar') in the 1290s.",
    [("Kadungon", "c. 590–620", "Revived Pandya power"),
     ("Maravarman Sundara Pandyan I", "1216–1238", "Sacked the Chola capital"),
     ("Jatavarman Sundara Pandyan I", "1251–1268", "Pandya power at its height", "Jatavarman Sundara Pandyan I"),
     ("Maravarman Kulasekara Pandyan I", "1268–1308", "Long reign; his sons' war invited Khalji intervention")],
    color="#c9a227", sources=("cliopatria", "wikipedia"))
add("kashmir_kingdom", "Kashmir (Hindu and Buddhist kingdoms)", 625, 1339, "kingdom", "Srinagar", (74.797, 34.084),
    "Rajatarangini",
    "The Kashmir valley was ruled from the 7th to the 14th century by successive Hindu–Buddhist dynasties—Karkota, "
    "Utpala, Lohara and others—recorded in Kalhana's 12th-century chronicle Rajatarangini. Cliopatria shows the valley "
    "separately from the dynasties' wider conquests.",
    "Kalhana's Rajatarangini (1148–49) is one of the earliest works of historical writing in South Asia; Kashmir was a "
    "great centre of Sanskrit poetics, Shaiva philosophy and Buddhist scholarship that reached Tibet and China.",
    [("Lalitaditya Muktapida", "c. 724–760", "Karkota king; Martand Sun Temple"),
     ("Avantivarman", "855–883", "Utpala king; flood-control works of his minister Suyya"),
     ("Didda", "980–1003", "Queen who ruled as regent and then in her own right"),
     ("Harsha of Kashmir", "1089–1101", "Lohara king; poet and patron", "Harsha of Kashmir"),
     ("Kota Rani", "d. 1339", "Last Hindu ruler; succeeded by Shah Mir")], sources=("cliopatria", "wikipedia"))
add("karkota", "Karkota dynasty", 625, 855, "kingdom", "Srinagar; Parihasapura", (74.797, 34.084), "Karkota dynasty",
    "Kashmiri dynasty of the 7th–9th centuries; under Lalitaditya Muktapida it briefly dominated much of northern India.",
    "", [("Durlabhavardhana", "c. 625–661", "Founder"), ("Lalitaditya Muktapida", "c. 724–760", "Martand Sun Temple"),
         ("Jayapida", "c. 779–810", "Patron of scholars")])
add("rashtrakuta", "Rashtrakuta dynasty", 753, 982, "empire", "Manyakheta (Malkhed)", (77.147, 17.200),
    "Rashtrakuta dynasty",
    "The Rashtrakutas overthrew the Chalukyas of Badami in 753 and ruled the Deccan for over two centuries, contending "
    "with the Palas and Gurjara-Pratiharas for Kannauj in the 'Tripartite Struggle' and with the Cholas in the south. They "
    "were overthrown by the Western Chalukyas in 973–982.",
    "The monolithic Kailasa temple at Ellora (UNESCO World Heritage Site) was carved under Krishna I. Arab travellers "
    "such as Sulaiman (851) counted the Rashtrakuta king among the four great rulers of the world. Amoghavarsha's court "
    "produced the Kavirajamarga, the earliest extant Kannada literary work, and Mahaviracharya's mathematics.",
    [("Dantidurga", "735–756", "Founder; overthrew the Badami Chalukyas"),
     ("Krishna I", "756–774", "Kailasa temple at Ellora", "Krishna I (Rashtrakuta)"),
     ("Dhruva Dharavarsha", "780–793", "Campaigned into the Ganges plain"),
     ("Govinda III", "793–814", "Campaigns from Kannauj to Kanchi"),
     ("Amoghavarsha I", "814–878", "Moved capital to Manyakheta; Kavirajamarga"),
     ("Krishna III", "939–967", "Defeated the Cholas at Takkolam (949)"),
     ("Karka II", "972–973", "Last ruler; overthrown by Tailapa II", "Karka II")],
    color="#1f618d", sources=("cliopatria", "wikipedia"))
add("gurjara_pratihara", "Gurjara-Pratihara dynasty", 730, 1036, "empire", "Kannauj (from c. 816)", (79.918, 27.055),
    "Gurjara-Pratihara dynasty",
    "The Pratiharas rose in western India and from the early 9th century ruled much of northern India from Kannauj, "
    "contending with the Palas and Rashtrakutas. Weakened by Rashtrakuta attacks and breakaway feudatories, they were "
    "reduced to a small kingdom before Mahmud of Ghazni sacked Kannauj in 1018.",
    "They checked the eastward expansion of the Arab governors of Sindh in the 8th century.",
    [("Nagabhata I", "c. 730–760", "Repelled Arab incursions from Sindh"),
     ("Nagabhata II", "c. 805–833", "Conquered Kannauj"),
     ("Mihira Bhoja", "c. 836–885", "Empire at its height"),
     ("Mahendrapala I", "c. 885–910", "Patron of the poet Rajashekhara"),
     ("Rajyapala", "c. 960–1018", "Kannauj sacked by Mahmud of Ghazni")],
    color="#117a65", sources=("cliopatria", "wikipedia"))
add("pala", "Pala Empire", 750, 1161, "empire", "Pataliputra, Gauda and other royal camps", (85.137, 25.594),
    "Pala Empire",
    "The Pala dynasty ruled Bengal and Bihar from the mid-8th to the 12th century; its first king Gopala was reportedly "
    "chosen by local chiefs to end a period of anarchy. Under Dharmapala and Devapala it briefly dominated northern India. "
    "It was displaced by the Sena dynasty in the 12th century.",
    "The Palas were among the last great royal patrons of Buddhism in India, supporting Nalanda and founding "
    "Vikramashila and Somapura Mahavihara (Paharpur, UNESCO World Heritage Site in Bangladesh). Scholars from these "
    "monasteries such as Atisha (who went to Tibet in 1042) shaped Tibetan Buddhism, and Pala art influenced Nepal, "
    "Tibet and Southeast Asia.",
    [("Gopala", "c. 750–770", "Founder; reportedly elected by chiefs", "Gopala (Pala king)"),
     ("Dharmapala", "c. 770–810", "Founded Vikramashila and Somapura"),
     ("Devapala", "c. 810–850", "Peak of Pala power", "Devapala (Pala dynasty)"),
     ("Mahipala I", "c. 988–1038", "Revived the dynasty"),
     ("Ramapala", "c. 1077–1130", "Suppressed the Varendra rebellion"),
     ("Madanapala", "c. 1144–1161", "Last significant ruler")],
    color="#27ae60", sources=("cliopatria", "wikipedia"))
add("chola", "Chola Empire", 848, 1279, "empire", "Thanjavur; Gangaikonda Cholapuram (from c. 1025)",
    (79.137, 10.787), "Chola dynasty",
    "The Imperial Cholas rose from Thanjavur in the 9th century to become the dominant power of South India, peaking "
    "under Rajaraja I and Rajendra I (985–1044). They ruled the Tamil country, conquered northern Sri Lanka and the "
    "Maldives, and campaigned as far as the Ganges. Pressure from the Pandyas and Hoysalas ended the dynasty in 1279.",
    "Rajendra I's naval expedition against Srivijaya (1025) is a rare instance of an Indian state projecting naval power "
    "across the Bay of Bengal; Chola merchant guilds and embassies linked South India with Southeast Asia and Song China. "
    "The Great Living Chola Temples (Thanjavur, Gangaikonda Cholapuram, Darasuram; UNESCO World Heritage) and Chola "
    "bronzes such as the Nataraja are celebrated worldwide.",
    [("Vijayalaya Chola", "c. 848–871", "Took Thanjavur; founded the imperial line"),
     ("Parantaka I", "907–955", "Conquered the Pandya country"),
     ("Rajaraja I", "985–1014", "Built the Brihadisvara temple; conquered northern Sri Lanka"),
     ("Rajendra I", "1014–1044", "Ganges campaign; naval raid on Srivijaya (1025)"),
     ("Kulothunga I", "1070–1122", "United the Eastern Chalukya and Chola lines; embassy to Song China"),
     ("Rajendra III", "1246–1279", "Last Chola emperor", "Rajendra Chola III")],
    color="#c0392b", sources=("cliopatria", "wikipedia"))
add("ghaznavid", "Ghaznavid Empire", 977, 1186, "empire", "Ghazni; Lahore (1163–1186)", (68.42, 33.55),
    "Ghaznavids",
    "A Turkic Persianate dynasty that ruled from Ghazni in present-day Afghanistan. Mahmud of Ghazni led repeated raids "
    "into northern India (1000–1025), including the sack of Somnath, and annexed Punjab. Losing its western lands to the "
    "Seljuks, the dynasty ended at Lahore when the Ghurids took the city in 1186.",
    "Ghaznavid rule made Lahore a centre of Persianate culture. Al-Biruni, who accompanied Mahmud, wrote Tarikh al-Hind "
    "(c. 1030), a pioneering study of Indian science, religion and society; Ferdowsi completed the Shahnameh in "
    "Mahmud's time.",
    [("Sabuktigin", "977–997", "Founder"),
     ("Mahmud of Ghazni", "998–1030", "About 17 raids into India, incl. Somnath (1025)"),
     ("Mas'ud I of Ghazni", "1030–1040", "Lost Khorasan to the Seljuks at Dandanaqan"),
     ("Ibrahim of Ghazni", "1059–1099", "Long, stable reign"),
     ("Khusrau Malik", "1160–1186", "Last ruler, at Lahore; deposed by Muhammad of Ghor")],
    color="#5d6d7e", sources=("cliopatria", "wikipedia"))
add("chalukya_kalyani", "Western Chalukya Empire (Chalukyas of Kalyani)", 973, 1189, "empire", "Kalyani (Basavakalyan)",
    (76.95, 17.87), "Western Chalukya Empire",
    "Tailapa II overthrew the Rashtrakutas in 973 and founded a state that ruled most of the western Deccan for two "
    "centuries, in long wars with the Cholas. It fragmented in the late 12th century among the Hoysalas, Seunas and "
    "Kakatiyas.",
    "Vijnaneshwara's Mitakshara, written at Vikramaditya VI's court, became the most influential Hindu law treatise and "
    "was later applied by British-era courts; the ornate Kalyani Chalukya temple style influenced Hoysala architecture.",
    [("Tailapa II", "973–997", "Founder"),
     ("Someshvara I", "1042–1068", "Founded Kalyani as capital"),
     ("Vikramaditya VI", "1076–1126", "Patron of Bilhana and Vijnaneshwara"),
     ("Someshvara IV", "1184–1189", "Last ruler")],
    color="#6c3483", sources=("cliopatria", "wikipedia"))
add("paramara", "Paramara dynasty", 950, 1305, "kingdom", "Dhara (Dhar); Ujjain", (75.30, 22.60), "Paramara dynasty",
    "A Rajput dynasty that ruled Malwa in central India from the 10th century until its conquest by Alauddin Khalji in "
    "1305.",
    "King Bhoja is remembered as a scholar-king credited with works on poetics and architecture (Samarangana "
    "Sutradhara), and with the Bhojpur temple and its great reservoir.",
    [("Munja", "c. 972–990", "Poet-king; killed fighting the Chalukyas", "Vakpati Munja"),
     ("Bhoja", "c. 1010–1055", "Polymath king", "Bhoja"),
     ("Mahalakadeva", "d. 1305", "Last ruler; defeated by Alauddin Khalji")])
add("chaulukya", "Chaulukya (Solanki) dynasty", 940, 1244, "kingdom", "Anahilapataka (Patan)", (72.12, 23.85),
    "Chaulukya dynasty",
    "The Chaulukyas ruled Gujarat and parts of Rajasthan from Anahilapataka (Patan) from the 10th to the 13th century; "
    "Somnath was sacked by Mahmud of Ghazni in their time (1025) and their army repulsed Muhammad of Ghor in 1178.",
    "Their era produced the Rani ki Vav stepwell (UNESCO World Heritage Site), the Modhera Sun Temple and Dilwara Jain "
    "temples, and Hemachandra's Sanskrit and Prakrit scholarship.",
    [("Mularaja", "c. 941–996", "Founder"),
     ("Bhima I", "c. 1022–1064", "Somnath raid; Modhera Sun Temple"),
     ("Jayasimha Siddharaja", "c. 1092–1142", "Expanded the kingdom"),
     ("Kumarapala", "c. 1142–1171", "Patron of the Jain scholar Hemachandra", "Kumarapala (Chaulukya dynasty)"),
     ("Bhima II", "c. 1178–1240", "His forces defeated Muhammad of Ghor at Kasahrada (1178)")])
add("chahamana", "Chahamanas of Shakambhari (Chauhans)", 650, 1194, "kingdom", "Ajmer (Ajayameru)", (74.64, 26.45),
    "Chahamanas of Shakambhari",
    "A Rajput dynasty of present-day Rajasthan that became a major power in the 12th century, taking Delhi from the "
    "Tomaras. Its last major king, Prithviraja III, defeated Muhammad of Ghor at Tarain in 1191 but was defeated and "
    "killed after the second battle in 1192.",
    "The defeat at Tarain (1192) opened northern India to Ghurid conquest and the Delhi Sultanate; Prithviraj became the "
    "hero of later bardic literature (Prithviraj Raso), much of it legendary.",
    [("Ajayaraja II", "c. 1110–1135", "Founded Ajmer"),
     ("Vigraharaja IV", "c. 1150–1164", "Took Delhi from the Tomaras"),
     ("Prithviraj Chauhan", "c. 1178–1192", "Won the first, lost the second battle of Tarain")],
    color="#a93226")
add("eastern_ganga", "Eastern Ganga dynasty", 493, 1434, "kingdom", "Kalinganagara; Cuttack", (85.88, 20.46),
    "Eastern Ganga dynasty",
    "The Eastern Gangas ruled Kalinga from the 5th century and, from Anantavarman Chodaganga (1078), a large state "
    "stretching from the Ganges delta to the Godavari. They resisted the Delhi and Bengal sultanates before being "
    "succeeded by the Gajapatis in 1434.",
    "They built the Jagannath temple at Puri and the Konark Sun Temple (UNESCO World Heritage Site), defining the Kalinga "
    "style of temple architecture; Odia language and literature grew under their patronage.",
    [("Anantavarman Chodaganga", "1078–1147", "Unified Kalinga; began the Jagannath temple at Puri"),
     ("Anangabhima Deva III", "1211–1238", "Moved the capital to Cuttack"),
     ("Narasimha Deva I", "1238–1264", "Built the Konark Sun Temple"),
     ("Bhanu Deva IV", "1414–1434", "Last ruler")], sources=("cliopatria", "historical_basemaps", "wikipedia"))
add("sena", "Sena dynasty", 1070, 1230, "kingdom", "Gauda (Lakhnauti); Nabadwip; Vikrampur", (88.133, 24.867),
    "Sena dynasty",
    "The Senas displaced the Palas in Bengal in the late 11th century. Lakshmana Sena was driven from Nadia by Bakhtiyar "
    "Khalji c. 1203–1204; the dynasty survived for some decades in eastern Bengal.",
    "Jayadeva's Gita Govinda, a key work of Sanskrit devotional poetry, was composed at Lakshmana Sena's court.",
    [("Vijaya Sena", "c. 1097–1160", "Displaced the Palas"),
     ("Ballala Sena", "c. 1160–1179", "Scholar-king"),
     ("Lakshmana Sena", "c. 1179–1206", "Patron of Jayadeva; fled Bakhtiyar Khalji's raid")])
add("polonnaruwa", "Kingdom of Polonnaruwa", 1056, 1232, "kingdom", "Polonnaruwa", (81.00, 7.94),
    "Kingdom of Polonnaruwa",
    "After expelling the Cholas around 1070, Sinhalese kings ruled Sri Lanka from Polonnaruwa until the invasion of "
    "Kalinga Magha in the early 13th century.",
    "The ancient city of Polonnaruwa (UNESCO World Heritage Site) and Parakramabahu I's vast reservoirs, such as the "
    "Parakrama Samudra, are its legacy.",
    [("Vijayabahu I", "1055–1110", "Expelled the Cholas", "Vijayabahu I of Polonnaruwa"),
     ("Parakramabahu I", "1153–1186", "Unified the island; great irrigation works; expedition to Burma"),
     ("Nissanka Malla", "1187–1196", "Builder of many monuments", "Nissanka Malla of Polonnaruwa"),
     ("Kalinga Magha", "1215–1236", "Invader whose rule ended the Polonnaruwa period")])
add("hoysala", "Hoysala Empire", 1026, 1343, "kingdom", "Dorasamudra (Halebidu); earlier Belur", (75.99, 13.21),
    "Hoysala Empire",
    "The Hoysalas rose from the Malnad hills of Karnataka to rule much of the southern Deccan in the 12th–14th centuries. "
    "Delhi Sultanate raids weakened them, and the last king died fighting the Madurai Sultanate in 1343.",
    "The Hoysala temples of Belur, Halebidu and Somanathapura (UNESCO World Heritage, 2023) are renowned for star-shaped "
    "plans and intricate soapstone carving.",
    [("Vishnuvardhana", "c. 1108–1152", "Chennakeshava temple at Belur"),
     ("Veera Ballala II", "1173–1220", "Made the Hoysalas a major power"),
     ("Veera Ballala III", "1292–1343", "Last king; killed fighting the Madurai Sultanate")], color="#2874a6")
add("ghurid", "Ghurid dynasty", 1148, 1215, "empire", "Firozkoh; Ghazni", (64.52, 34.40), "Ghurid dynasty",
    "A dynasty from the mountains of Ghor in central Afghanistan that conquered the Ghaznavid lands and, under Mu'izz "
    "al-Din Muhammad (Muhammad of Ghor), northern India between 1175 and 1206. His generals founded the Delhi Sultanate "
    "after his death.",
    "The Ghurid conquests established Turko-Persian rule in northern India; the Minaret of Jam and the first stage of the "
    "Qutb Minar are Ghurid-era monuments (both UNESCO World Heritage).",
    [("Ghiyath al-Din Muhammad", "1163–1203", "Senior ruler at Firozkoh"),
     ("Muhammad of Ghor", "1173–1206", "Won the second battle of Tarain (1192)"),
     ("Qutb ud-Din Aibak", "1192–1206 (governor)", "Ghurid commander in India; later first Delhi sultan")],
    color="#717d7e")
add("kakatiya", "Kakatiya dynasty", 1163, 1323, "kingdom", "Orugallu (Warangal)", (79.59, 17.97), "Kakatiya dynasty",
    "The Kakatiyas ruled most of the Telugu-speaking eastern Deccan from Warangal between the 12th and 14th centuries, "
    "until conquered by the Tughlaq army in 1323.",
    "The Ramappa Temple (UNESCO World Heritage, 2021) and Warangal's gateways; their reservoirs (tanks) underpin "
    "Telangana's irrigation. Queen Rudrama Devi was one of the few women to rule in medieval India.",
    [("Rudradeva", "c. 1158–1195", "Declared independence", "Prataparudra I"),
     ("Ganapati", "1199–1262", "Expanded to the coast", "Ganapati (Kakatiya dynasty)"),
     ("Rudrama Devi", "1262–1289", "Reigning queen; praised by Marco Polo's account"),
     ("Prataparudra II", "1289–1323", "Last ruler; captured by the Tughlaq army", "Prataparudra")])
add("seuna_yadava", "Seuna (Yadava) dynasty", 1187, 1317, "kingdom", "Devagiri (Daulatabad)", (75.21, 19.94),
    "Seuna (Yadava) dynasty",
    "The Seunas ruled the northern Deccan from Devagiri between the late 12th and early 14th centuries. Alauddin Khalji's "
    "raid on Devagiri (1296) made them tributaries, and they were annexed by the Delhi Sultanate in 1317.",
    "Sharngadeva's Sangita Ratnakara, a foundational text of Indian classical music, and Dnyaneshwar's Dnyaneshwari "
    "(1290), a landmark of Marathi literature, date from the Yadava period.",
    [("Bhillama V", "1173–1192", "Founded Devagiri"), ("Singhana II", "1200–1246", "Peak of Seuna power"),
     ("Ramachandra", "1271–1311", "Became tributary to Alauddin Khalji", "Ramachandra (Seuna dynasty)"),
     ("Harapaladeva", "1312–1317", "Last ruler")])
add("nepal_malla", "Malla kingdoms of the Kathmandu Valley", 1201, 1769, "kingdom", "Kathmandu, Bhaktapur, Lalitpur",
    (85.428, 27.672), "Malla (Nepal)",
    "The Malla dynasty ruled the Kathmandu Valley from 1201; after Yaksha Malla (d. 1482) the valley was divided into "
    "the rival kingdoms of Kathmandu, Bhaktapur and Lalitpur. They were conquered by Prithvi Narayan Shah of Gorkha in "
    "1768–69. Cliopatria maps only the valley.",
    "Most palaces, temples and squares of the Kathmandu Valley (UNESCO World Heritage Site) are Malla-era works, a peak "
    "of Newar art whose craftsmen also worked in Tibet and Yuan China (e.g., Araniko).",
    [("Ari Malla", "1201–1216", "First of the dynasty"),
     ("Jayasthiti Malla", "c. 1382–1395", "Codified social and legal order"),
     ("Yaksha Malla", "1428–1482", "Last ruler of the undivided valley"),
     ("Pratap Malla", "1641–1674", "King of Kathmandu; scholar and builder"),
     ("Jaya Prakash Malla", "1735–1768", "Last king of Kathmandu")], sources=("cliopatria", "wikipedia"))
add("delhi_sultanate", "Delhi Sultanate", 1206, 1526, "sultanate", "Delhi (Agra under the later Lodis)",
    (77.185, 28.524), "Delhi Sultanate",
    "The Delhi Sultanate was a succession of five dynasties—Mamluk, Khalji, Tughlaq, Sayyid and Lodi, of Turkic, Khalji "
    "and Afghan origin—that ruled from Delhi between 1206 and 1526. At its peak under Muhammad bin Tughluq it nominally "
    "controlled most of the subcontinent, but rebellions and Timur's sack of Delhi (1398) reduced it to a regional power. "
    "It ended when Babur defeated Ibrahim Lodi at Panipat in 1526.",
    "The Sultanate repelled several 13th–14th-century Mongol invasions and brought sustained Persianate culture to "
    "northern India: Indo-Islamic architecture (the Qutb Minar complex, UNESCO World Heritage), the poet-musician Amir "
    "Khusrau and the growth of Hindavi, an ancestor of Hindi and Urdu. The scale and motives of temple destruction during "
    "its campaigns remain debated by historians.",
    [("Qutb ud-Din Aibak", "1206–1210", "Founder (Mamluk dynasty); began the Qutb Minar"),
     ("Iltutmish", "1211–1236", "Consolidated the state; recognised by the Abbasid caliph"),
     ("Razia Sultana", "1236–1240", "Only woman to rule as sultan of Delhi"),
     ("Ghiyas ud din Balban", "1266–1287", "Strengthened royal authority against the nobles"),
     ("Alauddin Khalji", "1296–1316", "Repelled Mongol invasions; market controls; southern campaigns"),
     ("Muhammad bin Tughluq", "1325–1351", "Largest extent; moved the capital to Daulatabad; token currency"),
     ("Firuz Shah Tughlaq", "1351–1388", "Canals, towns and public works"),
     ("Bahlul Lodi", "1451–1489", "Founder of the Lodi dynasty"),
     ("Sikandar Lodi", "1489–1517", "Founded Agra as capital (1506)"),
     ("Ibrahim Lodi", "1517–1526", "Killed at the First Battle of Panipat")],
    color="#1e8449", sources=("cliopatria", "wikipedia"))
add("sinhala_transitional", "Sinhalese kingdoms (Dambadeniya–Kurunegala period)", 1220, 1341, "kingdom",
    "Dambadeniya; Yapahuwa; Kurunegala", (80.15, 7.37), "Kingdom of Dambadeniya",
    "After the fall of Polonnaruwa, Sinhalese kings moved their capital successively to Dambadeniya, Yapahuwa and "
    "Kurunegala in the island's south-west during the 13th and early 14th centuries.",
    "", [("Parakramabahu II", "1236–1270", "Scholar-king at Dambadeniya", "Parakramabahu II of Dambadeniya"),
         ("Bhuvanaikabahu I", "1272–1284", "Ruled from Yapahuwa; sent an embassy to Mamluk Egypt",
          "Bhuvanaikabahu I of Dambadeniya")])
add("kotte", "Kingdom of Kotte", 1412, 1597, "kingdom", "Sri Jayawardenepura Kotte", (79.90, 6.89),
    "Kingdom of Kotte",
    "The last Sinhalese kingdom to rule the whole island (under Parakramabahu VI). From the 1520s it relied on Portuguese "
    "protection; its last king Dharmapala, a convert to Christianity, bequeathed his kingdom to the Portuguese crown "
    "(1580, effective 1597).",
    "", [("Parakramabahu VI", "1412–1467", "Last king to unify Sri Lanka", "Parakramabahu VI of Kotte"),
         ("Bhuvanaikabahu VII", "1521–1551", "Sought Portuguese protection", "Bhuvanaikabahu VII of Kotte"),
         ("Dharmapala of Kotte", "1551–1597", "Bequeathed the kingdom to Portugal")])
add("jaffna", "Jaffna Kingdom", 1215, 1619, "kingdom", "Nallur", (80.03, 9.67), "Jaffna kingdom",
    "A Tamil kingdom of the Jaffna peninsula and northern Sri Lanka ruled by the Aryacakravarti dynasty from the 13th "
    "century until the Portuguese conquest of 1619. Its foundation is debated; some historians link it to Kalinga Magha.",
    "", [("Cankili I", "1519–1561", "Resisted Portuguese expansion"),
         ("Cankili II", "1617–1619", "Last king; captured by the Portuguese")])
add("samma", "Samma dynasty (Sindh)", 1351, 1524, "sultanate", "Thatta", (67.92, 24.75), "Samma dynasty",
    "A Sindhi dynasty that ruled Sindh and parts of Punjab and Balochistan from Thatta until conquered by the Arghuns.",
    "The Makli necropolis at Thatta (UNESCO World Heritage Site) is one of the largest funerary sites in the world.",
    [("Jam Nizamuddin II", "1461–1508", "Golden age of the dynasty")])
add("vijayanagara", "Vijayanagara Empire", 1336, 1646, "empire", "Vijayanagara (Hampi); later Penukonda, Chandragiri",
    (76.460, 15.335), "Vijayanagara Empire",
    "Founded in 1336 by the brothers Harihara and Bukka of the Sangama dynasty, Vijayanagara dominated South India for "
    "over two centuries from its capital at Hampi on the Tungabhadra, rivalling the Bahmani and Deccan Sultanates. After "
    "the allied Sultanates defeated it at Talikota (1565) and sacked the capital, the Aravidu dynasty ruled a shrinking "
    "state from Penukonda and Chandragiri until 1646, while its governors (nayaks) became independent.",
    "Hampi (UNESCO World Heritage Site) was among the largest cities of the 15th–16th-century world, as described by "
    "Persian and Portuguese visitors (Abdur Razzaq, Domingo Paes). Its patronage shaped Carnatic music (Purandara Dasa) "
    "and Telugu and Kannada literature, and its horse and spice trade tied it to Portuguese Goa.",
    [("Harihara I", "1336–1356", "Co-founder (Sangama dynasty)"),
     ("Bukka Raya I", "1356–1377", "Co-founder; consolidated the empire"),
     ("Deva Raya II", "1424–1446", "Visited by Abdur Razzaq of Herat"),
     ("Krishnadevaraya", "1509–1529", "Empire at its peak; poet and patron (Tuluva dynasty)"),
     ("Aliya Rama Raya", "1542–1565 (regent)", "Killed at the Battle of Talikota"),
     ("Venkatapati Raya", "1586–1614", "Aravidu king at Penukonda and Chandragiri", "Venkatapati Raya"),
     ("Sriranga III", "1642–1646", "Last emperor", "Sriranga III")],
    color="#d35400", sources=("cliopatria", "historical_basemaps", "wikipedia"))
add("bengal_sultanate", "Bengal Sultanate", 1352, 1576, "sultanate", "Pandua; Gaur (Lakhnauti)", (88.133, 24.867),
    "Bengal Sultanate",
    "Shamsuddin Ilyas Shah united Bengal in 1352, and successive dynasties—Ilyas Shahi, Hussain Shahi, Suri and "
    "Karrani—ruled it independently of Delhi until the Mughal conquest of 1576.",
    "Bengal was a leading exporter of textiles and rice in Indian Ocean trade, visited by Ming admiral Zheng He's fleets. "
    "Sultanate patronage helped Bengali emerge as a literary language, and its brick mosques (Adina Mosque; the Sixty "
    "Dome Mosque at Bagerhat, UNESCO World Heritage) are distinctive.",
    [("Shamsuddin Ilyas Shah", "1352–1358", "United Bengal"),
     ("Sikandar Shah", "1358–1390", "Built the Adina Mosque"),
     ("Ghiyasuddin Azam Shah", "1390–1411", "Corresponded with Hafez; embassies to Ming China"),
     ("Jalaluddin Muhammad Shah", "1415–1433", "Convert from the Ganesha dynasty"),
     ("Alauddin Husain Shah", "1494–1519", "Patron of Bengali literature"),
     ("Daud Khan Karrani", "1572–1576", "Last sultan; defeated by the Mughals")],
    color="#28b463", sources=("cliopatria", "wikipedia"))
add("kashmir_sultanate", "Kashmir Sultanate (Shah Mir and Chak dynasties)", 1339, 1586, "sultanate", "Srinagar",
    (74.797, 34.084), "Kashmir Sultanate",
    "The Shah Mir dynasty took power in Kashmir in 1339, succeeded by the Chaks in 1561; the valley was annexed by "
    "Akbar's Mughal Empire in 1586.",
    "Crafts fostered under Zain-ul-Abidin—papier-mâché, shawl weaving and carpet-making—became Kashmir's best-known "
    "industries (hence 'cashmere').",
    [("Shah Mir", "1339–1342", "Founder", "Shah Mir"),
     ("Sikandar Shah Miri", "1389–1413", "Policies hostile to Hindu institutions recorded by Jonaraja", "Sikandar Shah Miri"),
     ("Zain-ul-Abidin", "1418–1470", "Renowned for tolerance and patronage of crafts"),
     ("Yusuf Shah Chak", "1579–1586", "Last effective ruler before Mughal annexation")])
add("bahmani", "Bahmani Sultanate", 1347, 1527, "sultanate", "Gulbarga (Ahsanabad); Bidar (from 1429)",
    (76.834, 17.329), "Bahmani Sultanate",
    "Founded by Alauddin Hasan Bahman Shah in a revolt against Muhammad bin Tughluq, the Bahmani Sultanate ruled the "
    "Deccan for 180 years, fighting Vijayanagara. It broke up into five successor sultanates (Bijapur, Golconda, "
    "Ahmadnagar, Bidar, Berar).",
    "Mahmud Gawan's madrasa at Bidar drew scholars from Persia and Central Asia; the Russian merchant Afanasy Nikitin "
    "described the realm (1469–72). Deccani, an early form of Urdu, and Deccani painting grew in the Bahmani successor "
    "states.",
    [("Bahman Shah", "1347–1358", "Founder", "Bahman Shah"),
     ("Firuz Shah Bahmani", "1397–1422", "Patron of learning"),
     ("Ahmad Shah I Wali", "1422–1436", "Moved the capital to Bidar"),
     ("Muhammad Shah III Lashkari", "1463–1482", "Minister Mahmud Gawan executed 1481"),
     ("Kalimullah Shah", "1525–1527", "Last sultan", "Kalimullah Shah Bahmani")],
    color="#148f77", sources=("cliopatria", "wikipedia"))
add("jaunpur", "Jaunpur Sultanate (Sharqi)", 1394, 1479, "sultanate", "Jaunpur", (82.68, 25.75), "Jaunpur Sultanate",
    "Founded by a Tughlaq governor, the Sharqi sultanate ruled the middle Ganges plain from Jaunpur until conquered by "
    "Bahlul Lodi.", "Sharqi architecture (Atala Mosque) and patronage of learning earned Jaunpur the name 'Shiraz of India'.",
    [("Malik Sarwar", "1394–1399", "Founder"), ("Ibrahim Shah Sharqi", "1402–1440", "Built the Atala Mosque"),
     ("Husain Shah Sharqi", "1456–1479", "Last sultan", "Hussain Shah Sharqi")])
add("timurid", "Timurid Empire", 1370, 1507, "empire", "Samarkand; Herat", (66.975, 39.654), "Timurid Empire",
    "The empire of Timur (Tamerlane) and his descendants, centred on Central Asia and Iran. Timur invaded India in "
    "1398 and sacked Delhi; Timurid governors held the north-west for a time. Babur, founder of the Mughal Empire, was a "
    "Timurid prince.",
    "The Timurid 'renaissance' in Samarkand and Herat shaped Persianate art and architecture, transmitted to India by the "
    "Mughals.",
    [("Timur", "1370–1405", "Sacked Delhi (1398)"), ("Shah Rukh", "1405–1447", "Ruled from Herat"),
     ("Husayn Bayqara", "1469–1506", "Patron of Herat's arts")])
add("ahmadnagar", "Ahmadnagar Sultanate (Nizam Shahi)", 1490, 1636, "sultanate", "Ahmadnagar", (74.74, 19.09),
    "Ahmadnagar Sultanate",
    "One of the five Deccan Sultanates that emerged from the Bahmani state; annexed by the Mughals in 1636.",
    "Chand Bibi's defence of Ahmadnagar against the Mughals (1595) became legendary; Malik Ambar's land revenue system "
    "influenced later Maratha administration.",
    [("Ahmad Nizam Shah I", "1490–1510", "Founder; built Ahmadnagar"),
     ("Burhan Nizam Shah I", "1510–1553", "Long reign"),
     ("Chand Bibi", "1595–1600 (regent)", "Defended Ahmadnagar against the Mughals"),
     ("Malik Ambar", "1607–1626 (regent-minister)", "Habshi (Ethiopian-born) regent; guerrilla resistance to the Mughals")])
add("bijapur", "Bijapur Sultanate (Adil Shahi)", 1490, 1686, "sultanate", "Bijapur", (75.71, 16.83),
    "Adil Shahi dynasty",
    "One of the Deccan Sultanates, ruling the south-western Deccan from Bijapur until conquered by Aurangzeb in 1686.",
    "The Gol Gumbaz, with one of the largest domes of its age, and Ibrahim Adil Shah II's patronage of music (Kitab-i-"
    "Nauras) and Deccani painting.",
    [("Yusuf Adil Shah", "1490–1510", "Founder"), ("Ibrahim Adil Shah II", "1580–1627", "Poet and music patron"),
     ("Muhammad Adil Shah", "1627–1656", "Built the Gol Gumbaz"),
     ("Sikandar Adil Shah", "1672–1686", "Last sultan")], color="#0e6655")
add("golconda", "Golconda Sultanate (Qutb Shahi)", 1518, 1687, "sultanate", "Golconda; Hyderabad (from 1591)",
    (78.401, 17.383), "Qutb Shahi dynasty",
    "A Deccan Sultanate of the Telugu country ruled by the Persian-origin Qutb Shahi dynasty until its conquest by "
    "Aurangzeb in 1687.",
    "Muhammad Quli Qutb Shah founded Hyderabad and the Charminar (1591). Golconda was the world's main source of "
    "diamonds before Brazilian finds in the 18th century; famous stones such as the Koh-i-Noor are attributed to its "
    "mines.",
    [("Quli Qutb Mulk", "1518–1543", "Founder"), ("Ibrahim Quli Qutb Shah", "1550–1580", "Patron of Telugu poets",
                                                  "Ibrahim Quli Qutb Shah Wali"),
     ("Muhammad Quli Qutb Shah", "1580–1612", "Founded Hyderabad; Urdu-Deccani poet"),
     ("Abul Hasan Qutb Shah", "1672–1687", "Last sultan")])
add("portuguese_india", "Portuguese India (Estado da Índia)", 1505, 1961, "colony", "Goa (Velha Goa; Panaji from 1843)",
    (73.828, 15.490), "Portuguese India",
    "After Vasco da Gama reached Calicut in 1498, Portugal built a seaborne empire of fortified ports in Asia, governed "
    "from Goa from 1530. Its Indian territories shrank to Goa, Daman and Diu, and Dadra and Nagar Haveli; India annexed "
    "them in December 1961, which Portugal recognised in 1974. Between 1580 and 1640 the Portuguese crown was united "
    "with Spain, which Cliopatria shows as 'Spanish Empire'.",
    "Opened the direct European sea route to Asia, beginning the era of European trading empires in the Indian Ocean. It "
    "introduced American crops such as chilli, potato, tomato, cashew and pineapple to India, and left Goa's Indo-"
    "Portuguese culture and churches (UNESCO World Heritage). The Goa Inquisition (1560–1812) persecuted Hindus, Muslims "
    "and New Christians.",
    [("Francisco de Almeida", "1505–1509", "First viceroy"),
     ("Afonso de Albuquerque", "1509–1515", "Captured Goa (1510), Malacca and Hormuz"),
     ("Vasco da Gama", "1524", "Viceroy; died at Kochi"),
     ("Manuel António Vassalo e Silva", "1958–1961", "Last governor-general; surrendered to India")],
    color="#2c3e50", sources=("cliopatria", "wikipedia"))
add("portuguese_ceylon", "Portuguese Ceylon", 1505, 1658, "colony", "Colombo", (79.861, 6.927), "Portuguese Ceylon",
    "The Portuguese arrived in Sri Lanka in 1505, built forts on the coast and, through the bequest of Kotte's king "
    "Dharmapala and the conquest of Jaffna (1619), controlled much of the coastal lowlands. The Kingdom of Kandy and the "
    "Dutch East India Company expelled them by 1658. Cliopatria shows the whole island as Portuguese; here Kandy is shown "
    "separately from 1600.", "", [], color="#566573", sources=("cliopatria", "wikipedia"))
add("mughal", "Mughal Empire", 1526, 1857, "empire", "Agra; Fatehpur Sikri; Lahore; Delhi (Shahjahanabad, from 1648)",
    (77.241, 28.656), "Mughal Empire",
    "Founded by Babur, a Timurid prince from Central Asia, after his victory at Panipat in 1526, the Mughal Empire ruled "
    "almost the whole subcontinent by 1700. Under Akbar it built a centralised revenue and military-administrative system "
    "(mansabdari) that incorporated Rajput and other Hindu nobles. After Aurangzeb's death in 1707 provincial governors "
    "and regional powers became autonomous, and the emperor became a British pensioner; the dynasty ended after the 1857 "
    "rebellion.",
    "Mughal India was one of the world's largest economies—Angus Maddison's estimates put it at roughly a quarter of world "
    "GDP around 1700 (about 24%, a rough estimate)—and its cotton textiles were traded worldwide. The Taj Mahal, Red Fort, "
    "Fatehpur Sikri and Humayun's Tomb (UNESCO World Heritage), Mughal miniature painting and gardens, the Urdu language "
    "and Hindustani music are lasting Indo-Persian legacies.",
    [("Babur", "1526–1530", "Founder; won the First Battle of Panipat"),
     ("Humayun", "1530–1540, 1555–1556", "Exiled by Sher Shah Suri; regained Delhi"),
     ("Akbar", "1556–1605", "Expanded and centralised the empire; policy of sulh-i-kul (universal peace)"),
     ("Jahangir", "1605–1627", "Received the English envoy Thomas Roe"),
     ("Shah Jahan", "1628–1658", "Built the Taj Mahal and Shahjahanabad"),
     ("Aurangzeb", "1658–1707", "Largest extent; long Deccan wars; reimposed the jizya (1679)"),
     ("Bahadur Shah I", "1707–1712", "First of the later Mughals"),
     ("Muhammad Shah", "1719–1748", "Delhi sacked by Nader Shah (1739)"),
     ("Shah Alam II", "1760–1806", "Granted the Diwani of Bengal to the East India Company (1765)"),
     ("Bahadur Shah Zafar", "1837–1857", "Last emperor; exiled to Rangoon after 1857")],
    color="#1d8348", sources=("cliopatria", "wikipedia", "maddison2001"))
add("sur", "Sur Empire", 1540, 1556, "empire", "Delhi; Sasaram", (77.241, 28.656), "Sur Empire",
    "Sher Shah Suri, an Afghan noble from Bihar, defeated Humayun in 1539–40 and ruled northern India until his death in "
    "1545; his successors lost Delhi to Humayun in 1555 and the Second Battle of Panipat (1556) ended Sur hopes.",
    "Sher Shah's silver rupiya of about 11.5 g set the standard for the rupee, and his rebuilt highway from Bengal to the "
    "Indus (the Grand Trunk Road), postal relay and land revenue reforms were continued by the Mughals.",
    [("Sher Shah Suri", "1540–1545", "Administrative and currency reforms"),
     ("Islam Shah Suri", "1545–1554", "Continued his father's reforms"),
     ("Adil Shah Suri", "1554–1556", "His general Hemu briefly took Delhi in 1556")], color="#7e5109")
add("madurai_nayaks", "Madurai Nayak dynasty", 1529, 1736, "kingdom", "Madurai; Tiruchirappalli", (78.119, 9.925),
    "Madurai Nayak dynasty",
    "Telugu Nayak governors of the Vijayanagara Empire who became independent rulers of much of Tamil Nadu after 1565.",
    "Expanded the Meenakshi Temple and built the Thirumalai Nayak Palace in Madurai.",
    [("Viswanatha Nayak", "1529–1564", "First Nayak"), ("Thirumalai Nayak", "1623–1659", "Builder of Madurai"),
     ("Rani Mangammal", "1689–1704 (regent)", "Road and irrigation works"),
     ("Meenakshi (Madurai Nayak)", "1732–1736", "Last ruler", "Meenakshi of Madurai")])
add("mysore", "Kingdom of Mysore", 1399, 1950, "kingdom", "Mysore; Srirangapatna (1610–1799)", (76.654, 12.296),
    "Kingdom of Mysore",
    "Ruled by the Wodeyar dynasty from the late 14th century, Mysore became a major power under the de facto rule of Hyder "
    "Ali and Tipu Sultan (1761–1799), who fought four wars against the East India Company. After Tipu's death at "
    "Srirangapatna (1799) the Wodeyars were restored as a princely state under British paramountcy until 1950.",
    "Tipu's iron-cased Mysorean rockets inspired the British Congreve rocket (1804). Later Mysore was regarded as a model "
    "princely state, with the Krishna Raja Sagara dam and one of Asia's first hydroelectric plants (Shivanasamudra, 1902).",
    [("Raja Wodeyar I", "1578–1617", "Took Srirangapatna (1610)"),
     ("Chikka Devaraja Wodeyar", "1673–1704", "Expanded the kingdom"),
     ("Hyder Ali", "1761–1782 (de facto)", "Military ruler"),
     ("Tipu Sultan", "1782–1799", "Killed defending Srirangapatna"),
     ("Krishnaraja Wodeyar III", "1799–1868", "Restored under British paramountcy"),
     ("Krishna Raja Wadiyar IV", "1902–1940", "Modernising reign")], color="#9a7d0a")
add("gorkha", "Gorkha Kingdom", 1559, 1768, "kingdom", "Gorkha", (84.629, 28.000), "Gorkha Kingdom",
    "A hill principality in central Nepal founded by Dravya Shah in 1559, one of the 'Chaubisi' (twenty-four) kingdoms. "
    "Under Prithvi Narayan Shah it conquered the Malla kingdoms of the Kathmandu Valley (1768–69) and became the Kingdom "
    "of Nepal. Cliopatria uses this name for most of present-day Nepal from 1588; here, before 1768, that area is shown "
    "as the Baise and Chaubisi principalities except around Gorkha itself.",
    "", [("Dravya Shah", "1559–1570", "Founder"), ("Ram Shah", "1609–1636", "Lawgiver"),
         ("Prithvi Narayan Shah", "1743–1775", "Unifier of Nepal")], color="#cb4335")
add("nepal_principalities", "Hill principalities of Nepal (Baise and Chaubisi rajyas)", 1400, 1790, "various", None, None,
    "Baise Rajya",
    "Before unification in the later 18th century, the hills of present-day Nepal were divided among dozens of small "
    "kingdoms—the 'twenty-two' (Baise) in the west and 'twenty-four' (Chaubisi) in the centre—alongside the Malla kingdoms "
    "of the Kathmandu Valley and the Sen kingdoms of the east. Shown where Cliopatria labels the area 'Gorkha Kingdom'.",
    "", [], sources=("cliopatria", "wikipedia"))
add("nepal_kingdom", "Kingdom of Nepal", 1768, 2008, "kingdom", "Kathmandu", (85.324, 27.717), "Kingdom of Nepal",
    "Unified through the conquests of Prithvi Narayan Shah from 1744, the kingdom expanded across the central Himalaya "
    "until the Anglo-Nepalese War (1814–16) and the Treaty of Sugauli fixed most of its present borders. From 1846 to 1951 "
    "hereditary Rana prime ministers held real power. After the 1990 and 2006 people's movements and the Maoist "
    "insurgency (1996–2006), the Constituent Assembly abolished the monarchy in 2008 (Cliopatria keeps the label until "
    "2013).",
    "Nepal was never colonised; Gurkha soldiers recruited since 1815 have served in British and Indian armies worldwide. "
    "Lumbini, birthplace of the Buddha, and Sagarmatha (Everest) lie within its borders.",
    [("Prithvi Narayan Shah", "1743–1775", "Unifier"),
     ("Rana Bahadur Shah", "1777–1799", "Expansion continued under regents"),
     ("Jung Bahadur Rana", "1846–1877 (prime minister)", "Founded the hereditary Rana premiership"),
     ("Tribhuvan of Nepal", "1911–1955", "Ended Rana rule (1951)"),
     ("Mahendra of Nepal", "1955–1972", "Dissolved parliament (1960); partyless Panchayat system"),
     ("Birendra of Nepal", "1972–2001", "Constitutional monarchy (1990); killed in the 2001 royal massacre"),
     ("Gyanendra of Nepal", "2001–2008", "Last king")], color="#e74c3c", sources=("cliopatria", "wikipedia"))
add("nepal", "Nepal (Federal Democratic Republic)", 2008, None, "state", "Kathmandu", (85.324, 27.717), "Nepal",
    "Nepal became a federal democratic republic when the Constituent Assembly abolished the monarchy on 28 May 2008; a "
    "new federal constitution with seven provinces was promulgated in 2015, the year a major earthquake killed nearly "
    "9,000 people.",
    "", [("Ram Baran Yadav", "2008–2015 (president)", "First president"),
         ("Bidya Devi Bhandari", "2015–2023 (president)", "First woman president"),
         ("Ram Chandra Poudel", "2023– (president)", "")], color="#e74c3c")
add("dutch_ceylon", "Dutch Ceylon", 1640, 1796, "colony", "Colombo", (79.861, 6.927), "Dutch Ceylon",
    "The Dutch East India Company (VOC), allied at first with Kandy, took the Portuguese coastal territories of Sri "
    "Lanka between 1640 and 1658 and governed them until the British occupation of 1796. The interior remained the "
    "Kingdom of Kandy.",
    "Roman-Dutch law, introduced by the VOC, remains part of Sri Lanka's legal system; the forts of Galle (UNESCO World "
    "Heritage) and the Burgher community are legacies.",
    [("Rijcklof van Goens", "1662–1663, 1665–1675 (governor)", "Expanded VOC control"),
     ("Johan van Angelbeek", "1794–1796 (governor)", "Last governor; surrendered to the British")],
    color="#f39c12", sources=("cliopatria", "wikipedia"))
add("dutch_india", "Dutch India (VOC)", 1605, 1825, "colony", "Pulicat; Nagapattinam (from 1690)", (80.32, 13.42),
    "Dutch India",
    "Trading posts of the Dutch East India Company on the Coromandel and Malabar coasts, in Bengal and in Gujarat, "
    "transferred to Britain by 1825.", "", [], color="#ca6f1e")
add("bhutan", "Bhutan", 1616, None, "state", "Punakha (to 1955); Thimphu", (89.639, 27.472), "Bhutan",
    "Bhutan was unified in the 17th century by the Tibetan lama Ngawang Namgyal (the Zhabdrung), who created a dual "
    "religious and civil government based on fortified dzongs. After a period of regional rivalries, the Wangchuck "
    "dynasty became hereditary monarchs in 1907, and Bhutan became a constitutional monarchy with parliamentary "
    "elections in 2008. In the early 1990s, citizenship and cultural policies led to the departure of over 100,000 "
    "Lhotshampa (people of Nepali origin) to refugee camps in Nepal.",
    "Bhutan's concept of 'Gross National Happiness' (from the 1970s) influenced the UN's 2011 resolution on happiness and "
    "well-being; with over 70% forest cover it is one of the few carbon-negative countries.",
    [("Ngawang Namgyal", "1616–1651", "Zhabdrung; unified Bhutan and built its dzongs"),
     ("Ugyen Wangchuck", "1907–1926", "First hereditary king"),
     ("Jigme Dorji Wangchuck", "1952–1972", "Created the National Assembly (1953); UN membership (1971)"),
     ("Jigme Singye Wangchuck", "1972–2006", "Gross National Happiness"),
     ("Jigme Khesar Namgyel Wangchuck", "2006–", "First parliamentary elections (2008)")],
    color="#f1c40f", sources=("cliopatria", "wikipedia"))
add("east_india_company", "East India Company (English/British)", 1612, 1858, "company state", "Calcutta (Fort William)",
    (88.343, 22.557), "Company rule in India",
    "The English (from 1707 British) East India Company, chartered in 1600 for Asian trade, set up factories at Surat, "
    "Madras, Bombay and Calcutta. After the Battle of Plassey (1757) and the grant of the Diwani of Bengal (1765) it became "
    "a territorial power, and by 1857 it ruled, directly or through subsidiary alliances with princes, most of the "
    "subcontinent. After the 1857 rebellion the British Crown took over its territories (1858). Cliopatria also uses this "
    "label for British Ceylon after 1815, re-labelled here.",
    "Company rule turned a trading corporation into a state with its own army—a landmark of corporate imperialism. It "
    "reoriented Indian trade (decline of handloom textile exports, opium exports to China) and introduced English-"
    "language education; the Bengal famine of 1770 occurred under its administration.",
    [("Robert Clive", "1757–1760, 1765–1767 (Governor of Bengal)", "Won Plassey (1757)"),
     ("Warren Hastings", "1773–1785", "First Governor-General of Bengal"),
     ("Charles Cornwallis, 1st Marquess Cornwallis", "1786–1793", "Permanent Settlement of Bengal (1793)"),
     ("Richard Wellesley, 1st Marquess Wellesley", "1798–1805", "Subsidiary alliances; defeat of Tipu Sultan"),
     ("Lord William Bentinck", "1828–1835", "Abolished sati (1829); English education"),
     ("James Broun-Ramsay, 1st Marquess of Dalhousie", "1848–1856", "Doctrine of lapse; railways and telegraph"),
     ("Charles Canning, 1st Earl Canning", "1856–1858", "Governor-General during the 1857 rebellion")],
    color="#e57373", sources=("cliopatria", "wikipedia"))
add("british_raj", "British Raj", 1858, 1947, "colony", "Calcutta (to 1911); New Delhi", (77.209, 28.614), "British Raj",
    "After the 1857 rebellion the British Crown ruled India directly from 1858 to 1947 through a Viceroy, alongside some "
    "560 princely states under British paramountcy. The Raj built railways, canals and a centralised civil service, while "
    "Indian nationalism grew from the founding of the Indian National Congress (1885) to the mass movements led by "
    "Gandhi. It ended in August 1947 with the partition of British India into the dominions of India and Pakistan. "
    "Cliopatria's British Raj polygon includes the princely states and also Ceylon (re-labelled here).",
    "The Raj created one of the world's largest railway networks and the administrative, legal and English-language "
    "foundations of the successor states; major famines (e.g. 1876–78, Bengal 1943) occurred under its rule. Over a "
    "million Indian soldiers served in each World War, and the independence movement's nonviolent methods influenced "
    "civil-rights movements worldwide. Partition displaced some 15 million people, with estimated deaths ranging from "
    "200,000 to 2 million.",
    [("Queen Victoria", "1858–1901", "Empress of India from 1877"),
     ("Charles Canning, 1st Earl Canning", "1858–1862 (viceroy)", "First viceroy"),
     ("George Robinson, 1st Marquess of Ripon", "1880–1884 (viceroy)", "Local self-government reforms"),
     ("George Curzon, 1st Marquess Curzon of Kedleston", "1899–1905 (viceroy)", "Partition of Bengal (1905)"),
     ("George V", "1910–1936", "Delhi Durbar (1911): capital moved to Delhi"),
     ("E. F. L. Wood, 1st Earl of Halifax", "1926–1931 (viceroy, as Lord Irwin)", "Gandhi–Irwin Pact (1931)",
      "Edward Wood, 1st Earl of Halifax"),
     ("Louis Mountbatten, 1st Earl Mountbatten of Burma", "1947 (viceroy)", "Last viceroy; oversaw partition")],
    color="#ec7063", sources=("cliopatria", "wikipedia"))
add("british_ceylon", "British Ceylon", 1796, 1948, "colony", "Colombo", (79.861, 6.927), "British Ceylon",
    "Coastal Ceylon passed from the Dutch to the British in 1796 and became a Crown colony in 1802, separate from British "
    "India. The Kandyan Convention of 1815 ended the Kingdom of Kandy. Coffee and then tea plantations, worked largely by "
    "Tamil labourers brought from South India, transformed the economy; Ceylon gained universal suffrage in 1931 and "
    "independence as a dominion in 1948.",
    "'Ceylon tea' became a global brand; Ceylon was among the first Asian colonies with universal adult suffrage "
    "(Donoughmore Constitution, 1931).",
    [("Frederick North, 5th Earl of Guilford", "1798–1805 (governor)", "First governor"),
     ("Robert Brownrigg", "1812–1820 (governor)", "Annexed Kandy (1815)", "Sir Robert Brownrigg, 1st Baronet"),
     ("Henry Monck-Mason Moore", "1944–1948 (governor)", "Last governor")],
    color="#f1948a", sources=("cliopatria", "wikipedia"))
add("french_india", "French India", 1674, 1954, "colony", "Pondichéry", (79.83, 11.93), "French India",
    "France's trading settlements in India—Pondichéry, Karaikal, Yanam, Mahé and Chandernagore—governed from Pondichéry. "
    "Dupleix's attempt to dominate the Carnatic failed in the 1750s. Chandernagore joined India after a 1949 vote; the "
    "others were transferred de facto in 1954 and de jure in 1962.",
    "Puducherry retains a Franco-Tamil heritage in its architecture, education and law.",
    [("François Martin", "1674–1706", "Founded Pondichéry", "François Martin (colonial administrator)"),
     ("Joseph François Dupleix", "1742–1754", "Sought French dominance in the Carnatic")])
add("maratha", "Maratha Empire (Maratha Confederacy)", 1674, 1818, "empire", "Raigad; Satara; Pune (Peshwas)",
    (73.856, 18.520), "Maratha Confederacy",
    "Shivaji founded an independent Maratha state in the western Deccan in opposition to Bijapur and the Mughals and "
    "was crowned in 1674. After the long Mughal–Maratha wars, the Peshwas at Pune and allied chiefs—the Scindias, "
    "Holkars, Gaekwads and Bhonsles—extended Maratha power over much of India in the 18th century, collecting tribute "
    "(chauth) across the Mughal heartland. Defeat by Ahmad Shah Durrani at Panipat (1761) and three wars with the East "
    "India Company ended it in 1818.",
    "The leading Indian power between the Mughal decline and British dominance; its hill and sea forts and Kanhoji "
    "Angre's navy were among the most effective Indian military systems of the age. Shivaji became a central figure of "
    "later Marathi and Indian nationalist memory.",
    [("Shivaji", "1674–1680", "Crowned Chhatrapati at Raigad; navy and fort network"),
     ("Sambhaji", "1681–1689", "Executed by Aurangzeb"),
     ("Tarabai", "1700–1707 (regent)", "Led resistance to Aurangzeb"),
     ("Shahu I", "1707–1749", "Peshwas rose to power", "Shahu I"),
     ("Baji Rao I", "1720–1740 (Peshwa)", "Expansion to Malwa and Delhi"),
     ("Balaji Baji Rao", "1740–1761 (Peshwa)", "Peak extent; defeat at Panipat (1761)"),
     ("Madhavrao I", "1761–1772 (Peshwa)", "Revival after Panipat"),
     ("Baji Rao II", "1795–1818 (Peshwa)", "Last Peshwa; surrendered to the British")],
    color="#f5b041", sources=("cliopatria", "historical_basemaps", "wikipedia"))
add("sikh_empire", "Sikh Empire", 1799, 1849, "empire", "Lahore", (74.344, 31.550), "Sikh Empire",
    "Ranjit Singh, leader of one of the Sikh misls, took Lahore in 1799 and united Punjab, expanding to Multan, Kashmir "
    "and Peshawar. After his death in 1839 succession struggles and two wars with the East India Company (1845–46, "
    "1848–49) led to British annexation in 1849.",
    "Ranjit Singh's modernised army employed European officers; he covered the Harmandir Sahib in Amritsar with gilded "
    "copper (the 'Golden Temple'). The Koh-i-Noor diamond passed from the Lahore treasury to Queen Victoria in 1849.",
    [("Ranjit Singh", "1801–1839", "Maharaja of Punjab"), ("Kharak Singh", "1839–1840", ""),
     ("Sher Singh", "1841–1843", "Assassinated"), ("Duleep Singh", "1843–1849", "Last maharaja; deposed by the British")],
    color="#f4d03f", sources=("cliopatria", "wikipedia"))
add("sikh_confederacy", "Sikh Confederacy (Misls)", 1748, 1799, "confederacy", "Amritsar", (74.873, 31.634),
    "Sikh Confederacy",
    "Twelve Sikh misls (confederate military bands) came to control most of Punjab in the later 18th century, between "
    "Durrani invasions; Ranjit Singh united them into the Sikh Empire.",
    "", [("Jassa Singh Ahluwalia", "1748–1783", "Leader of the Dal Khalsa")])
add("sikh_khalsa_1710", "Sikh Khalsa state of Banda Singh Bahadur", 1709, 1716, "state", "Lohgarh", (77.30, 30.40),
    "Banda Singh Bahadur",
    "After Guru Gobind Singh's death, Banda Singh Bahadur led a Sikh uprising in Punjab, took Sirhind (1710) and set up a "
    "short-lived state that minted coins, before his capture and execution by the Mughals in 1716.",
    "", [("Banda Singh Bahadur", "1709–1716", "Took Sirhind; executed in Delhi")])
add("carnatic", "Carnatic Sultanate (Nawabs of Arcot)", 1692, 1855, "state", "Arcot", (79.32, 12.90),
    "Carnatic Sultanate",
    "Mughal governors (nawabs) of the Carnatic ruled from Arcot; disputed successions drew the French and British East "
    "India Companies into the three Carnatic Wars (1746–63). The nawabs became British clients and the territory was "
    "annexed in 1801.",
    "The Carnatic Wars were the proving ground of the British–French rivalry that decided European dominance in India.",
    [("Zulfiqar Ali Khan", "1692–1703", "First nawab", "Zulfiqar Khan (Mughal Empire)"),
     ("Muhammad Ali Khan Wallajah", "1749–1795", "Allied with the British")])
add("bengal_nawabs", "Nawabs of Bengal", 1717, 1765, "state", "Murshidabad", (88.27, 24.18), "Nawab of Bengal",
    "Mughal governors of Bengal, Bihar and Orissa who became effectively independent under Murshid Quli Khan. Siraj "
    "ud-Daulah's defeat by Robert Clive at Plassey (1757) made the nawabs British clients, and the Company took over "
    "Bengal's revenue administration in 1765.",
    "Bengal was the richest province of the Mughal Empire; its loss at Plassey and the grant of the Diwani were the "
    "foundation of British rule in India.",
    [("Murshid Quli Khan", "1717–1727", "First nawab; moved the capital to Murshidabad"),
     ("Alivardi Khan", "1740–1756", "Resisted Maratha raids"),
     ("Siraj ud-Daulah", "1756–1757", "Defeated at Plassey"),
     ("Mir Jafar", "1757–1760, 1763–1765", "Installed by the Company"),
     ("Mir Qasim", "1760–1763", "Defeated at Buxar (1764)")], color="#52be80")
add("awadh", "Awadh (Oudh) State", 1722, 1856, "state", "Faizabad; Lucknow (from 1775)", (80.946, 26.847),
    "Awadh State",
    "Founded by the Mughal governor Saadat Ali Khan, the nawabs of Awadh ruled the central Ganges plain from Faizabad and "
    "later Lucknow. After defeat at Buxar (1764) they became British allies; the East India Company annexed Awadh in "
    "1856, a grievance in the 1857 rebellion.",
    "Lucknow became a centre of Urdu poetry, Kathak dance, and Awadhi cuisine and architecture (Bara Imambara).",
    [("Saadat Ali Khan I", "1722–1739", "Founder"), ("Shuja-ud-Daula", "1754–1775", "Defeated at Buxar"),
     ("Asaf-ud-Daula", "1775–1797", "Moved the capital to Lucknow"),
     ("Wajid Ali Shah", "1847–1856", "Last nawab; deposed at annexation")])
add("hyderabad", "Hyderabad State (Nizams)", 1724, 1948, "state", "Hyderabad", (78.474, 17.361), "Hyderabad State",
    "Founded by the Mughal viceroy of the Deccan, Asaf Jah I, Hyderabad became the largest princely state of British "
    "India after a subsidiary alliance in 1798. India annexed it by military action (Operation Polo) in September 1948, "
    "an operation accompanied by large-scale communal violence.",
    "Osmania University (1918) was the first Indian university to teach in an Indian language (Urdu).",
    [("Asaf Jah I", "1724–1748", "Founder (Nizam-ul-Mulk)"),
     ("Asaf Jah II", "1762–1803", "Subsidiary alliance with the British"),
     ("Mahbub Ali Khan, Asaf Jah VI", "1869–1911", ""),
     ("Mir Osman Ali Khan", "1911–1948", "Last Nizam")], color="#a3e4d7")
add("durrani", "Durrani Empire", 1747, 1823, "empire", "Kandahar; Kabul (from 1776)", (69.17, 34.53), "Durrani Empire",
    "Founded by Ahmad Shah Durrani after the death of Nader Shah, the empire ruled Afghanistan, Khorasan, Kashmir, "
    "Punjab and Sindh at its height. Its invasions of northern India (1748–67) included the sack of Delhi (1757) and the "
    "Third Battle of Panipat (1761).",
    "Regarded as the founding state of modern Afghanistan; its Indian campaigns weakened both the Mughals and the "
    "Marathas, opening space for the Sikh misls and the East India Company.",
    [("Ahmad Shah Durrani", "1747–1772", "Founder; won at Panipat (1761)"),
     ("Timur Shah Durrani", "1772–1793", "Moved the capital to Kabul"),
     ("Zaman Shah Durrani", "1793–1800", ""), ("Shah Shuja Durrani", "1803–1809, 1839–1842", "")],
    color="#839192")
add("talpur", "Talpur dynasty (Sindh)", 1783, 1843, "state", "Hyderabad (Sindh); Khairpur; Mirpur Khas",
    (68.37, 25.39), "Talpur dynasty",
    "Baloch Talpur mirs ruled Sindh after overthrowing the Kalhoras in 1783, in three branches. The British conquered "
    "Sindh in 1843 (Battle of Miani); the Khairpur branch remained a princely state until 1955.",
    "", [("Mir Fateh Ali Khan Talpur", "1783–1802", "Founder"),
         ("Mir Ali Murad Khan Talpur", "1842–1894 (Khairpur)", "Khairpur princely state", "Ali Murad Khan Talpur")])
add("jammu_kashmir", "Jammu and Kashmir (princely state)", 1846, 1952, "state", "Srinagar (summer); Jammu (winter)",
    (74.797, 34.084), "Jammu and Kashmir (princely state)",
    "Created by the Treaty of Amritsar (1846), by which the British sold the Kashmir valley to the Dogra ruler Gulab "
    "Singh. In October 1947, after an invasion by tribal militias from Pakistan, Maharaja Hari Singh signed an Instrument "
    "of Accession to India; the ensuing war divided the state along the 1949 ceasefire line (the Line of Control from "
    "1972), and its status remains disputed between India and Pakistan, with China holding Aksai Chin.",
    "", [("Gulab Singh", "1846–1857", "Founder"), ("Ranbir Singh", "1857–1885", ""),
         ("Pratap Singh of Jammu and Kashmir", "1885–1925", ""), ("Hari Singh", "1925–1952", "Signed the Instrument of Accession (1947)")])
add("india", "Republic of India", 1947, None, "state", "New Delhi", (77.209, 28.614), "India",
    "India became independent on 15 August 1947 as a dominion and a republic on 26 January 1950 under a constitution "
    "drafted by a committee chaired by B. R. Ambedkar. A federal parliamentary democracy and, since 2023, the world's "
    "most populous country, it integrated over 500 princely states, reorganised states largely on linguistic lines "
    "(1956), and moved from planned, state-led development to market liberalisation from 1991.",
    "The world's largest democracy by electorate. The Green Revolution helped end famine, and India became a global hub "
    "for IT services and generic medicines. Its space programme reached Mars orbit (2014) and landed near the lunar south "
    "pole (Chandrayaan-3, 2023).",
    [("Jawaharlal Nehru", "1947–1964 (PM)", "First prime minister; non-alignment and planning"),
     ("Rajendra Prasad", "1950–1962 (president)", "First president"),
     ("Lal Bahadur Shastri", "1964–1966 (PM)", "1965 war; 'Jai Jawan Jai Kisan'"),
     ("Indira Gandhi", "1966–1977, 1980–1984 (PM)", "Green Revolution; 1971 war; Emergency (1975–77); assassinated"),
     ("Morarji Desai", "1977–1979 (PM)", "First non-Congress government"),
     ("Rajiv Gandhi", "1984–1989 (PM)", "Telecom and computing push; assassinated 1991"),
     ("P. V. Narasimha Rao", "1991–1996 (PM)", "Economic liberalisation"),
     ("Atal Bihari Vajpayee", "1998–2004 (PM)", "Nuclear tests (1998)"),
     ("Manmohan Singh", "2004–2014 (PM)", "Architect of the 1991 reforms as finance minister"),
     ("Narendra Modi", "2014– (PM)", "")], color="#ff9933", sources=("cliopatria", "wikipedia"))
add("pakistan", "Pakistan", 1947, None, "state", "Karachi (1947–59); Islamabad (from 1967)", (73.047, 33.684),
    "Pakistan",
    "Pakistan was created on 14 August 1947 by the partition of British India as a homeland for the subcontinent's "
    "Muslims, in two wings separated by India. It became an Islamic republic under its 1956 constitution and has "
    "alternated between civilian governments and military rule (1958–71, 1977–88, 1999–2008). East Pakistan seceded as "
    "Bangladesh in 1971 after a civil war and Indian intervention.",
    "A nuclear power since 1998 and one of the world's most populous countries; its north holds K2 and the meeting point "
    "of the Himalaya, Karakoram and Hindu Kush. Nobel laureates Abdus Salam (Physics 1979) and Malala Yousafzai (Peace "
    "2014) are Pakistani.",
    [("Muhammad Ali Jinnah", "1947–1948 (governor-general)", "Founder ('Quaid-e-Azam')"),
     ("Liaquat Ali Khan", "1947–1951 (PM)", "First prime minister; assassinated"),
     ("Ayub Khan", "1958–1969 (president)", "First military ruler"),
     ("Zulfikar Ali Bhutto", "1971–1977", "1973 constitution; executed 1979"),
     ("Muhammad Zia-ul-Haq", "1978–1988 (president)", "Military rule; Islamisation policies"),
     ("Benazir Bhutto", "1988–1990, 1993–1996 (PM)", "First woman to lead a Muslim-majority country's government"),
     ("Nawaz Sharif", "1990–93, 1997–99, 2013–17 (PM)", ""),
     ("Pervez Musharraf", "1999–2008", "Took power in a 1999 coup"),
     ("Imran Khan", "2018–2022 (PM)", ""), ("Shehbaz Sharif", "2022–2023, 2024– (PM)", "")],
    color="#01411c", sources=("cliopatria", "wikipedia"))
add("bangladesh", "Bangladesh", 1971, None, "state", "Dhaka", (90.399, 23.811), "Bangladesh",
    "Formerly East Bengal and then East Pakistan, Bangladesh declared independence on 26 March 1971. During the nine-month "
    "war the Pakistani army and allied militias carried out mass killings (estimates range from about 300,000 to 3 "
    "million) and some 10 million refugees fled to India; Pakistani forces surrendered on 16 December 1971 after Indian "
    "intervention. The country has alternated between parliamentary governments and periods of military or caretaker "
    "rule. (Cliopatria starts Bangladesh in 1973; the 1972 snapshot is corrected here.)",
    "One of the world's most densely populated countries, it pioneered microcredit (Grameen Bank; Nobel Peace Prize 2006) "
    "and became the world's second-largest garment exporter. 21 February, commemorating the 1952 Bengali Language "
    "Movement, is UNESCO's International Mother Language Day.",
    [("Sheikh Mujibur Rahman", "1971–1975", "Founding leader; assassinated 1975"),
     ("Ziaur Rahman", "1977–1981 (president)", "Assassinated 1981"),
     ("Hussain Muhammad Ershad", "1983–1990", "Military ruler; ousted by a mass movement"),
     ("Khaleda Zia", "1991–1996, 2001–2006 (PM)", "First woman prime minister"),
     ("Sheikh Hasina", "1996–2001, 2009–2024 (PM)", "Resigned and left the country after mass protests in August 2024"),
     ("Muhammad Yunus", "2024– (chief adviser)", "Head of the interim government; Nobel Peace laureate")],
    color="#006a4e", sources=("cliopatria", "wikipedia"))
add("sri_lanka", "Sri Lanka (Ceylon)", 1948, None, "state", "Sri Jayawardenepura Kotte; Colombo", (79.861, 6.927),
    "Sri Lanka",
    "Ceylon became an independent dominion in 1948 and the Republic of Sri Lanka in 1972. Tensions between the Sinhalese "
    "majority and Tamil minority, sharpened by language and citizenship policies, led to a civil war (1983–2009) between "
    "the government and the LTTE that ended with the LTTE's military defeat; tens of thousands of civilians died and "
    "wartime abuses by both sides remain under international scrutiny. A 2022 economic crisis led to mass protests and "
    "the president's resignation.",
    "Sirimavo Bandaranaike became the world's first woman prime minister (1960). Sri Lanka is a major tea exporter and a "
    "centre of Theravada Buddhism.",
    [("D. S. Senanayake", "1947–1952 (PM)", "First prime minister"),
     ("S. W. R. D. Bandaranaike", "1956–1959 (PM)", "Sinhala Only Act (1956); assassinated"),
     ("Sirimavo Bandaranaike", "1960–65, 1970–77, 1994–2000 (PM)", "World's first woman prime minister"),
     ("J. R. Jayewardene", "1978–1989 (president)", "Executive presidency; liberalisation"),
     ("Chandrika Kumaratunga", "1994–2005 (president)", ""),
     ("Mahinda Rajapaksa", "2005–2015 (president)", "Civil war ended 2009"),
     ("Gotabaya Rajapaksa", "2019–2022 (president)", "Resigned during the 2022 crisis"),
     ("Anura Kumara Dissanayake", "2024– (president)", "")], color="#8d153a", sources=("cliopatria", "wikipedia"))
add("maldives_sultanate", "Sultanate of the Maldives", 1153, 1968, "sultanate", "Malé", (73.509, 4.175),
    "Sultanate of the Maldives",
    "Maldivian tradition dates the islanders' conversion from Buddhism to Islam to 1153, after which sultans ruled from "
    "Malé for eight centuries. The Portuguese occupied Malé in 1558–1573 until expelled by Muhammad Thakurufaanu; from "
    "1887 the sultanate was a British protected state. It became fully independent on 26 July 1965 and the sultanate was "
    "abolished in 1968 (after a brief first republic in 1953–54). Not covered by Cliopatria: shown on all Maldives hexes.",
    "For centuries the Maldives exported cowrie shells used as money from Bengal to West Africa; Ibn Battuta served as a "
    "judge there in 1343–44 and described the islands.",
    [("Muhammad al-Adil", "c. 1153–1166", "First sultan per tradition", "Dhovemi"),
     ("Khadijah of the Maldives", "1347–1379 (intermittently)", "Reigning sultana in Ibn Battuta's time", "Khadijah of the Maldives"),
     ("Muhammad Thakurufaanu", "1573–1585", "Expelled the Portuguese", "Muhammad Thakurufaanu"),
     ("Muhammad Fareed Didi", "1954–1968", "Last sultan")], color="#d4e6f1", sources=("wikipedia",))
add("maldives", "Republic of Maldives", 1968, None, "state", "Malé", (73.509, 4.175), "Maldives",
    "The Maldives became a republic in November 1968. After three decades of rule by Maumoon Abdul Gayoom, multi-party "
    "elections were held in 2008.",
    "As one of the world's lowest-lying countries, a prominent voice on climate change (e.g. the 2009 underwater cabinet "
    "meeting).",
    [("Ibrahim Nasir", "1968–1978 (president)", "First president"),
     ("Maumoon Abdul Gayoom", "1978–2008 (president)", ""),
     ("Mohamed Nasheed", "2008–2012 (president)", "First democratically elected president"),
     ("Ibrahim Mohamed Solih", "2018–2023 (president)", ""), ("Mohamed Muizzu", "2023– (president)", "")],
    color="#d4e6f1", sources=("wikipedia",))
add("kandy", "Kingdom of Kandy", 1469, 1815, "kingdom", "Kandy (Senkadagala)", (80.636, 7.291), "Kingdom of Kandy",
    "The highland Kingdom of Kandy kept its independence for over three centuries while the Portuguese, Dutch and British "
    "controlled Sri Lanka's coasts. Its last king was deposed by the Kandyan Convention of 1815. Cliopatria shows the "
    "whole island as colonial; the Kandyan extent here comes from historical-basemaps.",
    "Kandy guards the Temple of the Tooth Relic (Sri Dalada Maligawa) and its Esala Perahera; the Sacred City of Kandy is "
    "a UNESCO World Heritage Site.",
    [("Senasammata Vikramabahu", "1469–1511", "Founder"),
     ("Vimaladharmasuriya I", "1590–1604", "Defeated the Portuguese at Danture (1594)"),
     ("Rajasinghe II", "1635–1687", "Allied with the Dutch to expel the Portuguese", "Rajasinghe II of Kandy"),
     ("Sri Vijaya Rajasinha", "1739–1747", "First of the Nayak kings of Kandy"),
     ("Kirti Sri Rajasinha", "1747–1782", "Buddhist revival (higher ordination restored from Siam 1753)",
      "Kirti Sri Rajasinha of Kandy"),
     ("Sri Vikrama Rajasinha", "1798–1815", "Last king; deposed by the British", "Sri Vikrama Rajasinha of Kandy")],
    color="#9b59b6", sources=("historical_basemaps", "wikipedia"))
add("ahom", "Ahom Kingdom", 1228, 1826, "kingdom", "Charaideo; Garhgaon; Rangpur (Sivasagar)", (94.64, 26.985),
    "Ahom kingdom",
    "Founded in 1228 by the Tai prince Sukaphaa in the upper Brahmaputra valley, the Ahom kingdom ruled Assam for almost "
    "six centuries and repeatedly repulsed Mughal invasions, notably in the naval Battle of Saraighat (1671). Burmese "
    "invasions (1817–26) devastated it, and the Treaty of Yandabo (1826) put Assam under the East India Company. Not in "
    "Cliopatria: mapped with an approximate extent built from present-day Assam districts.",
    "The Ahom Buranjis (court chronicles) are a rare South Asian tradition of continuous historical writing; the "
    "Charaideo moidams (royal burial mounds) became a UNESCO World Heritage Site in 2024.",
    [("Sukaphaa", "1228–1268", "Founder"),
     ("Suhungmung", "1497–1539", "Expanded the kingdom; annexed the Chutia kingdom"),
     ("Pratap Singha", "1603–1641", "Fought the Mughals", "Susenghphaa"),
     ("Supangmung", "1663–1670", "Chakradhwaj Singha; launched the war that led to Saraighat"),
     ("Rudra Singha", "1696–1714", "Kingdom at its height"),
     ("Purandar Singha", "1818–1819, 1833–1838", "Last king, under British protection")],
    color="#f0b27a", sources=("wikipedia", "districts_india"))
add("rajput_states", "Rajput states (various)", 700, 1818, "various", None, None, "Rajput",
    "A collective label used where the source maps (historical-basemaps) show the many Rajput-ruled kingdoms of "
    "Rajasthan, Malwa and the Ganges plain—such as the Guhilas/Sisodias of Mewar, Rathores of Marwar and Kachwahas of "
    "Amber—without separating them. These states fought, allied with or served the Delhi Sultanate and the Mughals, and "
    "most became princely states under British paramountcy in 1818. Boundaries are schematic.",
    "The hill forts of Rajasthan and Jaipur's Jantar Mantar and walled city are UNESCO World Heritage Sites.",
    [("Rana Kumbha", "1433–1468 (Mewar)", "Built Kumbhalgarh and the Vijaya Stambha"),
     ("Rana Sanga", "1508–1527 (Mewar)", "Defeated by Babur at Khanwa (1527)"),
     ("Maharana Pratap", "1572–1597 (Mewar)", "Fought Akbar's army at Haldighati (1576)"),
     ("Man Singh I", "1589–1614 (Amber)", "Akbar's leading general"),
     ("Jai Singh II", "1699–1743 (Amber/Jaipur)", "Founded Jaipur (1727); built Jantar Mantar observatories")],
    color="#c39bd3", sources=("historical_basemaps", "wikipedia"))
add("zhangzhung", "Zhangzhung", -500, 644, "kingdom", "Khyunglung (traditional)", (80.32, 31.07), "Zhangzhung",
    "Zhangzhung was a kingdom or confederation of western Tibet around Mount Kailash, known chiefly from later Tibetan "
    "Bön and Buddhist sources; it was annexed by the Tibetan Empire in the 7th century. Its extent and early chronology "
    "are highly uncertain; the shading follows historical-basemaps.",
    "Bön tradition regards Zhangzhung as its homeland.", [], sources=("historical_basemaps", "wikipedia"))
add("gajapati", "Gajapati Empire (Odisha)", 1434, 1541, "empire", "Cuttack", (85.88, 20.46), "Gajapati Empire",
    "The Suryavamsi Gajapatis succeeded the Eastern Gangas in Odisha and, under Kapilendra Deva, briefly ruled from the "
    "Ganges to the Kaveri. Not in Cliopatria; extent from historical-basemaps.",
    "", [("Kapilendra Deva", "1434–1467", "Founder"), ("Purushottama Deva", "1467–1497", ""),
         ("Prataparudra Deva", "1497–1540", "Patron of Chaitanya's movement")], sources=("historical_basemaps", "wikipedia"))
add("travancore", "Kingdom of Travancore", 1729, 1949, "kingdom", "Padmanabhapuram; Thiruvananthapuram (from 1795)",
    (76.947, 8.488), "Kingdom of Travancore",
    "Marthanda Varma built Travancore in southern Kerala in the 18th century; it became a princely state allied with the "
    "British and merged into the Indian Union in 1949.",
    "Its victory over the Dutch East India Company at Colachel (1741) was a rare Asian defeat of a European power in the "
    "period; the 1936 Temple Entry Proclamation opened temples to all castes.",
    [("Marthanda Varma", "1729–1758", "Founder; won at Colachel"),
     ("Swathi Thirunal Rama Varma", "1829–1846", "Composer"),
     ("Chithira Thirunal Balarama Varma", "1931–1949", "Temple Entry Proclamation")],
    sources=("historical_basemaps", "wikipedia"))
add("sikkim", "Kingdom of Sikkim", 1642, 1975, "kingdom", "Yuksom; Rabdentse; Tumlong; Gangtok (from 1894)",
    (88.612, 27.333), "Kingdom of Sikkim",
    "The Namgyal Chogyals ruled Sikkim from 1642; it became a British protectorate (1861) and an Indian protectorate "
    "(1950), and joined India as a state after a 1975 referendum. In the 1950–1972 snapshots Cliopatria includes it in "
    "India.", "", [("Phuntsog Namgyal", "1642–1670", "First Chogyal"),
                    ("Palden Thondup Namgyal", "1963–1975", "Last Chogyal")], sources=("historical_basemaps", "wikipedia"))
add("tibet", "Tibet (Phagmodrupa to Ganden Phodrang)", 1354, 1951, "state", "Nedong; Shigatse; Lhasa (from 1642)",
    (91.117, 29.653), "Ganden Phodrang",
    "From the mid-14th century Tibet was ruled by successive regimes—the Phagmodrupa, Rinpungpa and Tsangpa—and from 1642 "
    "by the Ganden Phodrang government of the Dalai Lamas, under Qing overlordship from 1720 to 1912 and de facto "
    "independent from 1912 until its incorporation into the People's Republic of China in 1950–51. Cliopatria uses a "
    "single 'Tibet' entity for 1363–1952; its status in the 20th century is politically contested.",
    "Tibetan Buddhism, transmitted from Indian monasteries such as Nalanda and Vikramashila, spread across Mongolia and "
    "the Himalaya; the Dalai Lama has lived in exile in Dharamshala, India, since 1959.",
    [("Changchub Gyaltsen", "1354–1364", "Founder of Phagmodrupa rule"),
     ("5th Dalai Lama", "1642–1682", "Unified Tibet under the Ganden Phodrang; built the Potala Palace"),
     ("13th Dalai Lama", "1895–1933", "Declared independence after the fall of the Qing (1913)"),
     ("14th Dalai Lama", "1950–1959 (in Tibet)", "Fled to India in 1959")], color="#a6acaf",
    sources=("cliopatria", "wikipedia"))
add("tibet_fragmented", "Tibet (Era of Fragmentation)", 842, 1253, "various", None, None, "Era of Fragmentation",
    "After the assassination of emperor Langdarma in 842 the Tibetan Empire broke into rival principalities and "
    "monastic lordships, until the Mongols established Sakya rule in the mid-13th century. Cliopatria labels this "
    "period 'Tibetans'.",
    "The 'later diffusion' of Buddhism from India, including the visit of Atisha (1042), took place in this period.", [],
    color="#b2babb", sources=("cliopatria", "wikipedia"))
add("tibetan_empire", "Tibetan Empire", 618, 842, "empire", "Lhasa", (91.117, 29.653), "Tibetan Empire",
    "Founded by Songtsen Gampo in the early 7th century, the Tibetan Empire controlled the Tibetan Plateau and at times "
    "parts of Central Asia, Nepal and northern India, rivalling Tang China. It collapsed after 842.",
    "Its rulers adopted Buddhism from India and created the Tibetan script from an Indian (Brahmic) model.",
    [("Songtsen Gampo", "c. 618–650", "Founder"), ("Trisong Detsen", "755–797", "Invited Indian teachers; Samye monastery"),
     ("Langdarma", "c. 838–842", "Last emperor")], color="#99a3a4", sources=("cliopatria", "wikipedia"))
