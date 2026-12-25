import { describe, expect, it } from 'vitest';
import { arrangeFresh, freshGroup, mergeSeen, needsWrite, nothingNew, orderByFreshness, releasedToday, resultChanged, resultState, shouldAutoRefresh, spreadVideos, type FreshSnapshot } from './feedFreshness';

const seenAt = (ready: boolean | null = null, leader: 'A' | 'B' | null = null) => ({ at: 1, ready, leader });
const snapshot: FreshSnapshot = {
  seen: { seen: seenAt(), voted: seenAt(true, 'A'), flipped: seenAt(true, 'A') },
  answered: new Set(['voted', 'flipped', 'votedElsewhere']),
  changed: new Set(['flipped']),
};

describe('Home feed freshness', () => {
  it('orders: released today and unseen, other unseen, changed results, seen but unanswered, answered last', () => {
    const today = new Set(['today']);
    const ids = ['voted', 'seen', 'flipped', 'old', 'today', 'votedElsewhere'];
    expect(orderByFreshness(ids, id => freshGroup(id, snapshot, today.has(id)))).toEqual(['today', 'old', 'flipped', 'seen', 'voted', 'votedElsewhere']);
  });

  it('never puts an answered question ahead unless its result changed, even if released today', () => {
    expect(freshGroup('voted', snapshot, true)).toBe(4);
    expect(freshGroup('flipped', snapshot, true)).toBe(2);
  });

  it('keeps the given order inside each group', () => {
    expect(orderByFreshness(['b', 'a', 'c'], () => 1)).toEqual(['b', 'a', 'c']);
  });

  it('counts a result as changed only when it unlocked at 10 votes or the lead moved to the other option', () => {
    expect(resultChanged(seenAt(false, 'A'), resultState(6, 4))).toBe(true);
    expect(resultChanged(seenAt(true, 'A'), resultState(5, 9))).toBe(true);
    expect(resultChanged(seenAt(true, 'A'), resultState(40, 9))).toBe(false);
    expect(resultChanged(seenAt(false, 'A'), resultState(2, 7))).toBe(false);
    expect(resultChanged(seenAt(true, 'A'), resultState(7, 7))).toBe(false);
  });

  it('never reports a change without a result the person actually saw', () => {
    expect(resultChanged(undefined, resultState(30, 2))).toBe(false);
    expect(resultChanged(seenAt(null), resultState(30, 2))).toBe(false);
  });

  it('mixes video questions between photo questions', () => {
    const video = (id: string) => id.startsWith('v');
    expect(spreadVideos(['v1', 'v2', 'p1', 'p2', 'v3'], video)).toEqual(['v1', 'p1', 'v2', 'p2', 'v3']);
    expect(arrangeFresh(['v1', 'v2', 'p1'], () => 1, video)).toEqual(['v1', 'p1', 'v2']);
  });

  it('treats a question as released today by the market day, never a future or older one', () => {
    const now = Date.parse('2026-12-25T20:00:00Z');
    expect(releasedToday('2026-12-25T05:00:00Z', now, 'Africa/Cairo')).toBe(true);
    expect(releasedToday('2026-12-24T21:30:00Z', now, 'Africa/Cairo')).toBe(false);
    expect(releasedToday('2026-12-24T22:30:00Z', now, 'Africa/Cairo')).toBe(true);
    expect(releasedToday('2026-12-26T05:00:00Z', now, 'Africa/Cairo')).toBe(false);
    expect(releasedToday(null, now, 'Africa/Cairo')).toBe(false);
  });

  it('saves a first sighting once, and again only when the visible result differs', () => {
    expect(needsWrite(undefined, { ready: null, leader: null })).toBe(true);
    expect(needsWrite(seenAt(), { ready: null, leader: null })).toBe(false);
    expect(needsWrite(seenAt(), { ready: false, leader: 'A' })).toBe(true);
    expect(needsWrite(seenAt(true, 'A'), { ready: true, leader: 'A' })).toBe(false);
  });

  it('keeps the most recent sighting when two records are merged', () => {
    expect(mergeSeen({ a: { at: 1, ready: null, leader: null } }, { a: { at: 5, ready: true, leader: 'B' }, b: { at: 2, ready: null, leader: null } }))
      .toEqual({ a: { at: 5, ready: true, leader: 'B' }, b: { at: 2, ready: null, leader: null } });
  });

  it('refreshes by itself only after 30 minutes away', () => {
    expect(shouldAutoRefresh(0, 29 * 60 * 1000)).toBe(false);
    expect(shouldAutoRefresh(0, 30 * 60 * 1000)).toBe(true);
  });

  it('says all caught up only when nothing is unseen and no result changed', () => {
    expect(nothingNew([3, 4, 4])).toBe(true);
    expect(nothingNew([4, 2])).toBe(false);
    expect(nothingNew([1])).toBe(false);
    expect(nothingNew([])).toBe(true);
  });
});
