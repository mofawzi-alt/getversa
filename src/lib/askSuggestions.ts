import { supabase } from '@/integrations/supabase/client';
import { fetchGenuineWindowCounts, type GenuineCount } from '@/lib/genuineCounts';
import { MIN_RESULT_VOTES } from '@/lib/resultGate';
import type { AskCountryKey } from '@/lib/askCountry';

export interface SuggestionQuestion {
  id: string; question: string; question_ar?: string | null;
  target_country?: string | null; target_countries?: string[] | null;
}
export interface AskSuggestionItem { id: string; text: string; votes: number }

const forCountry = (q: SuggestionQuestion, key: AskCountryKey) => {
  const targets = [q.target_country, ...(q.target_countries || [])].filter((c): c is string => !!c && c !== 'All').join(' ').toLowerCase();
  if (!targets || key === 'GLOBAL') return true;
  return key === 'AE' ? /emirat|uae|\bae\b/.test(targets) : /egypt|مصر|\beg\b/.test(targets);
};

/**
 * Ask Versa suggestions are real live questions with at least ten genuine votes,
 * most voted first, each carrying its real count. Nothing is suggested otherwise.
 */
export function pickAskSuggestions(questions: SuggestionQuestion[], counts: GenuineCount[], country: AskCountryKey, arabic: boolean, limit = 5): AskSuggestionItem[] {
  const votes = new Map(counts.map(c => [c.poll_id, c.real_votes_a + c.real_votes_b]));
  return questions
    .filter(q => (votes.get(q.id) ?? 0) >= MIN_RESULT_VOTES && forCountry(q, country))
    .sort((a, b) => votes.get(b.id)! - votes.get(a.id)! || a.id.localeCompare(b.id))
    .slice(0, limit)
    .map(q => ({ id: q.id, text: (arabic && q.question_ar?.trim()) || q.question, votes: votes.get(q.id)! }));
}

export async function fetchAskSuggestions(country: AskCountryKey, arabic: boolean): Promise<AskSuggestionItem[]> {
  const counts = (await fetchGenuineWindowCounts('2020-01-01T00:00:00Z')).filter(c => c.real_votes_a + c.real_votes_b >= MIN_RESULT_VOTES);
  if (!counts.length) return [];
  const { data, error } = await supabase.from('polls')
    .select('id, question, question_ar, target_country, target_countries')
    .eq('is_active', true).in('id', counts.map(c => c.poll_id).slice(0, 200));
  if (error) throw error;
  return pickAskSuggestions((data || []) as SuggestionQuestion[], counts, country, arabic);
}
