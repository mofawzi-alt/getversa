/**
 * The order of the For You feed during one visit. Questions already placed never move, so
 * new batches are added below without shifting what the person is looking at. Questions the
 * person has not answered come first; the ones they already answered follow, newest first,
 * only once nothing unanswered is left to load. A question is never placed twice.
 */
export interface SessionCandidate { id: string; answered: boolean; releasedAt?: string | null }

export function extendSession(order: string[], ranked: SessionCandidate[], exhausted: boolean): string[] {
  const placed = new Set(order);
  const added: string[] = [];
  const answered: SessionCandidate[] = [];
  for (const item of ranked) {
    if (placed.has(item.id)) continue;
    placed.add(item.id);
    if (item.answered) answered.push(item); else added.push(item.id);
  }
  if (exhausted) {
    const time = (item: SessionCandidate) => Date.parse(item.releasedAt || '') || 0;
    added.push(...answered.sort((a, b) => time(b) - time(a) || a.id.localeCompare(b.id)).map(item => item.id));
  }
  return added.length ? [...order, ...added] : order;
}

/** The end card appears only when every loadable question has a place in the visit. */
export const sessionComplete = (order: string[], ranked: { id: string }[], hasMore: boolean) => {
  if (hasMore) return false;
  const placed = new Set(order);
  return ranked.every(item => placed.has(item.id));
};
