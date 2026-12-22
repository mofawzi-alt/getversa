import { beforeEach, describe, expect, it } from 'vitest';
import { classifyGesture, claimVoteHint, resetVoteHintForTests, sideForSwipe } from './voteGesture';

describe('tap or swipe to answer', () => {
  it('treats a quick touch that moved under 10px as a tap', () => {
    expect(classifyGesture(0, 0, 80)).toBe('tap');
    expect(classifyGesture(9, -10, 300)).toBe('tap');
  });
  it('does not answer on a long press', () => {
    expect(classifyGesture(2, 1, 900)).toBeNull();
  });
  it('answers a sideways swipe longer than 45px in its direction', () => {
    expect(classifyGesture(-46, 5, 200, 'x')).toBe('left');
    expect(classifyGesture(60, -12, 200, 'x')).toBe('right');
    expect(classifyGesture(-45, 0, 200, 'x')).toBeNull();
    expect(classifyGesture(30, 0, 200, 'x')).toBeNull();
  });
  it('never answers a mostly vertical movement, even with sideways drift', () => {
    expect(classifyGesture(60, 200, 300, 'y')).toBeNull();
    expect(classifyGesture(120, 20, 300, 'y')).toBeNull();
    expect(classifyGesture(50, 80, 300)).toBeNull();
  });
  it('maps left to A and right to B when the options have no left/right position', () => {
    expect(sideForSwipe(null, 'left')).toBe('A');
    expect(sideForSwipe(null, 'right')).toBe('B');
  });
});

describe('one-time hint', () => {
  beforeEach(() => { window.localStorage.clear(); resetVoteHintForTests(); });
  it('goes to one card only and never again on this device', () => {
    const first = {}; const second = {};
    expect(claimVoteHint(first)).toBe(true);
    expect(claimVoteHint(second)).toBe(false);
    resetVoteHintForTests();
    expect(claimVoteHint(second)).toBe(false);
  });
});
