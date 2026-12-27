// Migrates anonymous "guest" votes captured in localStorage into the real
// `votes` table the first time a user authenticates. This prevents the feed
// from re-serving the same polls that were already answered while signed out.

import { supabase } from '@/integrations/supabase/client';
import { saveGuestResultPick, removeConvertedGuestPick } from '@/lib/guestResultTally';
import { profileComplete } from '@/lib/demographics';

const GUEST_VOTE_DATA_KEY = 'versa_guest_votes_data'; // [{ pollId, choice, category? }]
const GUEST_VOTED_IDS_KEY = 'versa_guest_voted_polls'; // string[] (legacy + dedup)
const GUEST_VOTE_COUNT_KEY = 'versa_guest_votes';

export type GuestVoteRecord = {
  pollId: string;
  choice: 'A' | 'B';
  category?: string | null;
  /** Local-only hint for Home's guest trait unlock; never copied into the member vote row. */
  traitTag?: string | null;
};

export function recordGuestVote(rec: GuestVoteRecord) {
  try {
    const raw = localStorage.getItem(GUEST_VOTE_DATA_KEY);
    const list: GuestVoteRecord[] = raw ? JSON.parse(raw) : [];
    if (!list.some(v => v.pollId === rec.pollId)) {
      list.push(rec);
      localStorage.setItem(GUEST_VOTE_DATA_KEY, JSON.stringify(list));
      void saveGuestResultPick(rec.pollId, rec.choice).catch(() => {});
    }
  } catch {}
}

/** Guests may make this many display-only picks before they are asked to join (same as Home). */
export const GUEST_VOTE_LIMIT = 5;

/**
 * What a guest's tap does: the first five picks show on their screen, the sixth is saved too and
 * opens Sign Up, and later taps only open Sign Up so the allowance stays at five.
 */
export function guestPickStep(count: number): 'show' | 'save-and-join' | 'join' {
  if (count < GUEST_VOTE_LIMIT) return 'show';
  return count === GUEST_VOTE_LIMIT ? 'save-and-join' : 'join';
}

export function guestVoteCount(): number {
  try { return Number(localStorage.getItem(GUEST_VOTE_COUNT_KEY) || '0') || 0; } catch { return 0; }
}

/** A guest's saved picks on this device, by question. */
export function guestChoices(): Record<string, 'A' | 'B'> {
  try {
    const list: GuestVoteRecord[] = JSON.parse(localStorage.getItem(GUEST_VOTE_DATA_KEY) || '[]');
    return Object.fromEntries(list.filter(v => v.choice === 'A' || v.choice === 'B').map(v => [v.pollId, v.choice]));
  } catch { return {}; }
}

/** Saves a guest pick with the same three records Home keeps, so the count and sign-up handoff agree. */
export function recordGuestPick(rec: GuestVoteRecord) {
  recordGuestVote(rec);
  try {
    const ids: string[] = JSON.parse(localStorage.getItem(GUEST_VOTED_IDS_KEY) || '[]');
    if (!ids.includes(rec.pollId)) {
      localStorage.setItem(GUEST_VOTED_IDS_KEY, JSON.stringify([...ids, rec.pollId]));
      localStorage.setItem(GUEST_VOTE_COUNT_KEY, String(guestVoteCount() + 1));
    }
  } catch { /* storage unavailable: the pick still shows for this visit */ }
}

export async function migrateGuestVotesToUser(
  userId: string,
  profile?: {
    gender?: string | null;
    age_range?: string | null;
    country?: string | null;
    city?: string | null;
  } | null
): Promise<number> {
  try {
    // Picks become real votes only once age range, gender, country and city are all on the account;
    // until then they stay on the device and are tried again on the next visit.
    if (!profileComplete(profile)) return 0;

    let records: GuestVoteRecord[] = [];
    try {
      const raw = localStorage.getItem(GUEST_VOTE_DATA_KEY);
      if (raw) records = JSON.parse(raw);
    } catch {}

    // Backfill from legacy id-only list so those polls are at least filtered out.
    let legacyIds: string[] = [];
    try {
      const raw = localStorage.getItem(GUEST_VOTED_IDS_KEY);
      if (raw) legacyIds = JSON.parse(raw);
    } catch {}

    if (records.length === 0 && legacyIds.length === 0) return 0;

    // Skip polls the user already voted on (e.g. signed in on another device).
    const { data: existing } = await supabase
      .from('votes')
      .select('poll_id')
      .eq('user_id', userId);
    const existingIds = new Set((existing || []).map(v => v.poll_id));

    const payloads = records
      .filter(r => !existingIds.has(r.pollId))
      .map(r => ({
        poll_id: r.pollId,
        user_id: userId,
        choice: r.choice,
        ...(r.category ? { category: r.category } : {}),
        ...(profile?.gender ? { voter_gender: profile.gender } : {}),
        ...(profile?.age_range ? { voter_age_range: profile.age_range } : {}),
        ...(profile?.country ? { voter_country: profile.country } : {}),
        ...(profile?.city ? { voter_city: profile.city } : {}),
      }));

    for (const rec of records.filter(r => existingIds.has(r.pollId))) await removeConvertedGuestPick(rec.pollId);
    let inserted = 0;
    if (payloads.length > 0) {
      // Insert one-by-one so a single bad row doesn't drop the whole batch
      // (e.g. poll deactivated, RLS edge case). Ignore unique-conflict (23505).
      for (const p of payloads) {
        const { error } = await supabase.from('votes').insert(p as any);
        if (!error || error.code === '23505') { inserted += 1; await removeConvertedGuestPick(p.poll_id); }
      }
    }

    try { localStorage.removeItem(GUEST_VOTE_DATA_KEY); } catch {}
    try { localStorage.removeItem(GUEST_VOTED_IDS_KEY); } catch {}
    try { localStorage.removeItem(GUEST_VOTE_COUNT_KEY); } catch {}
    return inserted;
  } catch {
    return 0;
  }
}
