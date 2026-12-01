// Intro films, set A: five short self-running films (about 30 s each) that drive the real map.
// Every on-screen fact is backed by app/public/data; the file and field are cited beside each scene.
// A few lines also compare a figure with general knowledge (Australia's population, London's rain, the 14
// peaks above 8,000 m on Earth, the size of the Ganges–Brahmaputra delta, the founding of Rome); each is
// marked "general knowledge" below.
// The check script (scratchpad variants-a/check.mjs) tests every city, lens, year, country and number here
// against the data.
import type { IntroVariant } from './types';

// places that are not cities (lon, lat; each checked against the hex the data file points to)
const EVEREST: [number, number] = [86.925, 27.988];        // wonders.json "Mount Everest" (hex 8_52)
const K2: [number, number] = [76.513, 35.881];             // wonders.json "K2" (hex -68_103)
const KANGCHENJUNGA: [number, number] = [88.147, 27.703];  // wonders.json "Kanchenjunga" (hex 14_51)
const ANNAPURNA: [number, number] = [83.82, 28.596];       // wonders.json "Annapurna I" (hex -10_56)
const MACHAPUCHARE: [number, number] = [83.949, 28.495];   // facts.json #24 (no ref; 15 km from Annapurna I)
const GANGKHAR: [number, number] = [90.455, 28.047];       // facts.json #23 ref hex 24_54
const LUMBINI: [number, number] = [83.276, 27.469];        // wonders.json "Lumbini" (hex -9_49)
const MAWSYNRAM: [number, number] = [91.148, 25.504];      // facts.json #0 ref hex 36_38 (West Khasi Hills)
const CHAGAI: [number, number] = [62.785, 28.777];         // facts.json #1 ref hex -114_62
const MEHRGARH: [number, number] = [67.62, 29.38];         // eras.json timeline "Mehrgarh" lon/lat
const MOHENJO_DARO: [number, number] = [68.138, 27.329];   // eras.json timeline "Mature Harappan cities" lon/lat
const SUNDARBANS: [number, number] = [89.5, 22.0];         // wonders.json "Sundarbans Reserved Forest" (hex 41_15)
const MUZIRIS: [number, number] = [76.21, 10.18];          // eras.json timeline "Indo-Roman trade" (Muziris)
const HIMALAYA: [number, number] = [84.5, 29.5];           // framing shot of the range (no claim attached)
const LADAKH_COLD: [number, number] = [77.842, 34.829];    // facts.json #4 ref hex -58_96 (Leh district, Ladakh)
const LADAKH_FAR: [number, number] = [77.832, 35.462];     // facts.json #9 ref hex -60_100 (Leh district, Ladakh)
const LOTHAL: [number, number] = [72.249, 22.522];         // eras.json timeline "Lothal's brick basin" lon/lat
const DHOLAVIRA: [number, number] = [70.217, 23.886];      // wonders.json "Dholavira" (hex -62_27)
const INDUS: [number, number] = [70.637, 28.172];          // eras.json labels[-2200] Indus Valley label position
const BHIMBETKA: [number, number] = [77.614, 22.939];      // wonders.json "Bhimbetka rock shelters" (hex -21_19)

export const VARIANTS_A: IntroVariant[] = [
  // ───────────────────────────────────────────────────────────────── 1. one moment for every nation
  {
    id: 'seven-nations',
    name: 'Seven nations, seven moments',
    music: 'intro-jalandhar',
    opener: true,
    scenes: [
      { kind: 'title', text: 'You think you know this land?', hit: 'tick', ms: 2400 },
      // facts.json #187 (decimal place-value numerals and zero, India); encyclopedia.json impact
      { kind: 'fact', kicker: 'India', text: 'Zero became a number here.', sub: "It reached Europe as 'Hindu-Arabic' numerals.",
        at: { country: 'IND' }, hit: 'boom' },
      // encyclopedia.json history 2014 "Malala Yousafzai of Swat becomes the youngest Nobel laureate (Peace)";
      // facts.json #186 (born in Mingora); cities.json "Mingora"
      { kind: 'fact', kicker: 'Pakistan · Mingora', text: 'The youngest Nobel laureate ever.', sub: 'Malala Yousafzai, born in Mingora. Peace Prize, 2014.',
        at: { city: 'Mingora', zoom: 1.6 } },
      // cities.json Dhaka.pop = 37307160 (largest urban area; facts.json #146); general knowledge: Australia ~27 million
      { kind: 'fact', kicker: 'Bangladesh · Dhaka', count: { to: 37307160 }, text: 'people in one city',
        sub: 'More people than all of Australia.', at: { city: 'Dhaka' }, hit: 'boom' },
      // encyclopedia.json history 563 BCE "Siddhartha Gautama is born at Lumbini (now in Nepal)";
      // impact "Spread of Buddhism across Asia … via Gandhara to China, Korea and Japan"
      { kind: 'fact', kicker: 'Nepal · Lumbini', text: 'The Buddha was born here.', sub: 'His teaching travelled as far as China, Korea and Japan.',
        at: { lonlat: LUMBINI, zoom: 2 } },
      // facts.json #41 "Bhutan is the most wooded of the seven countries, with 73% average tree cover"
      { kind: 'fact', kicker: 'Bhutan', count: { to: 73, suffix: '%' }, text: 'of the land under trees',
        sub: 'The most wooded of the seven nations.', at: { country: 'BTN' } },
      // encyclopedia.json history 1960 "World's first woman prime minister: Sirimavo Bandaranaike … Ceylon"
      { kind: 'fact', kicker: 'Sri Lanka · 1960', text: "The world's first woman prime minister.", sub: 'Sirimavo Bandaranaike of Ceylon, today Sri Lanka.',
        at: { city: 'Colombo' } },
      // facts.json #46 "The Maldives has about 528,754 people on 86 hexes of coral islands";
      // facts.json #61 life expectancy up to 82.3 years (Alifu Dhaalu Atoll, Maldives)
      { kind: 'fact', kicker: 'Maldives', count: { to: 528754 }, text: 'people, on coral islands',
        sub: 'And the longest lives on the map: 82.3 years.', at: { country: 'MDV' } },
      { kind: 'burst', hit: 'riser', beatMs: 1000, facts: [
        // facts.json #19 Everest 8,849 m, Nepal–China border
        { text: 'Everest: 8,849 m', sub: 'Nepal', at: { lonlat: EVEREST, zoom: 1.6 } },
        // encyclopedia.json history 1952 (Bengali Language Movement; UNESCO's International Mother Language Day)
        { text: 'Mother Language Day began in Dhaka', sub: 'Bangladesh, 1952', at: { city: 'Dhaka' } },
        // eras.json timeline "Mature Harappan cities" ("its script remains undeciphered")
        { text: "Mohenjo-daro's writing: still unread", sub: 'Pakistan', at: { lonlat: MOHENJO_DARO, zoom: 1.6 } },
        // facts.json #52 Gampaha (Western Province, Sri Lanka) 98.9% literacy; Gampaha district borders Colombo
        { text: '98.9% can read in Gampaha', sub: 'Sri Lanka', at: { city: 'Colombo' } },
        // facts.json #188 chess from chaturanga
        { text: 'Chess began here, as chaturanga', sub: 'India', at: { country: 'IND' } },
        // facts.json #23 Gangkhar Puensum (7,570 m), no recorded ascent, Bhutan–China border
        { text: 'Gangkhar Puensum: never climbed', sub: 'Bhutan', at: { lonlat: GANGKHAR, zoom: 1.6 } },
      ] },
      // facts.json #148 (seven countries, 577 cities)
      { kind: 'title', text: 'Seven nations. One map.', hit: 'braam', ms: 2000 },
      { kind: 'cta', kicker: 'Your turn', text: 'Find your city. Share what surprised you.' },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 2. the highest mountains on Earth
  {
    id: 'roof-of-the-world',
    name: 'The roof of the world',
    music: 'intro-naraina',
    scenes: [
      { kind: 'title', text: 'Look up.', hit: 'tick', ms: 1800 },
      // lenses.json "elevation"; facts.json #19 (Everest 8,849 m)
      { kind: 'lens', lens: 'elevation', kicker: 'The roof of the world', text: 'From sea level to 8,849 m.',
        at: { lonlat: HIMALAYA, zoom: 0.6, tilt: true }, ms: 3000 },
      // facts.json #20 "14 summits above 8,000 m, all in the Himalaya and Karakoram"; general knowledge: Earth has 14
      { kind: 'fact', kicker: 'Himalaya · Karakoram', count: { to: 14 }, text: 'peaks above 8,000 m',
        sub: 'Every one on Earth stands on this map.', at: { lonlat: HIMALAYA, zoom: 0.8, tilt: true } },
      // facts.json #19 Everest 8,849 m; encyclopedia.json history 1953 (Tenzing Norgay and Edmund Hillary)
      { kind: 'fact', kicker: 'Nepal · Mount Everest', count: { to: 8849, suffix: ' m' }, text: 'the highest point on Earth',
        sub: 'First climbed in 1953, by Tenzing Norgay and Edmund Hillary.', at: { lonlat: EVEREST, zoom: 2.2, tilt: true }, hit: 'braam' },
      // facts.json #22 K2 8,611 m, second-highest, first climbed 1954
      { kind: 'fact', kicker: 'K2 · Karakoram', count: { to: 8611, suffix: ' m' }, text: 'the second-highest on Earth',
        sub: 'First climbed in 1954.', at: { lonlat: K2, zoom: 2.2, tilt: true } },
      { kind: 'title', text: 'One has never been climbed.', hit: 'tick', ms: 2000 },
      // facts.json #23 "highest peak in our list with no recorded ascent is Gangkhar Puensum (7,570 m)", Bhutan–China border
      { kind: 'fact', kicker: 'Bhutan · Gangkhar Puensum', count: { to: 7570, suffix: ' m' }, text: 'and no one has reached the top',
        sub: 'The highest summit on this map never climbed.', at: { lonlat: GANGKHAR, zoom: 2.2, tilt: true }, hit: 'braam' },
      { kind: 'burst', hit: 'riser', beatMs: 1000, facts: [
        // encyclopedia.json mountains "Kangchenjunga 8,586 m … First ascent 1955"
        { text: 'Kangchenjunga: 8,586 m', sub: 'Third-highest on Earth', at: { lonlat: KANGCHENJUNGA, zoom: 1.8, tilt: true } },
        // encyclopedia.json mountains: Annapurna I first ascent 1950, the earliest of the 14 peaks above 8,000 m
        { text: 'Annapurna: the first 8,000 m peak climbed', sub: 'Nepal, 1950', at: { lonlat: ANNAPURNA, zoom: 1.8, tilt: true } },
        // facts.json #24 Machapuchare (6,993 m), Nepal, no recorded ascent
        { text: 'Machapuchare: its summit still untouched', sub: 'Nepal, 6,993 m', at: { lonlat: MACHAPUCHARE, zoom: 2, tilt: true } },
        // facts.json #155 Leh, highest city, about 3,500 m
        { text: 'Leh: a city 3,500 m up', at: { city: 'Leh', zoom: 1.6 } },
        // facts.json #4 coldest winters: Leh district (Ladakh), coldest month's average nightly minimum -31.9 °C
        { text: '−31.9 °C: an average winter night', sub: 'Ladakh', at: { lonlat: LADAKH_COLD, zoom: 1.4, tilt: true } },
        // facts.json #9 the land farthest from the sea: 1,545 km from the nearest coast, Leh district (Ladakh)
        { text: '1,545 km from the nearest sea', sub: 'Ladakh', at: { lonlat: LADAKH_FAR, zoom: 0.8 } },
      ] },
      // encyclopedia.json mountains "Great rivers": Indus (from Ngari, Tibet), Ganges (Gangotri Glacier),
      // Brahmaputra (Chemayungdung glacier); lengths 3,180 / 2,525 / 2,880 km
      { kind: 'fact', kicker: 'Born in the ice', text: 'Three great rivers start up here.', sub: 'The Indus, the Ganges and the Brahmaputra.',
        at: { lonlat: HIMALAYA, zoom: 0.5, tilt: true }, hit: 'whoosh' },
      // cityinfo.json Malé elevation_m = 2.4; facts.json #19 Everest 8,849 m
      { kind: 'fact', kicker: 'From 8,849 m down to', text: 'Malé: 2.4 m above the sea.', sub: 'The capital of the Maldives.',
        at: { city: 'Malé', zoom: 1.4 }, hit: 'boom' },
      { kind: 'cta', kicker: 'Your turn', text: 'Find your city. How high is it?' },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 3. history, played backwards
  // The year counter falls from 2024 to 250 BCE through the history snapshots, keeps falling past the last
  // snapshot (2200 BCE) on fact cards, faster and faster, and lands on the deepest point with a BRAAM; then it
  // snaps forward to today.
  {
    id: 'rewind',
    name: 'Rewind: 2024 to the first people',
    music: 'intro-dhaka',
    scenes: [
      // eras.json years: 2024 is the last snapshot
      { kind: 'title', kicker: '2024', text: 'Now play it backwards.', hit: 'tick', ms: 2000 },
      // eras.json years 2024 → 1975 → 1972 → 1965 → 1950 → 1946
      { kind: 'history', from: 2024, to: 1946, dwell: 330, kicker: 'Rewind', text: 'Back past independence.' },
      // facts.json #123 "the British Raj covers the largest share of the map: 92% … in 1946"
      { kind: 'fact', kicker: '1946 · The British Raj', count: { to: 92, suffix: '%' }, text: 'of this land',
        sub: 'No power before or since held more.', at: { home: true }, ms: 2200 },
      // eras.json years 1946 → 1700; labels: East India Company, Maratha Empire (1760, 1800), Sikh Empire (1830)
      { kind: 'history', from: 1946, to: 1700, dwell: 280, kicker: 'Keep going', text: 'The Company. The Marathas. The Sikhs.' },
      // facts.json #125 Mughal Empire 77% in 1700; encyclopedia.json history 1632–1653 Taj Mahal at Agra
      { kind: 'fact', kicker: '1700 · The Mughals', count: { to: 77, suffix: '%' }, text: 'of this land',
        sub: 'The Taj Mahal was already standing in Agra.', at: { city: 'Agra' }, hit: 'boom', ms: 2200 },
      // eras.json years 1700 → -250; labels: Delhi Sultanate (1300), Chola Empire (1100), Gupta (400), Kushan (150)
      { kind: 'history', from: 1700, to: -250, dwell: 160, kicker: 'Faster', text: 'Sultans. Cholas. Guptas. Kushans.' },
      // facts.json #124 Maurya Empire 86% in 250 BCE (more than the Mughals' 77%, #125);
      // eras.json polity "Maurya Empire" capital "Pataliputra (Patna)"; cities.json Patna (Pataliputra)
      { kind: 'fact', kicker: '250 BCE · The Mauryas', count: { to: 86, suffix: '%' }, text: 'of this land, one empire',
        sub: "Bigger than the Mughals. Ruled from Pataliputra, today's Patna.", at: { city: 'Patna' }, hit: 'boom', ms: 2400 },
      // eras.json years -250 → -320 (Macedonian Empire) → -500 → -1000 (Vedic culture) → -2200 (Indus Valley)
      { kind: 'history', from: -250, to: -2200, dwell: 300, kicker: 'Deeper', text: 'Past Alexander. Past the Vedic age.' },
      { kind: 'burst', beatMs: 1000, hit: 'riser', facts: [
        // eras.json timeline "Lothal's brick basin" (c. 2400 BCE): "often interpreted as one of the world's
        // earliest dockyards … some archaeologists consider it a reservoir"
        { text: '2400 BCE: perhaps one of the earliest docks', sub: 'Lothal, Gujarat. Some say a reservoir.', at: { lonlat: LOTHAL, zoom: 1.8 } },
        // eras.json timeline "Mature Harappan cities" (2600–1900 BCE): Mohenjo-daro, Harappa, Dholavira, Rakhigarhi
        // … planned streets, drains and granaries
        { text: '2600 BCE: planned streets, drains, granaries', sub: 'Mohenjo-daro · Harappa · Dholavira · Rakhigarhi', at: { lonlat: MOHENJO_DARO, zoom: 1.6 } },
        // same entry: "its script remains undeciphered"; wonders.json "Dholavira"
        { text: 'Their script: still undeciphered', sub: 'Dholavira, Gujarat', at: { lonlat: DHOLAVIRA, zoom: 1.6 } },
        // eras.json polity "Indus Valley (Harappan) Civilisation" start -3300; its 2200 BCE extent lies in today's
        // Pakistan (1,560 cells) and India (770, in the north-west)
        { text: 'c. 3300 BCE: the Indus Valley civilisation begins', sub: "Across today's Pakistan and north-west India", at: { lonlat: INDUS, zoom: 0.7 } },
      ] },
      // eras.json timeline "Mehrgarh: early farming village" (c. 7000–2500 BCE): "one of the earliest known farming and
      // herding settlements in South Asia … early wheat and barley, domesticated cattle … drilled teeth"
      { kind: 'fact', kicker: '7000 BCE · Mehrgarh, Balochistan', text: "One of South Asia's earliest known farming villages.",
        sub: 'Wheat, barley, cattle and drilled teeth.', at: { lonlat: MEHRGARH, zoom: 1.8 }, hit: 'tick', ms: 2000 },
      // encyclopedia.json wonders "Bhimbetka rock shelters": "30,000+ years old archaeological World Heritage site in
      // Madhya Pradesh, India"
      { kind: 'fact', kicker: 'The deepest point · Bhimbetka', count: { to: 30000, suffix: '+ years' }, text: 'old: the rock shelters of Bhimbetka',
        sub: 'Madhya Pradesh, India. A World Heritage site.', at: { lonlat: BHIMBETKA, zoom: 2, tilt: true }, hit: 'braam', ms: 3200 },
      // eras.json years -2200 → 2024, all 33 snapshots
      { kind: 'history', from: -2200, to: 2024, dwell: 60, kicker: 'And back', text: 'To today.', hit: 'whoosh' },
      { kind: 'cta', kicker: 'Your turn', text: 'Rewind your own city.' },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 4. the monsoon
  {
    id: 'monsoon',
    name: 'The monsoon',
    music: 'intro-vadodara',
    scenes: [
      // facts.json #18 "In January, 5,852 of 13,141 land hexes get less than 10 mm of rain" (45%)
      { kind: 'title', kicker: 'January', text: 'First, the land goes dry.', hit: 'tick', ms: 2200 },
      { kind: 'title', text: 'Then the sky breaks.', hit: 'braam', ms: 1800 },
      // monsoon.json monthly normals, May to September
      { kind: 'monsoon', kicker: 'The monsoon', text: 'It sweeps in, month by month.', from: 5, to: 9, ms: 4600 },
      // facts.json #14 "71% of the year's rain falls in just four months, June to September"
      { kind: 'fact', kicker: 'In just four months', count: { to: 71, suffix: '%' }, text: "of a whole year's rain",
        sub: 'June to September, on average across the land.', at: { home: true } },
      // facts.json #0 wettest place on the map: 7,283 mm a year, West Khasi Hills (Meghalaya) near Mawsynram and
      // Cherrapunji; general knowledge: London gets about 600–700 mm a year
      { kind: 'fact', kicker: 'Meghalaya · Wettest on the map', count: { to: 7283, suffix: ' mm' }, text: 'of rain a year',
        sub: "Near Cherrapunji. Over ten times London's rain.", at: { lonlat: MAWSYNRAM, zoom: 1.8, tilt: true }, hit: 'boom' },
      // facts.json #15 "The rainiest single month anywhere on the map is July in Shimoga (Karnataka), 2,454 mm"
      { kind: 'fact', kicker: 'Karnataka · Shivamogga', count: { to: 2454, suffix: ' mm' }, text: 'in a single July',
        sub: 'The rainiest month anywhere on the map.', at: { city: 'Shivamogga', zoom: 1.6 } },
      // facts.json #1 "The driest hex in the seven countries gets just 43 mm of rain a year, in Chagai (Balochistan)"
      { kind: 'fact', kicker: 'Pakistan · Chagai', count: { to: 43, suffix: ' mm' }, text: 'in an entire year',
        sub: 'The driest corner of all seven nations, in Balochistan.', at: { lonlat: CHAGAI, zoom: 1.4 } },
      { kind: 'fly', to: { country: 'LKA' }, ms: 900 },
      // facts.json #16 "only 735 hexes peak between November and February — mostly in southeast India and
      // Sri Lanka, watered by the northeast monsoon"
      { kind: 'monsoon', kicker: 'Sri Lanka', text: 'A second monsoon, from the northeast.', from: 10, to: 12, ms: 3000 },
      // encyclopedia.json mountains "Great rivers": Jamuna (Brahmaputra) → Padma (Ganges) → Lower Meghna → Bay
      // of Bengal; general knowledge: the Ganges–Brahmaputra delta is the largest on Earth
      { kind: 'fact', kicker: "Bangladesh · Earth's biggest delta", text: 'Three great rivers, one delta.',
        sub: 'The Ganges, Brahmaputra and Meghna reach the sea together.', at: { country: 'BGD', tilt: true }, hit: 'whoosh' },
      { kind: 'burst', beatMs: 950, hit: 'riser', facts: [
        // eras.json timeline "Indo-Roman trade": Roman ships use the monsoon winds to reach Muziris
        { text: 'Roman ships rode these winds to India', sub: 'Muziris, Kerala', at: { lonlat: MUZIRIS, zoom: 1.6 } },
        // facts.json #33 Indus river dolphin, most records near Sukkur; #38 official mammal of Pakistan
        { text: 'River dolphins swim the Indus', sub: "Pakistan's national mammal", at: { city: 'Sukkur', zoom: 1.6 } },
        // wonders.json Sundarbans (World Heritage, India and Bangladesh); facts.json #34 Bengal tiger, symbol of both
        { text: 'Tigers live among the mangroves', sub: 'The Sundarbans', at: { lonlat: SUNDARBANS, zoom: 1.6 } },
        // encyclopedia.json mountains: Gandaki (Narayani) and Kosi rise in Nepal and flow to the Ganges
        { text: "Nepal's rivers pour into the Ganges", sub: 'Gandaki and Kosi', at: { country: 'NPL' } },
        // encyclopedia.json impact "Jute, the 'golden fibre'": Bengal delta
        { text: "Jute, the delta's golden fibre", sub: 'Bengal', at: { city: 'Dhaka' } },
      ] },
      { kind: 'cta', kicker: 'Your turn', text: 'When does the rain reach your city?' },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 5. the oldest living cities
  {
    id: 'ancient-cities',
    name: 'The oldest living cities',
    music: 'intro-discovery',
    scenes: [
      { kind: 'title', kicker: 'What if the subcontinent', text: 'were a Civilization game?', hit: 'braam', ms: 2600 },
      // lenses.json "city_age"; cityinfo.json age / founded_year
      { kind: 'lens', lens: 'city_age', kicker: 'Every city, by its age', text: 'Some have lived for thousands of years.',
        at: { home: true }, ms: 3000 },
      // cities.json Multan.founded_year = -3000; cityinfo.json age_years 5025; facts.json #143;
      // general knowledge: Rome was founded in 753 BCE
      { kind: 'fact', kicker: 'Pakistan · Multan', count: { to: 5000, suffix: ' years' }, text: 'and still a city',
        sub: 'Settled around 3000 BCE. Older than Rome.', at: { city: 'Multan' }, hit: 'boom' },
      // cityinfo.json Multan nicknames "City of Saints"; summary "besieged by Alexander the Great … 326 BCE"
      { kind: 'city', city: 'Multan', kicker: 'City of Saints', text: 'Alexander besieged it in 326 BCE.', ms: 2800 },
      // cities.json Varanasi.founded_year = -800; cityinfo.json nicknames "City of Light"; summary "on the Ganges"
      { kind: 'city', city: 'Varanasi', kicker: 'India · c. 800 BCE', text: 'The City of Light, on the Ganges.', ms: 2800 },
      // eras.json timeline "Mature Harappan cities" (2600–1900 BCE): planned streets, drains; script undeciphered
      { kind: 'fact', kicker: 'Pakistan · Mohenjo-daro', text: 'Its writing has never been read.', sub: 'Planned streets and drains, 4,500 years ago.',
        at: { lonlat: MOHENJO_DARO, zoom: 1.8 }, hit: 'tick' },
      // cities.json Anuradhapura.founded_year = -437; encyclopedia.json history 1017 (end of the Anuradhapura Kingdom)
      { kind: 'fact', kicker: 'Sri Lanka · Anuradhapura', text: 'A royal capital for 1,400 years.', sub: 'From 437 BCE until 1017.',
        at: { city: 'Anuradhapura', zoom: 1.6 } },
      { kind: 'burst', beatMs: 950, hit: 'riser', facts: [
        // eras.json timeline "Mehrgarh" (c. 7000 BCE; drilled teeth, early dentistry)
        { text: 'Mehrgarh: dentists, 9,000 years ago', sub: 'Pakistan', at: { lonlat: MEHRGARH, zoom: 1.6 } },
        // cities.json Madurai.founded_year = -300; cityinfo.json nicknames "City That Never Sleeps"
        { text: 'Madurai: the City That Never Sleeps', sub: 'India, 3rd century BCE', at: { city: 'Madurai' } },
        // cities.json Bogura.founded_year = -300 (Mahasthangarh, capital of Pundravardhana)
        { text: 'Bogura: a capital 2,300 years ago', sub: 'Bangladesh', at: { city: 'Bogura' } },
        // cities.json Kathmandu.founded_year = 185 (oldest dated find); facts.json #159 Kathmandu Valley, 1979
        { text: 'Kathmandu: a statue dated 185 CE', sub: 'Nepal', at: { city: 'Kathmandu' } },
        // cities.json Thimphu.founded_year = 1216 (the first dzong on the site)
        { text: 'Thimphu began as one dzong, 1216', sub: 'Bhutan', at: { city: 'Thimphu' } },
        // cities.json Malé.founded_year = 401 (cityinfo.json founded_text "5th century")
        { text: 'Malé: a city since the 5th century', sub: 'Maldives', at: { city: 'Malé' } },
      ] },
      // facts.json #145 "Islamabad … founded in 1960, it now has 4.9 million people"
      { kind: 'fact', kicker: 'And the youngest?', text: 'Islamabad, 1960.', sub: 'Today 4.9 million people live there.',
        at: { city: 'Islamabad' }, hit: 'braam' },
      // facts.json #153 "Delhi has the most Wonders in its territory: 8"; cities.json Delhi.wonders
      { kind: 'fact', kicker: 'Delhi', count: { to: 8 }, text: 'wonders inside one city',
        sub: "The Red Fort, the Qutb complex, Humayun's Tomb…", at: { city: 'Delhi' } },
      { kind: 'cta', kicker: 'Your turn', text: "Find the city you've heard the most about." },
    ],
  },
];
