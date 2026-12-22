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
export function useVoteGesture(onVote: (side: VoteSide, how: 'tap' | 'swipe') => void, enabled = true, moveCard = false) {
  const [card, setCard] = useState<HTMLElement | null>(null);
  const live = useRef({ onVote, enabled, moveCard });
  live.current = { onVote, enabled, moveCard };

  useEffect(() => {
    if (!card) return;
    let gesture: { id: number; x: number; y: number; at: number; axis: 'x' | 'y' | null; tapSide: VoteSide | null } | null = null;
    let blockClicksUntil = 0;
    let lastVoteAt = 0;
    const previousTouchAction = card.style.touchAction;
    const previousTransform = card.style.transform;
    let rebound: Animation | undefined;
    const follow = (dx: number) => {
      if (!live.current.moveCard) return;
      rebound?.cancel();
      card.style.transform = `translate3d(${dx}px, 0, 0) rotate(${Math.max(-12, Math.min(12, dx / 20))}deg)`;
    };
    const settle = () => {
      if (!live.current.moveCard || card.style.transform === previousTransform) return;
      const from = card.style.transform;
      card.style.transform = previousTransform;
      rebound?.cancel();
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reduced && card.animate) rebound = card.animate([{ transform: from }, { transform: previousTransform || 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
    };
    card.style.touchAction = 'pan-y';
    const tracked = (touches: TouchList) => Array.from(touches).find(touch => touch.identifier === gesture?.id);
    const lock = (dx: number, dy: number) => {
      if (gesture && !gesture.axis && Math.max(Math.abs(dx), Math.abs(dy)) > TAP_MAX_MOVE) gesture.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    };
    const start = (event: TouchEvent) => {
      settle();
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
      const dx = touch.clientX - gesture.x;
      lock(dx, touch.clientY - gesture.y);
      // Keep the browser from taking a sideways drag; vertical scrolling stays native.
      if (gesture.axis === 'x' && event.cancelable) event.preventDefault();
      if (gesture.axis === 'x') follow(dx);
    };
    const end = (event: TouchEvent) => {
      const touch = tracked(event.changedTouches);
      const began = gesture;
      if (!began || !touch) return;
      const dx = touch.clientX - began.x; const dy = touch.clientY - began.y;
      lock(dx, dy);
      gesture = null;
      settle();
      blockClicksUntil = Date.now() + CLICK_BLOCK_MS;
      const verdict = classifyGesture(dx, dy, Date.now() - began.at, began.axis);
      if (!verdict || !live.current.enabled) return;
      const side = verdict === 'tap' ? began.tapSide : sideForSwipe(card, verdict);
      if (!side || Date.now() - lastVoteAt < CLICK_BLOCK_MS) return;
      lastVoteAt = Date.now();
      dismissVoteHint();
      live.current.onVote(side, verdict === 'tap' ? 'tap' : 'swipe');
    };
    const cancel = () => { settle(); if (gesture) { gesture = null; blockClicksUntil = Date.now() + CLICK_BLOCK_MS; } };
    // Mouse movement is visual only; the card's existing click/drag handlers decide answers.
    let mouse: { x: number; y: number; axis: 'x' | 'y' | null } | null = null;
    const mouseStart = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0 || !live.current.enabled || !live.current.moveCard) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(CONTROLS) && !target.closest('[data-vote-side]')) return;
      mouse = { x: event.clientX, y: event.clientY, axis: null };
    };
    const mouseMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !mouse) return;
      const dx = event.clientX - mouse.x; const dy = event.clientY - mouse.y;
      if (!mouse.axis && Math.max(Math.abs(dx), Math.abs(dy)) > TAP_MAX_MOVE) mouse.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (mouse.axis === 'x') follow(dx);
    };
    const mouseEnd = () => { mouse = null; settle(); };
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
    card.addEventListener('pointerdown', mouseStart);
    card.addEventListener('pointermove', mouseMove);
    card.addEventListener('pointerup', mouseEnd);
    card.addEventListener('pointerleave', mouseEnd);
    card.addEventListener('pointercancel', mouseEnd);
    return () => {
      rebound?.cancel();
      card.style.transform = previousTransform;
      card.style.touchAction = previousTouchAction;
      card.removeEventListener('touchstart', start);
      card.removeEventListener('touchmove', move);
      card.removeEventListener('touchend', end);
      card.removeEventListener('touchcancel', cancel);
      card.removeEventListener('click', click, true);
      card.removeEventListener('pointerdown', mouseStart);
      card.removeEventListener('pointermove', mouseMove);
      card.removeEventListener('pointerup', mouseEnd);
      card.removeEventListener('pointerleave', mouseEnd);
      card.removeEventListener('pointercancel', mouseEnd);
    };
  }, [card]);

  return setCard;
}
