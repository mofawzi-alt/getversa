import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Pointer } from 'lucide-react';
import { claimVoteHint, onVoteHintDismiss } from '@/lib/voteGesture';

const HINT_MS = 4000;

/**
 * One-time hint on the first question card this device ever shows. It never takes touches,
 * so it cannot block or delay an answer. Place inside a positioned card.
 */
export default function VoteHint({ label }: { label: string }) {
  const token = useRef({});
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!claimVoteHint(token.current)) return;
    setShow(true);
    const hide = () => setShow(false);
    const timer = window.setTimeout(hide, HINT_MS);
    const off = onVoteHintDismiss(hide);
    return () => { window.clearTimeout(timer); off(); };
  }, []);
  if (!show) return null;
  return (
    <div data-testid="vote-hint" role="status" className="pointer-events-none absolute inset-0 z-30 grid place-items-center">
      <div className="flex flex-col items-center gap-1.5 rounded-2xl bg-black/70 px-4 py-3 text-white shadow-lg">
        <span className="relative grid h-10 w-20 place-items-center" dir="ltr">
          <motion.span className="absolute h-7 w-7 rounded-full border-2 border-white" animate={{ scale: [0.5, 1.6], opacity: [0.9, 0] }} transition={{ duration: 1, repeat: Infinity, ease: 'easeOut' }} />
          <motion.span className="relative" animate={{ x: [-20, 20, -20] }} transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}><Pointer className="h-6 w-6" /></motion.span>
        </span>
        <span className="text-[13px] font-bold leading-tight">{label}</span>
      </div>
    </div>
  );
}
