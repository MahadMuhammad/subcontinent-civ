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
const SRIHARIKOTA: [number, number] = [80.222, 13.717];  // wonders.json "Satish Dhawan Space Centre"
const MEHRGARH: [number, number] = [67.62, 29.38];       // eras.json timeline "Mehrgarh" (facts-history pk-cotton anchor)
const TAKTSANG: [number, number] = [89.363, 27.492];     // Paro Taktsang (facts-nature bt-taktsang anchor)
const HANIFARU: [number, number] = [73.146, 5.177];      // Hanifaru Bay, Baa Atoll (facts-nature mv-hanifaru)
const KARACHI: [number, number] = [67.01, 24.86];        // cities.json Karachi (Wikipedia coord)
const NALANDA: [number, number] = [85.443, 25.137];      // wonders.json "Nalanda Mahavihara" (Wikipedia coord)

export const VARIANTS_B: IntroVariant[] = [
  // ───────────────────────────── 1. MEGACITIES ─────────────────────────────
  // (the drift prologue ends on "You think you know this land?", so this film opens on its own line)
  {
    id: 'megacities',
    name: 'Megacities: one in four humans, and your city',
    music: 'intro-megacities',
    stills: [
      { kicker: 'Dhaka · Bangladesh', num: '37,307,160', text: 'people in one city', sub: 'The second-largest city on Earth.' },
      { kicker: 'Karachi, 1729', text: 'A fortified village called Kolachi.', black: true },
      { kicker: 'Karachi · today', num: '21,031,703', text: 'people call it home', sub: 'From one village, in under 300 years.' },
    ],
    scenes: [
      // HOOK. lenses.json "density" (people per km² of every place), the whole land tilted like a tabletop
      { kind: 'lens', lens: 'density', kicker: 'Seen from above', text: 'Now count the people.', at: { home: true, tilt: true }, hit: 'braam', ms: 1900 },
      // DISBELIEF. meta.json totals.ALL.pop = 1,939,369,368; https://en.wikipedia.org/wiki/World_population —
      // "approximately 8.3 billion" (2026) → 23 %, "nearly one in four"
      { kind: 'fact', kicker: 'Seven nations', count: { to: 1939369368 }, text: 'people live here', sub: 'Nearly one in four humans on Earth.', at: { home: true, tilt: true }, hit: 'boom', ms: 3700 },
      // SPOTLIGHT (a card over the map, not the City View: on a phone the panel would cover the moment). cities.json Dhaka
      // pop 37,307,160; cityinfo.json Dhaka summary (Wikipedia lead, UN estimate): "Dhaka is the second largest city by
      // population in the world"
      { kind: 'fact', kicker: 'Dhaka · Bangladesh', count: { to: 37307160 }, text: 'people in one city', sub: 'The second-largest city on Earth.',
        at: { city: 'Dhaka', zoom: 1.6, tilt: true }, hit: 'whoosh', ms: 3800 },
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
          // cityinfo.json Malé summary: "Malé is one of the most densely populated cities in the world" (no head count on
          // screen: the map's own label counts the wider urban area)
          { text: "Malé: among Earth's densest cities", at: { city: 'Malé', zoom: 1.8 } },
        ],
      },
      // REWIND (black, near silence): cityinfo.json Karachi founded_text "1729 (fortified village of Kolachi-jo-Goth)";
      // https://en.wikipedia.org/wiki/Karachi — "formally founded as the fortified village of Kolachi only in 1729"
      // (intro-megacities holds its breath 35.4–41.45 s: the card sits in it, hushed; the count lands on the return,
      // cue 40.0 + 1.5 s of roll)
      { kind: 'title', kicker: 'Karachi, 1729', text: 'A fortified village called Kolachi.', ms: 4400, cue: 35.45, hush: true },
      // PEAK: cities.json Karachi pop 21,031,703 (2025); 2025 − 1729 = 296 years
      // Out of the black, one light at Karachi grows as the number does, over the land at night (lenses.json "lights")
      { kind: 'fact', dark: 'open', lens: 'lights', kicker: 'Karachi · today', count: { to: 21031703 }, text: 'people call it home', sub: 'From one village, in under 300 years.',
        at: { city: 'Karachi', zoom: 1.5 }, hit: 'boom', ms: 4300, cue: 40.0, glow: true },
      // HAND-OVER. meta.json totals.ALL.pop 1.94 billion (no city count on screen: the map's cities are the large
      // urban centres only, and visitors read a count as "all the cities")
      { kind: 'cta', kicker: 'Seven nations. 1.9 billion people.', text: 'One of them is yours.', night: { from: KARACHI } },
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
    stills: [
      { text: "Every number you've ever written…", black: true },
      { kicker: 'Zero · the decimal system', text: 'It started here.', sub: 'Brahmagupta set its rules in 628 CE.' },
      { kicker: 'Bangladesh · Dhaka', text: 'Salt, sugar, water.', sub: 'Proven in Dhaka and Kolkata. Tens of millions saved.' },
    ],
    scenes: [
      { kind: 'title', text: "Every number you've ever written…", hit: 'braam', ms: 2400 },
      // https://en.wikipedia.org/wiki/0 — "A decimal place value grapheme for zero was developed in India"; "Rules governing the
      // use of zero appeared in Brahmagupta's Brahmasputha Siddhanta (7th century)"; https://en.wikipedia.org/wiki/Brahmagupta
      // (composed 628 CE); encyclopedia.json impact "Decimal place-value numerals and zero" (reached Europe as 'Hindu-Arabic
      // numerals'). Framed on the whole land, not one modern state.
      { kind: 'fact', kicker: 'Zero · the decimal system', text: 'It started here.', sub: 'Brahmagupta set its rules in 628 CE.',
        // (a huge 0 on the bar at 15.0 s; it opens and the land is inside it; the words follow)
        dark: 'zero', at: { home: true }, hit: 'boom', ms: 5000, cue: 15.0, glow: true },
      // the rush: one gift every half bar, across four countries (wide shots, so each place is on screen as its line lands)
      { kind: 'burst', beatMs: 1250, hit: 'boom', facts: [
        // https://en.wikipedia.org/wiki/Chaturanga — "first known from India around the seventh century CE"; "the prevailing view
        // among chess historians is that chaturanga is the common ancestor" of chess; encyclopedia.json impact "Chess (chaturanga)"
        { text: 'Chess', sub: 'India · from chaturanga', at: { country: 'IND' } },
        // https://en.wikipedia.org/wiki/Cotton — "The earliest evidence of the use of cotton in the Old World… was found in a
        // string of eight copper beads at the Neolithic site of Mehrgarh… Balochistan, Pakistan" (facts-history pk-cotton, high;
        // hedge: "some of": cotton of about that age is reported from the Jordan valley too)
        { text: "Some of the oldest cotton known", sub: 'Mehrgarh, Pakistan', at: { lonlat: MEHRGARH, zoom: 1.1 } },
        // https://en.wikipedia.org/wiki/Cinnamomum_verum — "true cinnamon or Ceylon cinnamon… native to Sri Lanka"
        { text: 'True cinnamon', sub: 'Native to Sri Lanka', at: { country: 'LKA' } },
        // https://en.wikipedia.org/wiki/Araniko — born in the Kathmandu Valley, "known for building the White Stupa at the
        // Miaoying Temple in Beijing" (1279–1288, still standing; facts-history np-araniko, high)
        { text: "Beijing's White Stupa", sub: "Built by Nepal's Araniko", at: { city: 'Kathmandu', zoom: 1.1 } },
        // https://en.wikipedia.org/wiki/Gross_National_Happiness — 1972, "more important than Gross Domestic Product"; 2011 UN
        // resolution 65/309 urged "member nations to follow the example of Bhutan and measure happiness"
        { text: 'Happiness before wealth', sub: 'Bhutan, 1972. The UN followed.', at: { city: 'Thimphu', zoom: 1.1 } },
      ] },
      // https://en.wikipedia.org/wiki/Nalanda_mahavihara — "Widely considered to be among the greatest centres of learning in the
      // ancient world and often referred to as 'the world's first residential university'"; students and pilgrims came from
      // China (Xuanzang, Yijing) and Korea; wonders.json "Nalanda Mahavihara" (coord 25.137 N, 85.443 E)
      { kind: 'fact', kicker: 'India · Nalanda', text: 'Students crossed Asia to learn here.', sub: "Often called the world's first residential university.",
        at: { lonlat: NALANDA, zoom: 2, tilt: true }, ms: 3750 },
      // encyclopedia.json impact "Oral rehydration therapy": "Clinical trials in Dhaka (Cholera Research Laboratory, now
      // icddr,b) and Kolkata established ORS, which has saved tens of millions of lives"; facts.json #196
      // (cue: on the bar line at 30.0 s, two bars before the hand-over)
      { kind: 'fact', kicker: 'Bangladesh · Dhaka', text: 'Salt, sugar, water.', sub: 'Proven in Dhaka and Kolkata. Tens of millions saved.',
        at: { city: 'Dhaka', zoom: 2 }, hit: 'boom', ms: 5000, cue: 30.0 },
      { kind: 'cta', kicker: 'This is your inheritance', text: 'Find your city.', ms: 3200 },
    ],
  },

  // ───────────────────────────── 3. FAITHS & FESTIVALS ─────────────────────────────
  {
    id: 'faiths-and-festivals',
    name: 'Faiths and festivals: one lamp, then a land of lights',
    music: 'intro-faiths',
    scenes: [
      // HOOK: black, one line, in the music's held breath (intro-faiths 12.9–17.3 s: a single note at 15.0 s, then the band
      // comes back at 17.3 s with the land of lights; the card keeps the whole breath so the reveal stays on the return)
      { kind: 'title', text: 'First, one lamp.', ms: 4700, hush: true },
      // AWE. lenses.json "lights" (night lights seen from space); encyclopedia.json arts "Diwali / Deepavali"
      // (festival of lights of Hindus, Jains and Sikhs) and "Tihar" (Nepal's five-day festival of lights);
      // lamps, candles and lanterns too on https://en.wikipedia.org/wiki/Vesak and https://en.wikipedia.org/wiki/Mid-Sha%27ban
      { kind: 'lens', lens: 'lights', kicker: 'Diwali · Tihar · Vesak · Shab-e-Barat', text: 'Then a whole land of lights.', at: { home: true, tilt: true }, hit: 'braam', ms: 2400, glow: true },
      // DISBELIEF. https://en.wikipedia.org/wiki/2025_Prayag_Maha_Kumbh_Mela — 13 Jan–26 Feb 2025, "spanning 45 days",
      // "more than 660 million (66 crores) people had taken a dip", at the Triveni Sangam (Ganges, Yamuna, Saraswati);
      // encyclopedia.json arts "Kumbh Mela": "among the largest peaceful gatherings on Earth" (the count is the official one,
      // and it counts dips, not separate people: hence "holy dips")
      { kind: 'fact', kicker: 'Kumbh Mela · Prayagraj, 2025', count: { to: 660, prefix: 'Over ', suffix: ' million' }, text: 'holy dips where rivers meet', sub: 'In 45 days, by official count.', at: { lonlat: [81.885, 25.424], zoom: 0.6, tilt: true }, hit: 'boom', ms: 4400 },
      // WARMTH. https://en.wikipedia.org/wiki/Golden_Temple — "Over 100,000 vegetarian meals are served at the langar every
      // day"; "The meal is served by volunteers"; "Everyone sits on the floor in rows"; "regardless of faith"
      { kind: 'fact', kicker: 'Golden Temple · Amritsar', count: { to: 100000, prefix: 'Over ' }, text: 'free meals, every day', sub: 'Served by volunteers. Everyone sits together.', at: { city: 'Amritsar', zoom: 0.6, tilt: true }, hit: 'boom', ms: 4200 },
      // SCALE. facts.json #71 "By the latest censuses (district totals), the region counts… 559.6 million Muslims" (a floor:
      // India's count is from 2011), hence "Over 550 million"; encyclopedia.json arts "Eid al-Fitr" (celebrated across the
      // subcontinent). Cities from four nations, India's among them
      { kind: 'fact', kicker: 'Eid', count: { to: 550, prefix: 'Over ', suffix: ' million' }, text: 'celebrate Eid here', sub: 'From Lahore and Delhi to Dhaka and Malé.', at: { home: true, tilt: true }, hit: 'whoosh', ms: 4200 },
      // the lights go down: the plain land again, so the holy places are not all one glowing field
      { kind: 'lens', lens: 'land', kicker: 'One land', text: 'Many ways to pray.', at: { home: true }, ms: 2474 },
      // RUSH across six nations, one holy place per two beats
      {
        kind: 'burst', beatMs: 1237, hit: 'whoosh',
        facts: [
          // facts-history np-lumbini (high): Ashoka's pillar at Lumbini marks the Buddha's birthplace
          // (https://en.wikipedia.org/wiki/Lumbini_pillar_inscription — "The Lumbini pillar itself, set up where the Buddha was
          // born"); wonders.json "Lumbini" (NPL). The evidence is in the stone, so no hedge on screen (rewind names the pillar)
          { text: "Lumbini: the Buddha's birthplace", sub: 'Nepal', at: { lonlat: LUMBINI, zoom: 0.7 } },
          // encyclopedia.json history: "Vardhamana Mahavira, the 24th Tirthankara of Jainism, is born near Vaishali" (or
          // Kundagrama elsewhere in Bihar: the traditions differ, both in Bihar)
          { text: 'Mahavira, born in Bihar', sub: 'Jainism · India', at: { lonlat: VAISHALI, zoom: 0.7 } },
          // https://en.wikipedia.org/wiki/Nankana_Sahib — Guru Nanak "was born and based here"; encyclopedia arts "Guru Nanak Gurpurab"
          { text: "Nankana Sahib: Guru Nanak's birthplace", sub: 'Pakistan', at: { lonlat: NANKANA, zoom: 0.7 } },
          // https://en.wikipedia.org/wiki/Christianity_in_Kerala — "Cosmas Indicopleustes wrote of Syrian Christians he met in
          // Malabar and Sri Lanka in the 6th century" (Malabar: today's Kerala)
          { text: 'Christians here since the 500s', sub: 'Kerala, India', at: { lonlat: [76.4, 9.95], zoom: 0.6 } },
          // https://en.wikipedia.org/wiki/Mal%C3%A9_Friday_Mosque — "Completed in 1658", built of coral stone; cityinfo.json Malé
          { text: 'A mosque of coral, 1658', sub: 'Malé, Maldives', at: { city: 'Malé', zoom: 0.6 } },
          // https://en.wikipedia.org/wiki/Paro_Taktsang — "clings to a cliff about 900 m above the Paro valley" (facts-nature
          // bt-taktsang, high)
          { text: 'A monastery on a cliff', sub: "Tiger's Nest, Bhutan", at: { lonlat: TAKTSANG, zoom: 1.4 } },
        ],
      },
      // PEAK: unity. https://en.wikipedia.org/wiki/Adam%27s_Peak — "revered as a holy site by Buddhists, Sri Lankan Hindus, and
      // some Muslims and Christians"; the footprint is "identified differently by adherents of several religious traditions";
      // wonders.json "Adam's Peak"; "famous for the Sri Pada… 'sacred footprint'… whose name is also used for the mountain
      // itself" (the name most Sri Lankans use). Summit 6.8096 N, 80.4997 E
      { kind: 'fact', kicker: "Sri Pada · Adam's Peak", text: 'One footprint. Four faiths.', sub: 'Holy to Buddhists, Hindus, and some Muslims and Christians.', at: { lonlat: [80.4997, 6.8096], zoom: 1.1, tilt: true }, hit: 'boom', ms: 4700 },
      { kind: 'cta', kicker: 'Every city has holy days', text: 'What does yours celebrate?', ms: 3400 },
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
    musicStart: 12.4,
    stills: [
      { text: 'Something is watching you.', black: true },
      { kicker: 'Around 1900', text: "India's lions: almost gone.", black: true },
      { kicker: 'Gir, Gujarat · 2025', num: '891', text: 'wild lions today', sub: 'The only wild lions outside Africa.' },
    ],
    scenes: [
      { kind: 'title', text: 'Something is watching you.', hit: 'boom', ms: 3000, eyes: true },
      // https://en.wikipedia.org/wiki/Sundarbans — "the world's largest mangrove forest" (Bangladesh's Khulna Division and
      // West Bengal); "tigers live here and swim among the mangrove islands". A card over the painted map (the mangrove hexes
      // in their own dark green). (Not the "protected" lens: it is WDPA-derived and the public build leaves it out, so the
      // scene played with no caption; not "forest" either: the land-cover survey counts mangroves apart from trees.)
      { kind: 'fact', kicker: 'Bangladesh · India', text: 'Here, tigers swim between islands.', sub: "The Sundarbans, Earth's largest mangrove forest.",
        at: { lonlat: SUNDARBANS, zoom: 1.9, tilt: true }, ms: 3100 }, // (the tigers' count lands on the downbeat at 20.0 s)
      // https://en.wikipedia.org/wiki/Bengal_tiger — "As of 2022, the Bengal tiger population was estimated at 3,167–3,682
      // individuals in India"; "It is the national animal of India and Bangladesh" (facts.json #34); encyclopedia.json
      // wildlife "Bengal tiger": India's 2022 census "about 3,700 wild tigers, roughly three-quarters of the world total"
      // (hence "Most of the world's")
      { kind: 'fact', kicker: 'Bengal tiger · India, 2022', count: { to: 3682 }, text: 'wild tigers',
        sub: "Most of the world's. National animal of India and Bangladesh.", at: { country: 'IND' }, hit: 'boom', ms: 4470 },
      // the rush: one animal per two beats (half bars from the downbeat at 22.97 s), the camera jumping across the seven nations
      { kind: 'burst', beatMs: 1482, facts: [
        // research facts-nature.json bt-60-forest (high): the constitution requires at least 60% forest, for all time
        // (framed on a point in Bhutan: a whole-country frame shows Bangladesh on a phone)
        { text: '60% forest, forever', sub: 'Bhutan, by its constitution', at: { lonlat: [90.4, 27.4], zoom: 1.6 } },
        // site data (coordinator): 4,075 one-horned rhinos (March 2025: India 3,323, Nepal 752);
        // https://en.wikipedia.org/wiki/Indian_rhinoceros — "In the early 1900s, the Indian rhinoceros was almost extinct";
        // city 241 = Bharatpur, Nepal (Chitwan)
        { text: 'Rhinos, back from the brink', sub: 'Chitwan, Nepal', at: { city: 241, zoom: 2 } },
        // encyclopedia.json wildlife "Snow leopard" (high Himalaya, Karakoram, Hindu Kush); features.json wildlife
        // "Chitral Gol National Park"; https://en.wikipedia.org/wiki/Chitral_Gol_National_Park — "snow leopards have also been
        // increasingly seen in the park" (Chitral, Khyber Pakhtunkhwa: undisputed, so the country is named)
        { text: 'Snow leopards', sub: 'Hindu Kush, Pakistan', at: { lonlat: [71.667, 35.933], zoom: 1.8 } },
        // https://en.wikipedia.org/wiki/Indus_river_dolphin — "does not have a crystalline eye lens, rendering it effectively
        // blind… Navigation and hunting are carried out using echolocation"; "the national mammal of Pakistan" (facts.json #38)
        { text: 'Nearly blind river dolphins', sub: "Indus · Pakistan's national mammal", at: { city: 'Sukkur', zoom: 2 } },
        // encyclopedia.json wildlife "Whale shark": South Ari Atoll hosts a year-round aggregation (features.json wildlife
        // "South Ari Marine Protected Area")
        { text: 'Whale sharks, all year', sub: 'South Ari, Maldives', at: { lonlat: SOUTH_ARI, zoom: 1.6 } },
        // https://en.wikipedia.org/wiki/Minneriya_National_Park — "Large numbers of Sri Lankan elephants are attracted to grass
        // fields on the edges of the reservoir during the dry season"; features.json wildlife "Minneriya National Park"
        { text: 'Elephants gather every dry season', sub: 'Minneriya, Sri Lanka', at: { lonlat: [80.85, 8.03], zoom: 2 } },
      ] },
      // the count played backwards, then forwards. https://en.wikipedia.org/wiki/Asiatic_lion — "By 1880, no lion survived
      // in Guna, Deesa and Palanpur districts, and only about a dozen lions were left in Junagadh district"; "By the turn of
      // the century, the Gir forest held the only Asiatic lion population in India" (no number on screen)
      // (cue: the card's reading time ends as intro-naraina's stop, 33.05–34.85 s, ends)
      { kind: 'title', kicker: 'Around 1900', text: "India's lions: almost gone.", ms: 2450, cue: 32.45, hush: true },
      // site data (coordinator) and https://en.wikipedia.org/wiki/Asiatic_lion — "an estimated 891 lions in the wild" (May
      // 2025); encyclopedia.json wildlife "Asiatic lion": the only wild lions outside Africa, in and around Gir
      { kind: 'fact', kicker: 'Gir, Gujarat · 2025', count: { to: 891 }, text: 'wild lions today', sub: 'The only wild lions outside Africa.',
        at: { city: 'Junagadh', zoom: 1.8, tilt: true }, hit: 'braam', ms: 4600, cue: 34.9, glow: true }, // (the groove's return)
      { kind: 'cta', kicker: 'Seven nations, one wild land', text: 'What lives near you?', ms: 3400 },
    ],
  },

  // ───────────────────────────── 5. ISLANDS & COASTS ─────────────────────────────
  // Music: intro-coasts (Dhaka, ~82.3-130.7 s). Groove under the prologue and the Maldives; the track's breakdown
  // (~24-29.5 s into the music) falls on the rewind to the ancient ports and the black "Over 4,000 years ago" card,
  // and the groove comes back on the Lothal reveal (braam). The burst steps on two beats (1.15 s) of Dhaka.
  {
    id: 'islands-and-coasts',
    name: 'Islands and coasts: from a 4,000-year-old dock to the Moon',
    music: 'intro-coasts',
    scenes: [
      // HOOK. https://en.wikipedia.org/wiki/Maldives — 298 km² of land "spread over roughly 90,000 square kilometres
      // of the sea" (land ≈ 0.3%); research facts-nature.json mv-99-sea (high) "The Maldives is over 99% sea"
      { kind: 'title', kicker: 'One nation', text: 'Over 99% of it is sea.', hit: 'boom', ms: 3100 },
      // https://en.wikipedia.org/wiki/Maldives — "The Maldives consists of 1,192 coral islands grouped in a double chain of 26 atolls"
      { kind: 'fact', kicker: 'The Maldives', count: { to: 1192 }, text: 'coral islands', sub: 'In 26 atolls, across 90,000 km² of ocean.',
        at: { country: 'MDV', tilt: true }, hit: 'braam', ms: 4000 },
      // https://en.wikipedia.org/wiki/Maldives — cowries "widely used as a form of currency throughout Asia and parts of the
      // East African coast"; research facts-history.json mv-cowrieafrica (high)
      { kind: 'fact', kicker: 'Maldivian cowries', text: 'Its shells were once money.', sub: 'Across Asia and Africa.',
        at: { city: 'Malé', zoom: 2.0 }, ms: 3400 },
      // THE REWIND: back through the ports, toward the origin (the music drains away under it)
      {
        kind: 'burst', beatMs: 1730,
        facts: [
          // https://en.wikipedia.org/wiki/Chittagong — "Chinese admiral Zheng He's treasure fleet anchored in Chittagong during
          // imperial missions to the Sultanate of Bengal" (the voyages ran 1405–1433); research bd-zhenghe (high)
          { text: "1400s: Ming China's fleet", sub: 'Chittagong, Bangladesh', at: { city: 'Chattogram', zoom: 1.5 } },
          // encyclopedia.json "Indo-Roman trade" (1 CE–200 CE): "Roman ships use the monsoon winds to reach Muziris, Arikamedu
          // and other Indian ports for pepper"; Muziris ≈ Kodungallur, Kerala (76.21 E, 10.22 N)
          { text: '2,000 years ago: Roman ships', sub: 'Kerala, for pepper', at: { lonlat: [76.21, 10.22], zoom: 1.5 } },
        ],
      },
      // HOLY: black, near silence, the origin. eras.json -2400 "Lothal's brick basin… often interpreted as one of the world's
      // earliest dockyards (c. 2400 BCE)"; https://en.wikipedia.org/wiki/Lothal — city begun "around 2300 BCE"
      // (intro-coasts' breakdown, 23.7–29.45 s: the card sits in it, hushed; Lothal lands on the groove's return)
      { kind: 'title', kicker: 'Over 4,000 years ago', text: 'Who sailed here first?', ms: 3900, cue: 26.4, hush: true },
      // https://en.wikipedia.org/wiki/Lothal — "Lothal may have had one of the world's earliest known dock[s]", one of the
      // southernmost cities of the Indus Valley Civilisation (hedged: Leshnik 1968 and Yule 1982 read the basin as a tank)
      { kind: 'fact', kicker: 'Lothal · Gujarat, India', text: "Perhaps one of Earth's first docks.",
        sub: 'Built by the Indus people.',
        at: { lonlat: [72.249, 22.522], zoom: 1.6, tilt: true }, hit: 'braam', ms: 4600, cue: 29.5, ancient: true, glow: true },
      // RUSH back to today, one coast per two beats
      {
        kind: 'burst', beatMs: 1151, hit: 'whoosh',
        facts: [
          // https://en.wikipedia.org/wiki/Baa_Atoll — Hanifaru Bay, one of the world's largest manta ray gatherings, "up to
          // 100" in one small inlet (facts-nature mv-hanifaru, high)
          { text: 'Up to 100 mantas', sub: 'Hanifaru Bay, Maldives', at: { lonlat: HANIFARU, zoom: 1.4 } },
          // https://en.wikipedia.org/wiki/Rehbar-I — first launched "in Sonmiani on 7 June 1962", making Pakistan the "first
          // country in South Asia" to launch a rocket into space; research pk-rehbar (high). Sonmiani launch site 66.74 E 25.19 N
          { text: "South Asia's first space rocket", sub: 'Sonmiani, Pakistan · 1962', at: { lonlat: [66.74, 25.19], zoom: 1.4 } },
          // https://en.wikipedia.org/wiki/Trincomalee — one of the largest natural harbours in the world (the words
          // often given to Nelson have no good source, so they are not used)
          { text: 'A great natural harbour', sub: 'Trincomalee, Sri Lanka', at: { city: 'Trincomalee', zoom: 1.6 } },
          // https://en.wikipedia.org/wiki/Cox%27s_Bazar — an unbroken sandy sea beach of about 120 km (the article also gives 150 km,
          // so "about" stays on screen); research facts-nature.json bd-coxs-bazar (medium)
          { text: 'About 120 km of beach', sub: "Cox's Bazar, Bangladesh", at: { city: "Cox's Bazar", zoom: 1.4 } },
        ],
      },
      // AWE + PRIDE, the peak: from a 4,000-year-old dock to the Moon. https://en.wikipedia.org/wiki/Sriharikota — "a barrier
      // island off the Bay of Bengal coast"; encyclopedia.json impact "Lunar and Mars missions"; wonders.json "Satish Dhawan Space Centre"
      { kind: 'fact', kicker: 'Sriharikota island, India', text: 'From this island, to the Moon.', sub: "India's Moon and Mars missions launched here.",
        at: { lonlat: SRIHARIKOTA, zoom: 1.2, tilt: true }, hit: 'boom', ms: 4700 },
      { kind: 'cta', kicker: 'From a dock to the Moon', text: 'Now find your city.', ms: 3400 },
    ],
  },

];
