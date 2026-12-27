import type { FeedEntry } from './feedCarousels';

/** High video places in For You: cards 2, 5 and 8, with ordinary cards between them. */
export const VIDEO_HIGH_SLOTS = [1, 4, 7] as const;

export interface VideoRotationState {
  /** Videos in the high places on this visit; unanswered ones come first. */
  highIds: string[];
  /** The answered video chosen for rotation, remembered for the next visit. */
  answeredId: string | null;
  /** A lone answered video resting in the shuffled section until another video arrives. */
  restingId: string | null;
}

export const EMPTY_VIDEO_ROTATION: VideoRotationState = { highIds: [], answeredId: null, restingId: null };
const STORAGE_PREFIX = 'versa:home-v2:video-rotation:v1';
const storageKey = (userId: string | null) => `${STORAGE_PREFIX}:${userId || 'guest'}`;
const cleanIds = (value: unknown): string[] => Array.isArray(value)
  ? [...new Set(value.filter((id): id is string => typeof id === 'string' && id.length > 0))].slice(0, VIDEO_HIGH_SLOTS.length)
  : [];

export function readVideoRotation(storage: Storage | null, userId: string | null): VideoRotationState {
  if (!storage) return { ...EMPTY_VIDEO_ROTATION };
  try {
    const saved = JSON.parse(storage.getItem(storageKey(userId)) || 'null');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return { ...EMPTY_VIDEO_ROTATION };
    return {
      highIds: cleanIds(saved.highIds),
      answeredId: typeof saved.answeredId === 'string' ? saved.answeredId : null,
      restingId: typeof saved.restingId === 'string' ? saved.restingId : null,
    };
  } catch { return { ...EMPTY_VIDEO_ROTATION }; }
}

export function writeVideoRotation(storage: Storage | null, userId: string | null, state: VideoRotationState): void {
  try { storage?.setItem(storageKey(userId), JSON.stringify({ highIds: cleanIds(state.highIds), answeredId: state.answeredId, restingId: state.restingId })); }
  catch { /* A visit still works when device storage is unavailable. */ }
}

export const isVideoPoll = (poll: { id: string; video?: string; videoA?: string; videoB?: string }): boolean =>
  Boolean(poll.video || poll.videoA || poll.videoB);

/**
 * Chooses the high videos for one visit. Unanswered videos lead; at most one answered video joins
 * them. The answered choice advances through the loaded videos and never repeats a video that was
 * high on the previous visit; if no alternative exists, no answered video is promoted that visit.
 * A lone answered video rests after its one high visit, until a different video is present.
 */
export function chooseVideoRotation<T extends { id: string }>(
  items: T[],
  isVideo: (item: T) => boolean,
  answered: (item: T) => boolean,
  previous: VideoRotationState,
): VideoRotationState {
  const videos = items.filter(isVideo);
  if (!videos.length) return { ...EMPTY_VIDEO_ROTATION };
  const unanswered = videos.filter(item => !answered(item));
  const answeredVideos = videos.filter(answered);
  const previousHigh = new Set(previous.highIds);
  const candidates = new Set(answeredVideos.filter(item => !previousHigh.has(item.id) && item.id !== previous.answeredId && item.id !== previous.restingId).map(item => item.id));
  let answeredId: string | null = null;
  if (candidates.size) {
    const lastIndex = previous.answeredId ? answeredVideos.findIndex(item => item.id === previous.answeredId) : -1;
    const rotated = lastIndex >= 0 ? [...answeredVideos.slice(lastIndex + 1), ...answeredVideos.slice(0, lastIndex + 1)] : answeredVideos;
    answeredId = rotated.find(item => candidates.has(item.id))?.id ?? null;
  }
  const high = [...unanswered];
  if (answeredId) {
    const chosen = answeredVideos.find(item => item.id === answeredId);
    if (chosen) high.push(chosen);
  }
  const highIds = high.slice(0, VIDEO_HIGH_SLOTS.length).map(item => item.id);
  const restingOnly = videos.length === 1 && answeredVideos.length === 1 ? videos[0] : null;
  const restingId = restingOnly && (previous.restingId === restingOnly.id || previousHigh.has(restingOnly.id)) ? restingOnly.id : null;
  return { highIds, answeredId: answeredId ?? previous.answeredId, restingId };
}

/** Moves only the chosen videos into the high places; every other question keeps its relative order. */
export function placeVideoItems<T extends { id: string }>(items: T[], highIds: string[]): T[] {
  const byId = new Map(items.map(item => [item.id, item]));
  const chosen = cleanIds(highIds).map(id => byId.get(id)).filter((item): item is T => !!item);
  if (!chosen.length) return items;
  const high = new Set(chosen.map(item => item.id));
  const out = items.filter(item => !high.has(item.id));
  chosen.forEach((item, index) => out.splice(Math.min(VIDEO_HIGH_SLOTS[index] ?? out.length, out.length), 0, item));
  return out;
}

/** The same placement after carousels are made: high videos are standalone cards, never duplicated. */
export function placeVideoEntries<T extends { id: string }>(entries: FeedEntry<T>[], highIds: string[]): FeedEntry<T>[] {
  const byId = new Map(entries.flatMap(entry => entry.kind === 'card' ? [entry.item] : entry.items).map(item => [item.id, item]));
  const chosen = cleanIds(highIds).map(id => byId.get(id)).filter((item): item is T => !!item);
  if (!chosen.length) return entries;
  const high = new Set(chosen.map(item => item.id));
  const out = entries.flatMap<FeedEntry<T>>(entry => {
    if (entry.kind === 'card') return high.has(entry.item.id) ? [] : [entry];
    const items = entry.items.filter(item => !high.has(item.id));
    return items.length ? [{ ...entry, items }] : [];
  });
  chosen.forEach((item, index) => out.splice(Math.min(VIDEO_HIGH_SLOTS[index] ?? out.length, out.length), 0, { kind: 'card', item }));
  return out;
}
