/**
 * Home personalization (owner brief, 25 Dec 2026). For a signed-in member with 20+ choices,
 * about 60% of the questions are the ones that fit them best, inside the 5–9-vote block (which
 * still comes first as a whole) and inside the rest;
 * the other 40% are the next questions in the order everyone gets. It only changes order and
 * share: every question stays in the feed, so no category is ever hidden. Guests and members
 * under 20 choices keep the normal order. Voting, results and counts are untouched.
 */
export const MIN_CHOICES = 20;
/** One block of five: slots 1 and 4 come from everyone's order, slots 2, 3 and 5 are matched. */
const BLOCK: ('shared' | 'match')[] = ['shared', 'match', 'match', 'shared', 'match'];

export interface CategoryTaste { answered: number; liked: number; skipped: number }
export interface FeedTaste {
  choices: number;
  categories: Record<string, CategoryTaste>;
  interests: string[];
  /** Running score per decision dimension, only where the member has a real lean. */
  leans: Record<string, number>;
  /** In the fixed comparison group (about 1 in 5 members, decided by the server): keeps the normal feed. */
  holdout?: boolean;
}
/** `shared` marks a question everyone gets in the same place: brand, pinned, featured or released in the last 48 hours. */
export interface FeedSignal { category: string; shared: boolean; dimensions: string[] }

export const tasteReady = (taste: FeedTaste | null | undefined): taste is FeedTaste => !!taste && taste.choices >= MIN_CHOICES && !taste.holdout;

/** Live since the owner's approval on 25 Dec 2026. Set to false to return everyone outside the preview to the normal feed. */
export const PERSONALIZATION_LIVE = true;
export const personalizationOn = (previewHost: boolean, nativeApp: boolean) => PERSONALIZATION_LIVE || (previewHost && !nativeApp);

interface RawTaste { choices?: number; holdout?: boolean; categories?: { category?: string | null; answered?: number; liked?: number; skipped?: number }[]; dimensions?: { name?: string; score?: number; votes?: number }[] }
/** Turns the member's own stored history into the taste used for ordering; category labels are merged by the app's own mapping. */
export function buildTaste(raw: RawTaste | null | undefined, interests: string[], mapCategory: (label: string) => string): FeedTaste | null {
  if (!raw) return null;
  const categories: Record<string, CategoryTaste> = {};
  for (const row of raw.categories || []) {
    const key = mapCategory(row.category || '');
    const entry = categories[key] ?? (categories[key] = { answered: 0, liked: 0, skipped: 0 });
    entry.answered += Number(row.answered) || 0;
    entry.liked += Number(row.liked) || 0;
    entry.skipped += Number(row.skipped) || 0;
  }
  const leans: Record<string, number> = {};
  for (const row of raw.dimensions || []) {
    const score = Number(row.score) || 0;
    if (row.name && (Number(row.votes) || 0) >= 2 && score !== 0) leans[row.name] = score;
  }
  return { choices: Number(raw.choices) || 0, categories, interests: interests.map(mapCategory), leans, holdout: raw.holdout === true };
}

/** How well a question fits the member: categories they answer and like most and skip least, saved interests, and dimensions where they lean. */
export function matchScore(signal: FeedSignal, taste: FeedTaste): number {
  const all = Object.values(taste.categories);
  const maxAnswered = Math.max(1, ...all.map(c => c.answered));
  const maxLiked = Math.max(1, ...all.map(c => c.liked));
  const cat = taste.categories[signal.category];
  let score = 0;
  if (cat) {
    const seen = cat.answered + cat.skipped;
    score += 0.5 * (cat.answered / maxAnswered) + 0.25 * (cat.liked / maxLiked) - (seen >= 3 ? 0.4 * (cat.skipped / seen) : 0);
  }
  if (taste.interests.includes(signal.category)) score += 0.2;
  score += 0.3 * Math.max(0, ...signal.dimensions.map(name => Math.min(1, Math.abs(taste.leans[name] ?? 0) / 3)));
  return score;
}

/**
 * `items` arrive in the order everyone gets. Returns the same items, none dropped: in each block
 * of five, two are the next ones in that common order and three are the best remaining matches.
 */
export function personalizeOrder<T>(items: T[], signalOf: (item: T) => FeedSignal | undefined, taste: FeedTaste | null | undefined): T[] {
  if (!tasteReady(taste) || items.length < 2) return items;
  const signals = items.map(signalOf);
  const scores = signals.map(signal => (signal && !signal.shared ? matchScore(signal, taste) : 0));
  const matchQueue = items.map((_, index) => index).filter(index => scores[index] > 0).sort((a, b) => scores[b] - scores[a] || a - b);
  if (matchQueue.length === 0) return items;
  const placed = new Set<number>();
  const out: number[] = [];
  let common = 0;
  const lastTwoSame = (category: string | undefined) => {
    const n = out.length;
    return n >= 2 && !!category && signals[out[n - 1]]?.category === category && signals[out[n - 2]]?.category === category;
  };
  const nextCommon = () => {
    while (common < items.length && placed.has(common)) common++;
    return common < items.length ? common : -1;
  };
  // Matched slots rotate across the member's categories in proportion to how well each fits,
  // so the feed leans to their favourites without becoming one category.
  const queues = new Map<string, number[]>();
  for (const index of matchQueue) {
    const category = signals[index]!.category;
    queues.set(category, [...(queues.get(category) ?? []), index]);
  }
  const picked = new Map<string, number>();
  const nextMatch = () => {
    let best: { category: string; index: number; turn: number; weight: number } | undefined;
    let fallback: number | undefined;
    for (const [category, queue] of queues) {
      while (queue.length && placed.has(queue[0])) queue.shift();
      if (!queue.length) continue;
      fallback ??= queue[0];
      // Variety: not a third question from one category in a row when another match exists.
      if (lastTwoSame(category)) continue;
      const weight = scores[queue[0]];
      const turn = ((picked.get(category) ?? 0) + 1) / weight;
      if (!best || turn < best.turn || (turn === best.turn && weight > best.weight)) best = { category, index: queue[0], turn, weight };
    }
    if (!best) return fallback ?? -1;
    picked.set(best.category, (picked.get(best.category) ?? 0) + 1);
    return best.index;
  };
  for (let slot = 0; out.length < items.length; slot++) {
    const wanted = BLOCK[slot % BLOCK.length];
    let index = wanted === 'match' ? nextMatch() : nextCommon();
    if (index < 0) index = wanted === 'match' ? nextCommon() : nextMatch();
    if (index < 0) break;
    placed.add(index);
    out.push(index);
  }
  return out.map(index => items[index]);
}
