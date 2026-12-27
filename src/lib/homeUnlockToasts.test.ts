import { describe, expect, it } from 'vitest';
import {
  claimHomeUnlockToast,
  collectHomeUnlockToasts,
  homeTasteTraitLabel,
  homeUnlockToastScope,
  mergeHomeUnlockToastScopes,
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
      .toEqual([expect.objectContaining({ id: 'identity-ready', priority: 0 })]);
    expect(collectHomeUnlockToasts({ previousVotes: 30, votes: 31, previousStreak: 3, streak: 3 })).toEqual([]);
    for (const count of [30, 50, 100, 200]) {
      expect(collectHomeUnlockToasts({ previousVotes: count - 1, votes: count, previousStreak: 0, streak: 0 })[0]?.id).toBe(`vote:${count}`);
    }
    for (const days of [3, 7, 14, 30]) {
      expect(collectHomeUnlockToasts({ previousVotes: 0, votes: 0, previousStreak: days - 1, streak: days })[0]?.id).toBe(`streak:${days}`);
    }
    expect(collectHomeUnlockToasts({ previousVotes: 7, votes: 8, previousStreak: 0, streak: 0, traitTag: 'growth', traitCount: 4 })).toEqual([]);
  });

  it('shows only the highest-priority event for a vote and queues the others once', () => {
    const storage = new MemoryStorage();
    const events = [
      ...collectHomeUnlockToasts({ previousVotes: 4, votes: 5, previousStreak: 2, streak: 3, traitTag: 'growth', traitCount: 3 }),
      ...collectHomeUnlockToasts({ previousVotes: 19, votes: 20, previousStreak: 0, streak: 0 }),
    ];
    expect(claimHomeUnlockToast(storage, 'member:123', events)?.id).toBe('identity-ready');
    expect(claimHomeUnlockToast(storage, 'member:123', [])?.id).toBe('identity-progress:5');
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

  it('carries device guest toast history into the signed-in account after joining', () => {
    const storage = new MemoryStorage();
    const guest = collectHomeUnlockToasts({ previousVotes: 4, votes: 5, previousStreak: 0, streak: 0 })[0];
    claimHomeUnlockToast(storage, homeUnlockToastScope(), [guest]);
    mergeHomeUnlockToastScopes(storage, homeUnlockToastScope(), homeUnlockToastScope('123'));
    expect(claimHomeUnlockToast(storage, homeUnlockToastScope('123'), [guest])).toBeNull();
  });

  it('allows the guest identity-ready event so Home can route its tap to Sign Up', () => {
    expect(collectHomeUnlockToasts({ previousVotes: 19, votes: 20, previousStreak: 0, streak: 0 })
      .map(event => event.id)).toEqual(['identity-ready']);
  });
});