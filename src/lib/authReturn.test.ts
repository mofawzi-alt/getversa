import { beforeEach, describe, expect, it } from 'vitest';
import { clearReturnSpot, rememberReturnSpot, returnPath } from './authReturn';

describe('returning to where sign-up started', () => {
  beforeEach(() => localStorage.clear());

  it('returns to the brand pack, shared link, Live Ask or Profile screen the guest was on', () => {
    for (const spot of ['/campaign/abc', '/poll/q1?ref=u2', '/live-ask/new', '/profile']) {
      rememberReturnSpot(spot);
      expect(returnPath()).toBe(spot);
    }
  });

  it('falls back to Home when nothing was saved, the spot is the sign-in screen, outside the app, or too old', () => {
    expect(returnPath()).toBe('/home');
    rememberReturnSpot('/campaign/abc');
    rememberReturnSpot('/auth?mode=signup');
    rememberReturnSpot('//evil.example');
    expect(returnPath()).toBe('/campaign/abc');
    expect(returnPath(Date.now() + 3 * 60 * 60 * 1000)).toBe('/home');
    clearReturnSpot();
    expect(returnPath()).toBe('/home');
  });
});
