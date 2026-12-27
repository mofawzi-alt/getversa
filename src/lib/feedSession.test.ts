import { describe, expect, it } from 'vitest';
import { extendSession, sessionComplete } from './feedSession';

const q = (id: string, answered = false, releasedAt?: string) => ({ id, answered, releasedAt });

describe('For You visit order', () => {
  it('adds a new batch below what is already shown, without moving or repeating anything', () => {
    const first = extendSession([], [q('a'), q('b')], false);
    expect(first).toEqual(['a', 'b']);
    // The ranking may reshuffle between loads; placed questions keep their place.
    expect(extendSession(first, [q('c'), q('b'), q('a'), q('d'), q('c')], false)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('holds answered questions back while unanswered ones can still load', () => {
    expect(extendSession([], [q('voted', true), q('open')], false)).toEqual(['open']);
  });

  it('allows a selected answered video into a high place without holding it back', () => {
    const ranked = [q('photo'), { id: 'video', answered: true, high: true }, q('open')];
    expect(extendSession([], ranked, false, false)).toEqual(['photo', 'video', 'open']);
  });

  it('continues with answered questions, newest first, once nothing unanswered is left', () => {
    const ranked = [q('old', true, '2026-04-01T00:00:00Z'), q('open'), q('new', true, '2026-12-20T00:00:00Z')];
    expect(extendSession(['open'], ranked, true)).toEqual(['open', 'new', 'old']);
  });

  it('keeps a question in place after the person answers it during the visit', () => {
    const order = extendSession([], [q('a'), q('b')], false);
    expect(extendSession(order, [q('a', true), q('b')], true)).toEqual(['a', 'b']);
  });

  it('holds seen-but-unanswered questions until the unseen ones are placed, then adds them before answered ones', () => {
    const ranked = [{ id: 'seen', answered: false, hold: true }, q('fresh'), q('voted', true)];
    expect(extendSession([], ranked, false, false)).toEqual(['fresh']);
    expect(extendSession(['fresh'], ranked, false, true)).toEqual(['fresh', 'seen']);
    expect(extendSession([], ranked, true, false)).toEqual(['fresh', 'seen', 'voted']);
  });

  it('returns the same list when there is nothing new', () => {
    const order = ['a'];
    expect(extendSession(order, [q('a')], true)).toBe(order);
  });

  it('is complete only when nothing is left to load and every question has been placed', () => {
    expect(sessionComplete(['a'], [q('a')], true)).toBe(false);
    expect(sessionComplete(['a'], [q('a'), q('b')], false)).toBe(false);
    expect(sessionComplete(['a', 'b'], [q('a'), q('b')], false)).toBe(true);
  });
});
