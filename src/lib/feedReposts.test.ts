import { describe, expect, it } from 'vitest';
import { followedRepostsFirst, placeReposts, repostIsNews, repostLabel, REPOST_EVERY, REPOST_FIRST, REPOST_MAX, type RepostMap } from './feedReposts';

const t = (key: string, vars: Record<string, string | number> = {}) => key.replace(/\{(\w+)\}/g, (_, k) => String(vars[k]));
const ids = (n: number) => Array.from({ length: n }, (_, i) => `q${String(i).padStart(2, '0')}`);
const act = (name: string, count = 1, followed = 0, latestAt = 1000) => ({ name, count, followed, latestAt });
const same = (id: string) => id;

describe('repost header wording', () => {
  it('names one reposter, and combines several into one line', () => {
    expect(repostLabel(act('Mohamed'), t, 'en')).toBe('Mohamed reposted this');
    expect(repostLabel(act('Ahmed', 2), t, 'en')).toBe('Ahmed and 1 other reposted this');
    expect(repostLabel(act('Ahmed', 4), t, 'en')).toBe('Ahmed and 3 others reposted this');
  });
});

describe('reposts in For You', () => {
  it('leaves the feed exactly as it was when nobody reposted', () => {
    const feed = ids(20);
    const placed = placeReposts(feed, same, {}, () => true);
    expect(placed.order).toBe(feed);
    expect(placed.noted.size).toBe(0);
  });
  it('shows a reposted question once, lifted to an occasional place and never the first card', () => {
    const feed = ids(20);
    const placed = placeReposts(feed, same, { q15: act('Ahmed', 4) }, () => true);
    expect(placed.order.indexOf('q15')).toBe(REPOST_FIRST);
    expect(placed.order.filter(id => id === 'q15')).toHaveLength(1);
    expect([...placed.order].sort()).toEqual(feed);
    expect(placed.order[0]).toBe('q00');
  });
  it('spaces reposts out, followed accounts first, with a limit per load', () => {
    const activity: RepostMap = Object.fromEntries(ids(40).slice(30).map((id, i) => [id, act('N', 1, 0, i)]));
    activity.q30 = act('Friend', 1, 1, 0);
    const placed = placeReposts(ids(40), same, activity, () => true);
    expect(placed.noted.size).toBe(REPOST_MAX);
    expect(placed.order[REPOST_FIRST]).toBe('q30');
    expect(placed.order[REPOST_FIRST + REPOST_EVERY]).toBe('q39');
    expect(placed.noted.has('q31')).toBe(false);
  });
  it('never moves a question down and ignores activity that is not news to this person', () => {
    const feed = ids(10);
    expect(placeReposts(feed, same, { q00: act('A') }, () => true).order).toEqual(feed);
    expect(placeReposts(feed, same, { q08: act('A') }, () => false)).toEqual({ order: feed, noted: new Set() });
  });
  it('treats a repost as news only for an unanswered question reposted after it was last seen', () => {
    const repost = act('A', 1, 0, 5000);
    expect(repostIsNews(repost, false)).toBe(true);
    expect(repostIsNews(repost, false, 4000)).toBe(true);
    expect(repostIsNews(repost, false, 6000)).toBe(false);
    expect(repostIsNews(repost, true)).toBe(false);
    expect(repostIsNews(undefined, false)).toBe(false);
  });
});

describe('reposts in Following', () => {
  it('puts questions reposted by followed accounts first, newest repost leading', () => {
    const order = followedRepostsFirst(['a', 'b', 'c', 'd'], same, { c: act('F', 1, 1, 10), d: act('G', 2, 1, 20), b: act('Stranger', 3, 0, 99) });
    expect(order).toEqual(['d', 'c', 'a', 'b']);
  });
});
