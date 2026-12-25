import { describe, expect, it } from 'vitest';
import { inMainFeed, nearResultFirst, orderMainFeed } from './feedPriority';

const now = Date.parse('2027-01-01T00:00:00Z');
const daysAgo = (days: number) => new Date(now - days * 86400000).toISOString();

describe('main Home feed order', () => {
  it('puts 5–9 vote questions first, closest to 10 first, then the rest newest first', () => {
    const order = orderMainFeed([
      { poll_id: 'old-popular', real_votes: 14, released_at: daysAgo(200) },
      { poll_id: 'five', real_votes: 5, released_at: daysAgo(1) },
      { poll_id: 'new', real_votes: 0, released_at: daysAgo(2) },
      { poll_id: 'nine', real_votes: 9, released_at: daysAgo(300) },
      { poll_id: 'ten', real_votes: 10, released_at: daysAgo(30) },
    ], now);
    expect(order).toEqual(['nine', 'five', 'new', 'ten', 'old-popular']);
  });
  it('removes questions older than 60 days with under 5 votes, and keeps the others', () => {
    expect(inMainFeed(4, daysAgo(61), now)).toBe(false);
    expect(inMainFeed(4, daysAgo(59), now)).toBe(true);
    expect(inMainFeed(5, daysAgo(400), now)).toBe(true);
    expect(inMainFeed(0, null, now)).toBe(false);
    expect(orderMainFeed([{ poll_id: 'stale', real_votes: 2, released_at: daysAgo(90) }], now)).toEqual([]);
  });
  it('keeps near-result questions ahead of any other arrangement of the rest', () => {
    const items = [{ id: 'a', v: 0 }, { id: 'b', v: 6 }, { id: 'c', v: 12 }, { id: 'd', v: 9 }];
    expect(nearResultFirst(items, i => i.v, rest => [...rest].reverse()).map(i => i.id)).toEqual(['d', 'b', 'c', 'a']);
  });
});

import { nearResultFirst as nearFirst } from './feedPriority';
describe('personal order inside the 5–9-vote block', () => {
  it('keeps the whole block in front while its own order may be arranged', () => {
    const items = [{ id: 'old', votes: 12 }, { id: 'a', votes: 6 }, { id: 'b', votes: 9 }, { id: 'new', votes: 0 }];
    const out = nearFirst(items, item => item.votes, rest => rest, near => [...near].reverse());
    expect(out.map(item => item.id)).toEqual(['a', 'b', 'old', 'new']);
  });
});
