import { describe, expect, it } from 'vitest';
import { movedPastLastSlide, reachedLastSlide, savedDropIds, yesterdaySlides } from './yesterdayResults';
import { defaultDropSettings, dropStartAt, shiftDay } from '@/components/home-v2-preview/previewState';

describe("yesterday's results", () => {
  it('reads yesterday\'s saved Drop and survives broken storage', () => {
    expect(savedDropIds('["a","b","a",3]')).toEqual(['a', 'b']);
    expect(savedDropIds('not json')).toEqual([]);
    expect(savedDropIds(null)).toEqual([]);
  });
  it('never repeats a question that is in today\'s Drop, and keeps to the Drop size', () => {
    const q = (id: string) => ({ id });
    expect(yesterdaySlides([q('a'), q('b'), q('c'), q('b')], ['b'], 5).map(x => x.id)).toEqual(['a', 'c']);
    expect(yesterdaySlides([q('a'), q('b'), q('c')], [], 2).map(x => x.id)).toEqual(['a', 'b']);
  });
  it('is hidden when there were no questions yesterday', () => {
    expect(yesterdaySlides([], ['a'], 5)).toEqual([]);
  });
  it('counts as seen at the last question and collapses after it', () => {
    expect(reachedLastSlide(3, 5)).toBe(false);
    expect(reachedLastSlide(4, 5)).toBe(true);
    expect(movedPastLastSlide(4, 5)).toBe(false);
    expect(movedPastLastSlide(5, 5)).toBe(true);
    expect(reachedLastSlide(0, 0)).toBe(false);
  });
  it('finds yesterday as the market day before today, opening at the release hour', () => {
    const eg = defaultDropSettings('EG');
    expect(shiftDay('2027-01-01', -1)).toBe('2026-12-31');
    expect(dropStartAt('2026-12-22', eg)?.toISOString()).toBe('2026-12-22T05:00:00.000Z');
    expect(dropStartAt('2026-07-01', eg)?.toISOString()).toBe('2026-07-01T04:00:00.000Z');
  });
});
