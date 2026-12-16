import type { VersaCategory } from '@/lib/categoryMeta';

/** Presentation-only identity for the eight existing categories (keys are i18n English strings). */
export const CATEGORY_DESCRIPTION: Record<VersaCategory, string> = {
  Relationships: 'Love, family & friendships',
  Money: 'Spending, saving & careers',
  Education: 'Study, skills & campus life',
  'Digital Life': 'Apps, tech & online habits',
  Food: 'Cravings, eats & daily picks',
  Entertainment: 'Shows, music & sport',
  Lifestyle: 'Style, wellness & travel',
  Egypt: 'Culture, trends & daily life',
};

export const categorySlug = (category: string) => category.trim().toLowerCase().replace(/\s+/g, '-');
