import { resultsReady } from '@/lib/resultGate';

export type PickStanding = 'majority' | 'minority' | 'tie';
export interface PickResult {
  /** early = under ten genuine votes: raw counts only, never percentages. */
  mode: 'early' | 'full';
  total: number; votesA: number; votesB: number;
  /** Rounded shares; 0 in early mode so a caller cannot show them by accident. */
  percentA: number; percentB: number;
  standing: PickStanding;
}

const count = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;

/**
 * What a person sees right after their own pick, from genuine votes only. Nothing is shown
 * to someone who has not picked, or when no genuine vote exists yet.
 */
export function pickResult(votesA: unknown, votesB: unknown, choice: 'A' | 'B' | null | undefined): PickResult | null {
  const a = count(votesA), b = count(votesB);
  if (a === null || b === null || (choice !== 'A' && choice !== 'B') || a + b === 0) return null;
  const total = a + b;
  const mine = choice === 'A' ? a : b, other = total - mine;
  const full = resultsReady(total);
  const percentA = full ? Math.round((a / total) * 100) : 0;
  return { mode: full ? 'full' : 'early', total, votesA: a, votesB: b, percentA, percentB: full ? 100 - percentA : 0,
    standing: mine === other ? 'tie' : mine > other ? 'majority' : 'minority' };
}

/** English keys for t(); the Arabic lives in the Home dictionary. */
export const STANDING_TEXT: Record<PickStanding, string> = {
  majority: "You're with the majority",
  minority: "You're in the minority",
  tie: "It's a tie so far",
};

const arabicDigits = (n: number) => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/** "Early result · 9 votes" under ten genuine votes, "12 votes" from ten. */
export function pickCountLabel(result: Pick<PickResult, 'mode' | 'total'>, lang: string = 'en'): string {
  const votes = lang === 'ar' ? `${arabicDigits(result.total)} صوت` : `${result.total} ${result.total === 1 ? 'vote' : 'votes'}`;
  if (result.mode === 'full') return votes;
  return lang === 'ar' ? `نتيجة مبدئية · ${votes}` : `Early result · ${votes}`;
}
