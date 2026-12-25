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
const MEHRGARH: [number, number] = [67.62, 29.38];         // eras.json timeline "Mehrgarh" lon/lat (facts-history pk-cotton anchor 67.62, 29.39)
const CHERRAPUNJI: [number, number] = [91.73, 25.27];      // Cherrapunji (Sohra), East Khasi Hills, Meghalaya
const TRASHIYANGTSE: [number, number] = [91.5, 27.61];     // eastern Bhutan, where Thangtong Gyalpo's bridges stood (facts-history bt-chainbridge anchor)
const MUSTANG: [number, number] = [83.91, 28.93];          // Mustang Caves, Nepal (Wikipedia coord 28°55′48″N 83°54′36″E)
const KOLLUR: [number, number] = [80.033, 16.717];         // Kollur Mine, Krishna river, Andhra Pradesh (Wikipedia coord)
const WOOTZ: [number, number] = [79.3, 9.4];               // framing: South India and Sri Lanka together (no claim attached)
const MOHENJO_DARO: [number, number] = [68.138, 27.329];   // wonders.json "Mohenjo-daro"
const TIRICH_MIR: [number, number] = [71.842, 36.255];     // Tirich Mir summit (Wikipedia coord; features.json "Tirich Mir", hex -90_106)
const GANGA_MOUTH: [number, number] = [90.6, 22.6];        // framing: where the Ganga–Padma meets the Bay of Bengal (no claim attached)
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
      { kind: 'fact', kicker: 'India · 2024', count: { to: 968, suffix: ' million' }, text: 'could vote. One election.',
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
        // https://en.wikipedia.org/wiki/Suspension_bridge — Thangtong Gyalpo's iron-chain bridges in Bhutan by 1433
        // (facts-history bt-chainbridge, rank 1, high; hedge: no suspended deck, so "chain
        // bridges", not "suspension bridges"). Framed on eastern Bhutan (a whole-country frame shows Bangladesh on a phone)
        { text: 'Chain bridges by 1433.', sub: 'Bhutan · by the saint Thangtong Gyalpo', at: { lonlat: TRASHIYANGTSE, zoom: 1.6 } },
        // https://en.wikipedia.org/wiki/Fazlur_Rahman_Khan — born in Dhaka; "designer of the Sears Tower… the tallest building
        // in the world from 1973 until 1998" (facts-history bd-fazlur, high; the year keeps it in the past tense)
        // ("engineered": Bruce Graham was the architect, Khan the structural engineer)
        { text: "Engineered the world's tallest building.", sub: 'Fazlur Khan, Dhaka-born · 1973', at: { city: 'Dhaka', zoom: 1.6 } },
        // https://en.wikipedia.org/wiki/Atoll — "The word atoll comes from the Dhivehi word atholhu" (facts-history mv-atoll, high)
        { text: "'Atoll' is a Maldivian word.", sub: 'From Dhivehi atholhu', at: { country: 'MDV' } },
      ] },
      // the held black beat, in the music's near silence, before the holiest moment. https://en.wikipedia.org/wiki/Bodhi_tree
      // and https://en.wikipedia.org/wiki/Jaya_Sri_Maha_Bodhi — planted in 288 BCE by the Mahavamsa chronicle, 236 BCE by others (so: "3rd century BCE", "2,200+ years"),
      // "the oldest living human-planted tree in the world with a known planting date" (facts-nature lk-bodhi-tree, high)
      // (music: intro-seven's breakdown runs 37.2–42.95 s; the card sits in it, hushed, and the count lands on the
      // band's return at 43.0 s: cue 41.45 + 1.5 s of roll)
      { kind: 'title', kicker: 'Sri Lanka · 3rd century BCE', text: 'Someone planted a sacred fig.', ms: 4300, cue: 37.15, hush: true },
      { kind: 'fact', kicker: 'Anuradhapura', count: { to: 2200, suffix: '+ years' }, text: 'and still alive.',
        sub: 'The oldest planted tree with a known date.', at: { city: 'Anuradhapura', zoom: 1.6, tilt: true }, hit: 'braam', ms: 5200, cue: 41.45, glow: true },
      { kind: 'cta', kicker: 'Your roots are here too', text: 'Find your city.', ms: 3100 },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 2. the roof of the world
  // Music: intro-summit (Jalandhar, beats 68–148; the film starts ≈ 12.4 s into it). Cut to its phrases: the groove
  // thins under Everest, falls almost silent under Tirich Mir, Pakistan's crown (excerpt 20.8 s), a low accent opens the
  // black "sacred" card (26.7 s), the silence is held, and the drop (32.6 s) lands with Gangkhar Puensum's 7,570 m. The
  // groove then carries the Ganga played backwards (upstream, sea → ice) to the glacier, and the hand-over sets the
  // highest point against the lowest country.
  {
    id: 'roof-of-the-world',
    name: 'The roof of the world',
    music: 'intro-summit',
    musicStart: 12.4,
    scenes: [
      // research facts-nature.json np-everest-seabed (rank 1, high; https://en.wikipedia.org/wiki/Mount_Everest#Geology):
      // the summit limestone holds fragments of trilobites and sea lilies (hedge: tiny fragments, in summit rock)
      { kind: 'title', kicker: 'Look up', text: 'The top of Everest was seabed.', hit: 'boom', ms: 3000 },
      // facts.json #19 Everest 8,849 m, on the Nepal–China border (kicker: its names in Nepal and in Tibetan); same np-everest-seabed fact
      { kind: 'fact', kicker: 'Sagarmatha · Chomolungma · Everest', count: { to: 8849, suffix: ' m' }, text: 'the highest point on Earth',
        sub: 'Fossil sea creatures lie in its summit rock.', at: { lonlat: EVEREST, zoom: 2.4, tilt: true }, hit: 'braam', ms: 5300 },
      // features.json natural "Tirich Mir" (elevation_m 7,708, range "Hindu Kush", country "Pakistan", hex -90_106);
      // https://en.wikipedia.org/wiki/Tirich_Mir — "the highest mountain of the Hindu Kush… the highest mountain outside of
      // the Himalayas–Karakoram range… located in the Chitral District of Khyber Pakhtunkhwa, Pakistan" (undisputed ground).
      // Plays in the music's near silence; the count lands without a hit.
      { kind: 'fact', kicker: 'Pakistan · Tirich Mir', count: { to: 7708, suffix: ' m' }, text: 'the crown of the Hindu Kush',
        sub: 'No peak outside the Himalaya and Karakoram stands taller.', at: { lonlat: TIRICH_MIR, zoom: 2.2 }, ms: 5900 },
      // research facts-nature.json bt-no-climbing (high): Bhutan has banned all mountaineering since 2003, out of respect
      // for sacred peaks. Black card on the music's low accent, held in near silence until the drop.
      { kind: 'title', kicker: 'Bhutan', text: 'Some summits are sacred.', ms: 4500, hush: true },
      // facts.json #23 Gangkhar Puensum (7,570 m), no recorded ascent; https://en.wikipedia.org/wiki/Gangkhar_Puensum —
      // "the highest unclimbed mountain in the world"; sub: bt-no-climbing (above). The count lands on the drop.
      { kind: 'fact', kicker: 'Bhutan · Gangkhar Puensum', count: { to: 7570, suffix: ' m' }, text: 'the highest mountain never climbed',
        sub: 'Bhutan bans all mountaineering, out of respect.', at: { lonlat: GANGKHAR, zoom: 2.2, tilt: true }, hit: 'braam', ms: 5000, cue: 31.05, glow: true },
      // the river played backwards, from the sea up to the ice: a caption over the delta (no black card), then one place
      // per three beats of the groove (encyclopedia.json mountains "Great rivers": Ganges)
      { kind: 'fact', text: 'Now run the Ganga backwards.', at: { lonlat: GANGA_MOUTH, zoom: 1.2 }, hit: 'whoosh', ms: 2200 },
      { kind: 'burst', beatMs: 2229, facts: [
        // https://en.wikipedia.org/wiki/Padma_River — the main distributary of the Ganges, its name in Bangladesh
        // (camera on the Padma near the Padma Bridge)
        { text: 'In Bangladesh: the Padma', sub: "The Ganga's other name", at: { lonlat: [90.26, 23.45], zoom: 1.5 } },
        // cities.json Haridwar; https://en.wikipedia.org/wiki/Haridwar — "Haridwar is where the River Ganges, after flowing
        // 253 km… from its source at Gaumukh… enters the Gangetic Plain for the first time"
        { text: 'Haridwar, India', sub: 'Where it meets the plains', at: { city: 'Haridwar', zoom: 1.9 } },
      ] },
      // https://en.wikipedia.org/wiki/Ganges — "The Bhagirathi rises at the foot of Gangotri Glacier at Gomukh, at an
      // elevation of 4,356 m" (surveys differ and the snout retreats: "about 4,000 m"); "the Bhagirathi, which is considered the source stream in Hindu mythology" (hedge kept:
      // "in Hindu tradition"; hydrologically the Alaknanda is longer); features.json natural "Gomukh" (glacier);
      // https://en.wikipedia.org/wiki/Gangotri_Glacier — "a traditional Hindu pilgrimage site"; Ganges article: "a lifeline
      // to hundreds of millions of people who live in its basin"
      { kind: 'fact', kicker: 'Gomukh · Gangotri Glacier', count: { to: 4000, prefix: 'About ', suffix: ' m' }, text: 'Here the Ganga leaves the ice.',
        sub: 'Its birthplace, in Hindu tradition. Lifeline to hundreds of millions.', at: { lonlat: [79.082, 30.926], zoom: 2.6, tilt: true }, hit: 'boom', ms: 5800 },
      // lenses.json "elevation" (every place's height above the sea; the place panel shows it). Kicker: facts.json #19
      // Everest 8,849 m; https://en.wikipedia.org/wiki/Maldives — "the lowest country in the world, with maximum and average
      // natural ground levels of only 2.4 metres… and 1.5 metres"
      { kind: 'cta', kicker: 'Everest 8,849 m · Maldives 2.4 m', text: 'How high is your city?', ms: 3400 },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 3. history, played backwards
  // The spine is black screens and the land's whole life running backwards. Two black cards pose the riddle over the
  // music's breakdown (intro-rewind-2.mp3: Jalandhar re-cut so its breakdown starts as the film does, see
  // trailer/make_intro_recuts.py); the year counter runs back from 2024 on full black in near silence, faster and faster,
  // and stops at 250 BCE (23.65 s). A second and a half of nothing. Then, on the music's return (25.15 s), one hard cut to
  // THE MAURYAS. The counter runs on, on black, to the Indus cities; a last black card; and as the track falls back to its
  // quiet opening (39.95 s) there is one small fire in the dark, alone, until the lone low accent 1.46 s later brings its
  // words. The fire goes to its place on the land and the land's lights open around it: the hand-over.
  {
    id: 'rewind',
    name: "Rewind: the land's whole life, backwards",
    music: 'intro-rewind-2',
    stills: [
      { text: 'Before the British…', black: true },
      { kicker: 'One empire spanned', text: '86% of this land.', black: true },
      { kicker: '250 BCE · One empire', num: '86%', text: 'The Mauryas.', sub: "Ashoka's pillar still stands at Lumbini, Nepal.", year: -250 },
    ],
    scenes: [
      // facts.json #124 "At its largest extent in our snapshots (250 BCE), the Maurya Empire covered 86% of the land
      // hexes of today's seven countries"; the British Raj came later (#123: 92% in 1946), hence "before the British"
      // (hush: the two cards and the black time-run sit in the track's breakdown, 13.4–25.1 s)
      { kind: 'title', text: 'Before the British…', ms: 1900, hush: true },
      { kind: 'title', kicker: 'One empire spanned', text: '86% of this land.', ms: 2800, hush: true },
      // eras.json years 2024 → 1700 (12 snapshots: independence, the Raj, the Company, the Marathas, the Mughals)
      { kind: 'history', from: 2024, to: 1700, dwell: 270, kicker: 'Rewind', text: 'Past the British.', black: true, hush: true },
      // eras.json years 1700 → 250 BCE (18 snapshots: the Mughals, the Sultanate, the Cholas, the Guptas, the Kushans).
      // It starts at 21.17 s and stops at 23.65 s; the caption goes, and the year stands alone until the music returns
      { kind: 'history', from: 1700, to: -250, dwell: 146, kicker: 'Faster', text: 'Past the Mughals.', black: true, hush: true, hold: 1500, clear: true },
      // facts.json #124 (above); eras.json polity "Maurya Empire". The map shows the whole empire at once (home view), so
      // the 86% is seen, not just read. A hard cut on the music's return at 25.15 s, the number already there: it was told
      // before the counter ran. Sub: Ashoka was the third Maurya emperor; his pillar at Lumbini (facts-history np-lumbini,
      // high; https://en.wikipedia.org/wiki/Lumbini_pillar_inscription — "a pillar of Ashoka in Lumbini, Nepal", "set up
      // where the Buddha was born", re-erected in the 11th–12th century)
      { kind: 'fact', kicker: '250 BCE · One empire', count: { to: 86, suffix: '%', roll: false }, text: 'The Mauryas.',
        sub: "Ashoka's pillar still stands at Lumbini, Nepal.", at: { home: true }, hit: 'boom', ms: 4400, cue: 25.15, cut: true, glow: true },
      // back to black, on the groove: eras.json years -250 → -320 (Macedonian Empire) → -500 → -1000 → -2200 (Indus
      // Valley (Harappan) Civilisation)
      { kind: 'history', from: -250, to: -2200, dwell: 450, kicker: 'Deeper', text: 'Past Alexander.', black: true, cue: 29.56 },
      // https://en.wikipedia.org/wiki/Mohenjo-daro — "was built around 2500 BCE" (≈ 4,500 years ago); "Waste water was
      // channeled to covered drains that lined the major streets"; "the script has not been deciphered yet";
      // eras.json timeline "Mature Harappan cities" (Mohenjo-daro, Harappa: planned streets, drains; script undeciphered);
      // wonders.json "Mohenjo-daro" (PAK). On the bar line at 32.53 s, its age already set.
      { kind: 'fact', kicker: 'Pakistan · Mohenjo-daro, Harappa', count: { to: 4500, suffix: ' years ago', roll: false }, text: 'Planned cities. Covered drains.',
        sub: 'Their script is unread.', at: { country: 'PAK', tilt: true }, hit: 'boom', ms: 4460, cue: 32.53 },
      // the last black card holds on the groove's last bar until the track stops and loops (39.95 s)
      { kind: 'title', text: 'The deepest point.', hit: 'none', ms: 2960, cue: 36.99, ancient: true },
      // https://en.wikipedia.org/wiki/Bhimbetka_rock_shelters — "At least some of the shelters were inhabited more than 100,000
      // years ago" (hence "100,000+" and "early humans": the first occupants were archaic humans); its paintings are later
      // ("the earliest are dated to 10,000 BCE"; wonders.json "Bhimbetka rock shelters": "30,000+ years old" rock art).
      // ("ago" is in the line, not the number: "100,000+ years ago" wraps on a phone.) One small fire, a picture and not a
      // claim about hearths. The words come with the track's lone low accent (39.95 + 1.46 s). No hit: the fire comes in on
      // near silence. To hear it with brass, write hit: 'braam' here (it sounds with the words)
      { kind: 'fact', dark: 'ember', alone: 1460, kicker: 'India · Bhimbetka', count: { to: 100000, suffix: '+ years', roll: false }, text: 'ago, early humans sheltered here',
        sub: 'Later, they painted them.', hit: 'none', ms: 4900, cue: 39.95, ancient: true },
      // every city has a chronicle (cityinfo.json): the hand-over asks for the visitor's own, over the land at night
      // (lenses.json "lights"), its light opening from Bhimbetka
      { kind: 'cta', kicker: 'Your land saw it all', text: 'What did your city see?', night: { from: BHIMBETKA } },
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
      // (hush: the dry, held-breath opening sits in intro-monsoon's breakdown, ~12.5–23.6 s)
      { kind: 'title', kicker: 'Every summer', text: 'Nearly two billion people. One wind.', hit: 'boom', ms: 2900, hush: true },
      // AWE, then back: the drenched land, then the months run back to the dry land before the rain.
      // monsoon.json monthly normals; facts.json #16 "July is the wettest month on 7,208 land hexes"
      { kind: 'monsoon', kicker: 'July', text: 'The rain at its height.', from: 7, to: 7, ms: 2200 },
      { kind: 'monsoon', kicker: 'June', text: 'Back to the dry months.', from: 6, to: 6, ms: 600 },
      { kind: 'monsoon', kicker: 'May', text: 'Back to the dry months.', from: 5, to: 5, ms: 600 },
      { kind: 'monsoon', kicker: 'April', text: 'Back to the dry months.', from: 4, to: 4, ms: 900 },
      // HOLY: a held silence on black (the music's breakdown) before the rain returns
      { kind: 'title', kicker: 'Then, one day', text: 'The smell of first rain.', ms: 3100, hush: true },
      // THE BLESSING, on the band's re-entry. monsoon.json monthly normals, May to September
      // (the band's return, measured at 23.65 s in intro-monsoon.mp3)
      { kind: 'monsoon', kicker: 'The monsoon', text: 'And the land comes alive.', from: 5, to: 9, ms: 4280, hit: 'braam', cue: 23.65, glow: true },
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
          { text: "Earth's largest delta fills", sub: 'Bangladesh and India', at: { country: 'BGD' } },
          // https://en.wikipedia.org/wiki/Tarbela_Dam — "It is the largest earth-filled dam in the world"; its reservoir stores
          // water "capturing monsoon flows and releasing water during the low-flow winter period" (facts-history pk-tarbela,
          // high). Dam at 72.698 E 34.088 N
          { text: 'The Indus fills Tarbela', sub: 'Pakistan · largest earth-filled dam', at: { lonlat: [72.698, 34.088], zoom: 1.5 } },
          // facts.json #16 "only 735 hexes peak between November and February — mostly in southeast India and Sri Lanka,
          // watered by the northeast monsoon" (a second monsoon, from the northeast, after the summer one)
          { text: 'Two monsoons a year', sub: 'Sri Lanka', at: { country: 'LKA' } },
        ],
      },
      // PRIDE, the callback to the smell. https://en.wikipedia.org/wiki/Mitti_attar (Kannauj Perfume) — "soil is used for a
      // monsoon variety, called Mitti attar. The smell of Mitti attar resembles petrichor, the loamy smell of a first rain."
      // Kannauj, Uttar Pradesh (79.92 E, 27.06 N)
      { kind: 'fact', kicker: 'Kannauj, India', text: 'They bottle that smell.', sub: 'Mitti attar: the scent of first rain.',
        at: { lonlat: [79.92, 27.06], zoom: 1.0 }, ms: 4050 },
      { kind: 'cta', kicker: 'Your turn', text: 'When does the rain reach you?', ms: 3400 },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 5. the oldest living cities
  // Spine: reverence and mystery. Music: intro-wonders (Hidden Wonders, 76 bpm, bar 3.2 s). Its bass and drums drop out
  // (santur and strings alone) right as the film starts; the bass creeps back in at ~25.2 s and the first full downbeat is
  // a drum hit at 26.38 s (downbeats then every 3.2 s: 29.58, 32.78, 35.98, 39.18, 42.38, 45.58). The quiet holds a black
  // card, a mountain of brick, a mystery and a second, silent black card; the oldest city's number lands on that first
  // downbeat. From there every cut is on a downbeat or a half bar, and the film ends on the whole land lit by city age.
  {
    id: 'ancient-cities',
    name: 'The oldest living cities',
    music: 'intro-wonders',
    scenes: [
      // https://en.wikipedia.org/wiki/Jetavanaramaya — "At 122 metres (400 ft), it is the world's tallest stupa, and the third
      // tallest structure in the world" when built (only two Giza pyramids were taller); begun by King Mahasena (273–301 CE),
      // hence "1,700 years ago"; built of brick; in Anuradhapura, still a living city (facts-history lk-jetavana and
      // facts-nature lk-jetavana, high; hedge: 122 m is the reported original height, about 71 m today, hence "When built")
      { kind: 'title', kicker: 'Sri Lanka', text: 'Someone raised a mountain of brick.', hit: 'braam', ms: 3200, hush: true },
      { kind: 'fact', kicker: 'Jetavanaramaya · 1,700 years ago', count: { to: 122, suffix: ' m' }, text: 'of solid brick',
        sub: 'When built, only two pyramids stood taller.', at: { city: 'Anuradhapura', zoom: 2.4, tilt: true }, ms: 3800 },
      // https://en.wikipedia.org/wiki/Mustang_Caves — "some 10,000 man-made caves dug into the sides of valleys in the Mustang
      // District of Nepal"; "no one has yet understood who built the caves and why they were built"
      { kind: 'fact', kicker: 'Nepal · Mustang', count: { to: 10000 }, text: 'caves. Who dug them?',
        at: { lonlat: MUSTANG, zoom: 2.2, tilt: true }, ms: 3200 },
      // the held silence: black, no hit, the music down to santur and strings
      { kind: 'title', text: 'Beneath the dust of Sindh…', hit: 'none', ms: 2100, hush: true, ancient: true },
      // https://en.wikipedia.org/wiki/Mohenjo-daro — "built around 2500 BCE"; "With an estimated population of at least 40,000
      // people"; https://en.wikipedia.org/wiki/Great_Bath,_Mohenjo-daro — "is called the 'earliest public water tank of the
      // ancient world'" (facts-history pk-greatbath, high; hedge: "called the earliest"); wonders.json "Mohenjo-daro".
      // (cue: the count lands, boom, on the drum hit of the first full downbeat at 26.38 s)
      { kind: 'fact', kicker: 'Pakistan · Mohenjo-daro, 2500 BCE', count: { to: 40000, suffix: '+' }, text: 'people in one planned city',
        sub: "Its Great Bath: called the ancient world's earliest public tank.", at: { lonlat: MOHENJO_DARO, zoom: 2.2, tilt: true },
        hit: 'boom', ms: 6280, cue: 24.9, ancient: true, glow: true },
      // https://en.wikipedia.org/wiki/Dholavira — a Harappan city in the Rann of Kutch; "The reservoirs are cut through stone
      // vertically"; its check dams were built "to capture and store monsoon water, enabling the civilization to thrive within
      // the arid environment of Khadir Island"; wonders.json "Dholavira"
      { kind: 'fact', kicker: 'India · Dholavira', text: 'Desert city. It stored the monsoon.',
        at: { lonlat: DHOLAVIRA, zoom: 1.8, tilt: true }, ms: 3200, ancient: true },
      // lenses.json "city_age" (founding year of the city working each place)
      { kind: 'lens', lens: 'city_age', kicker: 'Every city, by age', text: 'Some never died.', at: { home: true }, hit: 'whoosh', ms: 3200 },
      // the rush: youngest to oldest, one every half bar, ending on the oldest
      { kind: 'burst', beatMs: 1600, hit: 'boom', facts: [
        // cityinfo.json Malé founded_text "5th century"
        { text: 'Malé: 1,500 years', sub: 'Maldives', at: { city: 'Malé', zoom: 1.6 } },
        // cityinfo.json Bogura founded_text "3rd century BCE (identified with Pundranagara/Mahasthangarh, capital of Pundravardhana)"
        { text: 'Bogura: 2,300 years', sub: 'Bangladesh', at: { city: 'Bogura', zoom: 1.6 } },
        // cityinfo.json Varanasi founded_text "c. 800 BCE (artefacts from excavations in the city)"
        { text: 'Varanasi: 2,800+ years', sub: 'India', at: { city: 'Varanasi', zoom: 1.6 } },
        // cityinfo.json Multan founded_text "c. 3000 BCE (early Harappan sites around the city, Wikipedia infobox 'Settled')"
        // (settled, not a city that old: hence "roots")
        { text: 'Multan: roots 5,000 years deep', sub: 'Pakistan', at: { city: 'Multan', zoom: 1.6 } },
      ] },
      // the whole land lit by city age (Multan's line stays up through the move), on the downbeat at 45.58 s
      { kind: 'fly', to: { home: true }, ms: 1600 },
      { kind: 'cta', kicker: 'Every city has an age', text: 'How old is yours?', ms: 3400 },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 6. firsts the world forgot
  // Spine: disbelief and rush. A burst of modern firsts on the beat, then famous things traced back to where they began,
  // each further back in time: a 17th-century diamond, ancient steel, a held black card, and 7,000 years. Music:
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
        // https://en.wikipedia.org/wiki/Jagadish_Chandra_Bose — his birthplace is given as Mymensingh or as his family's Bikrampur near Dhaka, both in today's Bangladesh; "the first to
        // use semiconductor junctions to detect radio waves" (facts-history bd-jcbose)
        { text: 'The first crystal to catch radio', sub: "J. C. Bose · born in today's Bangladesh", at: { city: 'Dhaka', zoom: 1.1 } },
        // https://en.wikipedia.org/wiki/Waldemar_Haffkine — "recognized as the first microbiologist who developed and used
        // vaccines against… bubonic plague"; made at Grant Medical College, Bombay, self-tested 10 January 1897
        { text: 'The first plague vaccine', sub: 'Mumbai, 1897', at: { city: 'Mumbai', zoom: 1.1 } },
        // encyclopedia.json history 1960 "World's first woman prime minister: Sirimavo Bandaranaike… Ceylon"
        { text: "World's first woman prime minister", sub: 'Sri Lanka, 1960', at: { city: 'Colombo', zoom: 1.1 } },
        // https://en.wikipedia.org/wiki/Mohamed_Nasheed — "the world's first underwater cabinet meeting on 17 October 2009"
        { text: 'A cabinet meeting underwater', sub: 'Maldives, 2009', at: { city: 'Malé', zoom: 1.1 } },
      ] },
      // https://en.wikipedia.org/wiki/Hope_Diamond — "It was extracted in the 17th century from the Kollur Mine in Andhra
      // Pradesh, India"; https://en.wikipedia.org/wiki/Diamond — "Diamonds are thought to have been first recognized and mined
      // in India" (hence "probably"); Kollur Mine coord 16°43′N 80°02′E (https://en.wikipedia.org/wiki/Kollur_Mine)
      // (ends on the half bar at 27.42 s, so the next boom stays on the beat)
      { kind: 'fact', kicker: 'The Hope diamond · 17th century', text: 'It was probably dug up here.', sub: 'Kollur, India.',
        at: { lonlat: KOLLUR, zoom: 1.8, tilt: true }, hit: 'boom', ms: 4520 },
      // https://en.wikipedia.org/wiki/Damascus_steel — "Originally, it came from India and Sri Lanka, where the steel-making
      // techniques used were first developed"; the blades were "forged using the wootz process in the Near East" (so the
      // steel is claimed, not the blade); https://en.wikipedia.org/wiki/Wootz_steel ("made in… Tamilnadu and Sri Lanka");
      // facts.json #192 wootz "exported to the Middle East as the raw material for Damascus blades"
      { kind: 'fact', kicker: 'Damascus blades', text: 'Their steel came from here.', sub: 'Wootz, from South India and Sri Lanka.',
        at: { lonlat: WOOTZ, zoom: 1.1, tilt: true }, hit: 'boom', ms: 5190, ancient: true },
      // the held silence: the music breaks for a bar under the black
      { kind: 'title', text: 'Further back.', hit: 'none', ms: 2970, hush: true, ancient: true },
      // https://en.wikipedia.org/wiki/Mehrgarh — "eleven drilled molar crowns from nine adults discovered in a Neolithic graveyard
      // in Pakistan that dates from 7,500 to 9,000 years ago" (Nature, 2006: "the oldest… evidence for the drilling of human
      // teeth in vivo"); facts.json "evidence of drilled teeth (early dentistry)". The same page quotes new dating of the
      // graves (2025): the cemetery began 5200–4900 BCE, hence "about 7,000" (and no "oldest").
      { kind: 'fact', kicker: "The dentist's drill", count: { to: 7000, prefix: 'About ', suffix: ' years ago' }, text: 'teeth were drilled here',
        sub: 'Mehrgarh, Pakistan. In living patients.', at: { lonlat: MEHRGARH, zoom: 2, tilt: true }, hit: 'boom', ms: 5930,
        cue: 34.9, ancient: true, glow: true }, // (cue: the bass's return after intro-naraina's break, 33.05–34.85 s)
      { kind: 'cta', kicker: 'Your turn', text: 'What began near you?', ms: 3000 },
    ],
  },
];
