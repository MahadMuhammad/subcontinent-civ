import type { IntroVariant } from './types';

// Five intro films (set B): megacities, gifts to the world, faiths & festivals, the wild, islands & coasts.
// Every on-screen claim is backed by app/public/data; the file and field are cited in a comment beside it.
// Claims that rest on general knowledge are marked "general knowledge" and are listed in the author's report.
// Checked by scratchpad/variants-b/check.mjs (cities resolve, lens keys exist, countries valid, numbers match).

export const VARIANTS_B: IntroVariant[] = [
  // ───────────────────────────── 1. MEGACITIES ─────────────────────────────
  {
    id: 'megacities',
    name: 'Megacities: the biggest crowds on Earth',
    music: 'intro-jalandhar',
    scenes: [
      { kind: 'title', text: 'You think you know this land?', hit: 'tick', ms: 2600 },
      // meta.json totals.ALL.pop = 1,939,369,368 (facts.json #44 "1.94 billion"); world ≈ 8.2 billion (general knowledge) → 23.7 %
      { kind: 'lens', lens: 'lights', kicker: 'After dark', text: 'Nearly one in four humans live here.', at: { home: true, tilt: true }, hit: 'braam', ms: 3000 },
      // cities.json Dhaka pop = 37,307,160 (facts.json #146 largest urban area); Australia ≈ 27 million (general knowledge)
      { kind: 'fact', kicker: 'Dhaka', count: { to: 37307160 }, text: 'people in one city', sub: 'The biggest city on the map. More than all of Australia.', at: { city: 'Dhaka' }, hit: 'boom', ms: 3000 },
      {
        kind: 'burst', beatMs: 700, hit: 'tick',
        facts: [
          { text: 'Delhi · 31.4 million', at: { city: 'Delhi' } }, // cities.json Delhi pop 31,422,508
          { text: 'Mumbai · 25.9 million', at: { city: 'Mumbai' } }, // cities.json Mumbai pop 25,910,532
          { text: 'Kolkata · 23.3 million', at: { city: 'Kolkata' } }, // cities.json Kolkata pop 23,314,585
          { text: 'Karachi · 21.0 million', at: { city: 'Karachi' } }, // cities.json Karachi pop 21,031,703
          { text: 'Bengaluru · 15.2 million', at: { city: 'Bengaluru' } }, // cities.json Bengaluru pop 15,178,533
          { text: 'Lahore · 14.3 million', at: { city: 'Lahore' } }, // cities.json Lahore pop 14,305,060
          { text: 'Chattogram · 5.2 million', at: { city: 'Chattogram' } }, // cities.json Chattogram pop 5,175,717
          { text: 'Kathmandu · 3.9 million', at: { city: 'Kathmandu' } }, // cities.json Kathmandu pop 3,862,697
        ],
      },
      // facts.json #45: Bangladesh about 1,200 people per km² (India 456, Bhutan 19)
      { kind: 'lens', lens: 'density', kicker: 'The most crowded nation', text: 'Bangladesh: 1,200 people per km².', at: { country: 'BGD' }, hit: 'whoosh', ms: 2800 },
      // facts.json #51 / districts.json Karachi Central density 58,674.7 (2023)
      { kind: 'fact', kicker: 'Karachi Central', count: { to: 58675 }, text: 'people per km²', sub: 'The most crowded district on the map.', at: { city: 'Karachi' }, hit: 'boom', ms: 2800 },
      // facts.json #150: Mumbai, birthplace of the most Great People: 1,584 (849 in film); cities.json epithet "Financial Capital"
      { kind: 'city', city: 'Mumbai', kicker: 'Financial Capital', text: '1,584 famous people were born here.', hit: 'shimmer', ms: 3000 },
      // facts.json #145 / cities.json Islamabad founded_year 1960, pop 4,913,528
      { kind: 'fact', kicker: 'Islamabad', text: 'Founded in 1960. Now 4.9 million.', sub: 'One of the youngest big cities on the map.', at: { city: 'Islamabad' }, hit: 'tick', ms: 2600 },
      // facts.json #149 / cities.json Thimphu pop 138,446: smallest of the seven national capitals
      { kind: 'fact', kicker: 'And then, Thimphu', count: { to: 138446 }, text: 'people in a whole capital', sub: 'The smallest of the seven capitals.', at: { city: 'Thimphu' }, hit: 'shimmer', ms: 2600 },
      // facts.json #148: the map has 577 cities
      { kind: 'cta', kicker: '577 cities over 100,000 people', text: 'Your turn. Find your city.', ms: 3500 },
    ],
  },

  // ───────────────────────────── 2. GIFTS TO THE WORLD ─────────────────────────────
  {
    id: 'gifts-to-the-world',
    name: 'Gifts to the world: ideas, inventions, Nobel laureates',
    music: 'intro-discovery',
    scenes: [
      { kind: 'title', kicker: 'What if the subcontinent were a Civilization game?', text: 'Look at its tech tree.', hit: 'braam', ms: 2800 },
      // encyclopedia.json impact "Decimal place-value numerals and zero" (India); facts.json #187
      { kind: 'fact', kicker: 'Discovered here', text: 'Zero.', sub: 'The number the whole world counts with.', at: { country: 'IND' }, hit: 'boom', ms: 2500 },
      {
        kind: 'burst', beatMs: 750, hit: 'tick',
        facts: [
          { text: 'Chess', sub: 'Born here as chaturanga' }, // encyclopedia.json impact "Chess (chaturanga)"; facts.json #188
          { text: 'Buttons', sub: 'Carved from shell at Mohenjo-daro', at: { city: 'Larkana' } }, // impact "Ornamental buttons" (Mohenjo-daro); cities.json Larkana wonders: Mohenjo-daro
          { text: 'Shampoo', sub: 'From Hindi champo: to press', at: { city: 'Patna' } }, // impact "Shampoo" (Bengal / Bihar)
          { text: 'Damascus steel', sub: 'Forged from wootz of South India and Sri Lanka', at: { country: 'LKA' } }, // impact "Wootz crucible steel"; facts.json #192
          { text: 'Pi, before Newton', sub: "Madhava's infinite series, Kerala", at: { city: 'Thrissur' } }, // impact "Kerala school infinite series"; facts.json #191
          { text: 'Snakes and ladders', sub: 'And pachisi, the mother of ludo' }, // impact "Snakes and ladders, pachisi (ludo)"
          { text: 'War rockets', sub: "Tipu Sultan's rockets inspired Britain's", at: { city: 'Mysore' } }, // impact "Mysorean rockets"; facts.json #194
        ],
      },
      // impact "Bose-Einstein statistics" (Dhaka, 1924); facts.json #195
      { kind: 'fact', kicker: 'Dhaka, 1924', text: 'Every boson is named after him.', sub: 'Satyendra Nath Bose, at Dhaka University.', at: { city: 'Dhaka' }, hit: 'boom', ms: 2600 },
      // impact "Oral rehydration therapy" (Dhaka and Kolkata); facts.json #196. ORS = salts + sugar in water (general knowledge)
      { kind: 'fact', kicker: 'Dhaka and Kolkata', text: 'Salt, sugar, water.', sub: 'Oral rehydration has saved tens of millions of lives.', at: { city: 'Kolkata' }, hit: 'tick', ms: 2600 },
      // impact "Golconda diamonds": only known source until the 1720s; gave the Koh-i-Noor (Golconda is in Hyderabad, India: general knowledge)
      { kind: 'fact', kicker: 'Golconda', text: 'The Koh-i-Noor came from here.', sub: "Until the 1720s, the world's only known diamonds.", at: { city: 8 }, hit: 'shimmer', ms: 2600 },
      // facts.json #165: 20,022 notable people born on this map
      { kind: 'lens', lens: 'great_people', kicker: 'Every light is a life', text: '20,022 notable people born here.', at: { home: true, tilt: true }, hit: 'riser', ms: 2800 },
      // facts.json #178/#179: 13 Nobel laureates born in the seven countries, 13 prizes by field (3+3+2+2+2+1)
      { kind: 'fact', kicker: 'Born on this map', count: { to: 13 }, text: 'Nobel Prizes', sub: 'From Kolkata to Lahore, Chattogram and Mingora.', at: { home: true }, hit: 'boom', ms: 2400 },
      {
        kind: 'burst', beatMs: 850, hit: 'tick',
        facts: [
          { text: 'Tagore · Literature, 1913', sub: 'He wrote the anthems of India and Bangladesh', at: { city: 'Kolkata' } }, // facts.json #180; encyclopedia arts "Rabindra Sangeet"
          { text: 'Raman · Physics, 1930', at: { city: 'Tiruchirappalli' } }, // facts.json #181
          { text: 'Abdus Salam · Physics, 1979', at: { city: 'Jhang' } }, // facts.json #183
          { text: 'Chandrasekhar · Physics, 1983', at: { city: 'Lahore' } }, // facts.json #142
          { text: 'Yunus · Peace, 2006', at: { city: 'Chattogram' } }, // facts.json #185; cities.json Chattogram great_people incl. Muhammad Yunus
          { text: 'Malala · Peace, 2014', at: { city: 'Mingora' } }, // facts.json #186
        ],
      },
      { kind: 'cta', kicker: 'Who was born in your city?', text: 'Your turn. Find your city.', ms: 3500 },
    ],
  },

  // ───────────────────────────── 3. FAITHS & FESTIVALS ─────────────────────────────
  {
    id: 'faiths-and-festivals',
    name: 'Faiths and festivals: where great traditions began',
    music: 'intro-vadodara',
    opener: true,
    scenes: [
      { kind: 'title', kicker: 'Seven nations', text: 'Where faiths are born.', hit: 'braam', ms: 2600 },
      // encyclopedia.json impact "Spread of Buddhism across Asia": Siddhartha Gautama born Lumbini; wonders.json #40 Lumbini (NPL)
      // (that he was born a prince: general knowledge)
      { kind: 'fact', kicker: 'Lumbini, Nepal', text: 'A prince was born here.', sub: 'Siddhartha Gautama. The world calls him the Buddha.', at: { lonlat: [83.276, 27.481], zoom: 2 }, hit: 'boom', ms: 3000 },
      {
        kind: 'burst', beatMs: 1000, hit: 'tick',
        facts: [
          // encyclopedia.json history: "Vardhamana Mahavira, the 24th Tirthankara of Jainism, is born near Vaishali"; features worship "Vaishali"
          { text: 'Mahavira', sub: '24th Tirthankara of Jainism, born near Vaishali', at: { lonlat: [85.126, 25.987], zoom: 2 } },
          // encyclopedia.json arts "Guru Nanak Gurpurab" (Nankana Sahib, Pakistan); features worship "Gurdwara Janam Asthan"
          { text: 'Guru Nanak', sub: 'Founder of Sikhism, born at Nankana Sahib, Pakistan', at: { lonlat: [73.697, 31.447], zoom: 2 } },
          // cities.json Varanasi epithet "Holy City", founded_year -800
          { text: 'Varanasi', sub: 'A holy city, founded around 800 BCE', at: { city: 'Varanasi' } },
        ],
      },
      // lenses.json "religion": largest religion of each district
      { kind: 'lens', lens: 'religion', kicker: 'Seen from above', text: 'Every colour is a faith.', at: { home: true, tilt: true }, hit: 'riser', ms: 3000 },
      {
        kind: 'burst', beatMs: 850, hit: 'tick',
        facts: [
          { text: 'Umerkot, Pakistan: 55% Hindu', at: { city: 'Umerkot' } }, // facts.json #77; districts.json Umer Kot rel_hindu 0.5466
          { text: 'Rangamati, Bangladesh: 57% Buddhist', at: { lonlat: [92.223, 22.806] } }, // facts.json #81; districts.json Rangamati rel_buddhist 0.5726
          { text: 'Champhai, India: 98% Christian', at: { lonlat: [93.241, 23.545] } }, // facts.json #72; districts.json Champhai rel_christian 0.9817
          { text: 'Tarn Taran, India: 93% Sikh', at: { lonlat: [74.847, 31.334] } }, // facts.json #73; districts.json Tarn Taran rel_sikh 0.9333
          { text: 'Panchthar, Nepal: 56% follow Kirat', at: { lonlat: [87.856, 27.148] } }, // facts.json #82; districts.json Panchthar x_rel_kirat 0.5571
        ],
      },
      // cityinfo.json Malé known_for: "Hukuru Miskiy (Old Friday Mosque), a 17th-century coral-stone mosque"
      { kind: 'city', city: 'Malé', kicker: 'Malé, Maldives', text: 'A 17th-century mosque built of coral.', hit: 'shimmer', ms: 2800 },
      {
        kind: 'burst', beatMs: 800, hit: 'tick',
        facts: [
          { text: 'Diwali', sub: 'Lights for Hindus, Jains and Sikhs alike', at: { home: true } }, // encyclopedia.json arts "Diwali / Deepavali"
          { text: 'Durga Puja', sub: 'Ten days for the goddess in Kolkata', at: { city: 'Kolkata' } }, // arts "Durga Puja"
          { text: 'Mangal Shobhajatra', sub: 'Dawn parade of the Bengali New Year, Dhaka', at: { city: 'Dhaka' } }, // arts "Pohela Boishakh"
          { text: 'Esala Perahera', sub: "Elephants honour the Buddha's tooth relic in Kandy", at: { city: 'Kandy' } }, // arts "Kandy Esala Perahera"
          { text: 'Tshechu', sub: 'Masked dances at every dzong, Paro', at: { city: 'Paro' } }, // arts "Tshechu" (Bhutan: Paro, Thimphu)
          { text: 'Dhamal', sub: 'Sufi drums at the shrine in Sehwan', at: { lonlat: [67.859, 26.419], zoom: 2 } }, // arts "Dhamal", "Urs of Lal Shahbaz Qalandar"; features worship "Shrine of Lal Shahbaz Qalandar"
          { text: 'Tihar', sub: 'Five days that honour crows, dogs and cows', at: { city: 'Kathmandu' } }, // arts "Tihar"
          { text: 'Kumbh Mela', sub: 'Among the largest peaceful gatherings on Earth', at: { city: 'Prayagraj' } }, // arts "Kumbh Mela"
        ],
      },
      { kind: 'cta', kicker: 'Every city has its festival', text: 'Find yours. Share what surprised you.', ms: 3600 },
    ],
  },

  // ───────────────────────────── 4. THE WILD ─────────────────────────────
  {
    id: 'wild',
    name: 'The wild: tigers, rhinos, snow leopards',
    music: 'intro-naraina',
    scenes: [
      { kind: 'title', text: 'Something is watching you.', hit: 'tick', ms: 2400 },
      // lenses.json "wild_flagship": most-recorded flagship species in each place
      { kind: 'lens', lens: 'wild_flagship', kicker: 'The wild kingdom', text: 'Tigers. Rhinos. Snow leopards. Dolphins.', at: { home: true, tilt: true }, hit: 'braam', ms: 3000 },
      // encyclopedia.json wildlife "Bengal tiger": India's 2022 count about 3,700, roughly three-quarters of the world; facts.json #27 cluster in Chandrapur
      { kind: 'fact', kicker: 'Bengal tiger', count: { to: 3700 }, text: 'wild tigers in India', sub: "About three in four of the world's tigers.", at: { city: 'Chandrapur' }, hit: 'boom', ms: 3000 },
      // facts.json #11: mangroves cover 19,376 km² on the map; WHS Sundarbans in BGD (wonders #38) and IND (wonders #29)
      { kind: 'fact', kicker: 'Mangroves', count: { to: 19376, suffix: ' km²' }, text: 'of tidal forest', sub: 'The Sundarbans: tiger country shared by Bangladesh and India.', at: { lonlat: [89.465, 22.05] }, hit: 'whoosh', ms: 2800 },
      // encyclopedia.json wildlife "Indian rhinoceros": about 200 by 1900, over 4,000 now, mostly Kaziranga and Chitwan; Bharatpur (id 241) is Chitwan's city
      { kind: 'fact', kicker: 'Chitwan, Nepal', count: { to: 4000, suffix: '+' }, text: 'one-horned rhinos today', sub: 'Hunted down to about 200 by 1900.', at: { city: 241 }, hit: 'boom', ms: 2800 },
      // encyclopedia.json wildlife "Asiatic lion": only wild lions outside Africa, in and around Gir; ~20 c. 1900, 674 in 2020
      { kind: 'fact', kicker: 'Gir, Gujarat', count: { to: 674 }, text: 'wild lions outside Africa', sub: 'All in and around Gir. About 20 in 1900.', at: { city: 'Junagadh' }, hit: 'tick', ms: 2800 },
      {
        kind: 'burst', beatMs: 850, hit: 'tick',
        facts: [
          { text: 'Bhutan: 73% forest', sub: 'The most wooded of the seven', at: { country: 'BTN' } }, // facts.json #41
          { text: 'Snow leopards', sub: 'Hunting on cliffs up to 5,500 m', at: { lonlat: [77.585, 32.505] } }, // wildlife "Snow leopard"; facts.json #28 cluster Lahul & Spiti (districts.json centroid)
          { text: 'Markhor', sub: "Pakistan's spiral-horned national animal", at: { lonlat: [71.685, 35.93] } }, // wildlife "Markhor"; features wildlife "Chitral Gol National Park"
          { text: 'Indus river dolphin', sub: "Pakistan's national mammal, at home near Sukkur", at: { city: 'Sukkur' } }, // facts.json #33, #38
          { text: 'Hundreds of elephants', sub: 'Gather at Minneriya, Sri Lanka, in the dry season', at: { lonlat: [80.851, 8.013] } }, // wildlife "Sri Lankan elephant"; features wildlife "Minneriya National Park"
          { text: 'Whale sharks, all year', sub: 'The largest fish alive, off South Ari Atoll', at: { lonlat: [72.709, 3.551] } }, // wildlife "Whale shark"; features wildlife "South Ari Marine Protected Area" (MDV)
          { text: 'Red panda', sub: 'The original panda, in Himalayan bamboo forests', at: { city: 'Darjeeling' } }, // wildlife "Red panda"; facts.json #31 cluster Darjiling
          { text: 'Olive ridley turtles', sub: 'Hundreds of thousands nest together on Odisha beaches', at: { lonlat: [87.0, 20.744] } }, // wildlife "Olive ridley sea turtle"; features wildlife "Gahirmatha Marine Wildlife Sanctuary"
        ],
      },
      // facts.json #39: 13 of 35 flagship species Endangered or Critically Endangered (incl. tiger, elephants, red panda)
      { kind: 'fact', kicker: 'The catch', count: { to: 13 }, text: 'of 35 iconic animals are endangered', sub: 'Including the tiger, the elephant and the red panda.', at: { home: true }, hit: 'braam', ms: 2800 },
      { kind: 'cta', kicker: 'Tigers, rhinos, snow leopards, dolphins', text: 'Find what lives near your city.', ms: 3500 },
    ],
  },

  // ───────────────────────────── 5. ISLANDS & COASTS ─────────────────────────────
  {
    id: 'islands-and-coasts',
    name: 'Islands and coasts: the Maldives, Sri Lanka, the Bengal delta, the ports',
    music: 'intro-dhaka',
    scenes: [
      // general knowledge: Nepal and Bhutan are landlocked; IND, PAK, BGD, LKA, MDV have coasts
      { kind: 'title', kicker: 'Seven nations', text: 'Only five touch the sea.', hit: 'tick', ms: 2600 },
      // general knowledge: the Maldives is the lowest-lying country on Earth; facts.json #46: about 528,754 people on coral islands
      { kind: 'fact', kicker: 'The Maldives', text: 'The lowest country on Earth.', sub: 'About 528,754 people, all on coral islands.', at: { country: 'MDV' }, hit: 'braam', ms: 3000 },
      // districts.json Malé density 33,065.7 per km² (2022); cityinfo.json Malé: central island, airport island and five other islands
      { kind: 'fact', kicker: 'Malé', count: { to: 33066 }, text: 'people per km²', sub: 'A whole capital, packed onto tiny islands.', at: { city: 'Malé' }, hit: 'boom', ms: 2800 },
      // facts.json #61: highest life expectancy, 82.3 years, around Alifu Dhaalu Atoll (districts.json centroid)
      { kind: 'fact', kicker: 'Alifu Dhaalu Atoll', text: 'The longest lives: 82.3 years.', sub: 'Longer than anywhere else on the map.', at: { lonlat: [72.80, 3.48] }, hit: 'shimmer', ms: 2600 },
      // encyclopedia.json wildlife "Ganges river dolphin": Ganges-Brahmaputra-Meghna systems; lenses.json "elevation"
      { kind: 'lens', lens: 'elevation', kicker: 'The Bengal delta', text: 'Where three great rivers meet the sea.', at: { country: 'BGD' }, hit: 'riser', ms: 3000 },
      // cityinfo.json Chattogram summary: "the busiest port in Bangladesh and the Bay of Bengal"; cities.json epithet "Port City"
      { kind: 'city', city: 'Chattogram', kicker: 'Port City', text: 'The busiest port on the Bay of Bengal.', hit: 'boom', ms: 3000 },
      {
        kind: 'burst', beatMs: 850, hit: 'tick',
        facts: [
          { text: 'Pepper', sub: 'Malabar pepper drew Romans, Arabs and Chinese', at: { city: 'Kochi' } }, // impact "Spices: pepper and cinnamon"
          { text: 'Cinnamon', sub: 'Ceylon cinnamon shaped the age of sea empires', at: { city: 'Galle' } }, // impact "Spices: pepper and cinnamon"
          { text: '155 million tonnes', sub: 'Mundra, the busiest seaport by cargo', at: { lonlat: [69.7, 22.733] } }, // facts.json #114; features ports "Mundra" cargo_mt 155
          { text: '$181 billion', sub: "Karachi, Pakistan's biggest city economy", at: { city: 'Karachi' } }, // facts.json #93
          { text: 'Rockets from the shore', sub: 'Moon and Mars missions launched from Sriharikota', at: { lonlat: [80.222, 13.717] } }, // impact "Lunar and Mars missions" (Sriharikota); wonders #141
          { text: 'A spaceport on the coast', sub: "Sonmiani, Pakistan's launch site", at: { lonlat: [66.75, 25.2] } }, // wonders #143 Sonmiani (Spaceport, PAK); coastal: general knowledge
        ],
      },
      // cityinfo.json Colombo known_for: "Lotus Tower, the tallest self-supported structure in South Asia"
      { kind: 'city', city: 'Colombo', kicker: 'Port City', text: "South Asia's tallest tower stands here.", hit: 'shimmer', ms: 3000 },
      { kind: 'cta', kicker: 'Coast to coast', text: "Find the city you've heard the most about.", ms: 3800 },
    ],
  },
];
