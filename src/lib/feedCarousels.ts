export const CAROUSEL_MIN = 3;
export const CAROUSEL_MAX = 5;
export const CAROUSEL_LIMIT = 2;
/** Single cards before the first carousel, then before the second: one carousel every 8–10 items. */
export const CAROUSEL_POSITIONS = [8, 17];

export interface CarouselPlan { category: string; ids: string[] }
export type FeedEntry<T> = { kind: 'card'; item: T } | { kind: 'carousel'; category: string; items: T[] };

/**
 * Chooses the session's carousels: questions sharing a category that the person may still
 * answer, 3–5 per carousel, at most two. Plans already chosen are kept as they are, so a
 * carousel does not change under the person's finger after they answer.
 */
export function planCarousels<T extends { id: string }>(items: T[], category: (item: T) => string | null, eligible: (item: T) => boolean, existing: CarouselPlan[] = []): CarouselPlan[] {
  if (existing.length >= CAROUSEL_LIMIT) return existing;
  const taken = new Set(existing.flatMap(plan => plan.ids));
  const usedCategories = new Set(existing.map(plan => plan.category));
  const groups = new Map<string, string[]>();
  for (const item of items) {
    const key = category(item);
    if (!key || usedCategories.has(key) || taken.has(item.id) || !eligible(item)) continue;
    groups.set(key, [...(groups.get(key) || []), item.id]);
  }
  const fresh = [...groups.entries()].filter(([, ids]) => ids.length >= CAROUSEL_MIN)
    .sort((a, b) => b[1].length - a[1].length)
    .map(([key, ids]) => ({ category: key, ids: ids.slice(0, CAROUSEL_MAX) }));
  return [...existing, ...fresh].slice(0, CAROUSEL_LIMIT);
}

/**
 * Places the carousels between single cards. A question inside a carousel never also appears
 * as a single card. A carousel with no room (too few single cards before it) is not shown and
 * its questions stay in the feed as single cards.
 */
export function withCarousels<T extends { id: string }>(items: T[], plans: CarouselPlan[]): FeedEntry<T>[] {
  const byId = new Map(items.map(item => [item.id, item]));
  const resolved = plans.map(plan => ({ category: plan.category, items: plan.ids.map(id => byId.get(id)).filter((item): item is T => !!item) }))
    .filter(plan => plan.items.length > 0);
  let shown = Math.min(resolved.length, CAROUSEL_POSITIONS.length);
  let singles = items;
  for (; shown >= 0; shown--) {
    const inside = new Set(resolved.slice(0, shown).flatMap(plan => plan.items.map(item => item.id)));
    singles = items.filter(item => !inside.has(item.id));
    if (shown === 0 || singles.length >= CAROUSEL_POSITIONS[shown - 1]) break;
  }
  const out: FeedEntry<T>[] = [];
  let next = 0;
  singles.forEach((item, index) => {
    if (next < shown && index === CAROUSEL_POSITIONS[next]) { out.push({ kind: 'carousel', ...resolved[next] }); next++; }
    out.push({ kind: 'card', item });
  });
  if (next < shown && singles.length === CAROUSEL_POSITIONS[next]) out.push({ kind: 'carousel', ...resolved[next] });
  return out;
}
