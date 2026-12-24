import { getCategoryEmoji, mapToVersaCategory } from '@/lib/categoryMeta';
import { questionMedia, type QuestionMediaFields } from '@/lib/pollVideo';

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

/** Two named options (brands, products, places) with a photo each: both must be shown, side by side. */
export function mustShowBothPhotos(poll: TemplatePoll): boolean {
  return Boolean(poll.image_a_url && poll.image_b_url) && poll.image_a_url !== poll.image_b_url
    && looksLikeName(poll.option_a) && looksLikeName(poll.option_b);
}

/** The four Home card layouts a question can use. Results cards ("Egypt said") are separate feed items. */
export type HomeLayout = 'compare' | 'editorial' | 'video' | 'type';

/** Admin's optional "presentation style" choices; empty means automatic. */
export const PRESENTATION_STYLES: { value: HomeLayout; label: string }[] = [
  { value: 'compare', label: 'Side-by-side comparison (two photos or two option videos)' },
  { value: 'editorial', label: 'Single neutral cover photo (same photo set on both options)' },
  { value: 'video', label: 'Video-first (needs a full-card video)' },
  { value: 'type', label: 'Colourful typography, no photo' },
];

interface LayoutPoll extends TemplatePoll, QuestionMediaFields { presentation_style?: string | null }

/**
 * The Home layout for one question, and the layout it may switch to when the same one
 * would appear a third time in a row (none when the layout is fixed).
 * Videos decide first. The single-photo layout needs a neutral cover: one picture shared by
 * both options. One option's photo is never shown alone, because it would favour that option;
 * such a question uses typography instead. Then Admin's choice, when the question has the
 * media for it. Otherwise: two photos side by side (typography as the alternative), a
 * neutral cover on top, anything else as typography.
 */
export function homeLayout(poll: LayoutPoll): { layout: HomeLayout; alt?: HomeLayout } {
  const media = questionMedia(poll);
  if (media.kind === 'full-video') return { layout: 'video' };
  if (media.kind === 'option-video') return { layout: 'compare' };
  const a = media.stillA, b = media.stillB;
  const style = poll.presentation_style;
  const pair = Boolean(a && b && a !== b);
  const cover = Boolean(a && a === b);
  if (style === 'type') return { layout: 'type' };
  if (style === 'compare' && pair) return { layout: 'compare' };
  if (style === 'editorial' && cover) return { layout: 'editorial' };
  if (pair) return { layout: 'compare', alt: 'type' };
  if (cover) return { layout: 'editorial', alt: 'type' };
  return { layout: 'type' };
}

/**
 * Mixes a run of cards so one layout never shows more than twice in a row: the third in a
 * row uses its alternative, when it has one. `null` marks something that is not a question
 * card (a collection, a results card) and breaks the run. Earlier cards never change when
 * more are added below.
 */
export function mixLayouts<L extends string, T extends { id: string; format: L; altFormat?: L }>(items: (T | null)[]): Map<string, L> {
  const result = new Map<string, L>();
  let last: L | null = null, beforeLast: L | null = null;
  for (const item of items) {
    if (!item) { last = beforeLast = null; continue; }
    const chosen = item.altFormat && last === item.format && beforeLast === item.format ? item.altFormat : item.format;
    result.set(item.id, chosen);
    beforeLast = last; last = chosen;
  }
  return result;
}
