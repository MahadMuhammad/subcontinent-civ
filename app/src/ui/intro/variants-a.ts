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

  // ───────────────────────────────────────────────────────────────── 2. the roof of the world
  // Music: intro-summit (Jalandhar, beats 68–148; the film starts ≈ 12.4 s into it). Cut to its phrases: the groove
  // thins under Everest, falls almost silent under K2 in winter (excerpt 20.8 s), a low accent opens the black
  // "sacred" card (26.7 s), the silence is held, and the drop (32.6 s) lands with Gangkhar Puensum's 7,570 m. The
  // groove then carries the Ganga played backwards (upstream, sea → ice) to its source.
  {
    id: 'roof-of-the-world',
    name: 'The roof of the world',
    music: 'intro-summit',
    scenes: [
      // research facts-nature.json np-everest-seabed (rank 1, high; https://en.wikipedia.org/wiki/Mount_Everest#Geology):
      // the summit limestone holds fragments of trilobites and sea lilies (hedge: tiny fragments, in summit rock)
      { kind: 'title', kicker: 'Look up', text: 'The top of Everest was seabed.', hit: 'boom', ms: 3000 },
      // facts.json #19 Everest 8,849 m, on the Nepal–China border (kicker names Nepal); same np-everest-seabed fact
      { kind: 'fact', kicker: 'Nepal · Everest', count: { to: 8849, suffix: ' m' }, text: 'the highest point on Earth',
        sub: 'Fossil sea creatures lie in its summit rock.', at: { lonlat: EVEREST, zoom: 2.4, tilt: true }, hit: 'braam', ms: 5300 },
      // research facts-nature.json pk-k2-winter (high): "K2 was the last 8,000 m peak climbed in winter, finally summited
      // in January 2021… by ten Nepali climbers led by Nirmal Purja and Mingma Gyalje Sherpa"; facts.json #22 K2 8,611 m
      // (35.881 N 76.513 E; a disputed region, so named without a country). Plays in the music's near silence.
      { kind: 'fact', kicker: 'K2 · Karakoram · January 2021', text: 'Ten Nepalis climbed it in winter.',
        sub: 'The last 8,000 m peak to be climbed in winter.', at: { lonlat: [76.513, 35.881], zoom: 2.2 }, ms: 5900 },
      // research facts-nature.json bt-no-climbing (high): Bhutan has banned all mountaineering since 2003, out of respect
      // for sacred peaks. Black card on the music's low accent, held in near silence until the drop.
      { kind: 'title', kicker: 'Bhutan', text: 'Some summits are sacred.', ms: 4500 },
      // facts.json #23 Gangkhar Puensum (7,570 m), no recorded ascent; https://en.wikipedia.org/wiki/Gangkhar_Puensum —
      // "the highest unclimbed mountain in the world"; sub: bt-no-climbing (above). The count lands on the drop.
      { kind: 'fact', kicker: 'Bhutan · Gangkhar Puensum', count: { to: 7570, suffix: ' m' }, text: 'the highest mountain never climbed',
        sub: 'Bhutan bans all mountaineering, out of respect.', at: { lonlat: GANGKHAR, zoom: 2.2, tilt: true }, hit: 'braam', ms: 5000 },
      // the river played backwards, from the sea up to the ice (one place per two beats of the groove)
      { kind: 'title', text: 'Now run the Ganga backwards.', hit: 'whoosh', ms: 2200 },
      { kind: 'burst', beatMs: 1486, facts: [
        // https://en.wikipedia.org/wiki/Padma_River — the main distributary of the Ganges, its name in Bangladesh
        // (camera on the Padma near the Padma Bridge)
        { text: 'Padma · Bangladesh', sub: "The Ganga's name here", at: { lonlat: [90.26, 23.45], zoom: 1.5 } },
        // cities.json Varanasi and Haridwar, both on the Ganga (encyclopedia.json mountains "Great rivers": Ganges)
        { text: 'Varanasi', sub: 'India', at: { city: 'Varanasi', zoom: 1.7 } },
        { text: 'Haridwar', sub: 'At the foot of the Himalaya', at: { city: 'Haridwar', zoom: 1.9 } },
      ] },
      // https://en.wikipedia.org/wiki/Ganges — "The Bhagirathi rises at the foot of Gangotri Glacier at Gomukh, at an
      // elevation of 4,356 m"; "the Bhagirathi, which is considered the source stream in Hindu mythology" (hedge kept:
      // "in Hindu tradition"; hydrologically the Alaknanda is longer); features.json natural "Gomukh" (glacier);
      // https://en.wikipedia.org/wiki/Gangotri_Glacier — "a traditional Hindu pilgrimage site"; Ganges article: "a lifeline
      // to hundreds of millions of people who live in its basin"
      { kind: 'fact', kicker: 'Gomukh · Gangotri Glacier', count: { to: 4356, suffix: ' m' }, text: 'Here the Ganga leaves the ice.',
        sub: 'Its source in Hindu tradition. A lifeline to hundreds of millions.', at: { lonlat: [79.082, 30.926], zoom: 2.6, tilt: true }, hit: 'boom', ms: 5800 },
      // lenses.json "elevation" (every place's height above the sea; the place panel shows it)
      { kind: 'cta', kicker: 'From summit to sea', text: 'How high is your city?', ms: 3400 },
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
