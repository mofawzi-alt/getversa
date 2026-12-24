import { describe, expect, it } from 'vitest';
import { homeVideoTestCandidates, isHomeVideoTest, placeHomeVideoTest, VIDEO_TEST_END, VIDEO_TEST_IDS, VIDEO_TEST_START } from './homeVideoTest';
import type { FeedEntry } from './feedCarousels';
import { extendSession } from './feedSession';

describe('seven-day Home video test', () => {
  it('spreads the videos out for a member who has already answered all loaded questions', () => {
    const items = [...VIDEO_TEST_IDS, ...Array.from({ length: 20 }, (_, i) => `answered-${i}`)].map(id => ({ id, answered: true }));
    const order = extendSession([], homeVideoTestCandidates(items, VIDEO_TEST_START), false);
    const placed = placeHomeVideoTest(order.map(id => ({ kind: 'card' as const, item: { id } })), VIDEO_TEST_START);
    const ids = placed.flatMap(entry => entry.kind === 'card' ? [entry.item.id] : []);
    expect(VIDEO_TEST_IDS.map(id => ids.indexOf(id) + 1)).toEqual([2, 5, 8]);
    expect(ids.filter(id => id.startsWith('answered-'))).toHaveLength(5);
    expect(homeVideoTestCandidates(items, VIDEO_TEST_END)).toBe(items);
  });
  it('lasts exactly seven days and stops automatically', () => {
    expect(VIDEO_TEST_END - VIDEO_TEST_START).toBe(7 * 86400000);
    expect(isHomeVideoTest(VIDEO_TEST_IDS[0], VIDEO_TEST_START - 1)).toBe(false);
    expect(isHomeVideoTest(VIDEO_TEST_IDS[0], VIDEO_TEST_START)).toBe(true);
    expect(isHomeVideoTest(VIDEO_TEST_IDS[0], VIDEO_TEST_END - 1)).toBe(true);
    expect(isHomeVideoTest(VIDEO_TEST_IDS[0], VIDEO_TEST_END)).toBe(false);
    expect(isHomeVideoTest('other', VIDEO_TEST_START)).toBe(false);
  });
  it('puts the three named questions at 2, 5, 8 without changing other card order or duplicating questions', () => {
    const others = Array.from({ length: 20 }, (_, i) => ({ id: `photo-${i}` }));
    const entries: FeedEntry<{ id: string }>[] = [...others, ...VIDEO_TEST_IDS.map(id => ({ id }))].map(item => ({ kind: 'card', item }));
    const placed = placeHomeVideoTest(entries, VIDEO_TEST_START);
    const ids = placed.flatMap(entry => entry.kind === 'card' ? [entry.item.id] : entry.items.map(item => item.id));
    expect(VIDEO_TEST_IDS.map(id => ids.indexOf(id) + 1)).toEqual([2, 5, 8]);
    expect(ids.filter(id => !VIDEO_TEST_IDS.some(video => video === id))).toEqual(others.map(item => item.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(placeHomeVideoTest(entries, VIDEO_TEST_END)).toBe(entries);
  });
  it('pulls test questions out of carousels without removing any other question', () => {
    const entries: FeedEntry<{ id: string }>[] = [
      { kind: 'carousel', category: 'Food', items: [{ id: 'photo' }, ...VIDEO_TEST_IDS.map(id => ({ id }))] },
      ...Array.from({ length: 10 }, (_, i) => ({ kind: 'card' as const, item: { id: `${i}` } })),
    ];
    const placed = placeHomeVideoTest(entries, VIDEO_TEST_START);
    expect(placed.filter(entry => entry.kind === 'card' && isHomeVideoTest(entry.item.id, VIDEO_TEST_START))).toHaveLength(3);
    expect(placed.filter(entry => entry.kind === 'carousel').flatMap(entry => entry.items)).toEqual([{ id: 'photo' }]);
    expect(placed.flatMap(entry => entry.kind === 'card' ? [entry.item] : entry.items)).toHaveLength(14);
  });
});