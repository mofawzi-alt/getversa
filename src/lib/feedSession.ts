/**
 * The order of the For You feed during one visit. Questions already placed never move, so
 * new batches are added below without shifting what the person is looking at. Questions the
 * person has not answered come first; the ones they already answered follow, newest first,
 * only once nothing unanswered is left to load. A question is never placed twice.
 */
/** hold: seen before but not answered; placed only once the unseen questions have all been placed (leadDone). */
/** high: a video chosen for a high place; it may be answered and is not held back. */
export interface SessionCandidate { id: string; answered: boolean; releasedAt?: string | null; hold?: boolean; high?: boolean }

export function extendSession(order: string[], ranked: SessionCandidate[], exhausted: boolean, leadDone: boolean = true): string[] {
  const placed = new Set(order);
  const added: string[] = [];
  const answered: SessionCandidate[] = [];
  const held: string[] = [];
  for (const item of ranked) {
    if (placed.has(item.id)) continue;
    placed.add(item.id);
    if (item.high) added.push(item.id); else if (item.answered) answered.push(item); else if (item.hold) held.push(item.id); else added.push(item.id);
  }
  if (leadDone || exhausted) added.push(...held);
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
