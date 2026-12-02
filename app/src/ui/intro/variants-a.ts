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
  // Music: intro-monsoon (Jalandhar, beats 80-144). Its 16-beat breakdown starts as the prologue asks "You think you
  // know this land?" and carries the dry, held-breath opening (the hook card, the rains rewound to April, the black
  // "smell of first rain" card); the full band comes back on beat 112 (~23.7 s into the music, ~10.8 s into the film)
  // as the rains sweep in (braam). The facts then land on bar lines (2.97 s) and the burst steps on half-bars.
  {
    id: 'monsoon',
    name: 'The monsoon',
    music: 'intro-monsoon',
    scenes: [
      // HOOK. facts.json #44 "The seven countries are home to 1.94 billion people (WorldPop 2025)";
      // https://en.wikipedia.org/wiki/Monsoon — a monsoon is a seasonal reversal of the prevailing wind
      { kind: 'title', kicker: 'Every summer', text: 'Nearly two billion people. One wind.', hit: 'boom', ms: 2900 },
      // AWE, then the REWIND: the drenched land, then the months run back to the dry land before the rain.
      // monsoon.json monthly normals; facts.json #16 "July is the wettest month on 7,208 land hexes"
      { kind: 'monsoon', kicker: 'July', text: 'The rain at its height.', from: 7, to: 7, ms: 2200 },
      { kind: 'monsoon', kicker: 'June', text: 'Now rewind the year.', from: 6, to: 6, ms: 600 },
      { kind: 'monsoon', kicker: 'May', text: 'Now rewind the year.', from: 5, to: 5, ms: 600 },
      { kind: 'monsoon', kicker: 'April', text: 'Now rewind the year.', from: 4, to: 4, ms: 900 },
      // HOLY: a held silence on black (the music's breakdown) before the rain returns
      { kind: 'title', kicker: 'Then, one day', text: 'The smell of first rain.', ms: 3100 },
      // THE BLESSING, on the band's re-entry. monsoon.json monthly normals, May to September
      { kind: 'monsoon', kicker: 'The monsoon', text: 'And the land comes alive.', from: 5, to: 9, ms: 4280, hit: 'braam' },
      // DISBELIEF. facts.json #14 "On an average land hex, 71% of the year's rain falls in just four months, June to September"
      { kind: 'fact', kicker: 'In just four months', count: { to: 71, suffix: '%' }, text: "of the whole year's rain",
        at: { home: true }, hit: 'boom', ms: 4450 },
      // https://en.wikipedia.org/wiki/Cherrapunji — "still holds the all-time record for the most rainfall in a calendar
      // month and in a year… 26,461 millimetres" from August 1860 to July 1861 (rain gauges, not the smoothed map normals);
      // research facts-nature.json in-cherrapunji (high). Cherrapunji (Sohra), East Khasi Hills, Meghalaya
      { kind: 'fact', kicker: 'Cherrapunji · 1860–61', count: { to: 26461, suffix: ' mm' }, text: 'of rain in 12 months',
        sub: 'A world record that still stands.', at: { lonlat: CHERRAPUNJI, zoom: 1.3, tilt: true }, hit: 'boom', ms: 4460 },
      // RUSH: one fact per half-bar, the camera crossing the land
      {
        kind: 'burst', beatMs: 1486, hit: 'whoosh',
        facts: [
          // https://en.wikipedia.org/wiki/Monsoon_of_South_Asia — "The Himalayas play more than the role of orographic barriers
          // for the monsoon. They also help confine it to the subcontinent." (central Nepal Himalaya, 85.3 E 28.1 N)
          { text: 'The Himalayas hold it in', sub: 'Nepal · Bhutan · India', at: { lonlat: [85.3, 28.1], zoom: 1.0 } },
          // https://en.wikipedia.org/wiki/Ganges_Delta — "the world's largest river delta"; research bd-delta (high)
          { text: "Earth's largest delta fills", sub: 'Bangladesh', at: { country: 'BGD' } },
          // facts.json #16 "only 735 hexes peak between November and February — mostly in southeast India and Sri Lanka,
          // watered by the northeast monsoon"
          { text: 'Sri Lanka gets two', sub: 'A second monsoon blows from the northeast.', at: { country: 'LKA' } },
          // research facts-history.json lk-windsteel (high): "Ancient Sri Lankans smelted iron in hilltop furnaces blown by
          // the monsoon wind… from about 300 BCE… the steel was traded" (https://en.wikipedia.org/wiki/Ferrous_metallurgy;
          // the excavated site at Samanalawewa, 80.67 E 6.68 N)
          { text: 'Its wind once forged steel', sub: 'Hilltop furnaces, over 2,000 years ago', at: { lonlat: [80.67, 6.68], zoom: 1.5 } },
        ],
      },
      // PRIDE, the callback to the smell. https://en.wikipedia.org/wiki/Mitti_attar (Kannauj Perfume) — "soil is used for a
      // monsoon variety, called Mitti attar. The smell of Mitti attar resembles petrichor, the loamy smell of a first rain."
      // Kannauj, Uttar Pradesh (79.92 E, 27.06 N)
      { kind: 'fact', kicker: 'Kannauj, India', text: 'They bottle that smell.', sub: 'Mitti attar: a perfume that smells of first rain.',
        at: { lonlat: [79.92, 27.06], zoom: 1.0 }, ms: 3300 },
      { kind: 'cta', kicker: 'Your turn', text: 'When does the rain reach you?', ms: 3400 },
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
