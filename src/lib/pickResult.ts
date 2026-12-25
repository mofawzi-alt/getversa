import { resultsReady } from '@/lib/resultGate';

/** first = the person's own pick is the only one so far. */
export type PickStanding = 'majority' | 'minority' | 'tie' | 'first';
export interface PickResult {
  /** early = under ten genuine votes: raw counts only, never percentages. */
  mode: 'early' | 'full';
  /** Genuine votes only; the display-only guest pick is never part of this total. */
  total: number; votesA: number; votesB: number;
  uncountedPick?: boolean;
  visibleTotal?: number;
  /** Rounded shares; 0 in early mode so a caller cannot show them by accident. */
  percentA: number; percentB: number;
  standing: PickStanding;
}

const count = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;

/**
 * What a person sees after their own pick; guest totals are early-display-only. Nothing is shown
 * to someone who has not picked, or when there is nothing to count.
 */
export function pickResult(votesA: unknown, votesB: unknown, choice: 'A' | 'B' | null | undefined, options: { uncountedPick?: boolean; guestA?: number; guestB?: number } = {}): PickResult | null {
  const genuineA = count(votesA), genuineB = count(votesB);
  if (genuineA === null || genuineB === null || (choice !== 'A' && choice !== 'B')) return null;
  // Pending local guest picks are display-only; saved shared guests arrive separately.
  const extra = options.uncountedPick ? 1 : 0;
  const early = !resultsReady(genuineA + genuineB);
  const a = genuineA + (early ? (count(options.guestA) ?? 0) : 0) + (choice === 'A' ? extra : 0), b = genuineB + (early ? (count(options.guestB) ?? 0) : 0) + (choice === 'B' ? extra : 0);
  const total = a + b;
  if (total === 0) return null;
  const mine = choice === 'A' ? a : b, other = total - mine;
  // Percentages still wait for ten genuine votes, whatever the guest's own pick adds on screen.
  const full = resultsReady(genuineA + genuineB);
  const percentA = full ? Math.round((a / total) * 100) : 0;
  return { mode: full ? 'full' : 'early', total: genuineA + genuineB, visibleTotal: total, uncountedPick: Boolean(extra), votesA: a, votesB: b, percentA, percentB: full ? 100 - percentA : 0,
    standing: mine === 1 && other === 0 ? 'first' : mine === other ? 'tie' : mine > other ? 'majority' : 'minority' };
}

/** English keys for t(); the Arabic lives in the Home dictionary. */
export const STANDING_TEXT: Record<PickStanding, string> = {
  majority: "You're with the majority",
  minority: "You're in the minority",
  tie: "It's a tie so far",
  first: "You're the first to choose",
};

const arabicDigits = (n: number) => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/** "Early result · 9 votes" under ten genuine votes, "12 votes" from ten. */
export function pickCountLabel(result: Pick<PickResult, 'mode' | 'total' | 'uncountedPick'>, lang: string = 'en'): string {
  const votes = lang === 'ar' ? `${arabicDigits(result.total)} صوت` : `${result.total} ${result.total === 1 ? 'vote' : 'votes'}`;
  if (result.mode === 'full') return votes;
  if (result.uncountedPick) return lang === 'ar'
    ? `نتيجة مبدئية · ${arabicDigits(result.total)} أصوات + انت`
    : `Early result · ${votes} + you`;
  return lang === 'ar' ? `نتيجة مبدئية · ${votes}` : `Early result · ${votes}`;
}

/** Exact option names and raw visible counts; percentages still require ten member votes. */
export function earlyTallyText(result: PickResult, optionA: string, optionB: string, t: (key: string, vars?: Record<string, string | number>) => string, lang = 'en'): string {
  const num = (n: number) => new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-US').format(n);
  return t('{total} votes so far: {a} {optionA} · {b} {optionB}', { total: num(result.visibleTotal ?? result.votesA + result.votesB), a: num(result.votesA), b: num(result.votesB), optionA, optionB });
}
