import { resultsReady } from '@/lib/resultGate';

/** Browse stays a results feed, except for the question explicitly opened by link or search. */
export function includeInBrowseResults(
  pollId: string,
  totalVotes: number,
  targetPollId: string | null,
): boolean {
  return pollId === targetPollId || resultsReady(totalVotes);
}
