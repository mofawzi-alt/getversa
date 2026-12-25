import { useEffect, useRef, type RefObject } from 'react';
import { SEEN_AFTER_MS } from '@/lib/feedFreshness';

const PREFIX = 'preview-';

/**
 * Calls onDwell once a question card has stayed on screen for two seconds: at least half of the
 * card visible, or the card filling half the screen. Watching only; it never handles touches,
 * so tapping, sideways swipes and scrolling are untouched. Paused while something covers the feed.
 */
export function useDwellTracker(root: RefObject<HTMLElement>, onDwell: (id: string) => void, paused = false, ms = SEEN_AFTER_MS) {
  const callback = useRef(onDwell);
  callback.current = onDwell;
  /** Questions on screen right now that already passed two seconds. */
  const dwelling = useRef(new Set<string>());
  useEffect(() => {
    const node = root.current;
    if (!node || paused || typeof IntersectionObserver === 'undefined' || typeof MutationObserver === 'undefined') return;
    const timers = new Map<string, number>();
    const inView = new Set<string>();
    const observed = new WeakSet<Element>();
    const start = (id: string) => {
      if (timers.has(id) || dwelling.current.has(id) || document.hidden) return;
      timers.set(id, window.setTimeout(() => { timers.delete(id); dwelling.current.add(id); callback.current(id); }, ms));
    };
    const stop = (id: string) => {
      const timer = timers.get(id);
      if (timer) { window.clearTimeout(timer); timers.delete(id); }
      dwelling.current.delete(id);
    };
    const io = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).id.slice(PREFIX.length);
        const screen = entry.rootBounds?.height || window.innerHeight;
        const on = entry.isIntersecting && (entry.intersectionRatio >= 0.5 || entry.intersectionRect.height >= screen * 0.5);
        if (on) { inView.add(id); start(id); } else { inView.delete(id); stop(id); }
      }
    }, { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] });
    const scan = () => node.querySelectorAll(`[id^="${PREFIX}"]`).forEach(element => { if (!observed.has(element)) { observed.add(element); io.observe(element); } });
    let frame = 0;
    const mo = new MutationObserver(() => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; scan(); }); });
    mo.observe(node, { childList: true, subtree: true });
    scan();
    const onVisibility = () => {
      if (document.hidden) { timers.forEach(timer => window.clearTimeout(timer)); timers.clear(); dwelling.current.clear(); }
      else inView.forEach(start);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      mo.disconnect(); io.disconnect(); cancelAnimationFrame(frame);
      timers.forEach(timer => window.clearTimeout(timer));
      dwelling.current.clear();
    };
  }, [root, paused, ms]);
  return dwelling;
}
