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
const PANDUA: [number, number] = [88.17, 25.14];           // Pandua, capital of the Bengal Sultanate in 1414
const MOHENJO_DARO: [number, number] = [68.138, 27.329];   // wonders.json "Mohenjo-daro"
const BHIMBETKA: [number, number] = [77.614, 22.939];      // wonders.json "Bhimbetka rock shelters"
const DHOLAVIRA: [number, number] = [70.217, 23.886];      // wonders.json "Dholavira"

export const VARIANTS_A: IntroVariant[] = [
  // ───────────────────────────────────────────────────────────────── 1. one moment of pride for every nation
  // (the drift prologue ends on "You think you know this land?"; this film answers: giants, every one.) A record for each
  // nation on the groove, the camera crossing the map, three of them in a rush on the beat; then the music falls away
  // under one held black card (intro-seven.mp3: Jalandhar re-cut so its breakdown lands here, see
  // trailer/make_intro_recuts.py) and the holiest moment, a tree planted 2,300 years ago and still alive, comes in on
  // the re-entry. Every nation gets its own line.
  {
    id: 'seven-nations',
    name: 'Seven nations: giants, every one',
    music: 'intro-seven',
    scenes: [
      { kind: 'title', kicker: 'Seven nations', text: 'Giants, every one.', ms: 2100 },
      // https://en.wikipedia.org/wiki/2024_Indian_general_election — "For the 2024 election, 968 million people were
      // eligible to vote"; "This was the largest-ever election" (scratchpad reviews2 facts-history in-election, high)
      { kind: 'fact', kicker: 'India · 2024', count: { to: 968, suffix: ' million' }, text: 'voters. One election.',
        sub: 'The largest election ever held.', at: { country: 'IND', tilt: true }, hit: 'boom', ms: 4450 },
      // https://en.wikipedia.org/wiki/Edhi_Foundation — founded by Abdul Sattar Edhi in 1951; a Guinness World Record since
      // 1997 as the "largest volunteer ambulance service" (facts-nature pk-edhi, high)
      { kind: 'fact', kicker: 'Pakistan · Karachi', text: "World's largest volunteer ambulance service.",
        sub: 'Started by Abdul Sattar Edhi.', at: { city: 'Karachi', zoom: 1.6 }, ms: 4350 },
      // https://en.wikipedia.org/wiki/Kami_Rita — "on 17 May 2026 … scaling Everest for the 32nd time"; the record holder
      // since May 2018 (facts-nature np-kami-rita, high; true as of May 2026)
      { kind: 'fact', kicker: 'Nepal · Kami Rita Sherpa', count: { to: 32 }, text: 'times atop Everest. A record.',
        at: { country: 'NPL' }, hit: 'boom', ms: 4100 },
      // the rush: one nation per eight beats of the groove (2.97 s), the camera jumping east, then far south-west
      { kind: 'burst', beatMs: 2970, hit: 'whoosh', facts: [
        // https://en.wikipedia.org/wiki/Gross_National_Happiness — the 4th King, Jigme Singye Wangchuck, "in 1972" declared it
        // "more important than Gross Domestic Product" (facts-history bt-gnh, high)
        { text: 'Bhutan put happiness first.', sub: 'Since 1972', at: { country: 'BTN' } },
        // https://en.wikipedia.org/wiki/Fazlur_Rahman_Khan — born in Dhaka; "designer of the Sears Tower… the tallest building
        // in the world from 1973 until 1998" (facts-history bd-fazlur, high)
        { text: "Designed the world's tallest building.", sub: 'Fazlur Khan, Dhaka-born', at: { city: 'Dhaka', zoom: 1.6 } },
        // https://en.wikipedia.org/wiki/Atoll — "The word atoll comes from the Dhivehi word atholhu" (facts-history mv-atoll, high)
        { text: "'Atoll' is a Maldivian word.", sub: 'From Dhivehi atholhu', at: { country: 'MDV' } },
      ] },
      // the held black beat, in the music's near silence, before the holiest moment. https://en.wikipedia.org/wiki/Bodhi_tree
      // and https://en.wikipedia.org/wiki/Jaya_Sri_Maha_Bodhi — planted in 288 BCE (the date is from the Mahavamsa chronicle),
      // "the oldest living human-planted tree in the world with a known planting date" (facts-nature lk-bodhi-tree, high);
      // 288 BCE to 2026 CE is 2,313 years
      { kind: 'title', kicker: 'Sri Lanka · 288 BCE', text: 'Someone planted a sacred fig.', ms: 4600 },
      { kind: 'fact', kicker: 'Anuradhapura', count: { to: 2313, suffix: ' years' }, text: 'and still alive.',
        sub: 'The oldest planted tree with a known date.', at: { city: 'Anuradhapura', zoom: 1.6, tilt: true }, hit: 'braam', ms: 5200 },
      { kind: 'cta', kicker: 'One of them is yours', text: 'Find your city.', ms: 3100 },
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
  // The spine is black screens and the land's whole life running backwards. Two black cards pose the riddle over the
  // music's breakdown (intro-rewind.mp3: Jalandhar re-cut so its breakdown starts as the film does, see
  // trailer/make_intro_recuts.py); the year counter runs back from 2024 in near silence and speeds up; THE MAURYAS
  // land on the music's re-entry. Then deeper: the counter rolls on to the Indus cities, and past the oldest year the
  // map can show, every older stop is a held black card with its age before the land comes back at that place.
  // The hand-over (cta) resets the map to today.
  {
    id: 'rewind',
    name: "Rewind: the land's whole life, backwards",
    music: 'intro-rewind',
    scenes: [
      // facts.json #124 "At its largest extent in our snapshots (250 BCE), the Maurya Empire covered 86% of the land
      // hexes of today's seven countries"; the British Raj came later (#123: 92% in 1946), hence "before the British"
      { kind: 'title', text: 'Before the British…', ms: 1900 },
      { kind: 'title', kicker: 'One empire ruled', text: '86% of this land.', ms: 2800 },
      // eras.json years 2024 → 1700 (12 snapshots: independence, the Raj, the Company, the Marathas, the Mughals)
      { kind: 'history', from: 2024, to: 1700, dwell: 220, kicker: 'Rewind', text: 'Past the British.' },
      // eras.json years 1700 → 250 BCE (18 snapshots: the Mughals, the Sultanate, the Cholas, the Guptas, the Kushans)
      { kind: 'history', from: 1700, to: -250, dwell: 100, kicker: 'Faster', text: 'Past the Mughals.' },
      // facts.json #124 (above); eras.json polity "Maurya Empire", capital "Pataliputra (Patna)". The map shows the
      // whole empire at once (home view), so the 86% is seen, not just read.
      { kind: 'fact', kicker: '250 BCE · One empire', count: { to: 86, suffix: '%' }, text: 'The Mauryas.',
        sub: "Ruled from Pataliputra, today's Patna.", at: { home: true }, hit: 'boom', ms: 4600 },
      // eras.json years -250 → -320 (Macedonian Empire) → -500 → -1000 → -2200 (Indus Valley (Harappan) Civilisation)
      { kind: 'history', from: -250, to: -2200, dwell: 300, kicker: 'Deeper', text: 'Past Alexander.' },
      // https://en.wikipedia.org/wiki/Mohenjo-daro — "was built around 2500 BCE" (≈ 4,500 years ago); "Waste water was
      // channeled to covered drains that lined the major streets"; "the script has not been deciphered yet";
      // eras.json timeline "Mature Harappan cities" (Mohenjo-daro, Harappa: planned streets, drains; script undeciphered)
      { kind: 'fact', kicker: 'Mohenjo-daro · Harappa', count: { to: 4500, suffix: ' years ago' }, text: 'Planned cities. Covered drains.',
        sub: 'Their script is unread.', at: { country: 'PAK', tilt: true }, hit: 'boom', ms: 4700 },
      // https://en.wikipedia.org/wiki/Mehrgarh — "a small farming village dated from 7000 BCE or 5250 BCE" (both are over
      // 7,000 years ago); "one of the earliest known sites" in South Asia "showing evidence of farming and herding";
      // Nature (2006), quoted there: the "oldest (and first early Neolithic) evidence for the drilling of human teeth",
      // "evidence for a long tradition of a type of proto-dentistry in early farming culture" (hence "early dentists")
      // (no black card here: the Indus map stays on and the camera moves a little west, to an older place)
      { kind: 'fact', kicker: 'Mehrgarh, Pakistan · 7,000+ years ago', text: 'Early farmers. Early dentists.',
        at: { lonlat: MEHRGARH, zoom: 1.3 }, ms: 3700 },
      // https://en.wikipedia.org/wiki/Fa_Hien_Cave — "occupants of the Fa-Hien Lena cave had developed bow and arrow technology
      // 48,000 BP. This is the oldest use of this technology outside of Africa" (as of the 2020 study: "oldest known")
      { kind: 'title', text: '48,000 years ago.', ms: 1500 },
      { kind: 'fact', kicker: 'Sri Lanka · Fa-Hien Lena', text: 'The oldest known bows outside Africa.',
        at: { lonlat: FA_HIEN, zoom: 1.8, tilt: true }, ms: 3700 },
      // https://en.wikipedia.org/wiki/Bhimbetka_rock_shelters — "At least some of the shelters were inhabited more than 100,000
      // years ago"; its paintings are later ("the earliest are dated to 10,000 BCE"); wonders.json "Bhimbetka rock shelters"
      { kind: 'title', kicker: 'The deepest point', text: '100,000 years ago.', hit: 'braam', ms: 2200 },
      { kind: 'fact', kicker: 'India · Bhimbetka', text: 'People sheltered in these rocks.', sub: 'Later, they painted them.',
        at: { lonlat: BHIMBETKA, zoom: 1.8, tilt: true }, ms: 4050 },
      { kind: 'cta', kicker: 'Your land saw it all', text: 'Rewind your own city.', ms: 3400 },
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
  {
    id: 'ancient-cities',
    name: 'The oldest living cities',
    music: 'intro-discovery',
    scenes: [
      { kind: 'title', text: 'Some cities never died.', hit: 'braam', ms: 2400 },
      // lenses.json "city_age"; cityinfo.json age / founded_year
      { kind: 'lens', lens: 'city_age', kicker: 'Every city, by age', text: 'Thousands of years old.',
        at: { home: true }, ms: 3700 },
      // cities.json Multan.founded_year = -3000 (Wikipedia infobox "Settled"; hedged "said to be");
      // cityinfo.json age_years 5,025; https://en.wikipedia.org/wiki/Multan ("one of the oldest continuously inhabited cities")
      { kind: 'fact', kicker: 'Pakistan · Multan', text: 'Said to be 5,000 years old.', sub: 'Still busy.',
        at: { city: 'Multan' }, hit: 'boom', ms: 4300 },
      // https://en.wikipedia.org/wiki/Dholavira — a Harappan city, occupied from c. 2650 BCE, "built of stone, whereas most other
      // Harappan sites… are almost exclusively built of brick"; https://en.wikipedia.org/wiki/Indus_Valley_Civilisation — in its
      // mature phase "the civilisation had spread over an area larger than the others" (Egypt, Mesopotamia); wonders.json Dholavira
      { kind: 'fact', kicker: 'India · Dholavira', text: 'An Indus city, built in stone.', sub: "Its civilisation spread wider than Egypt's.",
        at: { lonlat: DHOLAVIRA, zoom: 1.8, tilt: true }, hit: 'boom', ms: 5600 },
      // https://en.wikipedia.org/wiki/Jetavanaramaya — 122 m, "the third tallest structure in the world (only behind the two
      // great pyramids…)" when built by King Mahasena; cities.json Anuradhapura
      { kind: 'fact', kicker: 'Sri Lanka · Anuradhapura', text: 'Once the third-tallest structure on Earth.', sub: 'Only two pyramids stood taller.',
        at: { city: 'Anuradhapura', zoom: 1.6 }, hit: 'shimmer', ms: 5600 },
      { kind: 'burst', beatMs: 3350, hit: 'riser', facts: [
        // cities.json Bogura.founded_year = -300 (cityinfo founded_text: Mahasthangarh, capital of Pundravardhana)
        { text: 'Bogura: a capital 2,300 years ago', sub: 'Bangladesh', at: { city: 'Bogura' } },
        // cities.json Kathmandu.founded_year = 185 (cityinfo founded_text: "statue of 185 CE")
        { text: 'Kathmandu: a statue dated 185 CE', sub: 'Nepal', at: { city: 'Kathmandu' } },
        // cities.json Thimphu.founded_year = 1216 (cityinfo founded_text: the first dzong on the site)
        { text: 'Thimphu began as one dzong, 1216', sub: 'Bhutan', at: { city: 'Thimphu' } },
      ] },
      { kind: 'cta', kicker: 'Your turn', text: 'How old is your city?', ms: 3350 },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 6. firsts the world forgot (new)
  {
    id: 'firsts-and-wonders',
    name: 'Firsts and wonders: what began here',
    music: 'intro-discovery',
    scenes: [
      { kind: 'title', text: 'Firsts the world forgot.', hit: 'braam', ms: 2400 },
      { kind: 'burst', beatMs: 3400, hit: 'tick', facts: [
        // https://en.wikipedia.org/wiki/Scinde_Dawk — "the first adhesive postage stamps in Asia… first issued on 1 July 1852"
        { text: "1852: Asia's first postage stamps", sub: 'Karachi', at: { city: 'Karachi' } },
        // https://en.wikipedia.org/wiki/Waldemar_Haffkine — "recognized as the first microbiologist who developed and used
        // vaccines against… bubonic plague"; built in a corridor of Grant Medical College, Bombay; self-tested 10 January 1897
        { text: '1897: the first plague vaccine', sub: 'Mumbai', at: { city: 'Mumbai' } },
        // encyclopedia.json history 1960 "World's first woman prime minister: Sirimavo Bandaranaike… Ceylon"
        { text: '1960: first woman prime minister', sub: 'Sri Lanka', at: { city: 'Colombo' } },
        // https://en.wikipedia.org/wiki/Postage_stamps_and_postal_history_of_Bhutan — "1973… Record Stamps or Talking Stamps,
        // which could be played as a gramophone record, playing Bhutanese folk songs"
        { text: '1973: stamps that play music', sub: 'Bhutan', at: { city: 'Thimphu' } },
        // https://en.wikipedia.org/wiki/Mohamed_Nasheed — "the world's first underwater cabinet meeting on 17 October 2009"
        { text: '2009: first underwater cabinet meeting', sub: 'Maldives', at: { city: 'Malé' } },
      ] },
      // https://en.wikipedia.org/wiki/Bengal_Sultanate — "the gift of an East African giraffe by Sultan Shihabuddin Bayazid
      // Shah to the Chinese emperor in 1414"; Pandua was the sultanate's capital (Bengal: today Bangladesh and West Bengal)
      { kind: 'fact', kicker: 'Bengal · 1414', text: "A giraffe, sent to China's emperor.", sub: 'From the Sultan of Bengal.',
        at: { lonlat: PANDUA, zoom: 1.4 }, hit: 'boom', ms: 5300 },
      // https://en.wikipedia.org/wiki/Araniko — born in the Kathmandu Valley, "known for building the White Stupa at the
      // Miaoying Temple in Beijing"; https://en.wikipedia.org/wiki/Miaoying_Temple — White Pagoda "built 1279", under Kublai Khan
      { kind: 'fact', kicker: 'Kathmandu Valley', text: "A Nepali built Beijing's White Stupa.", sub: 'For Kublai Khan, 1279.',
        at: { city: 'Kathmandu' }, hit: 'shimmer', ms: 5000 },
      { kind: 'cta', kicker: 'Your turn', text: 'What began in your city?', ms: 3400 },
    ],
  },
];
