// Intro films, set A: six short self-running films (about 30–35 s each) that drive the real map.
// Every on-screen claim is backed either by app/public/data (file and field cited beside the scene) or by
// the English Wikipedia article cited as a URL beside the scene (checked December 2026; the hedge in the
// article is kept on screen: "oldest known", "reportedly", "said to be"…).
// Copy rules: title ≤ 6 words, sub ≤ 12, no technical words, and every card stays up long enough to read
// on a phone (at least 1.1 s + 0.32 s per word on screen). Disputed places are named without a country.
// The check script (scratchpad wp5/check.mjs) tests every city, place, lens, year, country, word count,
// reading time and number here against the data and the cited articles.
import type { IntroVariant } from './types';

// places that are not cities (lon, lat; each checked against the map and its reference in wp5/check.mjs)
const EVEREST: [number, number] = [86.925, 27.988];        // wonders.json "Mount Everest"
const GANGKHAR: [number, number] = [90.455, 28.047];       // facts.json #23 ref hex (Gangkhar Puensum)
const HIMALAYA: [number, number] = [84.5, 29.5];           // framing shot of the range (no claim attached)
const MEHRGARH: [number, number] = [67.62, 29.38];         // eras.json timeline "Mehrgarh" lon/lat
const FA_HIEN: [number, number] = [80.22, 6.67];           // Fa-Hien Lena cave, Kalutara district, Sri Lanka
const CHERRAPUNJI: [number, number] = [91.73, 25.27];      // Cherrapunji (Sohra), East Khasi Hills, Meghalaya
const CHAGAI: [number, number] = [62.785, 28.777];         // facts.json #1 ref hex (Chagai, Balochistan)
const TRASHIYANGTSE: [number, number] = [91.5, 27.61];     // eastern Bhutan, where Thangtong Gyalpo's bridges stood
const MUSTANG: [number, number] = [83.91, 28.93];          // Mustang Caves, Nepal (Wikipedia coord 28°55′48″N 83°54′36″E)
const KOLLUR: [number, number] = [80.033, 16.717];         // Kollur Mine, Krishna river, Andhra Pradesh (Wikipedia coord)
const WOOTZ: [number, number] = [79.3, 9.4];               // framing: South India and Sri Lanka together (no claim attached)
const MOHENJO_DARO: [number, number] = [68.138, 27.329];   // wonders.json "Mohenjo-daro"
const BHIMBETKA: [number, number] = [77.614, 22.939];      // wonders.json "Bhimbetka rock shelters"
const DHOLAVIRA: [number, number] = [70.217, 23.886];      // wonders.json "Dholavira"

export const VARIANTS_A: IntroVariant[] = [
  // ───────────────────────────────────────────────────────────────── 1. one surprise for every nation
  // (the drift prologue ends on "You think you know this land?", so this film opens on its own line)
  {
    id: 'seven-nations',
    name: 'Seven nations, seven surprises',
    music: 'intro-jalandhar',
    scenes: [
      { kind: 'title', text: 'Seven nations. Seven surprises.', hit: 'tick', ms: 2400 },
      // https://en.wikipedia.org/wiki/Pakicetus — "meaning 'whale from Pakistan'… about 48.5 million years ago…
      // most palaeontologists regard it as the most basal whale"; first skull found west of Islamabad (hedge: "oldest known")
      { kind: 'fact', kicker: 'Pakistan · 48 million years ago', text: 'The oldest known whale walked here.',
        at: { city: 'Islamabad' }, hit: 'boom', ms: 4650 },
      // https://en.wikipedia.org/wiki/Neville_Chamberlain_(police_officer) — "credited with having invented the game of
      // snooker while serving in Jubbulpore (Jabalpur), India, in 1875" in the officers' mess (accepted by the governing body)
      { kind: 'fact', kicker: 'India · Jabalpur, 1875', text: 'Snooker was invented here.', sub: 'By British officers.',
        at: { city: 'Jabalpur', zoom: 1.4 }, ms: 4300 },
      // https://en.wikipedia.org/wiki/Fazlur_Rahman_Khan — born in Dhaka; "designer of the Sears Tower… the tallest
      // building in the world from 1973 until 1998"
      { kind: 'fact', kicker: 'Bangladesh', text: 'A Dhaka-born engineer designed the Sears Tower.', sub: 'Tallest on Earth, 1973–98.',
        at: { city: 'Dhaka' }, hit: 'boom', ms: 4950 },
      // https://en.wikipedia.org/wiki/Vikram_Samvat — "an official calendar of Nepal… a civil calendar for general use";
      // "usually 57 years ahead of the Gregorian calendar, except… January to March/April, when it is ahead by 56"
      { kind: 'fact', kicker: 'Nepal', text: 'Its calendar runs about 57 years ahead.',
        at: { city: 'Kathmandu' }, ms: 3700 },
      // https://en.wikipedia.org/wiki/Suspension_bridge — "In 1433, Gyalpo built eight bridges in eastern Bhutan"
      // (iron chains); "The first iron chain suspension bridge in the Western world was the Jacob's Creek Bridge (1801)"
      { kind: 'fact', kicker: 'Bhutan · 1433', text: 'Iron-chain bridges.', sub: "The West's first came in 1801.",
        at: { lonlat: TRASHIYANGTSE, zoom: 1.4 }, hit: 'boom', ms: 4300 },
      // https://en.wikipedia.org/wiki/The_Three_Princes_of_Serendip — "Serendip is the Classical Persian name for Sri
      // Lanka"; https://en.wikipedia.org/wiki/Serendipity (Walpole coined the word from the tale, 1754)
      { kind: 'fact', kicker: 'Sri Lanka', text: "'Serendipity' comes from this island's old name.",
        at: { country: 'LKA' }, ms: 4000 },
      // https://en.wikipedia.org/wiki/Atoll — "The word atoll comes from the Dhivehi word atholhu… spoken in the Maldives"
      { kind: 'fact', kicker: 'Maldives', text: "'Atoll' is a Maldivian word.", sub: 'From Dhivehi atholhu.',
        at: { country: 'MDV' }, hit: 'shimmer', ms: 4000 },
      { kind: 'cta', kicker: 'Your turn', text: 'Find your city.', ms: 2700 },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 2. the highest mountains on Earth
  {
    id: 'roof-of-the-world',
    name: 'The roof of the world',
    music: 'intro-naraina',
    scenes: [
      { kind: 'title', text: 'Look up.', hit: 'tick', ms: 1800 },
      // lenses.json "elevation"
      { kind: 'lens', lens: 'elevation', kicker: 'Himalaya · Karakoram', text: 'The roof of the world.',
        at: { lonlat: HIMALAYA, zoom: 0.6, tilt: true }, ms: 3400 },
      // facts.json #20 "14 summits above 8,000 m, all in the Himalaya and Karakoram"; encyclopedia.json mountains
      // "Highest peaks" lists 14 above 8,000 m; https://en.wikipedia.org/wiki/Eight-thousander (all 14 are in these ranges)
      { kind: 'fact', kicker: "All of Earth's", count: { to: 14 }, text: 'peaks above 8,000 m',
        at: { lonlat: HIMALAYA, zoom: 0.8, tilt: true }, ms: 3700 },
      // facts.json #19 Everest 8,849 m; https://en.wikipedia.org/wiki/Radhanath_Sikdar — "the first person to calculate
      // the height of Mount Everest, in 1852"
      { kind: 'fact', kicker: 'Nepal · Everest', count: { to: 8849, suffix: ' m' }, text: 'the highest point on Earth',
        sub: 'Radhanath Sikdar calculated it first, in 1852.', at: { lonlat: EVEREST, zoom: 2.2, tilt: true }, hit: 'braam', ms: 6300 },
      // https://en.wikipedia.org/wiki/Mount_Everest#Geology — limestone from near the summit holds "finely fragmented
      // remains of trilobites, crinoids, and ostracods" (hedge: tiny fragments)
      { kind: 'fact', kicker: 'Near the summit', text: 'Tiny fossils of sea creatures.', sub: "Everest's top was once seabed.",
        at: { lonlat: EVEREST, zoom: 2.6, tilt: true }, hit: 'shimmer', ms: 5300 },
      // facts.json #23 Gangkhar Puensum (7,570 m), no recorded ascent; https://en.wikipedia.org/wiki/Gangkhar_Puensum —
      // "the highest mountain in Bhutan and the highest unclimbed mountain in the world"
      { kind: 'fact', kicker: 'Bhutan · Gangkhar Puensum', count: { to: 7570, suffix: ' m' }, text: 'the highest mountain never climbed',
        at: { lonlat: GANGKHAR, zoom: 2.2, tilt: true }, hit: 'braam', ms: 4400 },
      // cityinfo.json Malé elevation_m = 2.4; https://en.wikipedia.org/wiki/Maldives — "highest natural point of only
      // 2.4 metres… making it the world's lowest-lying country"
      { kind: 'fact', kicker: 'The Maldives', text: 'The lowest country on Earth.', sub: 'Malé: 2.4 m above the sea.',
        at: { city: 'Malé', zoom: 1.4 }, hit: 'boom', ms: 5300 },
      { kind: 'cta', kicker: 'Your turn', text: 'How high is your city?', ms: 3400 },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 3. history, played backwards
  // The year counter falls from 2024 through the history snapshots to 2200 BCE, then the deep end is told on cards:
  // the Indus cities, Mehrgarh's first farmers, the bows of Fa-Hien Lena and, deepest, Bhimbetka. The hand-over (cta)
  // resets the map to today, so there is no sweep back.
  {
    id: 'rewind',
    name: 'Rewind: 2024 to the first people',
    music: 'intro-dhaka',
    scenes: [
      { kind: 'title', text: 'Now play it backwards.', hit: 'tick', ms: 2400 },
      // eras.json years 2024 → 250 BCE (29 snapshots); label 1700 Mughal Empire
      { kind: 'history', from: 2024, to: -250, dwell: 80, kicker: 'Rewind', text: 'Back past the Mughals.' },
      // facts.json #124 Maurya Empire 86% in 250 BCE, its largest extent (the history legend shows 86% too);
      // eras.json polity "Maurya Empire" capital "Pataliputra (Patna)"
      { kind: 'fact', kicker: '250 BCE · The Mauryas', count: { to: 86, suffix: '%' }, text: 'of this land, at their height',
        at: { city: 'Patna' }, hit: 'boom', ms: 4650 },
      // eras.json years -250 → -320 (Macedonian Empire) → -500 → -1000 → -2200 (Indus Valley)
      { kind: 'history', from: -250, to: -2200, dwell: 235, kicker: 'Deeper', text: 'Past Alexander.' },
      // eras.json timeline "Mature Harappan cities" (2600–1900 BCE): "Mohenjo-daro, Harappa… have planned streets, drains and
      // granaries; its script remains undeciphered"; polity "Indus Valley (Harappan) Civilisation" (baked-brick drains);
      // https://en.wikipedia.org/wiki/Indus_Valley_Civilisation ("the Indus script has remained undeciphered")
      { kind: 'fact', kicker: '2600 BCE · Mohenjo-daro, Harappa', text: 'Planned streets. Brick drains.', sub: 'A script nobody can read.',
        at: { lonlat: MOHENJO_DARO, zoom: 1.6, tilt: true }, hit: 'boom', ms: 5300 },
      // eras.json timeline "Mehrgarh: early farming village" (c. 7000 BCE, "one of the earliest known farming and herding
      // settlements in South Asia"); https://en.wikipedia.org/wiki/Cotton — the earliest cotton in the Old World: mineralised
      // thread in copper beads at Mehrgarh, "dated to the sixth millennium BC" (hence "later")
      { kind: 'fact', kicker: '7000 BCE · Mehrgarh', text: "Among South Asia's first farmers.", sub: "Later, the Old World's oldest known cotton.",
        at: { lonlat: MEHRGARH, zoom: 1.8 }, hit: 'tick', ms: 5900 },
      // https://en.wikipedia.org/wiki/Fa_Hien_Cave — "occupants of the Fa-Hien Lena cave had developed bow and arrow technology
      // 48,000 BP. This is the oldest use of this technology outside of Africa" (as of the 2020 study)
      { kind: 'fact', kicker: 'Sri Lanka', count: { to: 48000, suffix: ' years ago' }, text: 'the oldest bows outside Africa',
        at: { lonlat: FA_HIEN, zoom: 2, tilt: true }, hit: 'boom', ms: 4300 },
      // https://en.wikipedia.org/wiki/Bhimbetka_rock_shelters — "At least some of the shelters were inhabited more than 100,000
      // years ago"; encyclopedia.json wonders "Bhimbetka rock shelters" (World Heritage, Madhya Pradesh)
      { kind: 'fact', kicker: 'The deepest point · Bhimbetka', count: { to: 100000, suffix: '+ years ago' }, text: 'people sheltered here',
        at: { lonlat: BHIMBETKA, zoom: 2, tilt: true }, hit: 'braam', ms: 4300 },
      { kind: 'cta', kicker: 'Your turn', text: 'Rewind your city.', ms: 2700 },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 4. the monsoon
  {
    id: 'monsoon',
    name: 'The monsoon',
    music: 'intro-vadodara',
    scenes: [
      // facts.json #18 "In January, 5,852 of 13,141 land hexes get less than 10 mm of rain" (45%)
      { kind: 'title', kicker: 'January', text: 'First, the land goes dry.', hit: 'tick', ms: 3100 },
      // monsoon.json monthly normals, May to September
      { kind: 'monsoon', kicker: 'The monsoon', text: 'It sweeps in, month by month.', from: 5, to: 9, ms: 4000, hit: 'braam' },
      // facts.json #14 "71% of the year's rain falls in just four months, June to September"
      { kind: 'fact', kicker: 'In just four months', count: { to: 71, suffix: '%' }, text: "of a whole year's rain",
        at: { home: true }, ms: 4400 },
      // https://en.wikipedia.org/wiki/Cherrapunji — "still holds the all-time record for the most rainfall in a calendar
      // month and in a year… 9,300 millimetres in July 1861 and 26,461 millimetres" from August 1860 to July 1861
      // (replaces the smoothed 7,283 mm map average, which understated the real gauges)
      { kind: 'fact', kicker: 'Cherrapunji · 1860–61', count: { to: 26461, suffix: ' mm' }, text: 'of rain in 12 months',
        sub: 'Still the world record.', at: { lonlat: CHERRAPUNJI, zoom: 1.8, tilt: true }, hit: 'boom', ms: 5300 },
      // facts.json #1 "The driest hex in the seven countries gets just 43 mm of rain a year, in Chagai (Balochistan, Pakistan)"
      { kind: 'fact', kicker: 'Chagai · Balochistan', count: { to: 43, suffix: ' mm' }, text: 'in a whole year',
        at: { lonlat: CHAGAI, zoom: 1.4 }, ms: 3700 },
      { kind: 'fly', to: { country: 'LKA' }, ms: 900 },
      // facts.json #16 "only 735 hexes peak between November and February — mostly in southeast India and Sri Lanka,
      // watered by the northeast monsoon"
      { kind: 'monsoon', kicker: 'Sri Lanka', text: 'A second monsoon, from the northeast.', from: 10, to: 12, ms: 3700 },
      // https://en.wikipedia.org/wiki/Ganges_Delta — "the world's largest river delta"; encyclopedia.json mountains
      // "Great rivers": Jamuna (Brahmaputra) → Padma (Ganges) → Lower Meghna → Bay of Bengal
      { kind: 'fact', kicker: 'Bangladesh', text: "Earth's biggest delta.", sub: 'Three great rivers meet the sea.',
        at: { country: 'BGD', tilt: true }, hit: 'whoosh', ms: 4400 },
      { kind: 'cta', kicker: 'Your turn', text: 'When does the rain reach you?', ms: 3700 },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 5. the oldest living cities
  // Spine: reverence and mystery. Music: intro-wonders (Hidden Wonders, 76 bpm, bar 3.2 s). Its bass and drums drop out
  // for four bars (santur and strings alone) right as the film starts, and come back on the bar line ~12.8 s later. The quiet
  // holds a black card, a living 2,300-year-old tree, a mystery and a second, silent black card; the oldest city surfaces
  // as the bass returns. Every scene is cut to whole bars (the burst to half bars).
  {
    id: 'ancient-cities',
    name: 'The oldest living cities',
    music: 'intro-wonders',
    scenes: [
      // https://en.wikipedia.org/wiki/Jaya_Sri_Maha_Bodhi — "In 288 BC… Tissa planted the branch of the Bodhi tree in his Royal
      // Park in Anuradhapura"; "At more than 2,300 years old, it is the oldest living human-planted tree in the world with a
      // known planting date" (the date comes from the Mahavamsa chronicle: hence "with a known date"; facts-history lk-bodhi)
      { kind: 'title', kicker: 'Sri Lanka, 288 BCE', text: 'Someone planted a tree.', hit: 'braam', ms: 3200 },
      { kind: 'fact', kicker: 'Anuradhapura', text: 'It is still alive.', sub: 'The oldest planted tree with a known date.',
        at: { city: 'Anuradhapura', zoom: 2.4, tilt: true }, ms: 3200 },
      // https://en.wikipedia.org/wiki/Mustang_Caves — "some 10,000 man-made caves dug into the sides of valleys in the Mustang
      // District of Nepal"; "no one has yet understood who built the caves and why they were built"
      { kind: 'fact', kicker: 'Nepal · Mustang', count: { to: 10000 }, text: 'caves cut into cliffs', sub: 'No one knows who, or why.',
        at: { lonlat: MUSTANG, zoom: 2.2, tilt: true }, ms: 3200 },
      // the held silence: black, no hit, the music down to santur and strings
      { kind: 'title', text: 'Now go deeper.', hit: 'none', ms: 3200 },
      // https://en.wikipedia.org/wiki/Great_Bath,_Mohenjo-daro — "is called the 'earliest public water tank of the ancient
      // world'"; facts-history pk-greatbath: built around 2500 BCE (hedge: "called the earliest"); wonders.json "Mohenjo-daro".
      // Lands on the bass's return; the boom comes with the number.
      { kind: 'fact', kicker: 'Pakistan · Mohenjo-daro', count: { to: 4500, suffix: ' years ago' }, text: 'they built the Great Bath',
        sub: "Called the ancient world's earliest public water tank.", at: { lonlat: MOHENJO_DARO, zoom: 2.2, tilt: true }, hit: 'boom', ms: 6400 },
      // https://en.wikipedia.org/wiki/Dholavira — a Harappan city in the Rann of Kutch; "The reservoirs are cut through stone
      // vertically"; its check dams were built "to capture and store monsoon water, enabling the civilization to thrive within
      // the arid environment of Khadir Island"; wonders.json "Dholavira"
      { kind: 'fact', kicker: 'India · Dholavira', text: 'A desert city that stored the monsoon.',
        at: { lonlat: DHOLAVIRA, zoom: 1.8, tilt: true }, ms: 3200 },
      // lenses.json "city_age" (founding year of the city working each place)
      { kind: 'lens', lens: 'city_age', kicker: 'Every city, by age', text: 'Some never died.', at: { home: true }, hit: 'whoosh', ms: 2700 },
      // the rush: youngest to oldest, one every half bar, ending on the oldest
      { kind: 'burst', beatMs: 1600, hit: 'boom', facts: [
        // cityinfo.json Malé founded_text "5th century"
        { text: 'Malé: 1,500 years', sub: 'Maldives', at: { city: 'Malé', zoom: 1.6 } },
        // cityinfo.json Bogura founded_text "3rd century BCE (identified with Pundranagara/Mahasthangarh, capital of Pundravardhana)"
        { text: 'Bogura: 2,300 years', sub: 'Bangladesh', at: { city: 'Bogura', zoom: 1.6 } },
        // cityinfo.json Varanasi founded_text "c. 800 BCE (artefacts from excavations in the city)"
        { text: 'Varanasi: 2,800 years', sub: 'India', at: { city: 'Varanasi', zoom: 1.6 } },
        // cityinfo.json Multan founded_text "c. 3000 BCE (early Harappan sites around the city, Wikipedia infobox 'Settled')";
        // facts.json "Multan reaches back furthest: c. 3000 BCE"
        { text: 'Multan: 5,000 years', sub: 'Pakistan · and still busy', at: { city: 'Multan', zoom: 1.6 } },
      ] },
      { kind: 'cta', kicker: 'Some cities never died', text: 'Is yours one of them?', ms: 3400 },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 6. firsts the world forgot
  // Spine: disbelief and rush. A burst of modern firsts on the beat, then famous things traced back to where they began,
  // each further back in time: a 17th-century diamond, ancient steel, a held black card, and 7,500 years. Music:
  // intro-naraina (81 bpm, bar 2.97 s): the full groove under the burst and the cards, a one-bar break (near silence) under
  // the black card, and the oldest first lands on the bass's return.
  {
    id: 'firsts-and-wonders',
    name: 'Firsts and wonders: what began here',
    music: 'intro-naraina',
    scenes: [
      { kind: 'title', text: 'Who did it first?', hit: 'braam', ms: 2900 },
      // one every half bar, hopping north to south (wide shots, so each place is on screen as its line lands)
      { kind: 'burst', beatMs: 1480, hit: 'boom', facts: [
        // https://en.wikipedia.org/wiki/Postage_stamps_and_postal_history_of_Bhutan — "1973… Record Stamps or Talking Stamps,
        // which could be played as a gramophone record, playing Bhutanese folk songs"
        { text: 'Stamps that play music', sub: 'Bhutan, 1973', at: { city: 'Thimphu', zoom: 1.1 } },
        // https://en.wikipedia.org/wiki/Jagadish_Chandra_Bose — born in Mymensingh ("now part of Bangladesh"); "the first to
        // use semiconductor junctions to detect radio waves" (facts-history bd-jcbose)
        { text: 'Semiconductors, first used for radio', sub: 'J. C. Bose, born in Mymensingh', at: { city: 'Mymensingh', zoom: 1.1 } },
        // https://en.wikipedia.org/wiki/Waldemar_Haffkine — "recognized as the first microbiologist who developed and used
        // vaccines against… bubonic plague"; made at Grant Medical College, Bombay, self-tested 10 January 1897
        { text: 'The first plague vaccine', sub: 'Mumbai, 1897', at: { city: 'Mumbai', zoom: 1.1 } },
        // encyclopedia.json history 1960 "World's first woman prime minister: Sirimavo Bandaranaike… Ceylon"
        { text: 'First woman prime minister', sub: 'Sri Lanka, 1960', at: { city: 'Colombo', zoom: 1.1 } },
        // https://en.wikipedia.org/wiki/Mohamed_Nasheed — "the world's first underwater cabinet meeting on 17 October 2009"
        { text: 'A cabinet meeting underwater', sub: 'Maldives, 2009', at: { city: 'Malé', zoom: 1.1 } },
      ] },
      // https://en.wikipedia.org/wiki/Hope_Diamond — "It was extracted in the 17th century from the Kollur Mine in Andhra
      // Pradesh, India"; https://en.wikipedia.org/wiki/Diamond — "Diamonds are thought to have been first recognized and mined
      // in India" (hence "probably"); Kollur Mine coord 16°43′N 80°02′E (https://en.wikipedia.org/wiki/Kollur_Mine)
      { kind: 'fact', kicker: 'The Hope diamond', text: 'It was dug up here.', sub: 'Kollur, 1600s. Diamonds were probably first mined in India.',
        at: { lonlat: KOLLUR, zoom: 1.8, tilt: true }, hit: 'boom', ms: 4450 },
      // https://en.wikipedia.org/wiki/Damascus_steel — "Originally, it came from India and Sri Lanka, where the steel-making
      // techniques used were first developed"; https://en.wikipedia.org/wiki/Wootz_steel ("made in… Tamilnadu and Sri Lanka")
      { kind: 'fact', kicker: 'Damascus steel', text: 'It was born here.', sub: 'As wootz, from South India and Sri Lanka.',
        at: { lonlat: WOOTZ, zoom: 1.1, tilt: true }, hit: 'boom', ms: 5190 },
      // the held silence: the music breaks for a bar under the black
      { kind: 'title', text: 'Further back.', hit: 'none', ms: 2970 },
      // https://en.wikipedia.org/wiki/Mehrgarh — "eleven drilled molar crowns from nine adults discovered in a Neolithic graveyard
      // in Pakistan that dates from 7,500 to 9,000 years ago" (Nature, 2006: "the oldest… evidence for the drilling of human
      // teeth in vivo"); facts.json "evidence of drilled teeth (early dentistry)". 7,500+ is the safe floor of that range.
      { kind: 'fact', kicker: "The dentist's drill", count: { to: 7500, suffix: '+ years ago' }, text: 'teeth were drilled here',
        sub: 'Mehrgarh, Pakistan: the oldest known dentistry.', at: { lonlat: MEHRGARH, zoom: 2, tilt: true }, hit: 'boom', ms: 5930 },
      { kind: 'cta', kicker: 'Your turn', text: 'What began in your city?', ms: 3000 },
    ],
  },
];
