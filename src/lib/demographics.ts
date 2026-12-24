// The four details every member must give before they reach the feed, and the choices offered for each.

export const AGE_RANGES = ['18-24', '25-34', '35-44', '45-54', '55-64', '65+'];
export const GENDERS = ['Male', 'Female'];
export const COUNTRIES = [
  'Egypt', 'Saudi Arabia', 'United Arab Emirates', 'Qatar', 'Kuwait', 'Bahrain', 'Oman',
  'Jordan', 'Lebanon', 'Iraq', 'Syria', 'Palestine', 'Morocco', 'Algeria', 'Tunisia', 'Libya', 'Sudan', 'Yemen',
];
const CITY_LISTS: Record<string, string[]> = {
  'Egypt': ['Cairo', 'Alexandria', 'Giza', 'Shubra El Kheima', 'Port Said', 'Suez', 'Luxor', 'Mansoura', 'El-Mahalla El-Kubra', 'Tanta', 'Asyut', 'Ismailia', 'Fayyum', 'Zagazig', 'Aswan', 'Damietta', 'Damanhur', 'Beni Suef', 'Hurghada', 'Sharm El Sheikh'],
  'Saudi Arabia': ['Riyadh', 'Jeddah', 'Mecca', 'Medina', 'Dammam', 'Khobar', 'Dhahran', 'Tabuk', 'Abha', 'Taif', 'Jubail', 'Yanbu', 'Buraidah', 'Najran', 'Hail', 'Jazan'],
  'United Arab Emirates': ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Ras Al Khaimah', 'Fujairah', 'Umm Al Quwain', 'Al Ain'],
  'Qatar': ['Doha', 'Al Wakrah', 'Al Khor', 'Lusail', 'Al Rayyan', 'Umm Salal'],
  'Kuwait': ['Kuwait City', 'Hawalli', 'Salmiya', 'Farwaniya', 'Jahra', 'Ahmadi', 'Mangaf'],
  'Bahrain': ['Manama', 'Muharraq', 'Riffa', 'Hamad Town', 'Isa Town', 'Sitra'],
  'Oman': ['Muscat', 'Salalah', 'Sohar', 'Nizwa', 'Sur', 'Ibri', 'Barka', 'Rustaq'],
  'Jordan': ['Amman', 'Zarqa', 'Irbid', 'Aqaba', 'Madaba', 'Salt', 'Jerash', 'Mafraq'],
  'Lebanon': ['Beirut', 'Tripoli', 'Sidon', 'Tyre', 'Jounieh', 'Byblos', 'Zahle', 'Baalbek'],
  'Syria': ['Damascus', 'Aleppo', 'Homs', 'Latakia', 'Hama', 'Tartus', 'Deir ez-Zor', 'Raqqa'],
  'Iraq': ['Baghdad', 'Basra', 'Erbil', 'Mosul', 'Sulaymaniyah', 'Najaf', 'Karbala', 'Kirkuk', 'Duhok'],
  'Palestine': ['Ramallah', 'Gaza', 'Nablus', 'Hebron', 'Bethlehem', 'Jenin', 'Tulkarm', 'Jericho'],
  'Yemen': ['Sanaa', 'Aden', 'Taiz', 'Hodeidah', 'Mukalla', 'Ibb', 'Dhamar'],
};

/** Every country offers at least "Other", so the required city can always be answered. */
export function citiesFor(country: string): string[] {
  return country ? [...(CITY_LISTS[country] || []), 'Other'] : [];
}

/** Best guess from the device's time zone; empty when unknown so the person chooses. */
export function detectCountry(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const hints: [string, string][] = [['Cairo', 'Egypt'], ['Riyadh', 'Saudi Arabia'], ['Dubai', 'United Arab Emirates'], ['Qatar', 'Qatar'], ['Doha', 'Qatar'],
      ['Kuwait', 'Kuwait'], ['Bahrain', 'Bahrain'], ['Muscat', 'Oman'], ['Amman', 'Jordan'], ['Beirut', 'Lebanon'], ['Damascus', 'Syria'],
      ['Baghdad', 'Iraq'], ['Gaza', 'Palestine'], ['Hebron', 'Palestine'], ['Aden', 'Yemen']];
    return hints.find(([zone]) => tz.includes(zone))?.[1] || '';
  } catch { return ''; }
}

type Details = { age_range?: unknown; gender?: unknown; country?: unknown; city?: unknown } | null | undefined;
const filled = (v: unknown) => typeof v === 'string' && v.trim().length > 0;

/** True only when age range, gender, country and city are all filled. */
export function profileComplete(profile: Details): boolean {
  return !!profile && filled(profile.age_range) && filled(profile.gender) && filled(profile.country) && filled(profile.city);
}
