// Arabic names for the countries and cities offered on the required profile screen.
// Shown only; the saved value stays the English name so results group the same in both languages.
const dict: Record<string, string> = {
  "Egypt": "مصر", "Saudi Arabia": "السعودية", "United Arab Emirates": "الإمارات", "Qatar": "قطر", "Kuwait": "الكويت",
  "Bahrain": "البحرين", "Oman": "عُمان", "Jordan": "الأردن", "Lebanon": "لبنان", "Iraq": "العراق", "Syria": "سوريا",
  "Palestine": "فلسطين", "Morocco": "المغرب", "Algeria": "الجزائر", "Tunisia": "تونس", "Libya": "ليبيا", "Sudan": "السودان", "Yemen": "اليمن",
  "Other": "مدينة تانية",
  // Egypt
  "Cairo": "القاهرة", "Alexandria": "الإسكندرية", "Giza": "الجيزة", "Shubra El Kheima": "شبرا الخيمة", "Port Said": "بورسعيد",
  "Suez": "السويس", "Luxor": "الأقصر", "Mansoura": "المنصورة", "El-Mahalla El-Kubra": "المحلة الكبرى", "Tanta": "طنطا",
  "Asyut": "أسيوط", "Ismailia": "الإسماعيلية", "Fayyum": "الفيوم", "Zagazig": "الزقازيق", "Aswan": "أسوان", "Damietta": "دمياط",
  "Damanhur": "دمنهور", "Beni Suef": "بني سويف", "Hurghada": "الغردقة", "Sharm El Sheikh": "شرم الشيخ",
  // Saudi Arabia
  "Riyadh": "الرياض", "Jeddah": "جدة", "Mecca": "مكة", "Medina": "المدينة المنورة", "Dammam": "الدمام", "Khobar": "الخبر",
  "Dhahran": "الظهران", "Tabuk": "تبوك", "Abha": "أبها", "Taif": "الطائف", "Jubail": "الجبيل", "Yanbu": "ينبع",
  "Buraidah": "بريدة", "Najran": "نجران", "Hail": "حائل", "Jazan": "جازان",
  // United Arab Emirates
  "Dubai": "دبي", "Abu Dhabi": "أبوظبي", "Sharjah": "الشارقة", "Ajman": "عجمان", "Ras Al Khaimah": "رأس الخيمة",
  "Fujairah": "الفجيرة", "Umm Al Quwain": "أم القيوين", "Al Ain": "العين",
  // Qatar
  "Doha": "الدوحة", "Al Wakrah": "الوكرة", "Al Khor": "الخور", "Lusail": "لوسيل", "Al Rayyan": "الريان", "Umm Salal": "أم صلال",
  // Kuwait
  "Kuwait City": "مدينة الكويت", "Hawalli": "حولي", "Salmiya": "السالمية", "Farwaniya": "الفروانية", "Jahra": "الجهراء",
  "Ahmadi": "الأحمدي", "Mangaf": "المنقف",
  // Bahrain
  "Manama": "المنامة", "Muharraq": "المحرق", "Riffa": "الرفاع", "Hamad Town": "مدينة حمد", "Isa Town": "مدينة عيسى", "Sitra": "سترة",
  // Oman
  "Muscat": "مسقط", "Salalah": "صلالة", "Sohar": "صحار", "Nizwa": "نزوى", "Sur": "صور", "Ibri": "عبري", "Barka": "بركاء", "Rustaq": "الرستاق",
  // Jordan
  "Amman": "عمّان", "Zarqa": "الزرقاء", "Irbid": "إربد", "Aqaba": "العقبة", "Madaba": "مادبا", "Salt": "السلط", "Jerash": "جرش", "Mafraq": "المفرق",
  // Lebanon
  "Beirut": "بيروت", "Tripoli": "طرابلس", "Sidon": "صيدا", "Tyre": "صور", "Jounieh": "جونيه", "Byblos": "جبيل", "Zahle": "زحلة", "Baalbek": "بعلبك",
  // Syria
  "Damascus": "دمشق", "Aleppo": "حلب", "Homs": "حمص", "Latakia": "اللاذقية", "Hama": "حماة", "Tartus": "طرطوس", "Deir ez-Zor": "دير الزور", "Raqqa": "الرقة",
  // Iraq
  "Baghdad": "بغداد", "Basra": "البصرة", "Erbil": "أربيل", "Mosul": "الموصل", "Sulaymaniyah": "السليمانية", "Najaf": "النجف",
  "Karbala": "كربلاء", "Kirkuk": "كركوك", "Duhok": "دهوك",
  // Palestine
  "Ramallah": "رام الله", "Gaza": "غزة", "Nablus": "نابلس", "Hebron": "الخليل", "Bethlehem": "بيت لحم", "Jenin": "جنين", "Tulkarm": "طولكرم", "Jericho": "أريحا",
  // Yemen
  "Sanaa": "صنعاء", "Aden": "عدن", "Taiz": "تعز", "Hodeidah": "الحديدة", "Mukalla": "المكلا", "Ibb": "إب", "Dhamar": "ذمار",
};

export default dict;
