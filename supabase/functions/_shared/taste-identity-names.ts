/** Owner-approved taste identity names (25 Dec 2026). One source for every screen, card and notification. */
export const LEANINGS = ['Tradition', 'Innovation', 'Practicality', 'Experience', 'Local', 'Global', 'Budget', 'Premium', 'Health', 'Indulgence'] as const;
export type Leaning = (typeof LEANINGS)[number];

export type IdentityName = { en: string; ar: string; arF: string };

/** Dimension name -> [side with a positive score, side with a negative score]. */
export const DIMENSION_SIDES: Record<string, [Leaning, Leaning]> = {
  'Tradition vs Innovation': ['Tradition', 'Innovation'],
  'Practicality vs Experience': ['Practicality', 'Experience'],
  'Local vs Global': ['Local', 'Global'],
  'Budget vs Premium': ['Budget', 'Premium'],
  'Health vs Indulgence': ['Health', 'Indulgence'],
};

const n = (en: string, ar: string, arF: string): IdentityName => ({ en, ar, arF });

/** Keys are the two leanings in LEANINGS order, joined by "+". */
export const PAIR_NAMES: Record<string, IdentityName> = {
  'Tradition+Practicality': n('The Steady Classic', 'الكلاسيكي الثابت', 'الكلاسيكية الثابتة'),
  'Tradition+Experience': n('The Classic Explorer', 'المستكشف الأصيل', 'المستكشفة الأصيلة'),
  'Innovation+Practicality': n('The Smart Upgrader', 'العملي المتطوّر', 'العملية المتطوّرة'),
  'Innovation+Experience': n('The Trend Explorer', 'مستكشف الجديد', 'مستكشفة الجديد'),
  'Tradition+Local': n('The Rooted Local', 'ابن البلد الأصيل', 'بنت البلد الأصيلة'),
  'Tradition+Global': n('The Classic Globalist', 'العالمي الكلاسيكي', 'العالمية الكلاسيكية'),
  'Innovation+Local': n('The Modern Local', 'ابن البلد المودرن', 'بنت البلد المودرن'),
  'Innovation+Global': n('The Global Pioneer', 'سابق عصره العالمي', 'سابقة عصرها العالمية'),
  'Tradition+Budget': n('The Thrifty Classic', 'الأصيل الموفّر', 'الأصيلة الموفّرة'),
  'Tradition+Premium': n('The Heritage Connoisseur', 'صاحب الذوق الأصيل', 'صاحبة الذوق الأصيل'),
  'Innovation+Budget': n('The Savvy Innovator', 'المجدّد الشاطر', 'المجدّدة الشاطرة'),
  'Innovation+Premium': n('The Premium Pioneer', 'سابق عصره الفاخر', 'سابقة عصرها الفاخرة'),
  'Tradition+Health': n('The Wholesome Classic', 'الأصيل الصحّي', 'الأصيلة الصحّية'),
  'Tradition+Indulgence': n('The Comfort Classic', 'الأصيل الرايق', 'الأصيلة الرايقة'),
  'Innovation+Health': n('The Healthy Pioneer', 'سابق عصره الصحّي', 'سابقة عصرها الصحّية'),
  'Innovation+Indulgence': n('The Trendy Good-Lifer', 'الرايق المودرن', 'الرايقة المودرن'),
  'Practicality+Local': n('The Practical Local', 'ابن البلد العملي', 'بنت البلد العملية'),
  'Practicality+Global': n('The Practical Globalist', 'العالمي العملي', 'العالمية العملية'),
  'Experience+Local': n('The Local Explorer', 'مستكشف البلد', 'مستكشفة البلد'),
  'Experience+Global': n('The World Explorer', 'مستكشف العالم', 'مستكشفة العالم'),
  'Practicality+Budget': n('The Smart Saver', 'الموفّر الشاطر', 'الموفّرة الشاطرة'),
  'Practicality+Premium': n('The Quality Pragmatist', 'العملي الراقي', 'العملية الراقية'),
  'Experience+Budget': n('The Budget Explorer', 'المستكشف الموفّر', 'المستكشفة الموفّرة'),
  'Experience+Premium': n('The Premium Explorer', 'المستكشف الفاخر', 'المستكشفة الفاخرة'),
  'Practicality+Health': n('The Balanced Pragmatist', 'العملي المتوازن', 'العملية المتوازنة'),
  'Practicality+Indulgence': n('The Easygoing Good-Lifer', 'الرايق العملي', 'الرايقة العملية'),
  'Experience+Health': n('The Active Explorer', 'المستكشف النشيط', 'المستكشفة النشيطة'),
  'Experience+Indulgence': n('The Good-Life Explorer', 'المستكشف الرايق', 'المستكشفة الرايقة'),
  'Local+Budget': n('The Savvy Local', 'ابن البلد الشاطر', 'بنت البلد الشاطرة'),
  'Local+Premium': n('The Refined Local', 'ابن البلد الراقي', 'بنت البلد الراقية'),
  'Global+Budget': n('The Savvy Globalist', 'العالمي الشاطر', 'العالمية الشاطرة'),
  'Global+Premium': n('The Global Connoisseur', 'الذوّاق العالمي', 'الذوّاقة العالمية'),
  'Local+Health': n('The Wholesome Local', 'ابن البلد الصحّي', 'بنت البلد الصحّية'),
  'Local+Indulgence': n('The Local Good-Lifer', 'ابن البلد الرايق', 'بنت البلد الرايقة'),
  'Global+Health': n('The Healthy Globalist', 'العالمي الصحّي', 'العالمية الصحّية'),
  'Global+Indulgence': n('The Global Good-Lifer', 'العالمي الرايق', 'العالمية الرايقة'),
  'Budget+Health': n('The Healthy Saver', 'الصحّي الموفّر', 'الصحّية الموفّرة'),
  'Budget+Indulgence': n('The Savvy Good-Lifer', 'الرايق الشاطر', 'الرايقة الشاطرة'),
  'Premium+Health': n('The Healthy Connoisseur', 'الصحّي الفاخر', 'الصحّية الفاخرة'),
  'Premium+Indulgence': n('The Luxury Lover', 'عاشق الرفاهية', 'عاشقة الرفاهية'),
};

export const SINGLE_NAMES: Record<Leaning, IdentityName> = {
  Tradition: n('The Classic', 'الأصيل', 'الأصيلة'),
  Innovation: n('The Pioneer', 'سابق عصره', 'سابقة عصرها'),
  Practicality: n('The Pragmatist', 'العملي', 'العملية'),
  Experience: n('The Explorer', 'المستكشف', 'المستكشفة'),
  Local: n('The Local', 'ابن البلد', 'بنت البلد'),
  Global: n('The Globalist', 'العالمي', 'العالمية'),
  Budget: n('The Saver', 'الموفّر', 'الموفّرة'),
  Premium: n('The Connoisseur', 'الذوّاق', 'الذوّاقة'),
  Health: n('The Healthy One', 'الصحّي', 'الصحّية'),
  Indulgence: n('The Good-Lifer', 'الرايق', 'الرايقة'),
};

export const NEUTRAL_NAME: IdentityName = n('The All-Rounder', 'المتوازن', 'المتوازنة');

export const LEANING_AR: Record<Leaning, string> = {
  Tradition: 'الأصالة', Innovation: 'التجديد', Practicality: 'العملية', Experience: 'التجربة', Local: 'المحلي',
  Global: 'العالمي', Budget: 'التوفير', Premium: 'الفخامة', Health: 'الصحة', Indulgence: 'الروقان',
};
