import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PreviewCard from './PreviewCard';
import { previewPolls, type PreviewFormat } from './previewData';
import { resetVoteHintForTests } from '@/lib/voteGesture';

const feedback = vi.hoisted(() => ({ haptic: vi.fn(), sound: vi.fn() }));
vi.mock('@/lib/haptics', () => ({ hapticVote: feedback.haptic }));
vi.mock('@/lib/sounds', () => ({ playSwipeSound: feedback.sound }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null, profile: null }) }));
vi.mock('./PreviewShare', () => ({ default: () => null }));
vi.mock('@/components/poll/ShareButton', () => ({ default: () => null }));
vi.mock('@/hooks/useGenderSplitTeaser', () => ({ useGenderSplitTeaser: () => ({ data: null }) }));

function mount(format: PreviewFormat = 'split', extra = {}) {
  const onVote = vi.fn();
  const view = render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
    <PreviewCard poll={{ ...previewPolls[0], format }} lang="en" t={s => s} revealed={false}
      onVote={onVote} onSkip={vi.fn()} onReveal={vi.fn()} onImmersive={vi.fn()} {...extra} />
  </QueryClientProvider></MemoryRouter>);
  const card = view.getByRole('article');
  return { ...view, card, onVote };
}
function touch(element: HTMLElement, type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', x: number, y: number) {
  const point = { identifier: 1, clientX: x, clientY: y, target: element };
  const lifted = type === 'touchEnd' || type === 'touchCancel';
  fireEvent[type](element, { touches: lifted ? [] : [point], changedTouches: [point] });
}
beforeEach(() => vi.clearAllMocks());

describe('Home answer gestures and feedback', () => {
  it('moves and tilts the whole card with a sideways finger drag, then settles on lift', () => {
    const { card, onVote } = mount();
    touch(card, 'touchStart', 190, 150);
    touch(card, 'touchMove', 250, 154);
    expect(card.style.transform).toBe('translate3d(60px, 0px, 0px) rotate(3deg)');
    expect(onVote).not.toHaveBeenCalled();
    touch(card, 'touchEnd', 250, 154);
    expect(card.style.transform).toBe('');
    expect(onVote).toHaveBeenCalledExactlyOnceWith(previewPolls[0].id, 'B');
  });
  it('does not move the card during vertical scrolling, and settles a cancelled drag without voting', () => {
    const { card, onVote } = mount();
    touch(card, 'touchStart', 190, 150);
    touch(card, 'touchMove', 192, 200);
    expect(card.style.transform).toBe('');
    touch(card, 'touchEnd', 192, 200);
    touch(card, 'touchStart', 190, 150);
    touch(card, 'touchMove', 130, 152);
    expect(card.style.transform).toContain('translate3d(-60px');
    touch(card, 'touchCancel', 130, 152);
    expect(card.style.transform).toBe('');
    expect(onVote).not.toHaveBeenCalled();
  });
  for (const format of ['split', 'cinematic', 'bold', 'color', 'insight'] as PreviewFormat[]) {
    it(`never answers on finger contact; a ${format} tap answers once when the finger lifts`, () => {
      const { getByRole, onVote } = mount(format);
      const option = getByRole('button', { name: previewPolls[0].optionB.en });
      touch(option, 'touchStart', 100, 150);
      expect(onVote).not.toHaveBeenCalled();
      touch(option, 'touchEnd', 102, 151);
      // The click iOS fires after the touch must not count a second time.
      fireEvent.click(option, { detail: 1 });
      expect(onVote).toHaveBeenCalledExactlyOnceWith(previewPolls[0].id, 'B');
      expect(feedback.haptic).toHaveBeenCalledTimes(1);
    });
    for (const [dx, choice] of [[-50, 'A'], [50, 'B']] as const) {
      it(`selects ${choice} once for a 50px swipe that starts on a ${format} answer button`, () => {
        const { getByRole, onVote } = mount(format);
        const option = getByRole('button', { name: previewPolls[0].optionB.en });
        touch(option, 'touchStart', 190, 150);
        touch(option, 'touchMove', 190 + dx / 2, 153);
        touch(option, 'touchEnd', 190 + dx, 156);
        fireEvent.click(option, { detail: 1 });
        expect(onVote).toHaveBeenCalledExactlyOnceWith(previewPolls[0].id, choice);
        expect(feedback.haptic).toHaveBeenCalledTimes(1);
      });
    }
  }
  it('keeps mouse clicks and keyboard activation available', () => {
    const { getByRole, onVote } = mount();
    const option = getByRole('button', { name: previewPolls[0].optionA.en });
    fireEvent.click(option, { detail: 1 });
    expect(onVote).toHaveBeenCalledExactlyOnceWith(previewPolls[0].id, 'A');
    onVote.mockClear();
    fireEvent.click(option, { detail: 0 });
    expect(onVote).toHaveBeenCalledExactlyOnceWith(previewPolls[0].id, 'A');
  });
  it('blocks browser takeover only for horizontal movement', () => {
    const { card } = mount();
    touch(card, 'touchStart', 190, 150);
    const point = { identifier: 1, clientX: 160, clientY: 152 };
    const move = new Event('touchmove', { bubbles: true, cancelable: true });
    Object.defineProperty(move, 'touches', { value: [point] });
    fireEvent(card, move);
    expect(move.defaultPrevented).toBe(true);
  });
  it('keeps Share usable after a touch', () => {
    const { getByRole } = mount();
    const option = getByRole('button', { name: previewPolls[0].optionA.en });
    touch(option, 'touchStart', 100, 150);
    touch(option, 'touchEnd', 100, 150);
    const share = getByRole('button', { name: /^Share$/ });
    fireEvent.click(share, { detail: 1 });
    expect(share.getAttribute('aria-expanded')).toBe('true');
  });
  it('has touch-action pan-y on the swipe card', () => {
    expect(mount().card.style.touchAction).toBe('pan-y');
  });
  it('does not vote or vibrate during vertical scrolling, even if the finger drifts sideways', () => {
    const { card, getByRole, onVote } = mount();
    touch(card, 'touchStart', 190, 150);
    touch(card, 'touchMove', 192, 180);
    touch(card, 'touchMove', 260, 300);
    touch(card, 'touchEnd', 320, 310);
    fireEvent.click(getByRole('button', { name: previewPolls[0].optionA.en }), { detail: 1 });
    expect(onVote).not.toHaveBeenCalled();
    expect(feedback.haptic).not.toHaveBeenCalled();
  });
  it('does not vote when the system cancels the touch', () => {
    const { card, getByRole, onVote } = mount();
    touch(card, 'touchStart', 190, 150);
    touch(card, 'touchMove', 130, 150);
    touch(card, 'touchCancel', 100, 150);
    fireEvent.click(getByRole('button', { name: previewPolls[0].optionA.en }), { detail: 1 });
    expect(onVote).not.toHaveBeenCalled();
  });
  it('does not vote for a short horizontal drag', () => {
    const { card, getByRole, onVote } = mount();
    touch(card, 'touchStart', 190, 150);
    touch(card, 'touchMove', 170, 150);
    touch(card, 'touchEnd', 150, 150);
    fireEvent.click(getByRole('button', { name: previewPolls[0].optionA.en }), { detail: 1 });
    expect(onVote).not.toHaveBeenCalled();
  });
  it('does not answer when a tap lands on the card outside both answers', () => {
    const { card, onVote } = mount();
    touch(card, 'touchStart', 190, 150);
    touch(card, 'touchEnd', 190, 150);
    expect(onVote).not.toHaveBeenCalled();
  });
  it('shows the one-time hint on the first card only, and hides it on the first answer', () => {
    window.localStorage.clear();
    resetVoteHintForTests();
    const first = mount();
    expect(first.getByTestId('vote-hint').textContent).toContain('Swipe or tap to choose');
    const option = first.getByRole('button', { name: previewPolls[0].optionA.en });
    touch(option, 'touchStart', 100, 150);
    touch(option, 'touchEnd', 100, 150);
    expect(first.queryByTestId('vote-hint')).toBeNull();
    first.unmount();
    resetVoteHintForTests(); // a later visit: the device already remembers the hint
    expect(mount().queryByTestId('vote-hint')).toBeNull();
  });
  for (const extra of [{ pending: true }, { revealed: true }]) {
    it(`ignores selection when ${Object.keys(extra)[0]}`, () => {
      const { card, onVote } = mount('split', extra);
      touch(card, 'touchStart', 190, 150);
      touch(card, 'touchMove', 120, 150);
      touch(card, 'touchEnd', 50, 150);
      expect(onVote).not.toHaveBeenCalled();
      expect(feedback.haptic).not.toHaveBeenCalled();
    });
  }
});
