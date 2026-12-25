/**
 * Owner-approved order of the main Home feed, so the few votes cast go where they
 * finish a result: questions with 5–9 real votes first (closest to 10 first), then
 * everything else newest first. A question older than 60 days with under 5 real votes
 * leaves the main feed; it stays reachable by link, search and category.
 */
export interface FeedCandidate { poll_id: string; real_votes: number; released_at: string | null }
export const RESULT_TARGET = 10;
export const NEAR_MIN = 5;
export const RETIRE_AFTER_DAYS = 60;
const DAY = 24 * 60 * 60 * 1000;

export const isNearResult = (votes: number) => votes >= NEAR_MIN && votes < RESULT_TARGET;
export function inMainFeed(votes: number, releasedAt: string | null | undefined, now: number = Date.now()): boolean {
  if (votes >= NEAR_MIN) return true;
  const released = releasedAt ? Date.parse(releasedAt) : NaN;
  return Number.isFinite(released) && now - released <= RETIRE_AFTER_DAYS * DAY;
}
const newestFirst = (a: FeedCandidate, b: FeedCandidate) => (Date.parse(b.released_at || '') || 0) - (Date.parse(a.released_at || '') || 0) || a.poll_id.localeCompare(b.poll_id);
/** The same order in its two parts, so the near-result block always stays in front of anything arranged after it. */
export function orderMainFeedParts(rows: FeedCandidate[], now: number = Date.now()): { near: string[]; rest: string[] } {
  const kept = rows.filter(row => inMainFeed(row.real_votes, row.released_at, now));
  const near = kept.filter(row => isNearResult(row.real_votes)).sort((a, b) => b.real_votes - a.real_votes || newestFirst(a, b));
  const rest = kept.filter(row => !isNearResult(row.real_votes)).sort(newestFirst);
  return { near: near.map(row => row.poll_id), rest: rest.map(row => row.poll_id) };
}
export function orderMainFeed(rows: FeedCandidate[], now: number = Date.now()): string[] {
  const { near, rest } = orderMainFeedParts(rows, now);
  return [...near, ...rest];
}
/** Keeps near-result questions at the front, in the order given; the rest keep the caller's own order. */
export function nearResultFirst<T>(items: T[], votesOf: (item: T) => number, orderRest: (rest: T[]) => T[] = rest => rest, orderNear: (near: T[]) => T[] = near => near): T[] {
  const near = items.filter(item => isNearResult(votesOf(item))).sort((a, b) => votesOf(b) - votesOf(a));
  return [...orderNear(near), ...orderRest(items.filter(item => !isNearResult(votesOf(item))))];
}
