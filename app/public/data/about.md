# Subcontinent Civ

**Seven nations. Two billion people. One map.**

Subcontinent Civ puts Bangladesh, Bhutan, India, the Maldives, Nepal, Pakistan and Sri Lanka on a
*Civilization*-style hex map. Every hex, city, district, wonder and great person comes from real public
data, translated into Civ language by explicit rules. It is a South Asian answer to Andrej Karpathy's
[USA Civ](https://karpathy.ai/usaciv/).

## The grid
* **13,000+ land hexes**, each 20 km across (346 km²), on an Albers equal-area projection
  (standard parallels 8°N and 32°N, centred 80°E). Because the projection is equal-area, every hex covers
  the same ground, so totals and densities are comparable everywhere.
* Small islands get at least one hex each, so all 26 Maldives atolls, Lakshadweep and the Andaman & Nicobar Islands appear.
* Only the seven countries (and the disputed areas they claim) and their surrounding sea are drawn; neighbouring countries are left as unexplored fog.

## Reconciling scattered data
The seven countries count things differently, at different levels and in different years. The pipeline
reconciles them in three layers:
1. **Gridded global datasets** give every country the same yardstick: WorldPop population, downscaled
   GDP rescaled to World Bank 2025 totals, MapSPAM crops, GLW livestock, ESA WorldCover, Copernicus DEM,
   WorldClim, VIIRS night lights, GHSL urban centres, Global Data Lab subnational HDI.
2. **National censuses** give the district ("county") layer: India Census 2011 plus the NFHS-5 health survey (640
   districts), Pakistan Census 2023 (156 incl. Azad Kashmir and Gilgit-Baltistan), Bangladesh Census
   2022 (64 zilas), Nepal Census 2021 (77), Sri Lanka Census 2024 (25), Bhutan PHCB 2017 (20
   dzongkhags) and Maldives Census 2022 (21 atolls). Each census keeps its own year and definitions,
   noted on every column.
3. **Point and line data** (OpenStreetMap via Overture, WRI power plants, OurAirports, the World Port Index,
   USGS, WDPA, Wikidata, OpenAlex, NOAA) are snapped to hexes.

Census districts are allocated to hexes by area overlap, and hex values are summed back to districts
(for example, a district's GDP is the sum of its hexes). Where a hex is shared by several districts, its people and GDP are split by overlap area weighted by each district's census density. Where sources disagree, the map shows both, as with
census city population against the GHSL urban centre.

## Civ translation rules
* **Gold = GDP.** Gold = round(log₂(hex GDP-PPP ÷ $250 M)), so each +1 Gold means a doubling of GDP.
* **Food = farm output.** Food = round(log₂(crop value ÷ $2.5 M)) from MapSPAM, +1 for large herds. Water hexes give fish.
* **Production = industry.** Production comes from power-station capacity, mines and quarries, and industrial land,
  plus Civ's own +1 for hills and woods.
* **Science = research.** Science = round(log₂(1 + scholarly works ÷ 500)) from institutions in the hex (OpenAlex).
* **Culture** = 3 per World Heritage Site + museums + notable artists, writers, musicians and film-makers born here.
* **Faith** = places of worship (OSM) + renowned holy sites (Wikipedia editions) + Holy Wonders.
* **Terrain** comes from land cover, climate and elevation: desert where bare land meets low rain; tundra and snow
  in the high Himalaya; jungle where tree cover meets heat and heavy rain; mangroves from WorldCover's
  mangrove class; floodplains along the great rivers.
* **Resources**: one per hex. Mapped coal, iron, bauxite and oil & gas mines come first, then limestone/marble quarries
  and salt pans; otherwise the crop or herd for which the hex ranks highest in the region (top 12% only): tea, coffee,
  spices (pepper, cardamom, clove, cinnamon), cotton, sugar, jute, dates, rubber and coconut (luxuries); rice, wheat,
  bananas, mangoes, cattle and goats & sheep (bonus resources).
* **City size** uses Civ VI's own population curve (≈1000·n^2.8 people), so Dhaka (37 M) is size 43. Population is the
  census city projected to 2025, or the GHSL urban centre when it is the city's own and at most 2.5× the census figure.
  Towns without a census figure of their own show their GHSL urban centre, labelled as such. Cities that share a 20 km
  hex are merged (twin towns and suburbs), as in Civ only one city fits in a tile.
* **Districts** are awarded when a city's data clears a threshold:
  * **Campus**: ≥ 5,000 scholarly works, or an IT-services workforce at ≥ 2× the national share.
  * **Commercial Hub**: finance at ≥ 1.6× the national share, or ≥ 5 financial headquarters.
  * **Industrial Zone**: manufacturing at ≥ 1.4×, or ≥ 15 km² of industrial land, or ≥ 2 GW of power.
  * **Harbor**: a World Port Index port of medium/large size, or ≥ 5 Mt of cargo.
  * **Aerodrome**: ≥ 1 M passengers, or a large airport.
  * **Holy Site**: a religious site with ≥ 15 Wikipedia editions.
  * **Theater Square**: a World Heritage Site, a film industry, museums, or artists born there.
  * **Encampment**: ≥ 8 km² of military land.
  * **Entertainment Complex**: a stadium with ≥ 25k seats.
  * **Spaceport**: a launch site.

  Like Civ VI, a city may build 1 + ⌊(size−1)/3⌋ districts, strongest first.
* **Epithets** like "Silicon City" (Bengaluru), "Banking City" (Mumbai), "Steel City" (Jamshedpur) and "Glass City" (Firozabad)
  come from the industry with the strongest specialisation (at least 2.5% of non-farm workers and twice the national share;
  Census 2011, table B-18). A famous holy site in the city itself makes a "Holy City" (Amritsar, Madurai); great cultural
  capitals become "City of Culture" (Kolkata, Delhi); elsewhere the strongest district names the city ("Port City", "University Town").
* **Citizens** are the workforce of the census districts around the city (weighted by how much of each lies in the city's
  territory), compared with the national share: by industry in India (Census 2011) and Bangladesh (2022), by employment
  status in Pakistan (2023).
* **Wonders** follow published lists or ranks: the UNESCO World Heritage List, peaks above 8,000 m, top
  research institutions, the most renowned holy site of each tradition, and the largest stadiums, dams and power stations.
* **Great People** are notable people born in each place (Wikidata, ≥ 5 Wikipedia editions), classed by
  occupation: Scientists, Engineers, Writers, Artists, Musicians, Merchants, Generals, Admirals, Prophets (religious
  figures), Athletes, Film and Statesmen. People whose recorded birthplace is only a country or state ("India", "Kerala")
  are counted but not placed on the map.
* **Disaster risk** combines earthquakes, cyclones, floods and tsunamis; each hazard counts at most 85%, so only places
  exposed to several hazards approach 100.

## Disputed borders: our approach
This map takes **no side** in any territorial dispute.
* **Default view: de facto administration.** Each hex is coloured by the country that administers it today,
  following Natural Earth's lines of control.
* **Every disputed area is hatched** and labelled with who administers it and who claims it:
  * Jammu & Kashmir: administered by India, claimed by Pakistan.
  * Azad Kashmir and Gilgit-Baltistan: administered by Pakistan, claimed by India.
  * Siachen: claimed by both.
  * Aksai Chin and the Shaksgam valley: administered by China, claimed by India.
  * Arunachal Pradesh and several Himalayan valleys: administered by India, claimed by China.
  * Kalapani / Om Parvat: administered by India, claimed by Nepal.
  * Junagadh: administered by India, claimed by Pakistan.
  * Two Bhutanese valleys: claimed by China.
* **Worldview menu.** You can redraw the borders as India, Pakistan, China or Nepal officially depicts them,
  using Natural Earth's point-of-view layers.
* **Statistics** come from the administering authority's census (for example, Pakistan's census covers Azad Kashmir and
  Gilgit-Baltistan). China-administered areas carry terrain data only.

## Caveats
* **Mixed years.** Census years differ: India's latest is 2011, as its 2021 census was postponed. Crops are 2010,
  livestock 2015, population and GDP 2025.
* **Uneven OSM and Overture coverage.** Coverage is thinner in Pakistan and Bangladesh. Counts that depend on it
  (museums, colleges) are less comparable across borders than census or satellite data.
* **Relative Wealth Index.** It is relative within each country.
* **Rail.** Railway km counts every track, not route length.
* **Power.** Power-station capacity comes from the WRI Global Power Plant Database (plants up to 2021) plus OpenStreetMap;
  much of the solar built since is missing.
* **India's districts** are the 640 census-2011 districts, labelled with today's states (Telangana, Ladakh).
* **Licences.** Several inputs (WorldClim, HydroSHEDS, WDPA, Meta's Relative Wealth Index, the Dartmouth Flood Observatory)
  allow non-commercial use only, so this map is a non-commercial project.
* **Every number traces to a source** in the Sources tab. The full pipeline is reproducible from empty
  downloads (`pipeline/`).

## Credits
Built with Claude Code: a lead agent plus a fleet of parallel Claude agents for terrain, population, census,
infrastructure, culture, cities, hazards, front end, QA and the trailer. Music and sound effects: Kevin MacLeod
(incompetech.com), CC BY 4.0. Blue Marble imagery: NASA Earth Observatory (public domain); land outlines: Natural Earth.
