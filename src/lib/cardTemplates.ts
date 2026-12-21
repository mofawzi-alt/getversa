import { getCategoryEmoji, mapToVersaCategory } from '@/lib/categoryMeta';

/**
 * Four distinct visual layouts for feed cards so the feed feels varied
 * (Instagram-style) instead of one repeated card design.
 */
export type CardTemplate = 'cinematic' | 'bold-type' | 'color-block' | 'split-vs';

export const CARD_TEMPLATES: CardTemplate[] = ['cinematic', 'bold-type', 'color-block', 'split-vs'];

/** Solid background per category, used by the Color Block template. */
const CATEGORY_BLOCK_BG: Record<string, string> = {
  relationships: 'bg-rose-600',
  money: 'bg-blue-700',
  education: 'bg-indigo-700',
  'digital life': 'bg-teal-700',
  food: 'bg-orange-600',
  entertainment: 'bg-amber-600',
  lifestyle: 'bg-purple-700',
  egypt: 'bg-red-700',
};

export function getCategoryBlockBg(category?: string | null): string {
  const key = mapToVersaCategory(category).toLowerCase();
  return CATEGORY_BLOCK_BG[key] ?? 'bg-neutral-800';
}

export function getCardEmoji(category?: string | null): string {
  return getCategoryEmoji(category);
}

interface TemplatePoll {
  id: string;
  question: string;
  option_a: string;
  option_b: string;
  category?: string | null;
  image_a_url?: string | null;
  image_b_url?: string | null;
}

/** Short, name-like option (brand / product / place) rather than a sentence. */
function looksLikeName(option: string): boolean {
  const value = (option || '').trim();
  if (!value || value.length > 22) return false;
  const words = value.split(/\s+/);
  if (words.length > 3) return false;
  // Starts with a capital letter or is a well-known short label
  return /^[A-Z\u0621-\u064A0-9]/.test(value);
}

function isPreferenceQuestion(question: string): boolean {
  return /\b(vs|or|prefer|favou?rite|better|pick|choose|team)\b/i.test(question || '');
}

function isOpinionQuestion(question: string): boolean {
  return /\b(should|would|is it|do you|can you|ok to|acceptable|worth it|red flag|deal ?breaker|right|wrong)\b/i.test(
    question || ''
  );
}

/** Preferred template for a single poll, from its category + content. */
export function preferredTemplate(poll: TemplatePoll): CardTemplate {
  const category = mapToVersaCategory(poll.category);
  const hasBothImages = Boolean(poll.image_a_url && poll.image_b_url);
  const hasAnyImage = Boolean(poll.image_a_url || poll.image_b_url);
  const bothAreNames = looksLikeName(poll.option_a) && looksLikeName(poll.option_b);

  // Split VS — both options are brands / products / places with their own visuals
  if (hasBothImages && bothAreNames) return 'split-vs';

  // Any poll with a photo shows it — full-bleed cinematic.
  if (hasAnyImage) return 'cinematic';

  // No photo available: pick a no-image style.
  if (bothAreNames && isPreferenceQuestion(poll.question)) return 'color-block';
  if (isOpinionQuestion(poll.question) || category === 'Relationships' || category === 'Money' || category === 'Education' || category === 'Digital Life') {
    return 'bold-type';
  }
  return 'bold-type';
}

/** Fallbacks that always keep a poll's picture visible. */
function alternatives(poll: TemplatePoll, preferred: CardTemplate): CardTemplate[] {
  const hasBothImages = Boolean(poll.image_a_url && poll.image_b_url);
  const hasAnyImage = Boolean(poll.image_a_url || poll.image_b_url);
  const ordered: CardTemplate[] = hasAnyImage
    ? ['cinematic', 'split-vs']
    : ['bold-type', 'color-block'];
  return ordered.filter((template) => {
    if (template === preferred) return false;
    if (template === 'split-vs') return hasBothImages;
    if (template === 'cinematic') return hasAnyImage;
    return true;
  });
}

/**
 * Assign a template per poll, never repeating the previous card's template
 * so no two consecutive cards look the same.
 */
export function assignCardTemplates<T extends TemplatePoll>(polls: T[]): Map<string, CardTemplate> {
  const result = new Map<string, CardTemplate>();
  let previous: CardTemplate | null = null;

  polls.forEach((poll) => {
    const preferred = preferredTemplate(poll);
    let chosen = preferred;
    if (previous === chosen) {
      const options = alternatives(poll, preferred);
      chosen = options[0] ?? preferred;
    }
    result.set(poll.id, chosen);
    previous = chosen;
  });

  return result;
}

function isPracticalQuestion(question: string): boolean {
  return /\b(where|which|best|cheapest|budget|price|buy|order|book|delivery|mall|grocery|app|plan|weekend|near|value)\b/i.test(question || '');
}

/** Two named options (brands, products, places) with a photo each: both must be shown, side by side. */
export function mustShowBothPhotos(poll: TemplatePoll): boolean {
  return Boolean(poll.image_a_url && poll.image_b_url) && poll.image_a_url !== poll.image_b_url
    && looksLikeName(poll.option_a) && looksLikeName(poll.option_b);
}

/** Home V2 content-based layout, usable with or without pictures. */
export function homeV2PreferredTemplate(poll: TemplatePoll): CardTemplate {
  if (mustShowBothPhotos(poll)) return 'split-vs';
  if (isOpinionQuestion(poll.question)) return 'bold-type';
  if (isPracticalQuestion(poll.question)) return 'color-block';
  return 'cinematic';
}

/** Home V2 assignment: content-based, with all four layouts and no consecutive repeats. */
export function assignHomeV2Templates<T extends TemplatePoll>(polls: T[]): Map<string, CardTemplate> {
  const result = new Map<string, CardTemplate>();
  let previous: CardTemplate | null = null;
  polls.forEach((poll) => {
    let chosen = homeV2PreferredTemplate(poll);
    // A named pair keeps its side-by-side layout even after another one: balance beats variety.
    if (chosen === previous && !mustShowBothPhotos(poll)) {
      const canSplit = Boolean(poll.image_a_url && poll.image_b_url && poll.image_a_url !== poll.image_b_url);
      const order: CardTemplate[] = ['cinematic', 'bold-type', 'color-block', 'split-vs'];
      chosen = order.find((t) => t !== previous && (t !== 'split-vs' || canSplit)) ?? chosen;
    }
    result.set(poll.id, chosen);
    previous = chosen;
  });
  return result;
}
