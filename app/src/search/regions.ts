// States and provinces under every name people still use. Each line is one place; whichever of the names the map
// carries, all the others lead there. The map takes no side between them.
const SAME: string[][] = [
  ['Kerala', 'Keralam'], ['Odisha', 'Orissa'], ['Puducherry', 'Pondicherry', 'Pondichéry'], ['Uttarakhand', 'Uttaranchal'],
  ['Khyber Pakhtunkhwa', 'North-West Frontier Province', 'NWFP', 'KPK', 'KP', 'Pakhtunkhwa', 'Sarhad'],
  ['Tamil Nadu', 'Madras State', 'Tamilnadu'], ['Karnataka', 'Mysore State'], ['West Bengal', 'Paschim Banga', 'Paschimbanga'], ['Chhattisgarh', 'Chattisgarh'],
  ['Uttar Pradesh', 'United Provinces', 'UP'], ['Madhya Pradesh', 'Central Provinces', 'MP'], ['Andhra Pradesh', 'Andhra', 'AP'], ['Himachal Pradesh', 'Himachal', 'HP'],
  ['Arunachal Pradesh', 'Arunachal', 'North-East Frontier Agency', 'NEFA'], ['Assam', 'Asom'], ['Nagaland', 'Naga Hills'], ['Mizoram', 'Lushai Hills', 'Mizo Hills'],
  ['Jammu and Kashmir', 'J&K', 'Jammu & Kashmir'], ['Delhi', 'NCT of Delhi', 'Dilli'], ['Lakshadweep', 'Laccadive Islands', 'Laccadives'],
  ['Andaman and Nicobar Islands', 'Andamans', 'Andaman & Nicobar', 'Andaman and Nicobar'],
  ['Dadra and Nagar Haveli and Daman and Diu', 'Daman and Diu', 'Dadra and Nagar Haveli', 'Daman', 'Diu'],
  ['Sindh', 'Sind'], ['Balochistan', 'Baluchistan'], ['Gilgit-Baltistan', 'Northern Areas', 'Baltistan'], ['Azad Jammu and Kashmir', 'Azad Kashmir', 'AJK'],
  ['Chattogram Division', 'Chittagong Division'], ['Barishal Division', 'Barisal Division'],
  ['Koshi Province', 'Province No. 1', 'Province 1'], ['Madhesh Province', 'Province No. 2', 'Province 2', 'Madhesh'], ['Bagmati Province', 'Province No. 3', 'Province 3'],
  ['Gandaki Province', 'Province No. 4', 'Province 4'], ['Lumbini Province', 'Province No. 5', 'Province 5'], ['Karnali Province', 'Province No. 6', 'Province 6'],
  ['Sudurpashchim Province', 'Province No. 7', 'Province 7', 'Sudurpaschim', 'Far-Western Province'],
];

const key = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9&]+/g, ' ').trim();
const group = new Map<string, string[]>();
for (const g of SAME) for (const n of g) group.set(key(n), g);

/** the other names of a state or province */
export const otherRegionNames = (name: string): string[] => (group.get(key(name)) ?? []).filter((n) => key(n) !== key(name));
