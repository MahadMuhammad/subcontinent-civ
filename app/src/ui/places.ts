// The places of "Today's place" (ui/place.ts) and of the door at the end of a city page and the tour (ui/door.ts).
// Hand-written, one a day from PLACE_EPOCH in this order, then again from the start. The first thirty are the
// strongest and carry the first month.
//
// Rules for a line: at most 90 characters; it never names the place or its country's name for it; it fits one place
// only; it says something a person would repeat at dinner; no battle, disaster, rank or sum of money.
// `told` is the reward: two short sentences at most, and only what the page in `src` (or one named beside it) says.
// `id` is what a sent link carries (?place=17): never renumber or reuse one.
import type { Data } from '../data';
import { lonLatToXY } from './v2data';

/** day one: local date of the launch. Change this one line if the launch moves. */
export const PLACE_EPOCH = '2026-12-26';

export interface Place {
  id: number;
  /** what the reveal calls it, and the region and country after it */
  name: string;
  where: string;
  lon: number;
  lat: number;
  line: string;
  told: string;
  theme: 'craft' | 'food' | 'nature' | 'invention' | 'faith' | 'music' | 'sport' | 'letters' | 'wonder';
  /** the one step into the place: a city or a wonder of the map */
  open: { type: 'city' | 'wonder'; id: number };
  /** where the claim was checked (December 2026) */
  src: string;
}

type Row = [id: number, theme: Place['theme'], name: string, where: string, lon: number, lat: number, open: string, line: string, told: string, src: string];

const ROWS: Row[] = [
  // ------------------------------------------------------------------ the first month
  [1, 'craft', 'Kannauj', 'Uttar Pradesh, India', 79.92, 27.05, 'c144',
    'Perfumers here bottle the smell of the first rain on dry earth.',
    'They bake clay, simmer it in copper stills and catch the scent in sandalwood oil. It is called mitti attar.',
    'https://bigthink.com/high-culture/mitti-attar-rain-perfume/'], // also thebetterindia.com/59606
  [2, 'wonder', 'Umerkot', 'Sindh, Pakistan', 69.74, 25.36, 'c446',
    'A runaway king found shelter in this desert town. That autumn his son Akbar was born.',
    'The Hindu rana of Umerkot took in Humayun and his wife Hamida Banu. Akbar was born here in October 1542.',
    'https://en.wikipedia.org/wiki/Umerkot'], // also /Umarkot_Fort
  [3, 'nature', 'Narail', 'Khulna Division, Bangladesh', 89.50, 23.17, 'c150',
    'Fishermen here go out at night with tame otters, which chase the fish into the nets.',
    'Fathers around Narail have taught sons to train otters for generations. Only a few families still do.',
    'https://roadsandkingdoms.com/2015/the-fishing-otters-of-bangladesh/'], // also thedailystar.net/news/3926151; IUCN OSG Bulletin 2024 (Khatun)
  [4, 'faith', 'Lumbini', 'Nepal', 83.276, 27.469, 'w40',
    'An old stone pillar here says the village pays less tax, because of a baby born here.',
    'The baby was the Buddha. The emperor Ashoka came to Lumbini, set up the pillar and cut the village’s tax to an eighth.',
    'https://www.worldhistory.org/Lumbini/'], // also atlasobscura.com/places/ashoka-pillar-lumbini
  [5, 'invention', 'Demodara', 'Uva Province, Sri Lanka', 81.06, 6.90, 'c547',
    'A railway loops right round a hill here, then runs under its own station.',
    'The hills near Ella were too steep to climb straight, so the line circles down and passes through a tunnel below Demodara station.',
    'https://en.wikipedia.org/wiki/Demodara_railway_station'],
  [6, 'sport', 'Thimphu', 'Bhutan', 89.64, 27.47, 'c499',
    'On World Cup final day in 2002, the two lowest-ranked teams on earth played here.',
    'They called it the Other Final. Bhutan beat Montserrat 4–0 in Thimphu, on the same day Brazil beat Germany.',
    'https://inside.fifa.com/news/the-other-final-when-the-world-s-worst-two-teams-met'],
  [7, 'music', 'Kongthong', 'Meghalaya, India', 91.83, 25.33, 'c433',
    'Mothers here make up a tune for each newborn, and the tune becomes a second name.',
    'In Kongthong people call each other through the forest with those tunes. When someone dies, theirs is never used again.',
    'https://en.wikipedia.org/wiki/Kongthong'], // also homegrown.co.in, bigthink.com/the-present/india-song-names
  [8, 'letters', 'Malé', 'Maldives', 73.51, 4.175, 'c377',
    'The alphabet used here began as numbers: its first nine letters are 1 to 9.',
    'Thaana, the script of Dhivehi, turned the Arabic numerals 1 to 9 into its first nine letters. It is written from right to left.',
    'https://en.wikipedia.org/wiki/Thaana'], // also the ICANN Thaana root zone proposal
  [9, 'invention', 'Lahore', 'Punjab, Pakistan', 74.31, 31.55, 'c6',
    'The first PC virus was written here. Its makers put their own address inside it.',
    'Two brothers wrote Brain in 1986 to stop people copying their software. They still run an internet company in Lahore.',
    'https://en.wikipedia.org/wiki/Brain_(computer_virus)'], // also nbcnews.com flna915385
  [10, 'food', 'Sreemangal', 'Sylhet Division, Bangladesh', 91.73, 24.31, 'c75',
    'Order tea here and it can come in seven colours, one on top of another in the glass.',
    'Romesh Ram Gour thought it up in Sreemangal. How the layers stay apart is a secret he will not sell.',
    'https://www.atlasobscura.com/foods/seven-color-tea'], // also thedailystar.net/news/3626521, en.prothomalo.com
  [11, 'wonder', 'Khumjung', 'Solukhumbu, Nepal', 86.71, 27.82, 'w0',
    'A monastery here keeps a yeti’s scalp in a locked box. It has even been abroad.',
    'In 1960 the headman of Khumjung travelled with it to have it tested. The answer was goat-like hide; the village still treasures it.',
    'https://www.atlasobscura.com/places/the-yeti-scalp-of-khumjung'], // also Alpine Journal 1961, stripes.com 11 Dec 1960
  [12, 'invention', 'Thumba', 'Kerala, India', 76.86, 8.53, 'c26',
    'A space programme began in this fishing village, with a church for an office.',
    'India’s first rocket left the beach at Thumba on 21 November 1963. Some of its parts had come by bicycle.',
    'https://www.thebetterindia.com/74283/first-rocket-india-thumba-vikram-sarabhai-abdul-kalam/'], // also indianembassynetherlands.gov.in
  [13, 'letters', 'Sigiriya', 'Central Province, Sri Lanka', 80.76, 7.957, 'w8',
    'Visitors wrote poems on a wall here over a thousand years ago, many of them love poems.',
    'They were moved by the women painted on the rock of Sigiriya. The wall was polished like a mirror, and hundreds of the poems can still be read.',
    'https://www.sundaytimes.lk/110612/Plus/plus_14.html'], // Paranavitana read 685 of them
  [14, 'nature', 'Phobjikha', 'Bhutan', 90.18, 27.45, 'c499',
    'The power lines in this valley run underground, so that cranes can land safely.',
    'Black-necked cranes winter at Phobjikha. People say they circle the monastery when they come and again before they leave.',
    'https://en.wikipedia.org/wiki/Black-necked_cranes_in_Bhutan'], // also audubon.org
  [15, 'food', 'Amritsar', 'Punjab, India', 74.877, 31.62, 'c58',
    'A kitchen here never closes, never charges, and can feed 100,000 people in a day.',
    'Anyone at all may sit down on the floor and eat at the Golden Temple. Most of those cooking and washing up are volunteers.',
    'https://www.aljazeera.com/gallery/2013/11/17/in-pictures-kitchen-that-feeds-100000-daily/'], // also scientificamerican.com, atlasobscura.com/places/golden-temple
  [16, 'sport', 'Sialkot', 'Punjab, Pakistan', 74.53, 32.49, 'c50',
    'The ball of the 2026 World Cup was made in this city, half a world away from the games.',
    'Sialkot makes tens of millions of footballs a year. It has made the ball for every World Cup since 2014.',
    'https://www.dawn.com/news/1946430'], // also turkiyetoday.com 3221726, interactive.aljazeera.com/aje/2014/WCball
  [17, 'nature', 'South Ari Atoll', 'Maldives', 72.80, 3.50, 'c377',
    'The whale sharks here are nearly all teenage boys, and nobody is sure why.',
    'They swim off South Ari all year round. Where the females are is still a mystery.',
    'https://www.int-res.com/abstracts/ab/v8/n2/p145-150'], // also maldiveswhalesharkresearch.org
  [18, 'craft', 'Puri', 'Odisha, India', 85.82, 19.805, 'c275',
    'Three wooden temples on wheels are built here every year, then taken apart again.',
    'Crowds pull them through Puri for Jagannath and his brother and sister. English got the word “juggernaut” from his name.',
    'https://www.deccanherald.com/india/these-craftsmen-make-identical-jagannath-chariots-each-year-without-manuals-or-modern-machines-1121861.html'], // also blog.oup.com/2017/08/origins-juggernaut-jagannath
  [19, 'invention', 'Chalan Beel', 'Rajshahi Division, Bangladesh', 89.20, 24.45, 'c132',
    'In the rains the school here comes to the children, because the school is a boat.',
    'Mohammed Rezwan grew up in this flood country and launched the first one in 2002. Schools in other countries have followed him onto the water.',
    'https://www.npr.org/2026/09/05/g-s1-141464/climate-change-floating-schools-bangladesh'], // also dhakatribune.com 412257 (UNESCO Confucius Prize 2025)
  [20, 'faith', 'Kathmandu', 'Nepal', 85.307, 27.704, 'c19',
    'A living goddess has her home here. She is a little girl, and one day she will retire.',
    'The Kumari of Kathmandu greets people from a carved window. When she grows up a new girl is chosen, and she goes back to school with a pension.',
    'https://www.nationalgeographic.com/magazine/article/nepal-kumaris-kathmandu-valley'], // also gulf-times.com 377883
  [21, 'invention', 'Jaipur', 'Rajasthan, India', 75.825, 26.925, 'c18',
    'The world’s biggest stone sundial is here. You can stand and watch its shadow move.',
    'It is 27 metres tall, and its shadow crosses a hand’s breadth every minute. The king who built it also built the city.',
    'https://en.wikipedia.org/wiki/Jantar_Mantar,_Jaipur'], // also jantarmantar.org
  [22, 'craft', 'Khewra', 'Punjab, Pakistan', 73.01, 32.65, 'c371',
    'Deep in a mine here, miners built a small mosque out of bricks of salt.',
    'Lit from behind, the walls at Khewra glow pink, red and white. There is a post office made of salt down there too.',
    'https://www.atlasobscura.com/places/khewra-salt-mines'], // also dawn.com/news/1507289
  [23, 'letters', 'Aluvihara', 'near Matale, Sri Lanka', 80.62, 7.50, 'c525',
    'Monks once knew a whole library by heart. At a cave temple here they wrote it down.',
    'The Buddha’s teachings had been passed on by voice for generations. At Aluvihara, in the first century BCE, they were put on palm leaves.',
    'https://en.wikipedia.org/wiki/Aluvihare_Rock_Temple'], // also sundaytimes.lk/190106
  [24, 'nature', 'Piplantri', 'Rajasthan, India', 73.79, 25.10, 'c105',
    'When a girl is born in this village, her neighbours plant 111 trees.',
    'A father in Piplantri began it in memory of his daughter Kiran. The dry hills around the village are green now.',
    'https://www.atlasobscura.com/articles/an-indian-village-plants-111-trees-every-time-a-girl-is-born'], // also deccanherald.com 4263600
  [25, 'music', 'Kasur', 'Punjab, Pakistan', 74.45, 31.115, 'c151',
    'The story goes that a poet was refused a grave in this town, so the town grew to him.',
    'Bulleh Shah was buried outside Kasur. The streets spread out around his shrine, and his verses are sung all over Punjab.',
    'https://www.dawn.com/news/1988740'], // also scroll.in 805072
  [26, 'wonder', 'Paro', 'Bhutan', 89.425, 27.403, 'c571',
    'Only about fifty pilots may land at this town’s airport, and only by daylight.',
    'The runway at Paro lies in a deep valley. Pilots weave between the mountains and see it only at the last moment.',
    'https://www.rnz.co.nz/news/world/531406/the-airport-landing-so-challenging-only-50-pilots-are-qualified-to-do-it'], // CNN 2024; also flightradar24.com blog
  [27, 'craft', 'Hyderabad', 'Telangana, India', 78.475, 17.36, 'c8',
    'The sea is nearly 300 km away, yet this city is famous for its pearls.',
    'The Nizams loved them, so traders brought pearls from the Gulf. Nearly everyone in one village nearby learned to drill them.',
    'https://en.wikipedia.org/wiki/Hyderabadi_pearls'], // also tribune.com.pk/story/469224, telanganatourism.gov.in (Chandampet)
  [28, 'music', 'Kushtia', 'Khulna Division, Bangladesh', 89.15, 23.895, 'c214',
    'Asked what religion he was, a poet here replied with a song. Crowds still sing it.',
    'Lalon never did say. Twice a year thousands come to his shrine in Kushtia to sing his songs.',
    'https://en.wikipedia.org/wiki/Lalon'], // also thedailystar.net/news/2199996, en.prothomalo.com
  [29, 'sport', 'Machapuchare', 'near Pokhara, Nepal', 83.95, 28.495, 'c158',
    'In 1957 climbers stopped just short of the top here. They had promised the king.',
    'The peak is Machapuchare, the Fish’s Tail, above Pokhara. Officially, nobody has ever stood on it.',
    'https://www.himalayanclub.org/hj/20/5/machhapuchhare/'], // also explorersweb.com 2021/11/18
  [30, 'wonder', 'Girifushi', 'Maldives', 73.58, 4.32, 'c377',
    'A whole government met on the sea floor here, in wetsuits, and signed a paper.',
    'In 2009 the ministers of the Maldives took diving lessons first, then met off Girifushi to ask the world to look after low islands.',
    'https://www.environmentandsociety.org/node/6547'], // also 350.org, abcnews.go.com 8851762
  // ------------------------------------------------------------------ the second month
  [31, 'nature', 'Molai forest', 'Assam, India', 94.10, 26.85, 'c381',
    'One man planted a forest here, tree by tree. Now elephants visit it.',
    'Jadav Payeng began on a bare sandbar in the Brahmaputra. His forest is now bigger than Central Park.',
    'https://news.mongabay.com/2014/11/one-man-plants-forest-larger-than-central-park/'],
  [32, 'wonder', 'Karachi', 'Sindh, Pakistan', 67.01, 24.86, 'c4',
    'One man’s old van here grew into the world’s largest volunteer ambulance service.',
    'Abdul Sattar Edhi painted “Poor Man’s Van” on its side and drove it himself, night and day.',
    'https://en.wikipedia.org/wiki/Abdul_Sattar_Edhi'], // also npr.org 485279862, patheos.com 2016/08
  [33, 'music', 'Batticaloa', 'Eastern Province, Sri Lanka', 81.70, 7.72, 'c541',
    'On full-moon nights, people say, you can hear the fish singing in this lagoon.',
    'Put one end of an oar in the water at Batticaloa and the other to your ear. Nobody has settled what makes the sound.',
    'https://en.wikipedia.org/wiki/Batticaloa'], // also sundayobserver.lk
  [34, 'food', 'Kolkata', 'West Bengal, India', 88.31, 22.54, 'c3',
    'Biryani in this city comes with a potato, and people argue about who put it there.',
    'One story credits the cooks of an exiled king of Awadh. Others say it came much later. Nobody in Kolkata would give it up.',
    'https://www.livehistoryindia.com/story/living-culture/who-put-the-potato-in-the-kolkata-biryani'], // also en.wikipedia.org/wiki/Kolkata_biryani
  [35, 'craft', 'Bagerhat', 'Khulna Division, Bangladesh', 89.74, 22.67, 'w18',
    'Everyone calls the great mosque here Sixty Domes. Count them and you get 77.',
    'With the four corner towers it is 81. Some say the sixty were the pillars inside, and the name slipped.',
    'https://en.wikipedia.org/wiki/Sixty_Dome_Mosque'], // also artsandculture.google.com "The Misleading Name"
  [36, 'wonder', 'Imphal', 'Manipur, India', 93.935, 24.808, 'c94',
    'Anyone may shop at this old market, but only women may sell. There are thousands of them.',
    'It is Ima Keithel, the mothers’ market of Imphal, centuries old. A trader who retires puts forward the woman who takes her place.',
    'https://en.wikipedia.org/wiki/Ima_Market'], // also aljazeera.com 2014/3/7
  [37, 'faith', 'Janakpur', 'Nepal', 85.925, 26.73, 'c423',
    'Every winter this town holds the same wedding again, and the whole town is invited.',
    'It is the marriage of Sita, the princess of Janakpur, and Ram. The procession fills the streets.',
    'https://kathmandupost.com/art-culture/2019/11/23/vivaha-panchami-when-a-city-turns-into-a-stage'], // also tribuneindia.com 2025
  [38, 'faith', 'Siolim', 'Goa, India', 73.76, 15.62, 'c557',
    'Every 24 June people here jump into wells, and decorated boats come to the chapel.',
    'It is the feast of St John, when the monsoon has just filled the wells. In Siolim everyone wears a crown of flowers.',
    'https://en.wikipedia.org/wiki/S%C3%A3o_Jo%C3%A3o_Festival_in_Goa'], // also incredibleindia.gov.in
  [39, 'craft', 'Mohenjo-daro', 'Sindh, Pakistan', 68.14, 27.33, 'w4',
    'The pool here was sealed with tar over 4,000 years ago, and it is still in one piece.',
    'It is the Great Bath of Mohenjo-daro, built of close-fitting bricks. Nobody is sure who bathed in it, or why.',
    'https://www.harappa.com/content/great-bath-mohenjo-daro-c'],
  [40, 'wonder', 'Ratnapura', 'Sabaragamuwa, Sri Lanka', 80.40, 6.68, 'c550',
    'Someone dug a well in their back yard here and struck 510 kilos of star sapphire.',
    'It turned up in Ratnapura, and the news came out in 2021. The name means city of gems.',
    'https://www.dailymirror.lk/breaking-news/Worlds-largest-star-sapphire-cluster-found-in-backyard-in-Ratnapura/108-216955'], // also adaderana.lk/news/75703
  [41, 'invention', 'Mysuru', 'Karnataka, India', 76.64, 12.31, 'c71',
    'Every voter in India gets a mark on one finger. The ink is made in this city.',
    'One firm in Mysuru has made it since 1962, and sends it to elections in more than 25 other countries.',
    'https://en.wikipedia.org/wiki/Mysore_Paints_and_Varnish'], // also thestar.com.my 2024/03/22 (Reuters)
  [42, 'craft', 'Lalitpur', 'Nepal', 85.325, 27.673, 'c19',
    'A young artist from here built the great white stupa that still stands in Beijing.',
    'He was Araniko, and Kublai Khan was his patron. The stupa was finished in 1279.',
    'https://en.wikipedia.org/wiki/Araniko'], // also projecthimalayanart.rubinmuseum.org, scmp.com 2122813
  [43, 'nature', 'Hanifaru Bay', 'Baa Atoll, Maldives', 73.14, 5.17, 'c377',
    'More than 200 manta rays can crowd into one small bay here and feed in a spiral.',
    'The tide traps plankton in Hanifaru Bay, and the mantas chase each other’s tails through it. It is called a cyclone.',
    'https://peerj.com/articles/11992/'],
  [44, 'letters', 'Gwalior', 'Madhya Pradesh, India', 78.17, 26.23, 'c60',
    'A gift of 50 garlands a day was carved here in 876, with a zero just like ours.',
    'It is in a small temple cut from the rock on the way up to Gwalior Fort. The garden that grew the flowers is on the stone as well.',
    'https://en.wikipedia.org/wiki/Chaturbhuj_Temple,_Gwalior'], // also livehistoryindia.com zero-number-one
  [45, 'invention', 'Dhaka', 'Bangladesh', 90.40, 23.78, 'c0',
    'In 1968 doctors here showed that salt, sugar and water could treat cholera.',
    'Anyone can mix the drink they tested in Dhaka. It has saved tens of millions of lives.',
    'https://www.hsph.harvard.edu/news/features/50-years-ort-richard-cash/'], // also tbsnews.net 1480741
  [46, 'wonder', 'Peshawar', 'Khyber Pakhtunkhwa, Pakistan', 71.575, 34.01, 'c22',
    'Two of Bombay cinema’s greatest heroes were born a few lanes apart in this old city.',
    'Dilip Kumar’s and Raj Kapoor’s family homes are under 200 metres apart, near the Storytellers’ Bazaar in Peshawar.',
    'https://www.dawn.com/news/1590297/dilips-kapoors-peshawar-homes-being-brought-back-to-life'],
  [47, 'faith', 'Shani Shingnapur', 'Maharashtra, India', 74.86, 19.41, 'c180',
    'For generations the houses in this village have had doorways, but no doors.',
    'People trust the god Shani to watch over them. When a bank opened in 2011 it had a glass door and no lock you could see.',
    'https://en.wikipedia.org/wiki/Shani_Shingnapur'], // also thebetterindia.com 12482270
  [48, 'wonder', 'Trongsa', 'Bhutan', 90.51, 27.50, 'c572',
    'Future kings are sent to this small town first, to be its governor.',
    'It is a custom, not a law. Bhutan’s first king was governor of Trongsa before he was crowned in 1907, and heirs have followed him.',
    'https://www.bbs.bt/64661'], // also businessbhutan.bt
  [49, 'sport', 'Marottichal', 'Kerala, India', 76.37, 10.47, 'c35',
    'A teashop owner here taught his village chess. Now about three in four people play.',
    'C. Unnikrishnan began it in Marottichal, to give people something better to share than drink.',
    'https://www.aljazeera.com/features/2025/2/1/how-chess-rescued-an-indian-village-from-alcoholism-and-gambling'],
  [50, 'wonder', 'Colombo', 'Sri Lanka', 79.86, 6.92, 'c69',
    'Eyes given in this city help people see in 57 countries. The first left in a tea flask.',
    'That was in 1964. Families in Sri Lanka still give their eyes as a last gift.',
    'https://pulitzercenter.org/node/14017'],
  [51, 'craft', 'Cox’s Bazar', 'Chattogram Division, Bangladesh', 92.05, 21.20, 'c185',
    'Fishing boats on this beach are curved like a crescent moon, tips high in the air.',
    'The curve gets them over the sandbar just off shore. Near Cox’s Bazar they are called moon boats.',
    'https://watever.org/en/achievements/naval-heritage/the-moon-boat/'], // also bdnews24.com, boatnews.com 20875
  [52, 'nature', 'Reni', 'Uttarakhand, India', 79.70, 30.50, 'c293',
    'Women here saved their forest by putting their arms round the trees.',
    'In 1974 Gaura Devi and the women of Reni stood with the trees until the loggers went home. “Chipko” means hold on.',
    'https://en.wikipedia.org/wiki/Gaura_Devi'], // also daily.jstor.org, tribuneindia.com
  [53, 'craft', 'Mehrgarh', 'Balochistan, Pakistan', 67.61, 29.39, 'c527',
    'The oldest cotton thread anyone has found was hiding inside a copper bead here.',
    'Someone strung beads at Mehrgarh more than 7,000 years ago. The copper kept a few threads from rotting away.',
    'https://hal-mnhn.archives-ouvertes.fr/mnhn-02997043'], // also harappa.com/content/first-evidence-cotton-neolithic-mehrgarh-pakistan
  [54, 'sport', 'Jabalpur', 'Madhya Pradesh, India', 79.95, 23.17, 'c53',
    'In 1875 a young officer in this city added coloured balls to a game, and named it snooker.',
    'He was Neville Chamberlain, but not the one who became prime minister. The mess table was in Jabalpur.',
    'https://en.wikipedia.org/wiki/Neville_Chamberlain_(police_officer)'], // also wpbsa.com full history
  [55, 'faith', 'Anuradhapura', 'North Central Province, Sri Lanka', 80.40, 8.345, 'c555',
    'People here have looked after the same fig tree for more than 2,200 years.',
    'By tradition it grew from a branch of the tree the Buddha sat under, and a princess brought it to Anuradhapura.',
    'https://en.wikipedia.org/wiki/Jaya_Sri_Maha_Bodhi'],
  [56, 'craft', 'Karaikudi', 'Tamil Nadu, India', 78.78, 10.07, 'c440',
    'The walls of old mansions here shine like marble. The secret is egg white.',
    'Masons around Karaikudi mixed it with lime and ground sea shells, and polished it. The rooms stay cool.',
    'https://en.wikipedia.org/wiki/Chettinad_mansions'], // also khaleejtimes.com, houzz.in 93704669
  [57, 'nature', 'Sauraha', 'Chitwan, Nepal', 84.49, 27.58, 'c241',
    'Wild rhinos stroll down the main street of this small town, past the shops.',
    'They wander out of Chitwan National Park into Sauraha, and people step aside to let them by.',
    'https://kathmandupost.com/national/2026/05/23/rhino-sightings-in-chitwan-s-urban-areas-raise-conservation-concerns'], // also discoverwildlife.com
  [58, 'craft', 'Patan', 'Gujarat, India', 72.12, 23.85, 'c402',
    'A sari can take six months here: every thread is dyed to the pattern before weaving.',
    'It is the patola of Patan, the same on both sides. Only a handful of families still make it.',
    'https://en.wikipedia.org/wiki/Patola_sari'], // also gulfnews.com 1.63673025
  [59, 'letters', 'Bikrampur', 'Dhaka Division, Bangladesh', 90.51, 23.53, 'c0',
    'A monk left here to teach in Tibet. His ashes came back to his country 900 years later.',
    'He was Atisha, and Tibet still honours him. He was born in Bikrampur; his ashes came from China in 1978.',
    'https://en.banglapedia.org/index.php/Dipankar_Srijnan%2C_Atish'],
  [60, 'wonder', 'Kodinhi', 'Kerala, India', 75.90, 11.03, 'c41',
    'This village has more than 400 pairs of twins, and nobody can say why.',
    'Scientists have come to Kodinhi to look for a reason, and have not settled on one.',
    'https://en.wikipedia.org/wiki/Kodinhi'], // also thenewsminute.com 61083
];

export const PLACES: readonly Place[] = ROWS.map(([id, theme, name, where, lon, lat, open, line, told, src]) => ({
  id, theme, name, where, lon, lat, line, told, src,
  open: { type: open[0] === 'w' ? 'wonder' : 'city', id: +open.slice(1) },
}));

export const placeById = (id: number): Place | undefined => PLACES.find((p) => p.id === id);

/** days since 1970-01-01 for the visitor's local date (the place changes at local midnight) */
export function localDay(d = new Date()): number {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
}

/** the same place for everyone on the same date, in the written order, starting again after the last */
export function placeOfDay(day = localDay()): Place {
  const n = PLACES.length, k = day - Math.floor(Date.parse(PLACE_EPOCH) / 864e5);
  return PLACES[((k % n) + n) % n];
}

/** map km of a place */
export const placeXY = (d: Data, p: Place): [number, number] => lonLatToXY(d, p.lon, p.lat);
