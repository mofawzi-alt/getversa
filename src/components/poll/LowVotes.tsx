import { useT } from '@/hooks/useT';
import { lowVoteLabel } from '@/lib/resultGate';

/** Shown in place of percentages while a question has fewer than ten genuine votes. */
export default function LowVotes({ total, className = '' }: { total: number | null | undefined; className?: string }) {
  const { lang } = useT();
  return <span className={className}>{lowVoteLabel(total, lang)}</span>;
}
