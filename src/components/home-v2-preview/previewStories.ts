import { lowVoteLabel, MIN_RESULT_VOTES, resultsReady } from '@/lib/resultGate';
import { canShowPercentages } from './previewState';
import type { PreviewLanguage, PreviewPoll } from './previewData';

/** Story circles are a presentation of questions Home already loaded: no extra requests, no results beyond the card's own rules. */
export type StoryCircleId = 'pulse' | 'hot' | 'closing' | 'live' | 'guess';
export const STORY_SLIDES = 5;
export const HOT_TAKE_MIN_VOTES = 10;
export const CLOSING_SOON_MS = 24 * 60 * 60 * 1000;

const localDay = (date: Date, timeZone?: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

export function storyCircles({ polls, dropPolls, livePolls, now, timeZone }: {
  polls: PreviewPoll[]; dropPolls: PreviewPoll[]; livePolls: PreviewPoll[]; now: Date; timeZone?: string;
}): Record<StoryCircleId, PreviewPoll[]> {
  const today = localDay(now, timeZone);
  const fresh = polls.filter(p => p.releasedAt && localDay(new Date(p.releasedAt), timeZone) === today);
  // Released today first; otherwise today's Drop, otherwise what Home is showing today.
  const pulse = fresh.length ? fresh : dropPolls.length ? dropPolls : polls;
  const closing = polls
    .filter(p => { const left = p.endsAt ? new Date(p.endsAt).getTime() - now.getTime() : NaN; return left > 0 && left <= CLOSING_SOON_MS; })
    .sort((a, b) => new Date(a.endsAt!).getTime() - new Date(b.endsAt!).getTime());
  // Genuine engagement only; without enough of it, the editors' own hot-take flag decides.
  const engaged = polls.filter(p => p.evidenceKind === 'recorded' && p.votes >= HOT_TAKE_MIN_VOTES).sort((a, b) => b.votes - a.votes);
  const hot = engaged.length ? engaged : polls.filter(p => p.hotTake);
  const shown = { pulse: pulse.slice(0, STORY_SLIDES), hot: hot.slice(0, STORY_SLIDES), closing: closing.slice(0, STORY_SLIDES), live: livePolls.slice(0, STORY_SLIDES) };
  // Guess the Result: genuine counts only, never a question another circle already shows.
  const taken = new Set([...shown.pulse, ...shown.hot, ...shown.closing, ...shown.live].map(p => p.id));
  const guess: PreviewPoll[] = [];
  for (const p of [...polls].sort((a, b) => b.votes - a.votes)) {
    if (p.evidenceKind !== 'recorded' || p.sourceKind === 'live' || taken.has(p.id)) continue;
    taken.add(p.id);
    guess.push(p);
  }
  return { ...shown, guess: guess.slice(0, STORY_SLIDES) };
}

type StoryT = (key: string, vars?: Record<string, string | number>) => string;

/** The short name of an option: what comes before the dash ("Sahel — glamorous…" → "Sahel"). */
export function shortOption(label: string): string {
  return label.split(/\s+[—–-]\s+/)[0].trim() || label;
}

/** Results follow the card's rule (after the person's own answer, genuine counts only); otherwise a participation prompt. */
export function storyBody(circle: StoryCircleId, poll: PreviewPoll, voted: boolean, now: Date, lang: PreviewLanguage, t: StoryT): string {
  // Daily Pulse and Closing Soon name the options on the photos, so their line stays short.
  const brief = circle === 'pulse' || circle === 'closing';
  const a = brief ? shortOption(poll.optionA[lang]) : poll.optionA[lang];
  const b = brief ? shortOption(poll.optionB[lang]) : poll.optionB[lang];
  if (voted && canShowPercentages(poll.votes, poll.evidenceKind)) {
    const count = t(poll.votes === 1 ? '{count} recorded vote' : '{count} recorded votes', { count: poll.votes });
    return `${a} ${poll.percentA}% · ${b} ${100 - poll.percentA}% — ${count}`;
  }
  if (voted && brief) return `${t('Your answer is in.')} ${lowVoteLabel(poll.votes, lang)}`;
  if (voted) return `${t('{a} or {b}? Your answer is in.', { a, b })} ${lowVoteLabel(poll.votes, lang)}`;
  if (circle === 'closing' && poll.endsAt) {
    const hours = Math.max(1, Math.ceil((new Date(poll.endsAt).getTime() - now.getTime()) / 3_600_000));
    return t('Closes in {count}h.', { count: hours });
    return t('{a} or {b}? Closes in {count}h. Answer before it ends.', { a, b, count: hours });
  }
  if (circle === 'hot') return t('{a} or {b}? This one divides people. Pick your side.', { a, b });
  if (circle === 'live') return t('{a} or {b}? A member is waiting for answers right now.', { a, b });
  if (brief) return t("One of today's questions.");
  return t("{a} or {b}? One of today's questions. Add your answer.", { a, b });
}

/** Line above a story's instant result once the person has answered. */
export function storyAnswered(circle: StoryCircleId, poll: PreviewPoll, lang: PreviewLanguage, t: StoryT): string {
  if (circle === 'pulse' || circle === 'closing') return t('Your answer is in.');
  return t('{a} or {b}? Your answer is in.', { a: poll.optionA[lang], b: poll.optionB[lang] });
}

export type GuessOutcome =
  | { state: 'locked'; votes: number; needed: number; progress: number }
  | { state: 'revealed'; votes: number; percentA: number; percentB: number; winner: 'A' | 'B' | null; correct: boolean | null };

/** A guess is never a vote. Percentages and the winner unlock from ten genuine votes; below ten only counts. */
export function guessOutcome(poll: PreviewPoll, predicted: 'A' | 'B' | undefined): GuessOutcome {
  const votes = poll.evidenceKind === 'recorded' && Number.isInteger(poll.votes) && poll.votes > 0 ? poll.votes : 0;
  if (!resultsReady(votes)) return { state: 'locked', votes, needed: MIN_RESULT_VOTES - votes, progress: votes / MIN_RESULT_VOTES };
  const percentA = poll.percentA;
  const percentB = 100 - percentA;
  const winner = percentA === percentB ? null : percentA > percentB ? 'A' : 'B';
  return { state: 'revealed', votes, percentA, percentB, winner, correct: predicted && winner ? predicted === winner : null };
}
