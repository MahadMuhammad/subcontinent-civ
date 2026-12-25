// The places of "Today's place" (ui/place.ts) and of the door at the end of a city page and the tour (ui/door.ts).
// Hand-written, one a day from PLACE_EPOCH in this order, then again from the start. The strongest come
// first and carry the first month.
//
// Rules for a line: at most 90 characters; it never names the place or its country's name for it; it fits one place
// only; it says something a person would repeat at dinner; no battle, disaster, rank or sum of money.
// `told` is the reward: two short sentences at most, and only what the page in `src` (or one named beside it) says.
// Every line was checked against a page that was opened and read (December 2026); a legend is told as a legend.
// `id` is what a sent link carries (?clue=17): never renumber or reuse one.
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
    'It is called mitti attar, the scent of earth. A small bottle takes about fifteen days to make.',
    'https://en.wikipedia.org/wiki/Mitti_attar'],
  [2, 'wonder', 'Umerkot', 'Sindh, Pakistan', 69.74, 25.36, 'c446',
    'A king in flight found shelter in this desert town, and his son Akbar was born here.',
    'The Hindu rana of Umerkot took in Humayun and his wife Hamida Banu. Akbar was born here on 15 October 1542.',
    'https://en.wikipedia.org/wiki/Umerkot'], // also /wiki/Akbar
  [3, 'nature', 'Narail', 'Khulna Division, Bangladesh', 89.50, 23.17, 'c150',
    'Fishermen here go out at night with tame otters, which chase the fish into the nets.',
    'Families around Narail breed the otters and pass the skill down. Only a few fishermen still do it.',
    'https://en.wikipedia.org/wiki/Otter_fishing'],
  [4, 'faith', 'Lumbini', 'Nepal', 83.276, 27.469, 'w40',
    'An old stone pillar here says the village pays less tax, because of a baby born here.',
    'The baby was the Buddha. The emperor Ashoka came to Lumbini, set up the pillar and cut the village’s tax to an eighth of its harvest.',
    'https://en.wikipedia.org/wiki/Lumbini_pillar_inscription'],
  [5, 'invention', 'Demodara', 'Uva Province, Sri Lanka', 81.06, 6.90, 'c547',
    'A railway loops right round a hill here, then runs under its own station.',
    'The hills were too steep to climb straight, so the line circles round and passes through a tunnel right below Demodara station.',
    'https://en.wikipedia.org/wiki/Demodara_railway_station'],
  [6, 'sport', 'Thimphu', 'Bhutan', 89.64, 27.47, 'c499',
    'On World Cup final day in 2002, a nation won its first football match ever, here.',
    'They called it the Other Final. In Thimphu, Bhutan beat Montserrat, the only team ranked below them, 4–0.',
    'https://en.wikipedia.org/wiki/The_Other_Final'],
  [7, 'music', 'Kongthong', 'Meghalaya, India', 91.83, 25.33, 'c433',
    'Mothers here make up a tune for each newborn, and the tune becomes a second name.',
    'In Kongthong people call each other with those tunes all their lives. Each one has a short version and a long one.',
    'https://en.wikipedia.org/wiki/Kongthong'],
  [8, 'letters', 'Malé', 'Maldives', 73.51, 4.175, 'c377',
    'This capital’s alphabet began as numbers: its first nine letters are 1 to 9.',
    'Thaana, the script of Dhivehi, turned the Arabic numerals 1 to 9 into its first nine letters. It is written from right to left.',
    'https://en.wikipedia.org/wiki/Thaana'],
  [9, 'invention', 'Lahore', 'Punjab, Pakistan', 74.31, 31.55, 'c6',
    'The first PC virus was written here. Its makers put their own address inside it.',
    'Two brothers wrote Brain in 1986 to stop people copying their software. They went on to run an internet company.',
    'https://en.wikipedia.org/wiki/Brain_(computer_virus)'],
  [10, 'food', 'Sreemangal', 'Sylhet Division, Bangladesh', 91.73, 24.31, 'c75',
    'Tea in seven coloured layers, one on top of another, was dreamed up in this town.',
    'Romesh Ram Gour says he invented it at his tea shop in Sreemangal. Each layer is a different tea, and the heavier ones stay below.',
    'https://en.wikipedia.org/wiki/Seven-color_tea'],
  [11, 'wonder', 'Khumjung', 'Solukhumbu, Nepal', 86.71, 27.82, 'w0',
    'A monastery here keeps a relic it holds to be a yeti’s scalp. In 1960 it flew to Chicago.',
    'Edmund Hillary borrowed it from Khumjung to have it tested. The yeti relics he brought back turned out to come from bears and goats.',
    'https://en.wikipedia.org/wiki/1960%E2%80%9361_Silver_Hut_expedition'], // also /wiki/Khumjung
  [12, 'invention', 'Thumba', 'Kerala, India', 76.86, 8.53, 'c26',
    'A space programme began in this fishing village, in a church the bishop gave up for it.',
    'India’s first rocket took off from Thumba on 21 November 1963.',
    'https://en.wikipedia.org/wiki/Thumba_Equatorial_Rocket_Launching_Station'],
  [13, 'letters', 'Sigiriya', 'Central Province, Sri Lanka', 80.76, 7.957, 'w8',
    'Visitors wrote poems on a wall here over a thousand years ago, many of them love poems.',
    'They were moved by the women painted on the rock of Sigiriya. The wall was polished like a mirror, and hundreds of the poems can still be read.',
    'https://en.wikipedia.org/wiki/Sigiriya'],
  [14, 'nature', 'Phobjikha', 'Bhutan', 90.18, 27.45, 'c499',
    'The power lines in this valley run underground, so that cranes can land safely.',
    'Black-necked cranes winter at Phobjikha. People say they circle the monastery when they come and again before they leave.',
    'https://en.wikipedia.org/wiki/Phobjikha_Valley'], // also /wiki/Black-necked_cranes_in_Bhutan
  [15, 'food', 'Amritsar', 'Punjab, India', 74.877, 31.62, 'c58',
    'A kitchen here gives a free meal to anyone who walks in: over 100,000 of them every day.',
    'Everyone sits down on the floor together at the Golden Temple, whoever they are. Volunteers serve the food.',
    'https://en.wikipedia.org/wiki/Golden_Temple'],
  [17, 'nature', 'South Ari Atoll', 'Maldives', 72.838, 3.475, 'c377',
    'Whale sharks, the biggest fish in the sea, live around this atoll all year long.',
    'Divers meet them off Maamigili, at the southern end of Ari Atoll. The country has put one on its 1,000 rufiyaa note.',
    'https://en.wikipedia.org/wiki/Alif_Dhaal_Atoll'], // also /wiki/Whale_shark
  [18, 'craft', 'Puri', 'Odisha, India', 85.82, 19.805, 'c275',
    'Three great wooden chariots are built new here every year, for three gods to ride.',
    'Crowds pull them through Puri for Jagannath and his brother and sister. English got the word “juggernaut” from his name.',
    'https://en.wikipedia.org/wiki/Ratha_Yatra_(Puri)'], // also /wiki/Ratha_Yatra
  [19, 'invention', 'Chalan Beel', 'Rajshahi Division, Bangladesh', 89.01, 24.52, 'c132',
    'In the rains the school here comes to the children, because the school is a boat.',
    'The architect Mohammed Rezwan launched the first one in 2002. Boat schools in India, Cambodia and the Philippines have followed.',
    'https://en.wikipedia.org/wiki/Floating_Schools'],
  [20, 'wonder', 'Kathmandu', 'Nepal', 85.307, 27.704, 'c19',
    'This city is named after a wooden hall, said to be built from a single tree.',
    'The hall is Kasthamandap, “the wooden pavilion”. It fell in the 2015 earthquake, and Kathmandu built it again.',
    'https://en.wikipedia.org/wiki/Kathmandu'], // also /wiki/Kasthamandap
  [21, 'invention', 'Jaipur', 'Rajasthan, India', 75.825, 26.925, 'c18',
    'One of the world’s biggest sundials is here. You can stand and watch its shadow move.',
    'It is 27 metres tall, and its shadow crosses a hand’s breadth every minute. The king who built it also built the city.',
    'https://en.wikipedia.org/wiki/Jantar_Mantar,_Jaipur'],
  [22, 'craft', 'Khewra', 'Punjab, Pakistan', 73.01, 32.65, 'c371',
    'Deep in a mine here, miners built a small mosque out of bricks of salt.',
    'The salt at Khewra is red, pink and white. There is a small Minar-e-Pakistan made of it down there too.',
    'https://en.wikipedia.org/wiki/Khewra_Salt_Mine'],
  [23, 'letters', 'Aluvihara', 'near Matale, Sri Lanka', 80.62, 7.50, 'c525',
    'Monks once knew a whole library by heart. At a cave temple here they wrote it down.',
    'The Buddha’s teachings had been passed on by voice for generations. At Aluvihara, in the first century BCE, they were put on palm leaves.',
    'https://en.wikipedia.org/wiki/Aluvihare_Rock_Temple'],
  [24, 'nature', 'Piplantri', 'Rajasthan, India', 73.79, 25.10, 'c105',
    'When a girl is born in this village, her neighbours plant 111 trees.',
    'A father in Piplantri began it in 2006, in memory of his daughter Kiran. The trees have brought back water and wildlife.',
    'https://en.wikipedia.org/wiki/Piplantri'],
  [25, 'music', 'Kasur', 'Punjab, Pakistan', 74.45, 31.115, 'c151',
    'Some in this town once turned a poet away. Now his shrine cannot hold the crowds.',
    'He was Bulleh Shah of Kasur. His verses are still sung everywhere, and “Chaiyya Chaiyya” grew out of one of them.',
    'https://en.wikipedia.org/wiki/Bulleh_Shah'],
  [26, 'wonder', 'Paro', 'Bhutan', 89.425, 27.403, 'c571',
    'Very few pilots are allowed to land at this town’s airport, and only by daylight.',
    'The runway at Paro lies in a steep valley beside the river. The mountains around it rise to 5,500 metres.',
    'https://en.wikipedia.org/wiki/Paro_International_Airport'],
  [27, 'craft', 'Hyderabad', 'Telangana, India', 78.475, 17.36, 'c8',
    'The sea is nearly 300 km away, yet this city is famous for its pearls.',
    'Its rulers loved them, so the pearl traders came. In one village nearby almost everyone drills pearls for a living.',
    'https://en.wikipedia.org/wiki/Hyderabadi_pearls'],
  [28, 'music', 'Kushtia', 'Khulna Division, Bangladesh', 89.15, 23.895, 'c214',
    'Asked what religion he was, a poet here replied with a song. Crowds still sing it.',
    'Lalon never did say. Twice a year thousands come to his shrine in Kushtia to sing his songs.',
    'https://en.wikipedia.org/wiki/Lalon'],
  [29, 'sport', 'Machapuchare', 'near Pokhara, Nepal', 83.95, 28.495, 'c158',
    'In 1957 climbers stopped just short of the top here. They had promised the king.',
    'The peak is Machapuchare, the Fish’s Tail, above Pokhara. Officially, nobody has ever stood on it.',
    'https://en.wikipedia.org/wiki/Machapuchare'],
  [30, 'wonder', 'Girifushi', 'Maldives', 73.578, 4.318, 'c377',
    'A president held a meeting with his ministers on the sea floor here, in diving gear.',
    'They met off Girifushi in October 2009, to ask the world to look after low islands.',
    'https://en.wikipedia.org/wiki/Mohamed_Nasheed'], // also /wiki/Kaafu_Atoll
  // ------------------------------------------------------------------ the second month
  [31, 'nature', 'Molai forest', 'Assam, India', 94.152, 26.85, 'c381',
    'One man looked after a forest here, alone, for 30 years. Now 100 elephants visit it.',
    'Jadav Payeng kept planting on a sandbar in the Brahmaputra after others gave up. The elephants stay for months, and have calves there.',
    'https://en.wikipedia.org/wiki/Molai_forest'],
  [32, 'wonder', 'Karachi', 'Sindh, Pakistan', 67.01, 24.86, 'c4',
    'The world’s largest volunteer ambulance service began here with one man and one ambulance.',
    'Abdul Sattar Edhi bought it in 1957 with money people gave him. He lived in a single room in Karachi.',
    'https://en.wikipedia.org/wiki/Abdul_Sattar_Edhi'],
  [33, 'music', 'Batticaloa', 'Eastern Province, Sri Lanka', 81.70, 7.72, 'c541',
    'People say the fish in this lagoon sing. The BBC came and recorded the mysterious sound.',
    'It is heard near the Kallady Bridge in Batticaloa. Some think it is not fish at all, but shellfish.',
    'https://en.wikipedia.org/wiki/Batticaloa'],
  [34, 'food', 'Kolkata', 'West Bengal, India', 88.31, 22.54, 'c3',
    'An exiled king’s cooks are said to have brought biryani here, and added a potato.',
    'He was Wajid Ali Shah of Awadh. Some say the potato made the meat go further, others that it was a treat. Kolkata kept it.',
    'https://en.wikipedia.org/wiki/Kolkata_biryani'],
  [35, 'craft', 'Bagerhat', 'Khulna Division, Bangladesh', 89.74, 22.67, 'w18',
    'Everyone calls the great mosque here Sixty Domes. Count them and you get 77.',
    'With the four corner towers it is 81. The hall stands on exactly sixty pillars, which may be where the name comes from.',
    'https://en.wikipedia.org/wiki/Sixty_Dome_Mosque'],
  [36, 'wonder', 'Imphal', 'Manipur, India', 93.935, 24.808, 'c94',
    'Anyone may shop at this old market, but only women may sell. There are thousands of them.',
    'It is Ima Keithel, the mothers’ market of Imphal, centuries old. A trader who retires puts forward the woman who takes her place.',
    'https://en.wikipedia.org/wiki/Ima_Market'],
  [37, 'faith', 'Janakpur', 'Nepal', 85.925, 26.73, 'c423',
    'Every year this town celebrates the wedding of its own princess to Ram.',
    'She is Sita, and by tradition she married him here in Janakpur. Crowds come for the day in November or December.',
    'https://en.wikipedia.org/wiki/Vivaha_Panchami'], // also /wiki/Janakpur
  [38, 'faith', 'Siolim', 'Goa, India', 73.76, 15.62, 'c557',
    'Every 24 June people here jump into wells, and decorated boats come to the chapel.',
    'It is the feast of St John. In Siolim people wear crowns of flowers.',
    'https://en.wikipedia.org/wiki/S%C3%A3o_Jo%C3%A3o_Festival_in_Goa'],
  [39, 'craft', 'Mohenjo-daro', 'Sindh, Pakistan', 68.14, 27.33, 'w4',
    'The pool here was sealed with tar over 4,000 years ago, to keep the water in.',
    'It is the Great Bath of Mohenjo-daro, built of close-fitting bricks. Most scholars think it was for bathing at ceremonies.',
    'https://en.wikipedia.org/wiki/Great_Bath,_Mohenjo-daro'],
  [41, 'faith', 'Mebar Tsho', 'Bumthang, Bhutan', 90.813, 27.541, 'c572',
    'People say a man dived in here with a lit lamp, and came up with it still burning.',
    'He was Pema Lingpa, a finder of hidden treasures, and he brought one up with him. Pilgrims still light butter lamps by the water.',
    'https://en.wikipedia.org/wiki/Membartsho'], // also /wiki/Pema_Lingpa
  [42, 'craft', 'Kathmandu Valley', 'Nepal', 85.325, 27.673, 'c19',
    'An artist who left this valley at seventeen built the great white stupa in Beijing.',
    'He was Araniko, perhaps from Patan. He went to Tibet with eighty craftsmen, and then to the court of Kublai Khan.',
    'https://en.wikipedia.org/wiki/Araniko'], // also /wiki/Miaoying_Temple
  [43, 'nature', 'Hanifaru Bay', 'Baa Atoll, Maldives', 73.145, 5.169, 'c377',
    'Up to a hundred manta rays can crowd into one small bay here when the tide is right.',
    'The tide pushes plankton into Hanifaru Bay, and the mantas come in to eat it.',
    'https://en.wikipedia.org/wiki/Baa_Atoll'], // also /wiki/Dharavandhoo
  [44, 'letters', 'Gwalior', 'Madhya Pradesh, India', 78.17, 26.23, 'c60',
    'A gift of 50 garlands a day was carved here in 876, with a zero just like ours.',
    'It is in a small temple cut from the rock at Gwalior Fort. The garden that grew the flowers is on the stone as well.',
    'https://en.wikipedia.org/wiki/Chaturbhuj_Temple,_Gwalior'],
  [45, 'invention', 'Dhaka', 'Bangladesh', 90.40, 23.78, 'c0',
    'In 1968 doctors here showed that a simple drink could treat cholera.',
    'It was water with sugar and salts, in the right amounts. The work done in Dhaka has helped to save over 50 million lives.',
    'https://en.wikipedia.org/wiki/Richard_A._Cash'], // also /wiki/David_Nalin, /wiki/Oral_rehydration_therapy
  [46, 'wonder', 'Peshawar', 'Khyber Pakhtunkhwa, Pakistan', 71.575, 34.01, 'c22',
    'Two of Bombay cinema’s greatest heroes were born in the same quarter of this old city.',
    'Dilip Kumar was born in 1922 and Raj Kapoor in 1924, around the Storytellers’ Bazaar in Peshawar.',
    'https://en.wikipedia.org/wiki/Qissa_Khwani_Bazaar'], // also /wiki/House_of_Dilip_Kumar,_Peshawar, /wiki/Kapoor_Haveli
  [47, 'faith', 'Shani Shingnapur', 'Maharashtra, India', 74.86, 19.41, 'c180',
    'Houses in this village went without doors, and in 2011 a bank opened without a lock.',
    'People in Shani Shingnapur trust the god Shani to keep thieves away.',
    'https://en.wikipedia.org/wiki/Shani_Shingnapur'],
  [48, 'wonder', 'Trongsa', 'Bhutan', 90.51, 27.50, 'c572',
    'The heir to a throne is named governor of this small town before he becomes king.',
    'It is a custom, not a law. Bhutan’s first king was governor of Trongsa before he was crowned in 1907.',
    'https://en.wikipedia.org/wiki/Penlop_of_Trongsa'],
  [49, 'sport', 'Marottichal', 'Kerala, India', 76.37, 10.47, 'c35',
    'This village was known for drinking, until a restaurant owner taught it to play chess.',
    'He is C. Unnikrishnan of Marottichal. He gave people something better to do with their evenings.',
    'https://en.wikipedia.org/wiki/Marottichal'],
  [50, 'wonder', 'Colombo', 'Sri Lanka', 79.86, 6.92, 'c69',
    'Eyes given in this city help people see in 57 countries. The first left in a tea flask.',
    'That was in 1964, and it held corneas packed in ice. Families in Sri Lanka still give their eyes as a last gift.',
    'https://en.wikipedia.org/wiki/Sri_Lanka_Eye_Donation_Society'],
  [51, 'nature', 'Cox’s Bazar', 'Chattogram Division, Bangladesh', 92.05, 21.20, 'c185',
    'The beach here runs on for about 120 km without a break. You could walk it for days.',
    'It is the longest natural sea beach in Asia. At high tide the sand at Cox’s Bazar is still 200 metres wide.',
    'https://en.wikipedia.org/wiki/Cox%27s_Bazar_Beach'], // also /wiki/Cox%27s_Bazar
  [52, 'nature', 'Reni', 'Uttarakhand, India', 79.70, 30.50, 'c293',
    'In 1974 women here saved their forest by putting their arms round the trees.',
    'Gaura Devi and 27 other women of Reni stayed with the trees all night, until the loggers left. “Chipko” means to stick.',
    'https://en.wikipedia.org/wiki/Gaura_Devi'], // also /wiki/Chipko_movement
  [53, 'craft', 'Mehrgarh', 'Balochistan, Pakistan', 67.61, 29.39, 'c527',
    'Some of the oldest cotton thread ever found once held a string of copper beads here.',
    'Someone strung them at Mehrgarh about 7,000 years ago. Only a few fibres are left, turned to mineral.',
    'https://en.wikipedia.org/wiki/Cotton'], // also /wiki/Mehrgarh
  [54, 'wonder', 'Mustang', 'Gandaki Province, Nepal', 83.91, 28.93, 'c158',
    'There are 10,000 caves dug into the cliffs here, and nobody knows who made them, or why.',
    'Some in Mustang hold painted walls and old manuscripts. They look down on the Kali Gandaki river.',
    'https://en.wikipedia.org/wiki/Mustang_Caves'],
  [55, 'faith', 'Anuradhapura', 'North Central Province, Sri Lanka', 80.40, 8.345, 'c555',
    'People here have looked after the same fig tree for more than 2,200 years.',
    'By tradition it grew from a branch of the tree the Buddha sat under, and a princess brought it to Anuradhapura.',
    'https://en.wikipedia.org/wiki/Jaya_Sri_Maha_Bodhi'],
  [56, 'craft', 'Karaikudi', 'Tamil Nadu, India', 78.78, 10.07, 'c440',
    'People here say the walls of the old mansions shine because of egg white.',
    'They were polished with a paste of egg white and palm sugar. The mansions stand all around Karaikudi, with teak brought from Burma.',
    'https://en.wikipedia.org/wiki/Chettinad'],
  [58, 'wonder', 'Kitulgala', 'Sabaragamuwa, Sri Lanka', 80.411, 6.997, 'c550',
    'The bridge on the River Kwai once stood here, a very long way from the real River Kwai.',
    'It was built at Kitulgala for the film, and blown up with a train on it in 1957. Its footings are still in the river.',
    'https://en.wikipedia.org/wiki/Kitulgala'], // also /wiki/The_Bridge_on_the_River_Kwai
  [59, 'letters', 'Bikrampur', 'Dhaka Division, Bangladesh', 90.51, 23.53, 'c0',
    'A monk said to be from here crossed the mountains to Tibet and taught there until he died.',
    'He was Atisha, most probably born in Bikrampur. He wrote his best-known book in Tibet, and died there in about 1054.',
    'https://en.wikipedia.org/wiki/Ati%C5%9Ba'],
  [60, 'nature', 'Fuvahmulah', 'Maldives', 73.4236, -0.2932, 'c574',
    'Big female tiger sharks gather around this island, and many of them are expecting pups.',
    'Fuvahmulah is an atoll with only one island in it. It also has two freshwater lakes, in the middle of the salt sea.',
    'https://en.wikipedia.org/wiki/Fuvahmulah'],
  // ------------------------------------------------------------------ added later: always at the end
  [61, 'letters', 'Srinagar', 'Jammu and Kashmir', 74.86, 34.09, 'w102',
    'Letters here can be posted on the water: the post office floats on a lake.',
    'It is on Dal Lake in Srinagar, and there is a small museum inside.',
    'https://en.wikipedia.org/wiki/Dal_Lake'],
  [62, 'wonder', 'Bandarban', 'Chittagong Hill Tracts, Bangladesh', 92.22, 22.20, 'c14',
    'Every year a king here leads a three-day festival. It has been held since 1875.',
    'He is the Bohmong raja of Bandarban, and the festival is called Raj Punnah.',
    'https://en.wikipedia.org/wiki/Bohmong_Circle'],
  [63, 'faith', 'Shravanabelagola', 'Karnataka, India', 76.486, 12.855, 'w80',
    'A giant carved from one rock here is bathed in milk and saffron every twelve years.',
    'He is Bahubali, revered by the Jains. At Shravanabelagola he stands 17 metres tall.',
    'https://en.wikipedia.org/wiki/Gommateshwara_statue'],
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
