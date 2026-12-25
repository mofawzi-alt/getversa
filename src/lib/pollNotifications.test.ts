import { describe, expect, it } from 'vitest';
import { shouldAnnounceNewPoll } from './pollNotifications';

describe('new-question announcements', () => {
  it('does not announce a question held by media review', () => {
    expect(shouldAnnounceNewPoll({ is_active: false })).toBe(false);
  });

  it('allows an active question and keeps the existing default for a missing flag', () => {
    expect(shouldAnnounceNewPoll({ is_active: true })).toBe(true);
    expect(shouldAnnounceNewPoll({})).toBe(true);
  });

  it('does not announce when creation returned no question', () => {
    expect(shouldAnnounceNewPoll(null)).toBe(false);
  });
});
