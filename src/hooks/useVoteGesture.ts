import { useEffect, useRef, useState } from 'react';
import { TAP_MAX_MOVE, classifyGesture, dismissVoteHint, sideForSwipe, type VoteSide } from '@/lib/voteGesture';

const CLICK_BLOCK_MS = 700;
const CONTROLS = 'button, a, input, textarea, select, [role="button"]';

/**
 * Tap or swipe to answer, for fingers. Attach the returned ref to the card and mark each
 * option with data-vote-side="A" | "B". Native touch listeners (iOS cancels pointer
 * gestures mid-drag); the answer is decided on lift, and the click iOS fires afterwards is
 * blocked so one touch can never answer twice. Mouse and keyboard keep using onClick.
 */
export function useVoteGesture(onVote: (side: VoteSide, how: 'tap' | 'swipe') => void, enabled = true) {
  const [card, setCard] = useState<HTMLElement | null>(null);
  const live = useRef({ onVote, enabled });
  live.current = { onVote, enabled };

  useEffect(() => {
    if (!card) return;
    let gesture: { id: number; x: number; y: number; at: number; axis: 'x' | 'y' | null; tapSide: VoteSide | null } | null = null;
    let blockClicksUntil = 0;
    let lastVoteAt = 0;
    const previousTouchAction = card.style.touchAction;
    card.style.touchAction = 'pan-y';
    const tracked = (touches: TouchList) => Array.from(touches).find(touch => touch.identifier === gesture?.id);
    const lock = (dx: number, dy: number) => {
      if (gesture && !gesture.axis && Math.max(Math.abs(dx), Math.abs(dy)) > TAP_MAX_MOVE) gesture.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    };
    const start = (event: TouchEvent) => {
      gesture = null;
      if (!live.current.enabled || event.touches.length !== 1) return;
      const target = event.target instanceof Element ? event.target : null;
      const option = target?.closest<HTMLElement>('[data-vote-side]') ?? null;
      const control = target?.closest(CONTROLS) ?? null;
      // Share, Like, Skip and other controls never start an answer; a swipe may start on an option.
      if (control && control !== option && !(option && control.contains(option))) return;
      const touch = event.touches[0];
      const side = option?.dataset.voteSide;
      gesture = { id: touch.identifier, x: touch.clientX, y: touch.clientY, at: Date.now(), axis: null, tapSide: side === 'A' || side === 'B' ? side : null };
    };
    const move = (event: TouchEvent) => {
      const touch = tracked(event.touches);
      if (!gesture || !touch) return;
      lock(touch.clientX - gesture.x, touch.clientY - gesture.y);
      // Keep the browser from taking a sideways drag; vertical scrolling stays native.
      if (gesture.axis === 'x' && event.cancelable) event.preventDefault();
    };
    const end = (event: TouchEvent) => {
      const touch = tracked(event.changedTouches);
      const began = gesture;
      if (!began || !touch) return;
      const dx = touch.clientX - began.x; const dy = touch.clientY - began.y;
      lock(dx, dy);
      gesture = null;
      blockClicksUntil = Date.now() + CLICK_BLOCK_MS;
      const verdict = classifyGesture(dx, dy, Date.now() - began.at, began.axis);
      if (!verdict || !live.current.enabled) return;
      const side = verdict === 'tap' ? began.tapSide : sideForSwipe(card, verdict);
      if (!side || Date.now() - lastVoteAt < CLICK_BLOCK_MS) return;
      lastVoteAt = Date.now();
      dismissVoteHint();
      live.current.onVote(side, verdict === 'tap' ? 'tap' : 'swipe');
    };
    const cancel = () => { if (gesture) { gesture = null; blockClicksUntil = Date.now() + CLICK_BLOCK_MS; } };
    const click = (event: MouseEvent) => {
      // detail 0 = keyboard activation, which must keep working.
      if (event.detail === 0 || Date.now() >= blockClicksUntil) return;
      if (!(event.target instanceof Element) || !event.target.closest('[data-vote-side]')) return;
      event.preventDefault();
      event.stopPropagation();
    };
    card.addEventListener('touchstart', start, { passive: true });
    card.addEventListener('touchmove', move, { passive: false });
    card.addEventListener('touchend', end);
    card.addEventListener('touchcancel', cancel);
    card.addEventListener('click', click, true);
    return () => {
      card.style.touchAction = previousTouchAction;
      card.removeEventListener('touchstart', start);
      card.removeEventListener('touchmove', move);
      card.removeEventListener('touchend', end);
      card.removeEventListener('touchcancel', cancel);
      card.removeEventListener('click', click, true);
    };
  }, [card]);

  return setCard;
}
