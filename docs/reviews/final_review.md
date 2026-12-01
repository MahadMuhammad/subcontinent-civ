# Subcontinent Civ — fresh-eyes final review

> **Historical record (fixed).** This review was run on 2026-11-27, before the v1.0.0 release. Its P0/P1 findings were
> fixed in the integration layer (see [`../data_bugfix_log.md`](../data_bugfix_log.md) section E and
> [`app/BUGFIX_LOG.md`](../../app/BUGFIX_LOG.md) section 5). The numbers quoted below describe that build, not the
> current one. Current figures are in [`SUMMARY.md`](../../SUMMARY.md).

Reviewer pass on 2026-11-27, against a fresh build of the working tree (`vite build` → served on :5195), driven by
Playwright at 1440×900 and 390×844. Screenshots and dumps were kept locally and are not part of the repository.
No console errors or page errors were logged in any run. Load to first frame is about 1.4 s locally. The first
impression is strong: the hex art, banners, lenses and History mode look like Civ. Most problems are in the
**data text** (Wikidata vandalism and spurious "founding" dates), **epithets for iconic cities**, **wonders
hiding city banners**, **search**, and **stale numbers in the docs and trailer**.

Tags: [FE] front end · [DATA] pipeline/data · [DOCS] docs · [TRAILER] trailer.

---

## P0 — must fix before going public

1. **[DATA] Vandalised or wrong Wikidata descriptions on Great People.** These appear in the Civilopedia → Great People, on city cards and in search.
   * Evidence (encyclopedia.json, great_people):
     * The Great Khali: "Indian-American professional wrestler, that can't hold a flaming pan for the life of his big chin".
     * Kamal Haasan: "Indian actor, activist and **joker**".
     * Muhammad Zia-ul-Haq: "…, **of Saudi origin**".
     * Droupadi Murmu: "President of India **since 2026**". She has been President since 2022.
     * Daniel Jarque: "b. 2001 · Sri Lanka · Spanish footballer (1983–2009)". This is the wrong person and place.
     * Shelley Malil: "American actor convicted of attempted murder", listed as a "great person".
     * "Uday Kiran (1998–2014)" and similar entries give career years as life dates.
   * Fix:
     1. Use the English Wikipedia short description, or a generated "occupation · nationality · born–died" line, instead of the raw Wikidata `description`.
     2. Add a blocklist and regex screen (joker|chin|origin|convicted|since 20xx newer than the dump).
     3. Drop entries whose description years disagree with P569 by more than 1 year (the scan found ~15).
     4. Drop people whose P19 resolves only to a country.
2. **[DATA] The "Oldest cities" list and the City age lens rest on spurious dates.** Evidence (Civilopedia → Cities through time):
   * Kashipur: "3176 BCE · documented founding".
   * Dera Ismail Khan: 3300 BCE. The town was founded in 1469; Rehman Dheri nearby is the archaeological site.
   * Aurangabad (Bihar), Bulandshahr and Prayagraj: 1200 BCE "first mention / documented founding".
   * Vizianagaram: 900 BCE. The city was founded in 1712.
   * Chattogram: 400 BCE "documented founding". Moga: 1 CE "documented founding".

   These rank above Varanasi (800 BCE) and Patna. Fix:
   * Treat "archaeological" only as a nearby site, and say so: "site nearby".
   * Require a cited source sentence for anything before 1 CE, or cap legendary and epic dates as "tradition".
   * Hand-curate the top 30 oldest cities (Varanasi, Patna/Pataliputra, Ujjain, Rajgir, Taxila, Peshawar, Multan, Anuradhapura, Madurai, Kanchipuram).
   * Also fix:
     * Jaffna: "founded 1621". That is the Portuguese conquest; the Jaffna kingdom dates from the 13th c. and the area is ancient.
     * Thimphu: 1955. That is when it became the seat of government; Tashichho Dzong dates from 1216.
     * Dhaka: 1610. Settlement there predates Jahangirnagar (the Binat Bibi mosque is from 1454).
3. **[FE] A wonder in a city's centre hex hides the city banner or the more famous wonder.**
   * Evidence:
     * `amritsar.png`: centred on Amritsar (1.2 M people, size 14), there is no Amritsar banner, only the "Harmandir Sahib" label, while Batala and Moga show.
     * `agra.png`: Agra shows "Agra Fort", but the **Taj Mahal** label never appears. Both wonders share hex `-33_47` with the city.
   * Fix:
     * Never cull a city banner for a wonder label.
     * Order wonder labels by fame (sitelinks), so the Taj wins over Agra Fort.
     * Nudge wonder icons and labels to an adjacent owned hex when the centre hex is taken (Civ does this anyway, since wonders occupy their own tile).
4. **[DATA] Epithets for iconic cities read as wrong or dull.** These are what a visitor and the trailer see first.
   * Agra: "Leather City". It is the city of the Taj Mahal.
   * Mumbai: "Banking City" (3.6% of workers, 2.2×). Bollywood and the "financial capital" are its real identity.
   * Varanasi: "Holy City" because of **Sarnath**, not Kashi Vishwanath or the ghats.
   * Jaffna: "Air Hub — Jaffna International Airport — **0.0 M passengers**".
   * Srinagar and Leh: "Government Town".
   * Chennai and Hyderabad both duplicate Bengaluru's "Silicon City". Chennai's own nicknames include "Detroit of India".
   * Fix:
     * Put a World Heritage Site in the city hex ahead of industry share, as "City of the Taj Mahal" / "Heritage City".
     * Never award Aerodrome or Air Hub below 0.5 M passengers.
     * Pick the holy site inside the city's own hex first.
     * Keep a 30-row curated override table for the largest and best-known cities (Mumbai "City of Dreams / Bollywood", Agra, Varanasi, Srinagar "Lake City", Jaipur "Pink City", Udaipur "City of Lakes", Kolkata "City of Joy").
5. **[FE] Search misses the obvious queries.**
   * Evidence (`search.txt`):
     * Chittagong, Calcutta, Mysuru, Port Blair, Tagore, biryani and **Kashmir** all return "No matches".
     * Bombay and Madras return only the IITs. Bangalore finds the district but not the city Bengaluru.
     * Hunza and Skardu find districts only.
   * Fix:
     * Index city aliases: Wikidata `altLabel`, plus a short table (Bombay, Calcutta, Madras, Bangalore, Mysuru, Chittagong, Dacca, Benares, Allahabad, Gurgaon, Trivandrum, Cochin).
     * Index disputes from meta.disputes, Great People, polities and Civilopedia items. The Civilopedia already has a search index, so reuse it.

## P1 — should fix

### Front end
6. **[FE] There is no first-run explanation.** At 1440 wide the top bar shows no name: `.brand-text` is hidden under 1560 px (style.css:302), so most laptops see only a hex icon. The yield chips "27k 11k 21k 2.5k 4.0k" have no labels, and nothing tells a newcomer to click a city, try History or open the Civilopedia.
   * Fix:
     * Show the brand down to 1200 px.
     * Add a dismissible welcome card ("Seven nations on one Civ map. Click any city · ⏳ History · 📜 Civilopedia · ▶ Take the tour"), and wire it to the tour.json work already in progress.
     * Give the yield chips text tooltips and a hover legend.
7. **[FE/DATA] "$21T" GDP has no "PPP" label** in the top bar, the trailer ("a $21 trillion economy") and the Economic advisor's first line is fine. Nominal GDP is about $4.9T, so economists will object.
   * Fix: "$21T PPP" on the chip and in the trailer card, or show nominal.
8. **[FE] The mobile top bar overflows.** `m_home.png`: the country select is truncated to "SOUTH ASIA (" and the right-most buttons (share, ?) are cut off at 390 px.
   * Fix:
     * Collapse Advisors, Explorer, Wonders and Civilopedia into a ☰ menu under 480 px.
     * Shorten the select to "All 7".
   * Also on mobile, the History legend card covers the lower half of the map (`m_era.png`); collapse it by default.
9. **[FE] The Wonders panel repeats the rule boilerplate on every card.** Each card repeats "UNESCO World Heritage List (all sites inscribed in the 7 countries; Wikidata P1435 …). Ranked by year of inscription." The list then opens with Sagarmatha and Takht-i-Bahi, and the Taj Mahal is buried (`wonders.png`; the trailer shows the same).
   * Fix:
     * Show the rule once per section header.
     * Sort each section by fame (sitelinks), with year as a secondary chip.
     * Add a one-line real description and, ideally, a Commons thumbnail (P18).
10. **[FE] Sparse lenses look empty at national zoom.** Power, Research output, Railways and Earthquakes are mostly white (`sheet_lens_2/3/4`).
    * Fix: use the darker base for zero ("no data = transparent terrain"), or aggregate to a 3-ring kernel when zoom < 0.5.
11. **[FE] Legend percentages are shares of hexes, not of people.** The Language legend shows "Balochi 5%, Bengali 6%", which misleads, since Bengali has about 15× the speakers.
    * Fix: label them "% of land", or switch categorical lens legends to population shares (district `pop_total`).
12. **[FE] The share link drops state** for era year, Civilopedia topic, Explorer axes and worldview (the URL only carries `view`).
    * Fix: add `era=`, `pedia=` and `worldview=` to the URL sync. This also lets the trailer and posts deep-link to History.

### Data
13. **[DATA] History snapshots.**
    * **Sikkim is drawn as India in 1950/1965/1972.** It was an Indian protectorate and became a state only in 1975. The polity record admits Cliopatria merges it. Paint the Kingdom of Sikkim for years < 1975; it matters politically.
    * **1800: the Mughal Empire covers 1,045 hexes** (~360k km²). Shah Alam II held little beyond Delhi under Maratha protection.
    * **1300: the Ilkhanate covers 1,258 hexes** (Balochistan and Sindh). **1600 and 1700: Safavid Iran covers 593 hexes** inside Pakistan's Balochistan, which is doubtful because Kandahar Suba and Baloch khanates held most of it.
    * **1850: "Talpur dynasty (Sindh)" covers 145 hexes.** Sindh was annexed in 1843; only Khairpur State (~40 hexes) remained.
    * 1946/1950 Bhutan has 197 hexes against 114 from 1965 on, an overlap artefact. In 1972, 14 Bangladesh hexes are still Pakistan.
    * Fix: patch these with simple hex-mask overrides (there is already an "Ahom from district groups" precedent) and note them in about.md.
14. **[DATA] Economic advisor: "Poorest districts: Kullu, Himachal Pradesh — $2,614".** Kullu is a well-off tourism district, so this is a downscaling artefact (Chamba is also on the list). Spot-check districts where Kummu admin-2 GDP-per-capita sits far below the state mean, or clamp to ≥ 0.4× the state mean.
15. **[DATA] Wrong or duplicated nicknames.**
    * Kolkata "City of **Castles**": the epithet is "City of **Palaces**".
    * Chennai lists both "Gateway of South India" and "Gateway to South India".
    * Delhi's nicknames are "National Capital" and "Book Capital"; "Dilli, City of Djinns" would be better.
    * Leh's Known-for has a stray opening quote ("\"Sankar monastery…").
    * Gilgit's founded text is cut with "7th centu…".
    * Fix: dedupe case- and preposition-insensitively, and curate the top 30.
16. **[DATA] Great People thresholds disagree.** The Civilopedia intro says "≥ 10 Wikipedia language editions (7,551)", while the lens and about.md say "≥ 5" and the Cultural advisor says "22,284 notable people". State both explicitly ("22,284 with ≥ 5; the 7,551 with ≥ 10 are listed").
17. **[DATA] Religious advisor misspells "Prahadisvarar Temple"** (Brihadisvara/Brihadeeswarar, Thanjavur). Ellora and Elephanta are ranked as "Hindu sites"; label Ellora "Hindu–Buddhist–Jain".
18. **[DATA] Missing marquee places.** Hunza (Karimabad), Skardu, Gwadar, Port Blair (Sri Vijaya Puram), Punakha (Bhutan's old capital) and Bodh Gaya are not cities. They exist only as districts or wonders, and Hunza and Skardu are in the user's must-see list. Add them as towns or "landmark settlements" with GHSL or census populations.

### Docs
19. **[DOCS] Stale and inconsistent numbers across SUMMARY.md, HOW_IT_WAS_BUILT.md, og:description and the trailer.**

    | value | where it appears | current |
    |---|---|---|
    | cities | SUMMARY "620 cities"; HOW §13 post and §14 "544 of 620" | 577 |
    | lenses | SUMMARY "37 lenses" | 42 |
    | point layers | SUMMARY "17 point layers" | 21 |
    | advisors | HOW §10 "Nine advisors" | 10 |
    | data sources | "80+" (og:description, HOW post), "82 primary" (SUMMARY), "110+" (trailer card) | 117 registry entries (135 with cyclones) |
    | lines of code | SUMMARY "About 18,700" | HOW says 32,323 |
    | git commits | HOW "8" | 9 |

    HOW §1 ("plus the surrounding lands and seas for context") and the §13 post ("plus the neighbouring lands") describe the removed neighbours.

    Fix: generate these numbers in `scripts/make_docs.py` from the built data, and use one sources figure everywhere ("117 sources").
20. **[DOCS] The deploy section doesn't match the repo.**
    * Step 3 says `app/public/CNAME` "is copied automatically", but no such file exists. `scripts/package_site.sh` writes it, and the guide never mentions that script, `out/subcontinent-civ-site.zip` or `deploy/`.
    * The checklist says "add og:image", but it is already there. It is **relative** (`content="og.jpg"`), which Facebook, LinkedIn and X do not resolve reliably.
    * Fix:
      * Document `bash scripts/package_site.sh map.mmahad.com` as the one-command path.
      * Set `og:image` to `https://map.mmahad.com/og.jpg` and add `og:url`.
      * Mention that about.md declares the project **non-commercial** because of the WorldClim, WDPA, RWI and DFO licences.
21. **[DOCS] The SUMMARY "Live app" link** is the private artifact. Add the target public URL and the deploy status. SUMMARY says city workforce is "India only", while HOW and about.md say India and Bangladesh (Pakistan by status). Reconcile them.

### Trailer
22. **[TRAILER] The trailer has no History (Eras) or Civilopedia shot.** These are the two most "wow" features. It spends 12.6 s on the end card (76.9–89.5 s) and 2.5 s per city.
    * Fix: replace about 6 s of the end card with a 6–8 s `civ.playEras({from:-2200,to:2024,dwell:250})` sweep (Indus → Maurya → Gupta → Delhi Sultanate → Mughal → Raj → 1947 → 1971).
23. **[TRAILER] Stale or contestable captions.**
    * "Built from 110+ public data sources" conflicts with the other figures in item 19.
    * "a $21 trillion economy" needs "PPP".
    * Mumbai's caption is "Banking City".
    * The Advisors shot shows "Poorest districts: Kullu".
    * The Wonders shot shows the boilerplate list.
    * Re-render after the P0 and P1 data fixes; the captions are read from data, so they update automatically.

## P2 — nice to have

24. [FE] Colombo carries the ★ national-capital badge. Sri Jayawardenepura Kotte is the official capital; mark Colombo "executive/commercial capital" (its Known-for already says so).
25. [FE] Initial load fetches about 19 MB raw (about 4 MB gzipped): hexes 5.6 MB, features 5.9 MB, and eras.json 1.8 MB loaded at boot even if History is never opened. Lazy-load eras, cityinfo and encyclopedia, and split features by layer. Document brotli on the host.
26. [FE] At national zoom, Bangladesh, Bhutan and Sri Lanka have no country labels (only PAKISTAN, NEPAL and INDIA, `01_home.png`), and the Maldives sit partly behind the bottom dock. Raise the home view a little and always label all seven.
27. [FE] Mixed old and new names: Bengaluru and Chattogram use the new names, but Mysore does not (Mysuru). There are two "Hyderabad"s with no country hint in search results.
28. [FE] Headless frame timing during flyTo had a median of 33 ms and p95 of 133 ms (software GL). This is fine on real GPUs, but check on a mid-range Android phone.
29. [DATA] Life dates disagree with birth years (Milkha Singh b. 1929 "(1935–2021)", Rishi Kapoor b. 1952 "(1951–2020)", Chandragupta Maurya "b. 339 BCE (350–295 BCE)"). Trust P569 and drop the parenthetical.
30. [DATA] The "Famous things" (GI) Civilopedia items have empty text. "Bhutanese red rice" is in the GI layer but is not a registered GI; rename the layer "Famous products (GI and signature)".
31. [DATA] Pakistan polity capital list skips Rawalpindi (1959–67). Mention the 1970 Bhola cyclone as "East Pakistan (now Bangladesh)".
32. [DOCS] app/README.md "Dev fixtures … 9 advisors" is stale (10). The README doesn't document the History API (`setEra`, `playEras`, `openPedia`) in the table at the top, although api.ts has it.
33. [TRAILER] The worldview segment shows the India and Pakistan claims only. A 1.5 s China claim beat (Aksai Chin / Arunachal) would make it read as fully even-handed.

Spot-checked and correct (no action): the Nobel list (13 laureates, birthplaces right, including Khorana in Raipur, Punjab, now Pakistan), World impact items (zero, Kerala school, Bose–Einstein in Dhaka, ORS, Chandrayaan-3 south-pole landing in 2023, Mysorean rockets), 8,000 m peaks and first ascents, the hockey and cricket facts, Asiatic lion 674 (2020), tiger about 3,700 (2022), Maurya, Gupta, Chola, Delhi Sultanate and Mughal dates, the advisor busiest-airport and port figures, Malé's density, Thimphu with no traffic lights, Lahore's chronicle and Kathmandu's Licchavi dating, the neutral Borders help text, and the worldview maps (India, Pakistan, China and Nepal claims render correctly in `sheet_wv.png`).

---

## Ten "wow" additions, ranked (each feasible in a few hours with data already in the repo)

1. **A first-visit Grand Tour.** Twelve narrated `flyTo` stops (Everest → Indus/Mohenjo-daro → Lahore → Delhi → Taj → Varanasi → Sundarbans → Dhaka → Kathmandu → Thimphu → Sigiriya/Colombo → Malé), with a caption and a lens per stop and a ▶ button on the welcome card. tour.json is already being started, so finish it and auto-offer it once.
2. **History "time-lapse" with cities lighting up.** During `playEras`, fade in each city at its `founded_year` and drop the eras.json `timeline` events (they carry lon/lat) as pins with a 2-second caption ("326 BCE Alexander at the Hydaspes"). This is the most shareable 20 seconds the map could produce.
3. **Night lights 1992 → 2024 time-lapse.** The source is already the "Global NPP-VIIRS-like, Version 2 (1992–2025)". Bake 4–5 years (1992, 2000, 2010, 2024) into hex columns and add a slider. Watching India, Bangladesh and Nepal electrify is a visible story.
4. **Monsoon onset animation.** IMD normal onset isochrones (Kerala on 1 June → all of India by 8 July) plus the existing monsoon-share lens, with clouds sweeping north-west across the hexes. monsoon.ts is in progress, so make it a one-click "▶ Monsoon".
5. **Commons images on Wonders and City View.** Wikidata P18 thumbnails (via Special:FilePath, width 400) for the 155 wonders and the top 100 cities. This is the single biggest beauty upgrade to the panels, at about 100 KB lazy per card.
6. **"Compare" and "Surprise me".** Pick two cities (or districts) and show a side-by-side Civ card with yields, ranks, age and great people. A 🎲 button flies to a random notable city or wonder. Both are cheap and drive exploration.
7. **Civ victory standings.** A scoreboard per country and per state, for Science (OpenAlex works), Culture (WHS + artists), Religious (faith), Economic (GDP-PPP) and Diplomatic (UN or UNESCO memberships), with Civ victory icons. It turns the map into a "game" without game mechanics.
8. **Great People birth-wave.** An animation of 22k births by year (P569) and birthplace, coloured by class (film, statesman, science), with a counter ("1900–1950: Kolkata leads science"). The data is already in cities.json and the encyclopedia.
9. **"Say hello" language hover.** Over a district, show "नमस्ते / ہیلو / নমস্কার / வணக்கம் / ආයුබෝවන් / ཀུ་ཟུ་ཟང་པོ / ހެލޯ" in its main language and script (the language and script columns exist). It is a delightful micro-interaction that shows linguistic diversity.
10. **Downloadable city "trading card."** Share → "City card PNG" renders the City View header (size hex, epithet, 4 rank medallions, age, top great person, wonder) as a 1080×1350 image for Instagram or X. The share pipeline already makes PNGs.
