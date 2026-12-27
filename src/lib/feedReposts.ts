/**
 * Reposts in the Home feed (owner, 27 Dec 2026). A repost is community activity on an existing
 * question, never a newly published one: it can lift a question the person has not answered into
 * an occasional place in For You, with one combined line naming who reposted it. Every reposter of
 * a question is folded into that one line, so a question is never shown twice. Nothing here is
 * invented: with no repost activity the feed order is returned untouched.
 */
export interface RepostActivity {
  /** Reposters this person may see, excluding themselves. */
  count: number;
  /** How many of them this person follows. */
  followed: number;
  /** The name shown: a followed account when there is one, otherwise the most recent reposter. */
  name: string;
  latestAt: number;
}
export type RepostMap = Record<string, RepostActivity>;
type T = (key: string, vars?: Record<string, string | number>) => string;

/** First place a repost may take, then one place in every six cards; at most five per load. */
export const REPOST_FIRST = 2;
export const REPOST_EVERY = 6;
export const REPOST_MAX = 5;

/** "Mohamed reposted this" · "Ahmed and 1 other reposted this" · "Ahmed and 3 others reposted this". */
export function repostLabel(activity: RepostActivity, t: T, lang: string): string {
  const others = activity.count - 1;
  if (others <= 0) return t('{name} reposted this', { name: activity.name });
  if (others === 1) return t('{name} and 1 other reposted this', { name: activity.name });
  return t('{name} and {count} others reposted this', { name: activity.name, count: new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-US').format(others) });
}

/** New to this person: they have not answered the question, and the repost came after they last saw it. */
export function repostIsNews(activity: RepostActivity | undefined, answered: boolean, seenAt?: number): boolean {
  return !!activity && !answered && (seenAt == null || activity.latestAt > seenAt);
}

/**
 * Lifts reposted questions into occasional places (followed accounts first, then the most recent).
 * A question only ever moves up, never down, and every question keeps exactly one place.
 */
export function placeReposts<I>(items: I[], idOf: (item: I) => string, activity: RepostMap, isNews: (id: string) => boolean): { order: I[]; noted: Set<string> } {
  const picked = items.map(idOf).filter(id => activity[id] && isNews(id))
    .sort((a, b) => Math.sign(activity[b].followed) - Math.sign(activity[a].followed) || activity[b].latestAt - activity[a].latestAt || a.localeCompare(b))
    .slice(0, REPOST_MAX);
  if (!picked.length) return { order: items, noted: new Set() };
  const order = [...items];
  picked.forEach((id, slot) => {
    const target = REPOST_FIRST + slot * REPOST_EVERY;
    const index = order.findIndex(item => idOf(item) === id);
    if (index > target) order.splice(target, 0, order.splice(index, 1)[0]);
  });
  return { order, noted: new Set(picked) };
}

/** Following: questions reposted by followed accounts lead, most recent repost first; the rest keep their order. */
export function followedRepostsFirst<I>(items: I[], idOf: (item: I) => string, activity: RepostMap): I[] {
  const followed = (item: I) => (activity[idOf(item)]?.followed ?? 0) > 0;
  return [
    ...items.filter(followed).sort((a, b) => activity[idOf(b)].latestAt - activity[idOf(a)].latestAt),
    ...items.filter(item => !followed(item)),
  ];
}
