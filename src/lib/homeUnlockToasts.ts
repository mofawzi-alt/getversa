export type HomeUnlockToastKind = 'identity' | 'progress' | 'trait' | 'vote' | 'streak';

export interface HomeUnlockToast {
  id: string;
  kind: HomeUnlockToastKind;
  priority: number;
  message: string;
  vars?: Record<string, string | number>;
}

export interface HomeUnlockProgress {
  previousVotes: number;
  votes: number;
  previousStreak: number;
  streak: number;
  traitTag?: string | null;
  traitCount?: number;
  includeIdentity?: boolean;
}

const PROGRESS_MILESTONES = [5, 10, 15] as const;
const VOTE_MILESTONES = [30, 50, 100, 200] as const;
const STREAK_MILESTONES = [3, 7, 14, 30] as const;

export function collectHomeUnlockToasts(progress: HomeUnlockProgress): HomeUnlockToast[] {
  const events: HomeUnlockToast[] = [];
  const crossed = (threshold: number) => progress.previousVotes < threshold && progress.votes >= threshold;

  if (progress.includeIdentity !== false && crossed(20)) {
    events.push({ id: 'identity-ready', kind: 'identity', priority: 0, message: 'Your Taste Identity is ready ✨ Tap to see it' });
  }

  for (const threshold of PROGRESS_MILESTONES) {
    if (crossed(threshold)) {
      events.push({
        id: `identity-progress:${threshold}`,
        kind: 'progress',
        priority: 1,
        message: '{count} more picks to unlock your Taste Identity',
        vars: { count: 20 - threshold },
      });
    }
  }

  if (progress.traitTag && progress.traitCount === 3) {
    events.push({
      id: `trait:${progress.traitTag}`,
      kind: 'trait',
      priority: 2,
      message: 'New trait unlocked: {trait} 💡',
      vars: { trait: progress.traitTag },
    });
  }

  for (const threshold of VOTE_MILESTONES) {
    if (crossed(threshold)) {
      events.push({ id: `vote:${threshold}`, kind: 'vote', priority: 3, message: '{count} votes 🔥', vars: { count: threshold } });
    }
  }

  for (const threshold of STREAK_MILESTONES) {
    if (progress.previousStreak < threshold && progress.streak >= threshold) {
      events.push({
        id: `streak:${threshold}`,
        kind: 'streak',
        priority: 4,
        message: '{count}-day streak 🔥',
        vars: { count: threshold },
      });
    }
  }

  return events;
}

interface UnlockToastState {
  seen: string[];
  pending: HomeUnlockToast[];
}

export interface UnlockToastStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function readState(storage: UnlockToastStorage, key: string): UnlockToastState {
  try {
    const saved = JSON.parse(storage.getItem(key) || '{}');
    return {
      seen: Array.isArray(saved.seen) ? saved.seen.filter((item: unknown) => typeof item === 'string') : [],
      pending: Array.isArray(saved.pending) ? saved.pending.filter((item: HomeUnlockToast) => item && typeof item.id === 'string') : [],
    };
  } catch {
    return { seen: [], pending: [] };
  }
}

/** Claims one event and queues lower-priority events for the next successful vote. */
export function claimHomeUnlockToast(
  storage: UnlockToastStorage,
  scope: string,
  candidates: HomeUnlockToast[],
): HomeUnlockToast | null {
  const key = `versa:home-unlock-toasts:v1:${scope}`;
  const state = readState(storage, key);
  const seen = new Set(state.seen);
  const pendingById = new Map(state.pending.map(event => [event.id, event]));

  for (const candidate of candidates) {
    if (!seen.has(candidate.id) && !pendingById.has(candidate.id)) pendingById.set(candidate.id, candidate);
  }

  const pending = [...pendingById.values()].sort((a, b) => a.priority - b.priority);
  const next = pending.shift() ?? null;
  if (next) seen.add(next.id);

  try {
    storage.setItem(key, JSON.stringify({ seen: [...seen], pending } satisfies UnlockToastState));
  } catch {
    // The toast can still be shown for this vote if device storage is unavailable.
  }
  return next;
}

/** Preserve device-only guest notices when those picks move into a signed-in account. */
export function mergeHomeUnlockToastScopes(storage: UnlockToastStorage, guestScope: string, memberScope: string): void {
  const guestKey = `versa:home-unlock-toasts:v1:${guestScope}`;
  const memberKey = `versa:home-unlock-toasts:v1:${memberScope}`;
  const guest = readState(storage, guestKey);
  if (!guest.seen.length && !guest.pending.length) return;
  const member = readState(storage, memberKey);
  const seen = new Set([...member.seen, ...guest.seen]);
  const seenSet = new Set(seen);
  const pending = new Map([...member.pending, ...guest.pending].filter(event => !seenSet.has(event.id)).map(event => [event.id, event]));
  try {
    storage.setItem(memberKey, JSON.stringify({ seen: [...seen], pending: [...pending.values()] } satisfies UnlockToastState));
    storage.setItem(guestKey, JSON.stringify({ seen: [], pending: [] } satisfies UnlockToastState));
  } catch {
    // Keep guest history intact if persistence is unavailable.
  }
}

const DESCRIPTORS: Record<string, string> = {
  risk_taker: 'Bold choices',
  risktaker: 'Risk taker',
  conservative: 'Stability',
  experience: 'Experiences over things',
  practical: 'Practical value',
  brand_oriented: 'Trusted brands',
  price_sensitive: 'Smart spending',
  growth: 'Long-term growth',
  convenience: 'Convenience',
  ecommerce: 'E-commerce',
  fast_food: 'Fast food',
  global_sale: 'Global sale',
  growth_asset: 'Growth asset',
  local_platform: 'Local platform',
  arab_dessert: 'Arab dessert',
  tech_transport: 'Tech transport',
  trendsetter: 'Trendsetter',
  self_reliant: 'Self reliant',
  mena_luxury: 'MENA luxury',
  global_streaming: 'Global streaming',
  global_luxury: 'Global luxury',
  local_sale: 'Local sale',
  local_streaming: 'Local streaming',
  traditional_transport: 'Traditional transport',
  global_platform: 'Global platform',
  western_dessert: 'Western dessert',
  western_formal: 'Western formal',
  traditional_formal: 'Traditional formal',
};

export function homeTasteTraitLabel(tag: string): string {
  return DESCRIPTORS[tag] ?? tag.replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}

export function homeUnlockToastScope(userId?: string | null): string {
  return userId ? `member:${userId}` : 'guest';
}