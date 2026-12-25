import { supabase } from '@/integrations/supabase/client';
import type { SeenEntry, SeenMap } from '@/lib/feedFreshness';

/** Where "seen on Home" is kept: on the device for everyone, and in the member's account when signed in. */
const MAX_LOCAL = 3000;
const key = (userId: string | null) => `versa:home:seen:v1:${userId || 'guest'}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readLocalSeen(userId: string | null): SeenMap {
  try {
    const saved = JSON.parse(localStorage.getItem(key(userId)) || '{}');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    const out: SeenMap = {};
    for (const [id, value] of Object.entries(saved as Record<string, unknown>)) {
      if (!Array.isArray(value) || typeof value[0] !== 'number') continue;
      out[id] = { at: value[0], ready: value[1] === 1 ? true : value[1] === 0 ? false : null, leader: value[2] === 'A' || value[2] === 'B' ? value[2] : null };
    }
    return out;
  } catch { return {}; }
}

export function writeLocalSeen(userId: string | null, seen: SeenMap) {
  try {
    const newest = Object.entries(seen).sort((a, b) => b[1].at - a[1].at).slice(0, MAX_LOCAL);
    localStorage.setItem(key(userId), JSON.stringify(Object.fromEntries(newest.map(([id, e]) => [id, [e.at, e.ready === null ? null : e.ready ? 1 : 0, e.leader]]))));
  } catch { /* storage unavailable: the account copy still holds it for members */ }
}

export function clearLocalSeen(userId: string | null) {
  try { localStorage.removeItem(key(userId)); } catch { /* storage unavailable */ }
}

/** Every question the member has seen, read page by page (one request returns at most 1,000 rows). */
export async function fetchServerSeen(userId: string): Promise<SeenMap> {
  const out: SeenMap = {};
  for (let from = 0; ; ) {
    const { data, error } = await (supabase.from as any)('poll_seen').select('poll_id, seen_at, result_ready, leader').eq('user_id', userId)
      .order('seen_at', { ascending: false }).order('poll_id').range(from, from + 999);
    if (error) throw error;
    if (!data?.length) break;
    for (const row of data) out[row.poll_id] = { at: Date.parse(row.seen_at) || 0, ready: row.result_ready ?? null, leader: row.leader === 'A' || row.leader === 'B' ? row.leader : null };
    from += data.length;
  }
  return out;
}

export async function pushSeen(userId: string, entries: [string, SeenEntry][]): Promise<void> {
  const rows = entries.filter(([id]) => UUID.test(id)).map(([id, e]) => ({ user_id: userId, poll_id: id, seen_at: new Date(e.at).toISOString(), result_ready: e.ready, leader: e.leader }));
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await (supabase.from as any)('poll_seen').upsert(rows.slice(i, i + 200), { onConflict: 'user_id,poll_id' });
    if (error) throw error;
  }
}

/** Questions a guest picked on this device (display-only picks; never votes). */
export function guestAnswered(): Set<string> {
  try {
    const records = JSON.parse(localStorage.getItem('versa_guest_votes_data') || '[]');
    return new Set(Array.isArray(records) ? records.map((r: any) => r?.pollId).filter((id: unknown): id is string => typeof id === 'string') : []);
  } catch { return new Set(); }
}
