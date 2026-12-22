import type { ReactNode } from 'react';
import { useVoteGesture } from '@/hooks/useVoteGesture';
import type { VoteSide } from '@/lib/voteGesture';

/** Wraps two options marked data-vote-side so fingers can tap or swipe to answer. */
export default function VoteGestureArea({ onVote, enabled = true, className, children }: {
  onVote: (side: VoteSide) => void;
  enabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useVoteGesture(side => onVote(side), enabled);
  return <div ref={ref} className={className}>{children}</div>;
}
