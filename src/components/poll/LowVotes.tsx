import { useT } from '@/hooks/useT';
import { chooseLabel, lowVoteLabel } from '@/lib/resultGate';

/**
 * Shown in place of percentages while a question has fewer than ten genuine votes.
 * chosen={false} = the person has not chosen yet, so the line invites them to choose.
 */
export default function LowVotes({ total, className = '', chosen = true }: { total: number | null | undefined; className?: string; chosen?: boolean }) {
  const { lang } = useT();
  return <span className={className}>{chosen ? lowVoteLabel(total, lang) : chooseLabel(total, lang)}</span>;
}
