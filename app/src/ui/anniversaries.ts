// "100 years ago this year": people and places of the seven countries with a round birthday, picked by hand and
// checked one by one (December 2026). Birthdays, schools and gardens, never battles or disasters. Shown one a day
// under today's place, and on the day itself when the date is known. A year without entries shows nothing: add the
// next year's here, with a source for each.
import { localDay } from './places';

export interface Anniversary { year: number; /** month-day, when it is known */ on?: string; text: string; open: { type: 'city' | 'wonder'; id: number }; src: string }

export const ANNIVERSARIES: readonly Anniversary[] = [
  { year: 2027, on: '04-15', text: 'Dakshinaranjan Mitra Majumder was born near Dhaka 150 years ago this year. Bengali children still grow up on his Grandmother’s Bag of fairy tales.', open: { type: 'city', id: 0 },
    src: 'https://en.banglapedia.org/index.php/Mitra_Majumder,_Dakshinaranjan' },
  { year: 2027, on: '04-19', text: 'The first government school in the Maldives opened in Malé 100 years ago this year.', open: { type: 'city', id: 377 },
    src: 'https://presidency.gov.mv/Press/Article/27519' }, // also en.wikipedia.org/wiki/Majeediyya_School
  { year: 2027, on: '07-18', text: 'Mehdi Hassan was born in a Rajasthan village 100 years ago this year, and became Pakistan’s king of the ghazal.', open: { type: 'city', id: 291 },
    src: 'https://en.wikipedia.org/wiki/Mehdi_Hassan' }, // Luna, Jhunjhunu district; also thedailystar.net/node/1756045
  { year: 2027, on: '08-22', text: 'Ananda Coomaraswamy, who taught the world to look at the art of this region, was born in Colombo 150 years ago this year.', open: { type: 'city', id: 69 },
    src: 'https://en.wikipedia.org/wiki/Ananda_Coomaraswamy' }, // also the Open University, Making Britain
  { year: 2027, on: '08-26', text: 'Balkrishna Doshi was born in Pune 100 years ago this year. He was the first Indian architect to win the Pritzker Prize.', open: { type: 'city', id: 11 },
    src: 'https://www.pritzkerprize.com/laureates/balkrishna-doshi' },
  { year: 2027, on: '11-09', text: 'The poet Muhammad Iqbal was born in Sialkot 150 years ago this year.', open: { type: 'city', id: 50 },
    src: 'https://en.wikipedia.org/wiki/Iqbal_Manzil' },
  { year: 2027, on: '12-05', text: 'W. D. Amaradeva was born near Colombo 100 years ago this year. The Sri Lankan singer also wrote the tune of the Maldives’ anthem.', open: { type: 'city', id: 69 },
    src: 'https://en.wikipedia.org/wiki/W._D._Amaradeva' }, // also presidency.gov.mv/Press/Article/17356
  { year: 2027, on: '12-17', text: 'Bhutan crowned its first king 120 years ago this year.', open: { type: 'city', id: 499 },
    src: 'https://en.wikipedia.org/wiki/National_Day_of_Bhutan' },
  { year: 2027, on: '12-25', text: 'Ram Narayan was born near Udaipur 100 years ago this year. He made the sarangi a solo instrument.', open: { type: 'city', id: 105 },
    src: 'https://en.wikipedia.org/wiki/Ram_Narayan' },
  { year: 2027, text: 'Lumbini has been a World Heritage Site for 30 years this year.', open: { type: 'wonder', id: 40 }, src: 'https://whc.unesco.org/en/list/666' },
  { year: 2027, text: 'The Sundarbans of Bangladesh have been a World Heritage Site for 30 years this year.', open: { type: 'wonder', id: 38 }, src: 'https://whc.unesco.org/en/list/798' },
  { year: 2027, text: 'The great Chola temple at Thanjavur has been a World Heritage Site for 40 years this year.', open: { type: 'wonder', id: 26 }, src: 'https://whc.unesco.org/en/list/250' },
];

/** the anniversary to show on a date: the one that falls on it, else one of the year's in turn */
export function anniversaryFor(now = new Date()): Anniversary | null {
  const of = ANNIVERSARIES.filter((a) => a.year === now.getFullYear());
  if (!of.length) return null;
  const md = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const day = of.find((a) => a.on === md);
  if (day) return { ...day, text: day.text.replace(/ this year\b/, ' today') };
  return of[(localDay(now) * 5) % of.length]; // 5 and 12 share no factor: all of them before any comes back
}
