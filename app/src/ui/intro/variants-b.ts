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
const MOHENJO_DARO: [number, number] = [68.138, 27.329];  // wonders.json "Mohenjo-daro"
const NALANDA: [number, number] = [85.443, 25.137];      // wonders.json "Nalanda Mahavihara" (Wikipedia coord)

export const VARIANTS_B: IntroVariant[] = [
  // ───────────────────────────── 1. MEGACITIES ─────────────────────────────
  // (the drift prologue ends on "You think you know this land?", so this film opens on its own line)
  {
    id: 'megacities',
    name: 'Megacities: the biggest crowds on Earth',
    music: 'intro-jalandhar',
    scenes: [
      { kind: 'title', text: 'First, count the people.', hit: 'tick', ms: 2400 },
      // meta.json totals.ALL.pop = 1,939,369,368 (facts.json #44 "1.94 billion");
      // https://en.wikipedia.org/wiki/World_population — "approximately 8.3 billion" (2026) → 23 %
      { kind: 'lens', lens: 'lights', kicker: 'After dark', text: 'Nearly one in four humans live here.', at: { home: true, tilt: true }, hit: 'braam', ms: 4000 },
      // cities.json Dhaka pop = 37,307,160 (GHSL urban centre incl. Gazipur, Narayanganj…: "urban area", rounded to 37 million);
      // https://en.wikipedia.org/wiki/Australia — "population of almost 29 million"
      { kind: 'fact', kicker: 'Dhaka', count: { to: 37, suffix: ' million' }, text: 'people in one urban area', sub: 'More than all of Australia.', at: { city: 'Dhaka' }, hit: 'boom', ms: 5300 },
      {
        kind: 'burst', beatMs: 2200, hit: 'tick',
        facts: [
          { text: 'Delhi · 31.4 million', at: { city: 'Delhi' } }, // cities.json Delhi pop 31,422,508
          { text: 'Kolkata · 23.3 million', at: { city: 'Kolkata' } }, // cities.json Kolkata pop 23,314,585
          { text: 'Karachi · 21.0 million', at: { city: 'Karachi' } }, // cities.json Karachi pop 21,031,703
        ],
      },
      // facts.json #45 Bangladesh about 1,200 people per km² of land; https://en.wikipedia.org/wiki/Bangladesh — "the most
      // densely populated large country in the world" (the Maldives is denser, so "large" stays on screen)
      { kind: 'lens', lens: 'density', kicker: 'Most crowded large country', text: 'Bangladesh: about 1,200 people per km².', at: { country: 'BGD' }, hit: 'whoosh', ms: 4300 },
      // districts.json Karachi Central density 58,674.7 (facts.json #51, 2023): the highest district density
      { kind: 'fact', kicker: 'Karachi Central', count: { to: 58675 }, text: 'people per km²', sub: 'The most crowded district on the map.', at: { city: 'Karachi' }, hit: 'boom', ms: 5300 },
      // https://en.wikipedia.org/wiki/Thimphu — "one of the two national capitals in the world that does not have traffic lights"
      { kind: 'fact', kicker: 'Thimphu, Bhutan', text: 'A capital with no traffic lights.', at: { city: 'Thimphu' }, hit: 'shimmer', ms: 3700 },
      // cities.json has 577 entries (facts.json #148); 39 of them are under 100,000 people, so no size is claimed
      { kind: 'cta', kicker: '577 cities are waiting', text: 'Find yours.', ms: 3100 },
    ],
  },

  // ───────────────────────────── 2. GIFTS TO THE WORLD ─────────────────────────────
  // Spine: pride and belonging: things the whole world uses every day, and where they started. Opens on black ("Every number
  // you've ever written…") and the land surfaces under "It started here." Music: intro-discovery, which is in the
  // Vadodora groove (97 bpm, bar 2.5 s) by the time the film starts; scenes are cut to bars and half bars, and
  // the hand-over begins ~35 s into the track so the music has faded before it loops back to its opening sting.
  {
    id: 'gifts-to-the-world',
    name: 'Gifts to the world: ideas, games, science',
    music: 'intro-discovery',
    scenes: [
      { kind: 'title', text: "Every number you've ever written…", hit: 'braam', ms: 2400 },
      // https://en.wikipedia.org/wiki/0 — "A decimal place value grapheme for zero was developed in India"; "Rules governing the
      // use of zero appeared in Brahmagupta's Brahmasputha Siddhanta (7th century)"; https://en.wikipedia.org/wiki/Brahmagupta
      // (composed 628 CE); encyclopedia.json impact "Decimal place-value numerals and zero" (reached Europe as 'Hindu-Arabic
      // numerals'). Framed on the whole land, not one modern state.
      { kind: 'fact', kicker: 'Zero · the decimal system', text: 'It started here.', sub: "Brahmagupta wrote its rules down in 628 CE.",
        at: { home: true, tilt: true }, hit: 'boom', ms: 3750 },
      // the rush: one gift every half bar, across four countries (wide shots, so each place is on screen as its line lands)
      { kind: 'burst', beatMs: 1250, hit: 'boom', facts: [
        // https://en.wikipedia.org/wiki/Chaturanga — "first known from India around the seventh century CE"; "the prevailing view
        // among chess historians is that chaturanga is the common ancestor" of chess; encyclopedia.json impact "Chess (chaturanga)"
        { text: 'Chess', sub: 'From chaturanga, first known in India', at: { country: 'IND' } },
        // https://en.wikipedia.org/wiki/Button — "the earliest known being found at Mohenjo-daro" (McNeil), seashell buttons used
        // "for ornamental purposes by 2000 BC"; encyclopedia.json impact "Ornamental buttons… among the oldest known"
        { text: 'Buttons', sub: 'Mohenjo-daro: among the oldest known', at: { lonlat: MOHENJO_DARO, zoom: 1.1 } },
        // https://en.wikipedia.org/wiki/Cinnamomum_verum — "true cinnamon or Ceylon cinnamon… native to Sri Lanka"
        { text: 'True cinnamon', sub: 'Native to Sri Lanka', at: { country: 'LKA' } },
        // https://en.wikipedia.org/wiki/Gross_National_Happiness — 1972, "more important than Gross Domestic Product"; 2011 UN
        // resolution 65/309 urged "member nations to follow the example of Bhutan and measure happiness"
        { text: 'Happiness before GDP', sub: 'Bhutan, 1972. The UN followed.', at: { city: 'Thimphu', zoom: 1.1 } },
      ] },
      // https://en.wikipedia.org/wiki/Nalanda_mahavihara — "Widely considered to be among the greatest centres of learning in the
      // ancient world and often referred to as 'the world's first residential university'"; students and pilgrims came from
      // China (Xuanzang, Yijing) and Korea; wonders.json "Nalanda Mahavihara" (coord 25.137 N, 85.443 E)
      { kind: 'fact', kicker: 'India · Nalanda', text: 'Students crossed Asia to learn here.', sub: "Often called the world's first residential university.",
        at: { lonlat: NALANDA, zoom: 2, tilt: true }, ms: 3750 },
      // encyclopedia.json impact "Oral rehydration therapy": "Clinical trials in Dhaka (Cholera Research Laboratory, now
      // icddr,b) and Kolkata established ORS, which has saved tens of millions of lives"; facts.json #196
      { kind: 'fact', kicker: 'Bangladesh · Dhaka', text: 'Salt, sugar, water.', sub: 'Proven in Dhaka and Kolkata. Tens of millions saved.',
        at: { city: 'Dhaka', zoom: 2 }, hit: 'boom', ms: 5000 },
      { kind: 'cta', kicker: 'This is your inheritance', text: 'Find your city.', ms: 3200 },
    ],
  },

  // ───────────────────────────── 3. FAITHS & FESTIVALS ─────────────────────────────
  {
    id: 'faiths-and-festivals',
    name: 'Faiths and festivals: where great traditions began',
    music: 'intro-vadodara',
    scenes: [
      { kind: 'title', text: 'Where faiths are born.', hit: 'braam', ms: 2400 },
      // encyclopedia.json history 563 BCE "Siddhartha Gautama is born at Lumbini (now in Nepal)"; wonders.json Lumbini (NPL);
      // https://en.wikipedia.org/wiki/Gautama_Buddha — "According to Buddhist legends, he was born in Lumbini, in what is now
      // Nepal, to royal parents of the Shakya clan" (hence "by tradition")
      { kind: 'fact', kicker: 'Lumbini, Nepal', text: 'A prince was born here.', sub: 'By tradition. Later called the Buddha.', at: { lonlat: LUMBINI, zoom: 2 }, hit: 'boom', ms: 5300 },
      {
        kind: 'burst', beatMs: 3700, hit: 'tick',
        facts: [
          // encyclopedia.json history: "Vardhamana Mahavira, the 24th Tirthankara of Jainism, is born near Vaishali"
          { text: 'Mahavira, near Vaishali', sub: '24th Tirthankara of Jainism', at: { lonlat: VAISHALI, zoom: 2 } },
          // encyclopedia.json arts "Guru Nanak Gurpurab" (Nankana Sahib, Pakistan); features worship "Gurdwara Janam Asthan"
          { text: 'Guru Nanak, Nankana Sahib', sub: 'Founder of Sikhism · Pakistan', at: { lonlat: NANKANA, zoom: 2 } },
        ],
      },
      // lenses.json "religion": largest religion of each district
      { kind: 'lens', lens: 'religion', kicker: 'Seen from above', text: 'Every colour is a faith.', at: { home: true, tilt: true }, hit: 'riser', ms: 3700 },
      // https://en.wikipedia.org/wiki/Mal%C3%A9_Friday_Mosque — "Completed in 1658… coral boulders… the basic materials";
      // cityinfo.json Malé known_for "Hukuru Miskiy (Old Friday Mosque), a 17th-century coral-stone mosque"
      { kind: 'city', city: 'Malé', kicker: 'Malé, Maldives', text: 'A mosque built of coral, 1658.', hit: 'shimmer', ms: 3700 },
      {
        kind: 'burst', beatMs: 3050, hit: 'tick',
        facts: [
          { text: 'Tshechu: masked dances, Bhutan', at: { city: 'Paro' } }, // encyclopedia.json arts "Tshechu" (Paro, Thimphu)
          { text: 'Esala Perahera: elephants, Kandy', at: { city: 'Kandy' } }, // arts "Kandy Esala Perahera"
          { text: 'Bengali New Year: dawn parade, Dhaka', at: { city: 'Dhaka' } }, // arts "Pohela Boishakh" / "Mangal Shobhajatra" (at dawn)
        ],
      },
      { kind: 'cta', kicker: 'Every city has its festival', text: 'Find yours.', ms: 3350 },
    ],
  },

  // ───────────────────────────── 4. THE WILD ─────────────────────────────
  // Music: intro-naraina (the film starts ≈ 12.4 s into it). The full groove carries the hunt, the mangroves and the
  // rush of animals across all seven nations; the music's only stop (excerpt 33.4–34.9 s) falls on the black
  // "Around 1900" card, and the lions' count rolls up as the groove comes back.
  {
    id: 'wild',
    name: 'The wild: tigers, mangroves, rhinos, lions',
    music: 'intro-naraina',
    scenes: [
      { kind: 'title', text: 'Something is watching you.', hit: 'boom', ms: 2400 },
      // https://en.wikipedia.org/wiki/Sundarbans — "the world's largest mangrove forest" (Bangladesh's Khulna Division and
      // West Bengal); "tigers live here and swim among the mangrove islands"; lenses.json "protected" lights the wild places
      // (the Sundarbans glow dark green; the lens stays on through the rush of animals)
      { kind: 'lens', lens: 'protected', kicker: "The Sundarbans · Earth's largest mangrove forest", text: 'Here, tigers swim between islands.',
        at: { lonlat: SUNDARBANS, zoom: 1.9, tilt: true }, hit: 'braam', ms: 3300 },
      // site data (coordinator, Dec 2026): 3,682 wild tigers in India (2022 estimate), "most of the world's wild tigers";
      // facts.json #34 the Bengal tiger is the national animal of Bangladesh and of India
      { kind: 'fact', kicker: 'Bengal tiger · India, 2022', count: { to: 3682 }, text: 'wild tigers',
        sub: "Most of the world's. National animal of India and Bangladesh.", at: { country: 'IND' }, hit: 'boom', ms: 4750 },
      // the rush: one animal per two beats, the camera jumping across the seven nations
      { kind: 'burst', beatMs: 1482, facts: [
        // research facts-nature.json bt-60-forest (high): the constitution requires at least 60% forest, for all time
        { text: '60% forest, forever', sub: 'Bhutan, by its constitution', at: { country: 'BTN' } },
        // site data (coordinator): 4,075 one-horned rhinos (March 2025: India 3,323, Nepal 752);
        // https://en.wikipedia.org/wiki/Indian_rhinoceros — "In the early 1900s, the Indian rhinoceros was almost extinct";
        // city 241 = Bharatpur, Nepal (Chitwan)
        { text: 'One-horned rhinos', sub: 'Chitwan, Nepal · back from the brink', at: { city: 241, zoom: 2 } },
        // encyclopedia.json wildlife "Snow leopard" (high Himalaya, Karakoram, Hindu Kush); features.json wildlife
        // "Chitral Gol National Park"; https://en.wikipedia.org/wiki/Chitral_Gol_National_Park — "snow leopards have also been
        // increasingly seen in the park" (Chitral, Khyber Pakhtunkhwa: undisputed, so the country is named)
        { text: 'Snow leopards', sub: 'Hindu Kush, Pakistan', at: { lonlat: [71.667, 35.933], zoom: 1.8 } },
        // https://en.wikipedia.org/wiki/Indus_river_dolphin — "does not have a crystalline eye lens, rendering it effectively
        // blind… Navigation and hunting are carried out using echolocation"; "the national mammal of Pakistan" (facts.json #38)
        { text: 'Nearly blind river dolphins', sub: "The Indus · Pakistan's national mammal", at: { city: 'Sukkur', zoom: 2 } },
        // encyclopedia.json wildlife "Whale shark": South Ari Atoll hosts a year-round aggregation (features.json wildlife
        // "South Ari Marine Protected Area")
        { text: 'Whale sharks, all year', sub: 'South Ari, Maldives', at: { lonlat: SOUTH_ARI, zoom: 1.6 } },
        // https://en.wikipedia.org/wiki/Minneriya_National_Park — "Large numbers of Sri Lankan elephants are attracted to grass
        // fields on the edges of the reservoir during the dry season"; features.json wildlife "Minneriya National Park"
        { text: 'Elephant herds gather', sub: 'Minneriya, Sri Lanka · every dry season', at: { lonlat: [80.85, 8.03], zoom: 2 } },
      ] },
      // the count played backwards, then forwards. https://en.wikipedia.org/wiki/Asiatic_lion — "By 1880, no lion survived
      // in Guna, Deesa and Palanpur districts, and only about a dozen lions were left in Junagadh district"; "By the turn of
      // the century, the Gir forest held the only Asiatic lion population in India" (no number on screen)
      { kind: 'title', kicker: 'Around 1900', text: "India's lions: almost gone.", ms: 2500 },
      // site data (coordinator) and https://en.wikipedia.org/wiki/Asiatic_lion — "an estimated 891 lions in the wild" (May
      // 2025); encyclopedia.json wildlife "Asiatic lion": the only wild lions outside Africa, in and around Gir
      { kind: 'fact', kicker: 'Gir, Gujarat · 2025', count: { to: 891 }, text: 'wild lions today', sub: 'The only wild lions outside Africa.',
        at: { city: 'Junagadh', zoom: 1.8, tilt: true }, hit: 'braam', ms: 4600 },
      { kind: 'cta', kicker: 'Seven nations, one wild land', text: 'What lives near your city?', ms: 3400 },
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
