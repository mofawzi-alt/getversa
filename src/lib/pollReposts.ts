import { supabase } from '@/integrations/supabase/client';
import { createLikeBatcher, createLikeToggler, isLikeableId, type PollLike } from '@/lib/pollLikes';

/**
 * Reposts of a question: the genuine count and whether the current person reposted it.
 * Read and saved through the same batching and tap handling as likes (`liked` here means
 * "reposted"), so a screen of cards makes one request and repeated taps stay correct.
 * A repost always points at the original question: votes, likes and results stay there.
 */
const CHUNK = 200;

export async function fetchPollReposts(pollIds: string[]): Promise<Map<string, PollLike>> {
  const ids = [...new Set(pollIds.filter(isLikeableId))];
  const out = new Map<string, PollLike>();
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { data, error } = await supabase.rpc('get_poll_reposts', { p_poll_ids: ids.slice(i, i + CHUNK) });
    if (error) throw error;
    for (const row of data || []) out.set(row.poll_id, { count: row.repost_count, liked: row.reposted });
  }
  return out;
}

export async function savePollRepost(pollId: string, reposted: boolean): Promise<PollLike> {
  const { data, error } = await supabase.rpc('set_poll_repost', { p_poll_id: pollId, p_reposted: reposted });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) throw new Error('No repost result');
  return { count: row.repost_count, liked: row.reposted };
}

export const repostBatcher = createLikeBatcher(fetchPollReposts);
export const repostToggler = createLikeToggler(savePollRepost);
