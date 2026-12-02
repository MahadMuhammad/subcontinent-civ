import type { IntroVariant } from './types';

// Five intro films (set B): megacities, gifts to the world, faiths & festivals, the wild, islands & coasts.
// Every on-screen claim is backed either by app/public/data (file and field cited beside the scene) or by
// the English Wikipedia article cited as a URL beside the scene (checked December 2026, hedges kept on screen).
// Copy rules: title ≤ 6 words, sub ≤ 12, no technical words, every card up long enough to read on a phone
// (at least 1.1 s + 0.32 s per word on screen). Checked by scratchpad wp5/check.mjs.

const LUMBINI: [number, number] = [83.276, 27.481];      // wonders.json "Lumbini" (NPL)
const VAISHALI: [number, number] = [85.126, 25.987];     // features.json worship "Vaishali"
const NANKANA: [number, number] = [73.697, 31.447];      // features.json worship "Gurdwara Janam Asthan"
const SUNDARBANS: [number, number] = [89.465, 22.05];    // features.json wildlife "Sundarbans"
const SOUTH_ARI: [number, number] = [72.709, 3.551];     // features.json wildlife "South Ari Marine Protected Area" (at sea)
const GWADAR: [number, number] = [62.33, 25.13];         // Gwadar, Balochistan coast
const KITULGALA: [number, number] = [80.42, 6.99];       // Kitulgala, on the Kelani River, Sri Lanka
const SRIHARIKOTA: [number, number] = [80.222, 13.717];  // wonders.json "Satish Dhawan Space Centre"

export const VARIANTS_B: IntroVariant[] = [
  // ───────────────────────────── 1. MEGACITIES ─────────────────────────────
  // (the drift prologue ends on "You think you know this land?", so this film opens on its own line)
  {
    id: 'megacities',
    name: 'Megacities: one in four humans, and your city',
    music: 'intro-megacities',
    scenes: [
      // HOOK. lenses.json "density" (people per km² of every place), the whole land tilted like a tabletop
      { kind: 'lens', lens: 'density', kicker: 'Seen from above', text: 'Now count the people.', at: { home: true, tilt: true }, hit: 'braam', ms: 1900 },
      // DISBELIEF. meta.json totals.ALL.pop = 1,939,369,368; https://en.wikipedia.org/wiki/World_population —
      // "approximately 8.3 billion" (2026) → 23 %, "nearly one in four"
      { kind: 'fact', kicker: 'Seven nations', count: { to: 1939369368 }, text: 'people live here', sub: 'Nearly one in four humans on Earth.', at: { home: true, tilt: true }, hit: 'boom', ms: 3700 },
      // SPOTLIGHT. cities.json Dhaka pop 37,307,160; cityinfo.json Dhaka summary (Wikipedia lead, UN estimate):
      // "Dhaka is the second largest city by population in the world"
      { kind: 'city', city: 'Dhaka', kicker: 'Dhaka · 37 million', text: 'The second-largest city on Earth.', hit: 'whoosh', ms: 3800 },
      // RUSH: one city per two beats, all seven nations
      {
        kind: 'burst', beatMs: 1482, hit: 'whoosh',
        facts: [
          { text: 'Delhi · 31.4 million', at: { city: 'Delhi', zoom: 1.8 } }, // cities.json Delhi pop 31,422,508
          { text: 'Mumbai · 25.9 million', at: { city: 'Mumbai', zoom: 1.8 } }, // cities.json Mumbai pop 25,910,532
          { text: 'Kolkata · 23.3 million', at: { city: 'Kolkata', zoom: 1.8 } }, // cities.json Kolkata pop 23,314,585
          { text: 'Lahore · 14.3 million', at: { city: 'Lahore', zoom: 1.8 } }, // cities.json Lahore pop 14,305,060
          { text: 'Kathmandu · 3.9 million', at: { city: 'Kathmandu', zoom: 1.8 } }, // cities.json Kathmandu pop 3,862,697
          // cityinfo.json Colombo known_for "Lotus Tower, the tallest self-supported structure in South Asia";
          // https://en.wikipedia.org/wiki/Lotus_Tower — "As of 2019, the tower is the tallest self-supported structure in South Asia"
          { text: "Colombo: South Asia's tallest tower", at: { city: 'Colombo', zoom: 1.8 } },
          // https://en.wikipedia.org/wiki/Thimphu — "one of the two national capitals in the world that does not have traffic lights"
          { text: 'Thimphu: no traffic lights', at: { city: 'Thimphu', zoom: 1.8 } },
          // cityinfo.json Malé summary: "a population of 211,908 in 2022 within its administrative area and coterminous
          // geographical area of 1.9 square kilometres"
          { text: 'Malé: 211,908 people, 1.9 km²', at: { city: 'Malé', zoom: 1.8 } },
        ],
      },
      // REWIND (black, near silence): cityinfo.json Karachi founded_text "1729 (fortified village of Kolachi-jo-Goth)";
      // https://en.wikipedia.org/wiki/Karachi — "formally founded as the fortified village of Kolachi only in 1729"
      { kind: 'title', kicker: 'Karachi, 1729', text: 'A fortified village called Kolachi.', ms: 4400 },
      // PEAK: cities.json Karachi pop 21,031,703 (2025); 2025 − 1729 = 296 years
      { kind: 'fact', kicker: 'Karachi · today', count: { to: 21031703 }, text: 'people call it home', sub: 'From one village, in under 300 years.', at: { city: 'Karachi', zoom: 1.5 }, hit: 'boom', ms: 4300 },
      // HAND-OVER. cities.json has 577 cities; meta.json totals.ALL.pop 1.94 billion
      { kind: 'cta', kicker: '577 cities. 1.9 billion people.', text: 'One of them is yours.', ms: 3400 },
    ],
  },

  // ───────────────────────────── 2. GIFTS TO THE WORLD ─────────────────────────────
  {
    id: 'gifts-to-the-world',
    name: 'Gifts to the world: ideas, games, science',
    music: 'intro-discovery',
    scenes: [
      { kind: 'title', text: 'Gifts the whole world uses.', hit: 'braam', ms: 2700 },
      // encyclopedia.json impact "Decimal place-value numerals and zero"; facts.json #167 Brahmagupta (Bhinmal);
      // https://en.wikipedia.org/wiki/Brahmagupta — "credited as the first person to understand and formalize the concept of
      // the number zero", Brāhmasphuṭasiddhānta "composed in 628 CE". Kicker says South Asia, not a modern state.
      { kind: 'fact', kicker: 'South Asia · 628 CE', text: 'Zero became a number.', sub: 'Brahmagupta wrote down its rules.', at: { country: 'IND' }, hit: 'boom', ms: 5300 },
      {
        kind: 'burst', beatMs: 3700, hit: 'tick',
        facts: [
          { text: 'Chess', sub: 'Born here as chaturanga' }, // encyclopedia.json impact "Chess (chaturanga)"; facts.json #188
          // https://en.wikipedia.org/wiki/Fibonacci_sequence — "first described in Indian mathematics as early as 200 BC in
          // work by Pingala on enumerating possible patterns of Sanskrit poetry"
          { text: "Fibonacci's numbers", sub: 'Sanskrit poets counted them first' },
          // encyclopedia.json impact "Ornamental buttons" (Mohenjo-daro, among the oldest known); cities.json Larkana wonders: Mohenjo-daro
          { text: 'Buttons', sub: 'Carved from shell in the Indus Valley', at: { city: 'Larkana' } },
        ],
      },
      // encyclopedia.json impact "Bose-Einstein statistics" (Dhaka, 1924; bosons named after him); facts.json #195
      { kind: 'fact', kicker: 'Dhaka · 1924', text: 'Every boson is named after him.', sub: 'Satyendra Nath Bose, at Dhaka University.', at: { city: 'Dhaka' }, hit: 'boom', ms: 5600 },
      // encyclopedia.json impact "Oral rehydration therapy" (Dhaka and Kolkata, saved tens of millions of lives); facts.json #196
      { kind: 'fact', kicker: 'Dhaka and Kolkata', text: 'Salt, sugar, water.', sub: 'Oral rehydration has saved tens of millions.', at: { city: 'Kolkata' }, hit: 'tick', ms: 5300 },
      { kind: 'cta', kicker: 'Your turn', text: 'Who was born in your city?', ms: 3700 },
    ],
  },

  // ───────────────────────────── 3. FAITHS & FESTIVALS ─────────────────────────────
  {
    id: 'faiths-and-festivals',
    name: 'Faiths and festivals: one lamp, then a land of lights',
    music: 'intro-faiths',
    scenes: [
      // HOOK: black, one line, near silence
      { kind: 'title', text: 'First, one lamp.', ms: 4700 },
      // AWE. lenses.json "lights" (night lights seen from space); encyclopedia.json arts "Diwali / Deepavali"
      // (festival of lights of Hindus, Jains and Sikhs) and "Tihar" (Nepal's five-day festival of lights)
      { kind: 'lens', lens: 'lights', kicker: 'Diwali · Deepavali · Tihar', text: 'Then a whole land of lights.', at: { home: true, tilt: true }, hit: 'braam', ms: 2400 },
      // DISBELIEF. https://en.wikipedia.org/wiki/2025_Prayag_Maha_Kumbh_Mela — 13 Jan–26 Feb 2025, "spanning 45 days",
      // "more than 660 million (66 crores) people had taken a dip", at the Triveni Sangam (Ganges, Yamuna, Saraswati);
      // encyclopedia.json arts "Kumbh Mela": "among the largest peaceful gatherings on Earth" (the count is the official one)
      { kind: 'fact', kicker: 'Kumbh Mela · Prayagraj, 2025', count: { to: 660, prefix: 'Over ', suffix: ' million' }, text: 'came to bathe where rivers meet', sub: 'In 45 days, by official count.', at: { lonlat: [81.885, 25.424], zoom: 0.6, tilt: true }, hit: 'boom', ms: 4400 },
      // WARMTH. https://en.wikipedia.org/wiki/Golden_Temple — "Over 100,000 vegetarian meals are served at the langar every
      // day"; "The meal is served by volunteers"; "Everyone sits on the floor in rows"; "regardless of faith"
      { kind: 'fact', kicker: 'Golden Temple · Amritsar', count: { to: 100000, prefix: 'Over ' }, text: 'free meals, every day', sub: 'Served by volunteers. Everyone sits together.', at: { city: 'Amritsar', zoom: 0.6, tilt: true }, hit: 'boom', ms: 4200 },
      // SCALE. encyclopedia.json arts "Eid al-Fitr": "the subcontinent is home to roughly a third of the world's Muslims"
      { kind: 'fact', kicker: 'Eid', text: "Roughly a third of the world's Muslims", sub: 'celebrate it here, from Lahore to Dhaka to Malé.', at: { home: true, tilt: true }, hit: 'whoosh', ms: 4200 },
      // RUSH across six nations, one holy place per two beats
      {
        kind: 'burst', beatMs: 1237, hit: 'whoosh',
        facts: [
          // https://en.wikipedia.org/wiki/Gautama_Buddha — "According to Buddhist legends, he was born in Lumbini" (hence "by tradition")
          { text: "Lumbini: the Buddha's birthplace", sub: 'Nepal · by tradition', at: { lonlat: LUMBINI, zoom: 0.7 } },
          // encyclopedia.json history: "Vardhamana Mahavira, the 24th Tirthankara of Jainism, is born near Vaishali"
          { text: 'Mahavira, born near Vaishali', sub: "Jainism's 24th Tirthankara · India", at: { lonlat: VAISHALI, zoom: 0.7 } },
          // https://en.wikipedia.org/wiki/Nankana_Sahib — Guru Nanak "was born and based here"; encyclopedia arts "Guru Nanak Gurpurab"
          { text: "Nankana Sahib: Guru Nanak's birthplace", sub: 'Pakistan', at: { lonlat: NANKANA, zoom: 0.7 } },
          // encyclopedia.json arts "Holi": "Spring festival of colours", sub "North India and Nepal"
          { text: 'Holi: a festival of colours', sub: 'India and Nepal', at: { lonlat: [81.5, 27.2], zoom: 0.5 } },
          // https://en.wikipedia.org/wiki/Mal%C3%A9_Friday_Mosque — "Completed in 1658", built of coral stone; cityinfo.json Malé
          { text: 'A mosque of coral, 1658', sub: 'Malé, Maldives', at: { city: 'Malé', zoom: 0.6 } },
          // https://en.wikipedia.org/wiki/Gangkhar_Puensum — "since 2003, all mountaineering has been banned in Bhutan",
          // "out of respect for local spiritual beliefs"
          { text: 'Peaks unclimbed, out of respect', sub: 'Bhutan', at: { lonlat: [90.4, 27.4], zoom: 0.8 } },
        ],
      },
      // PEAK: unity. https://en.wikipedia.org/wiki/Adam%27s_Peak — "revered as a holy site by Buddhists, Sri Lankan Hindus, and
      // some Muslims and Christians"; the footprint is "identified differently by adherents of several religious traditions";
      // wonders.json "Adam's Peak". Summit 6.8096 N, 80.4997 E
      { kind: 'fact', kicker: "Adam's Peak · Sri Lanka", text: 'One footprint. Four faiths.', sub: 'Holy to Buddhists, Hindus, and some Muslims and Christians.', at: { lonlat: [80.4997, 6.8096], zoom: 1.1, tilt: true }, hit: 'boom', ms: 4200 },
      { kind: 'cta', kicker: 'Every city has holy days', text: 'What does yours celebrate?', ms: 3400 },
    ],
  },

  // ───────────────────────────── 4. THE WILD ─────────────────────────────
  {
    id: 'wild',
    name: 'The wild: tigers, mangroves, rhinos, lions',
    music: 'intro-naraina',
    scenes: [
      { kind: 'title', text: 'Something is watching you.', hit: 'tick', ms: 2400 },
      // encyclopedia.json wildlife "Bengal tiger" (about 3,700 wild tigers in India); https://en.wikipedia.org/wiki/Bengal_tiger —
      // India 3,167–3,682 (2022); https://en.wikipedia.org/wiki/Tiger — world 3,726–5,578: India holds most under any estimate
      { kind: 'fact', kicker: 'Bengal tiger', count: { to: 3700, prefix: 'About ' }, text: 'wild tigers in India', sub: "Most of the world's wild tigers.", at: { city: 'Chandrapur' }, hit: 'boom', ms: 5600 },
      // https://en.wikipedia.org/wiki/Sundarbans — "Spread across 10,277 km2, it is the world's largest mangrove forest"
      // (6,017 km² in Bangladesh, 4,260 km² in India)
      { kind: 'fact', kicker: 'The Sundarbans', count: { to: 10277, suffix: ' km²' }, text: "Earth's largest mangrove forest", sub: 'Shared by Bangladesh and India.', at: { lonlat: SUNDARBANS }, hit: 'whoosh', ms: 5300 },
      // https://en.wikipedia.org/wiki/Indian_rhinoceros — 4,075 in March 2025 (3,323 India, 752 Nepal); "In the early 1900s,
      // the Indian rhinoceros was almost extinct"; encyclopedia.json wildlife "Indian rhinoceros" (mostly Kaziranga and Chitwan);
      // city 241 = Bharatpur, Nepal (Chitwan)
      { kind: 'fact', kicker: 'Kaziranga · Chitwan', count: { to: 4000, suffix: '+' }, text: 'one-horned rhinos today', sub: 'Almost wiped out by 1900.', at: { city: 241 }, hit: 'boom', ms: 4650 },
      // https://en.wikipedia.org/wiki/Asiatic_lion — "As of 2025, there were an estimated 891 lions in the wild";
      // encyclopedia.json wildlife "Asiatic lion": the only wild lions outside Africa, in and around Gir
      { kind: 'fact', kicker: 'Gir, Gujarat · 2025', count: { to: 891 }, text: 'wild lions outside Africa', at: { city: 'Junagadh' }, hit: 'tick', ms: 3700 },
      {
        kind: 'burst', beatMs: 3100, hit: 'tick',
        facts: [
          // https://en.wikipedia.org/wiki/Constitution_of_Bhutan — "a minimum of 60 percent of Bhutan's total land shall be
          // maintained as forest for all time"
          { text: 'Bhutan: 60% forest, forever', sub: 'By law', at: { country: 'BTN' } },
          { text: 'Indus river dolphins', sub: "Pakistan's national mammal", at: { city: 'Sukkur' } }, // facts.json #33, #38
          // encyclopedia.json wildlife "Whale shark" (year-round, South Ari Atoll); features wildlife "South Ari Marine Protected Area"
          { text: 'Whale sharks, all year', sub: 'Maldives', at: { lonlat: SOUTH_ARI } },
        ],
      },
      { kind: 'cta', kicker: 'Your turn', text: 'What lives near your city?', ms: 3400 },
    ],
  },

  // ───────────────────────────── 5. ISLANDS & COASTS ─────────────────────────────
  {
    id: 'islands-and-coasts',
    name: 'Islands and coasts: the Maldives, the Bengal coast, the ports',
    music: 'intro-dhaka',
    scenes: [
      // cities.json/meta: Nepal and Bhutan have no coast; IND, PAK, BGD, LKA, MDV do (hexes.json coast per country)
      { kind: 'title', kicker: 'Seven nations', text: 'Only five touch the sea.', hit: 'tick', ms: 3400 },
      // https://en.wikipedia.org/wiki/Cowrie — "The cowrie was the shell most widely used worldwide as shell money… collected
      // near the Maldive Islands"; "huge numbers of Maldivian cowries in Africa… accepted for tax payments until the early 20th century"
      { kind: 'fact', kicker: 'The Maldives', text: 'Its shells were once money.', sub: 'Shipped as far as West Africa.', at: { country: 'MDV' }, hit: 'braam', ms: 5300 },
      // districts.json Malé density 33,065.7 per km² (2022); cityinfo.json Malé: central island, airport island and five others
      { kind: 'fact', kicker: 'Malé', count: { to: 33066 }, text: 'people per km²', sub: 'A capital packed onto tiny islands.', at: { city: 'Malé' }, hit: 'boom', ms: 4700 },
      // https://en.wikipedia.org/wiki/Chittagong — "Chinese admiral Zheng He's treasure fleet anchored in Chittagong during
      // imperial missions to the Sultanate of Bengal"; cities.json Chattogram epithet "Port City"
      { kind: 'city', city: 'Chattogram', kicker: 'Port City', text: "Ming China's treasure fleet anchored here.", hit: 'boom', ms: 4000 },
      {
        kind: 'burst', beatMs: 4000, hit: 'tick',
        facts: [
          // https://en.wikipedia.org/wiki/Gwadar — "an overseas possession of the Sultanate of Muscat and Oman from 1783 to 1958,
          // when it was purchased by Pakistan"
          { text: 'Gwadar belonged to Oman', sub: 'Until Pakistan bought it, 1958', at: { lonlat: GWADAR, zoom: 1.6 } },
          // https://en.wikipedia.org/wiki/Kitulgala — "The Bridge on the River Kwai was filmed on the Kelani River near Kitulgala"
          { text: "'River Kwai' was filmed here", sub: 'Kitulgala, Sri Lanka', at: { lonlat: KITULGALA, zoom: 1.6 } },
          // encyclopedia.json impact "Lunar and Mars missions" (Sriharikota); wonders.json "Satish Dhawan Space Centre"
          { text: 'Moon and Mars missions', sub: 'Launched from Sriharikota', at: { lonlat: SRIHARIKOTA, zoom: 1.6 } },
        ],
      },
      { kind: 'cta', kicker: 'Coast to coast', text: 'Find your city.', ms: 3100 },
    ],
  },
];
