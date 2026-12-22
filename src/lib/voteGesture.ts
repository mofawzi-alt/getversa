/** One rule for answering by touch on every question card: decided only when the finger lifts. */
export type VoteSide = 'A' | 'B';
export type GestureVerdict = 'tap' | 'left' | 'right' | null;

/** A touch that moved no further than this is a tap; beyond it the direction is locked. */
export const TAP_MAX_MOVE = 10;
/** A tap must lift within this time; a long press is not an answer. */
export const TAP_MAX_MS = 600;
/** Sideways distance that counts as an answer swipe. */
export const SWIPE_MIN_DISTANCE = 45;

/**
 * `axis` is the direction locked on the first clear movement; a gesture that began as a
 * vertical scroll never becomes an answer, even if the finger drifts sideways later.
 */
export function classifyGesture(dx: number, dy: number, ms: number, axis?: 'x' | 'y' | null): GestureVerdict {
  const ax = Math.abs(dx); const ay = Math.abs(dy);
  if (!axis && Math.max(ax, ay) <= TAP_MAX_MOVE) return ms <= TAP_MAX_MS ? 'tap' : null;
  if (axis === 'y') return null;
  if (ax > SWIPE_MIN_DISTANCE && ax > ay) return dx < 0 ? 'left' : 'right';
  return null;
}

/** Left swipe = the option drawn on the left, in either reading direction; A when they are stacked. */
export function sideForSwipe(card: Element | null, direction: 'left' | 'right'): VoteSide {
  const centre = (side: VoteSide) => {
    const rect = card?.querySelector(`[data-vote-side="${side}"]`)?.getBoundingClientRect();
    return rect && rect.width > 0 ? rect.left + rect.width / 2 : null;
  };
  const a = centre('A'); const b = centre('B');
  const leftSide: VoteSide = a !== null && b !== null && Math.abs(a - b) > 1 && b < a ? 'B' : 'A';
  return direction === 'left' ? leftSide : leftSide === 'A' ? 'B' : 'A';
}

// ---- One-time "Swipe or tap to choose" hint ----
export const VOTE_HINT_KEY = 'versa_vote_hint_seen';
let hintOwner: object | null = null;
const hintListeners = new Set<() => void>();

/** True only for the first card on a device that has never shown the hint. */
export function claimVoteHint(token: object): boolean {
  if (hintOwner === token) return true;
  if (hintOwner) return false;
  try {
    if (window.localStorage.getItem(VOTE_HINT_KEY)) return false;
    window.localStorage.setItem(VOTE_HINT_KEY, '1');
  } catch { return false; }
  hintOwner = token;
  return true;
}
export function dismissVoteHint() { hintListeners.forEach(listener => listener()); }
export function onVoteHintDismiss(listener: () => void) {
  hintListeners.add(listener);
  return () => { hintListeners.delete(listener); };
}
/** Tests only. */
export function resetVoteHintForTests() { hintOwner = null; }
