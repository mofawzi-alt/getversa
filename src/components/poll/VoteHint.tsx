import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Pointer } from 'lucide-react';
import { claimVoteHint, onVoteHintDismiss } from '@/lib/voteGesture';

const HINT_MS = 4000;
const NAV_CLEARANCE = 84;

/**
 * One-time hint on the first question card this device ever shows. It never takes touches,
 * so it cannot block or delay an answer. Place inside a positioned card.
 * `compact` is the Home feed form: a small pill along the bottom edge of the card's media
 * (the element marked `data-hint-anchor`), so it never sits over a face in the photo.
 */
export default function VoteHint({ label, compact = false }: { label: string; compact?: boolean }) {
  const token = useRef({});
  const pill = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  const [top, setTop] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!show || !compact) return;
    const el = pill.current, card = el?.offsetParent as HTMLElement | null;
    const anchor = card?.querySelector('[data-hint-anchor]');
    if (!el || !card || !anchor) return;
    // Bottom of the media, or the lowest visible point above the floating navigation when the media runs under it.
    const place = () => setTop(Math.max(0, Math.min(anchor.getBoundingClientRect().bottom, window.innerHeight - NAV_CLEARANCE) - card.getBoundingClientRect().top - el.offsetHeight - 8));
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, { passive: true });
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place); };
  }, [show, compact]);
  useEffect(() => {
    if (!claimVoteHint(token.current)) return;
    setShow(true);
    const hide = () => setShow(false);
    const timer = window.setTimeout(hide, HINT_MS);
    const off = onVoteHintDismiss(hide);
    return () => { window.clearTimeout(timer); off(); };
  }, []);
  if (!show) return null;
  if (compact) return (
    <div ref={pill} data-testid="vote-hint" role="status" style={top === null ? { bottom: 96 } : { top }} className="pointer-events-none absolute left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-black/65 px-2.5 py-1 text-white">
      <motion.span className="flex" dir="ltr" animate={{ x: [-3, 3, -3] }} transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}><Pointer className="h-3.5 w-3.5" /></motion.span>
      <span className="text-[11px] font-bold leading-none">{label}</span>
    </div>
  );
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
