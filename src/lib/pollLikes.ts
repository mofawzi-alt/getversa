import { supabase } from '@/integrations/supabase/client';

/** A question's genuine like count and whether the current person liked it. */
export interface PollLike { count: number; liked: boolean }
export const NO_LIKES: PollLike = { count: 0, liked: false };
const CHUNK = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Only stored questions can be liked; example and live-ask cards have no stored id. */
export const isLikeableId = (id?: string | null): id is string => !!id && UUID.test(id);

/** Likes for many questions in one request. Questions nobody liked are simply absent. */
export async function fetchPollLikes(pollIds: string[]): Promise<Map<string, PollLike>> {
  const ids = [...new Set(pollIds.filter(isLikeableId))];
  const out = new Map<string, PollLike>();
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { data, error } = await supabase.rpc('get_poll_likes', { p_poll_ids: ids.slice(i, i + CHUNK) });
    if (error) throw error;
    for (const row of data || []) out.set(row.poll_id, { count: row.like_count, liked: row.liked });
  }
  return out;
}

/** Sets the like on or off (safe to repeat) and returns the server's count and state. */
export async function savePollLike(pollId: string, liked: boolean): Promise<PollLike> {
  const { data, error } = await supabase.rpc('set_poll_like', { p_poll_id: pollId, p_liked: liked });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) throw new Error('No like result');
  return { count: row.like_count, liked: row.liked };
}

/**
 * Collects the questions that ask for their likes at the same moment (a screen of cards)
 * and reads them with one request instead of one per card.
 */
export function createLikeBatcher(fetcher: (ids: string[]) => Promise<Map<string, PollLike>> = fetchPollLikes, delayMs = 30) {
  let waiting = new Map<string, { resolve: (v: PollLike) => void; reject: (e: unknown) => void }[]>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = async () => {
    const batch = waiting;
    waiting = new Map();
    timer = null;
    try {
      const result = await fetcher([...batch.keys()]);
      batch.forEach((callbacks, id) => callbacks.forEach(c => c.resolve(result.get(id) ?? NO_LIKES)));
    } catch (error) {
      batch.forEach(callbacks => callbacks.forEach(c => c.reject(error)));
    }
  };
  return {
    load(pollId: string): Promise<PollLike> {
      return new Promise((resolve, reject) => {
        waiting.set(pollId, [...(waiting.get(pollId) || []), { resolve, reject }]);
        if (!timer) timer = setTimeout(flush, delayMs);
      });
    },
  };
}

interface ToggleState { confirmed: PollLike; desired: boolean; busy: boolean }
interface ToggleOptions {
  key: string;
  pollId: string;
  read: () => PollLike | undefined;
  write: (value: PollLike) => void;
  onError?: () => void;
}

/**
 * Keeps one question's like correct under quick repeated taps and failed requests:
 * the screen changes at once, only one save runs at a time, the last tap wins, the
 * shown count is always worked out from the last server-confirmed value (never from a
 * previous guess), and a failed save puts back the last confirmed state.
 */
export function createLikeToggler(save: (pollId: string, liked: boolean) => Promise<PollLike> = savePollLike) {
  const states = new Map<string, ToggleState>();
  const shown = (s: ToggleState): PollLike => ({
    liked: s.desired,
    count: Math.max(0, s.confirmed.count + (s.desired ? 1 : 0) - (s.confirmed.liked ? 1 : 0)),
  });
  const run = async (s: ToggleState, o: ToggleOptions) => {
    s.busy = true;
    for (;;) {
      const sent = s.desired;
      try {
        s.confirmed = await save(o.pollId, sent);
      } catch {
        states.delete(o.key);
        o.write(s.confirmed);
        o.onError?.();
        return;
      }
      if (s.desired === sent) break;
    }
    states.delete(o.key);
    o.write(s.confirmed);
  };
  return {
    toggle(o: ToggleOptions): Promise<void> | void {
      let s = states.get(o.key);
      if (!s) {
        const current = o.read() ?? NO_LIKES;
        s = { confirmed: current, desired: current.liked, busy: false };
        states.set(o.key, s);
      }
      s.desired = !s.desired;
      o.write(shown(s));
      if (!s.busy) return run(s, o);
    },
    pending: (key: string) => states.has(key),
  };
}

export const likeBatcher = createLikeBatcher();
export const likeToggler = createLikeToggler();
