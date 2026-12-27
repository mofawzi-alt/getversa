import { describe, expect, it } from 'vitest';
import {
  claimHomeUnlockToast,
  collectHomeUnlockToasts,
  homeTasteTraitLabel,
  homeUnlockToastScope,
  type UnlockToastStorage,
} from './homeUnlockToasts';

class MemoryStorage implements UnlockToastStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
}

describe('Home unlock toasts', () => {
  it('creates progress, identity, trait, vote and streak events only when their existing thresholds are crossed', () => {
    expect(collectHomeUnlockToasts({ previousVotes: 4, votes: 5, previousStreak: 2, streak: 3, traitTag: 'price_sensitive', traitCount: 3 }))
      .toEqual(expect.arrayContaining([
        expect.objectContaining({ id: 'identity-progress:5', vars: { count: 15 } }),
        expect.objectContaining({ id: 'trait:price_sensitive' }),
        expect.objectContaining({ id: 'streak:3' }),
      ]));
    expect(collectHomeUnlockToasts({ previousVotes: 19, votes: 20, previousStreak: 0, streak: 0 }))
      .toEqual(expect.arrayContaining([
        expect.objectContaining({ id: 'identity-ready', priority: 0 }),
        expect.objectContaining({ id: 'identity-progress:15', priority: 1 }),
      ]));
    expect(collectHomeUnlockToasts({ previousVotes: 30, votes: 31, previousStreak: 3, streak: 3 })).toEqual([]);
  });

  it('shows only the highest-priority event for a vote and queues the others once', () => {
    const storage = new MemoryStorage();
    const events = collectHomeUnlockToasts({ previousVotes: 19, votes: 20, previousStreak: 2, streak: 3, traitTag: 'growth', traitCount: 3 });
    expect(claimHomeUnlockToast(storage, 'member:123', events)?.id).toBe('identity-ready');
    expect(claimHomeUnlockToast(storage, 'member:123', [])?.id).toBe('identity-progress:15');
    expect(claimHomeUnlockToast(storage, 'member:123', [])?.id).toBe('trait:growth');
    expect(claimHomeUnlockToast(storage, 'member:123', [])?.id).toBe('streak:3');
    expect(claimHomeUnlockToast(storage, 'member:123', events)).toBeNull();
  });

  it('keeps guest and member histories separate and provides the existing trait wording', () => {
    const storage = new MemoryStorage();
    const event = collectHomeUnlockToasts({ previousVotes: 4, votes: 5, previousStreak: 0, streak: 0 })[0];
    expect(claimHomeUnlockToast(storage, homeUnlockToastScope(), [event])?.id).toBe(event.id);
    expect(claimHomeUnlockToast(storage, homeUnlockToastScope('123'), [event])?.id).toBe(event.id);
    expect(homeTasteTraitLabel('price_sensitive')).toBe('Smart spending');
    expect(homeTasteTraitLabel('made_up_tag')).toBe('Made Up Tag');
  });

  it('does not offer guest Taste Identity completion before a guest has an identity to reveal', () => {
    expect(collectHomeUnlockToasts({ previousVotes: 19, votes: 20, previousStreak: 0, streak: 0, includeIdentity: false })
      .map(event => event.id)).toEqual(['identity-progress:15']);
  });
});