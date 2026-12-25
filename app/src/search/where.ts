// What people type besides a bare name: the seven countries under their own names, a place with its country or
// state after or before it ("Lahore Pakistan", "dhaka, bd"), and places far beyond this map.
import { isNative, latin, native } from './names';

export const LANDS: { id: string; name: string; short: string[]; other: string[]; native: string[] }[] = [
  { id: 'IND', name: 'India', short: ['in', 'ind'], other: ['Bharat', 'Hindustan'], native: ['भारत', 'हिन्दुस्तान', 'ভারত', 'ਭਾਰਤ', 'ભારત', 'ଭାରତ', 'இந்தியா', 'భారతదేశం', 'ಭಾರತ', 'ഇന്ത്യ', 'ഭാരതം', 'بھارت', 'ہندوستان', 'انڈیا', 'इंडिया'] },
  { id: 'PAK', name: 'Pakistan', short: ['pk', 'pak'], other: ['Pakstan'], native: ['پاکستان', 'पाकिस्तान', 'পাকিস্তান', 'ਪਾਕਿਸਤਾਨ', 'پاڪستان'] },
  { id: 'BGD', name: 'Bangladesh', short: ['bd', 'bgd'], other: ['Bangla Desh'], native: ['বাংলাদেশ', 'बांग्लादेश', 'बंगलादेश', 'بنگلہ دیش', 'بنگلادیش'] },
  { id: 'NPL', name: 'Nepal', short: ['np'], other: [], native: ['नेपाल', 'নেপাল', 'نیپال'] },
  { id: 'BTN', name: 'Bhutan', short: ['bt'], other: ['Druk Yul'], native: ['འབྲུག་ཡུལ', 'འབྲུག་རྒྱལ་ཁབ', 'འབྲུག', 'भूटान', 'भुटान', 'ভুটান', 'بھوٹان'] },
  { id: 'LKA', name: 'Sri Lanka', short: ['lk', 'sl'], other: ['Srilanka', 'Ceylon', 'Lanka'], native: ['ශ්‍රී ලංකාව', 'ශ්‍රී ලංකා', 'ලංකාව', 'இலங்கை', 'श्रीलंका', 'শ্রীলঙ্কা', 'سری لنکا'] },
  { id: 'MDV', name: 'Maldives', short: ['mv'], other: ['The Maldives', 'Maldive Islands', 'Maldive'], native: ['ދިވެހިރާއްޖެ', 'मालदीव', 'মালদ্বীপ', 'மாலத்தீவு', 'مالدیپ', 'මාලදිවයින'] },
];

const key = (s: string) => (isNative(s) ? native(s) : latin(s).trim());

export interface Within { country?: string; admin1?: string }
export interface Split { rest: string; within: Within[] }

/** knows the countries and states a name can be given with */
export function splitter(states: { name: string; country: string; other: string[] }[]): (raw: string) => Split | null {
  const ends = new Map<string, Within[]>(), codes = new Map<string, Within[]>();
  const put = (m: Map<string, Within[]>, n: string, w: Within) => { const k = key(n); m.set(k, [...(m.get(k) ?? []), w]); };
  for (const l of LANDS) {
    for (const n of [l.name, ...l.other, ...l.native]) put(ends, n, { country: l.id });
    for (const n of l.short) put(codes, n, { country: l.id });
  }
  // (a state's own two letters, "UP" or "MP", only after the name)
  for (const s of states) for (const n of [s.name, ...s.other]) put(n.length < 4 ? codes : ends, n, { country: s.country, admin1: s.name });
  return (raw) => {
    let t = words(raw);
    const within: Within[] = [];
    const trim = () => { while (t.length > 1 && /^(in|near|at|from|of|the|village|city|town)$/i.test(t[0])) t = t.slice(1); while (t.length > 1 && /^(in|near|at|from|of|city|town|village|district)$/i.test(t[t.length - 1])) t = t.slice(0, -1); };
    for (let again = true; again && t.length > 1;) {
      again = false;
      for (let k = Math.min(5, t.length - 1); k >= 1 && !again; k--) {
        const end = key(t.slice(-k).join(' ')), start = key(t.slice(0, k).join(' '));
        const e = ends.get(end) ?? (k === 1 ? codes.get(end) : undefined), s = e ? undefined : ends.get(start);
        if (e || s) { within.push(...(e ?? s)!); t = e ? t.slice(0, -k) : t.slice(k); again = true; }
      }
      const n = t.length;
      trim();
      if (t.length < n) again = true;
    }
    const rest = t.join(' ');
    return rest && rest !== words(raw).join(' ') ? { rest, within } : null;
  };
}
const words = (s: string) => s.trim().split(/[\s,;()/]+/).filter(Boolean);

/** a named state says more than its country does ("Hyderabad, Sindh, Pakistan") */
export function fits(w: Within[], country: string, admin1: string): boolean {
  const st = w.filter((x) => x.admin1), la = w.filter((x) => !x.admin1);
  return (!st.length || st.some((x) => x.country === country && x.admin1 === admin1)) && (!la.length || la.some((x) => x.country === country));
}

// ------------------------------------------------------------------ beyond this map
const FAR = new Set((
  // countries and their parts
  'Afghanistan|Albania|Algeria|America|Angola|Argentina|Armenia|Australia|Austria|Azerbaijan|Bahrain|Belarus|Belgium|Bolivia|Bosnia|Botswana|Brazil|Britain|Great Britain|Brunei|Bulgaria|Burma|Cambodia|Cameroon|Canada|Chile|China|Colombia|Congo|Costa Rica|Croatia|Cuba|Cyprus|Czechia|Czech Republic|Denmark|Ecuador|Egypt|England|Eritrea|Estonia|Ethiopia|Europe|Fiji|Finland|France|Georgia|Germany|Deutschland|Ghana|Greece|Guyana|Haiti|Holland|Hong Kong|Hungary|Iceland|Indonesia|Iran|Iraq|Ireland|Israel|Italy|Ivory Coast|Jamaica|Japan|Jordan|Kazakhstan|Kenya|Korea|South Korea|North Korea|Kosovo|Kuwait|Kyrgyzstan|Laos|Latvia|Lebanon|Liberia|Libya|Lithuania|Luxembourg|Madagascar|Malawi|Malaysia|Mali|Malta|Mauritius|Mexico|Moldova|Mongolia|Montenegro|Morocco|Mozambique|Myanmar|Namibia|Netherlands|New Zealand|Nicaragua|Niger|Nigeria|Norway|Oman|Palestine|Panama|Paraguay|Peru|Philippines|Poland|Portugal|Qatar|Romania|Russia|Rwanda|Saudi Arabia|Saudi|KSA|Scotland|Senegal|Serbia|Seychelles|Sierra Leone|Singapore|Slovakia|Slovenia|Somalia|South Africa|Spain|Sudan|Suriname|Sweden|Switzerland|Syria|Taiwan|Tajikistan|Tanzania|Thailand|Tibet|Trinidad|Trinidad and Tobago|Tunisia|Turkey|Turkiye|Turkmenistan|UAE|United Arab Emirates|Uganda|UK|United Kingdom|Ukraine|Uruguay|USA|US|United States|United States of America|Uzbekistan|Venezuela|Vietnam|Wales|Yemen|Zambia|Zimbabwe|Africa|Arabia'
  // states and provinces abroad
  + '|Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|Washington DC|West Virginia|Wisconsin|Wyoming|Ontario|Quebec|British Columbia|Alberta|Manitoba|Saskatchewan|Nova Scotia|New South Wales|Queensland|Tasmania|Bavaria|Yorkshire|Kent'
  // cities
  + '|Aberdeen|Abidjan|Abu Dhabi|Accra|Addis Ababa|Adelaide|Ajman|Al Ain|Algiers|Almaty|Amman|Amsterdam|Ankara|Antwerp|Athens|Atlanta|Auckland|Austin|Baghdad|Baku|Baltimore|Bangkok|Barcelona|Basel|Basra|Beijing|Beirut|Belfast|Belgrade|Bergen|Berlin|Bern|Birmingham|Blackburn|Bogota|Bologna|Bolton|Bonn|Boston|Bradford|Brampton|Brasilia|Bremen|Brighton|Brisbane|Bristol|Brussels|Bucharest|Budapest|Buenos Aires|Buffalo|Cairo|Calgary|Canberra|Cape Town|Caracas|Cardiff|Casablanca|Charlotte|Chicago|Christchurch|Cincinnati|Cleveland|Cologne|Copenhagen|Coventry|Dallas|Dammam|Damascus|Dar es Salaam|Darwin|Denver|Detroit|Doha|Dortmund|Dresden|Dubai|Dublin|Durban|Dusseldorf|Edinburgh|Edison|Edmonton|Essen|Florence|Frankfurt|Fremont|Fujairah|Geneva|Genoa|Glasgow|Gothenburg|Guangzhou|Hamburg|Hamilton|Hanoi|Hanover|Harare|Havana|Helsinki|Hiroshima|Ho Chi Minh City|Honolulu|Houston|Irvine|Istanbul|Jakarta|Jeddah|Jerusalem|Johannesburg|Kabul|Kampala|Kandahar|Khartoum|Kiev|Kyiv|Kigali|Kuala Lumpur|Kunming|Kuwait City|Kyoto|Lagos|Las Vegas|Leeds|Leicester|Leipzig|Lhasa|Lille|Lima|Lisbon|Liverpool|London|Los Angeles|Luton|Lyon|Madrid|Makkah|Mecca|Medina|Madinah|Managua|Manama|Manchester|Mandalay|Manila|Marseille|Melbourne|Mexico City|Miami|Milan|Milton Keynes|Minneapolis|Minsk|Mississauga|Mogadishu|Mombasa|Montreal|Moscow|Munich|Muscat|Nairobi|Naples|Nashville|New Jersey|New Orleans|New York City|NYC|Newcastle|Nice|Nottingham|Nuremberg|Oakland|Osaka|Oslo|Ottawa|Oxford|Panama City|Paris|Perth|Philadelphia|Phnom Penh|Phoenix|Phuket|Pittsburgh|Portland|Port Louis|Prague|Pretoria|Pyongyang|Rabat|Rangoon|Yangon|Reykjavik|Riga|Rio de Janeiro|Riyadh|Rome|Rotterdam|Sacramento|San Diego|San Francisco|San Jose|Santiago|Sao Paulo|Seattle|Seoul|Shanghai|Sharjah|Sheffield|Shenzhen|Slough|Sofia|Southall|Stockholm|Strasbourg|Stuttgart|Sunnyvale|Surrey|Sydney|Taipei|Tallinn|Tampa|Tashkent|Tbilisi|Tehran|Tel Aviv|The Hague|Tokyo|Toronto|Tripoli|Tunis|Turin|Ulaanbaatar|Utrecht|Vancouver|Venice|Vienna|Vientiane|Vilnius|Warsaw|Wellington|Winnipeg|Wolverhampton|Yerevan|Zagreb|Zurich'
  + '|دبئی|لندن|نیویارک|ٹورنٹو|مکہ|مدینہ|ریاض|جدہ|دوحہ|کابل|दुबई|लंदन|न्यूयॉर्क|टोरंटो|अमेरिका|दोहा|দুবাই|লন্ডন|নিউ ইয়র্ক|টরন্টো|আমেরিকা|দোহা|துபாய்|லண்டன்|சிங்கப்பூர்|නිව්යෝර්ක්|ලන්ඩන්|ඩුබායි'
).split('|').map(key));

/** the name as given when it is a place outside the seven countries ("Berlin", "london uk"); null otherwise */
export function farAway(raw: string): string | null {
  const t = words(raw);
  if (!t.length || t.length > 6) return null;
  const from = (i: number): number => { // where the first name ends, when the whole line is made of such names
    if (i === t.length) return i;
    for (let j = t.length; j > i; j--) if (FAR.has(key(t.slice(i, j).join(' '))) && from(j) >= 0) return j;
    return -1;
  };
  const j = from(0);
  return j > 0 ? t.slice(0, j).join(' ') : null;
}
