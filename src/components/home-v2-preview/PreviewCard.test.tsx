import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PreviewCard from './PreviewCard';
import { previewPolls, type PreviewFormat } from './previewData';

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
  Object.assign(card, { hasPointerCapture: vi.fn(() => false), setPointerCapture: vi.fn() });
  return { ...view, card, onVote };
}
function pointer(element: HTMLElement, type: string, x: number, y: number) {
  const event = new Event(type, { bubbles: true });
  Object.assign(event, { clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0 });
  fireEvent(element, event);
}
beforeEach(() => vi.clearAllMocks());

describe('Home answer gestures and feedback', () => {
  for (const format of ['split', 'cinematic', 'bold', 'color', 'insight'] as PreviewFormat[]) {
    it(`gives one haptic on a ${format} answer tap`, () => {
      const { getByRole, onVote } = mount(format);
      fireEvent.click(getByRole('button', { name: previewPolls[0].optionA.en }));
      expect(onVote).toHaveBeenCalledExactlyOnceWith(previewPolls[0].id, 'A');
      expect(feedback.haptic).toHaveBeenCalledTimes(1);
    });
  }
  for (const [dx, choice] of [[-125, 'A'], [125, 'B']] as const) {
    it(`captures a horizontal swipe and selects ${choice} once, without the following click`, () => {
      const { card, getByRole, onVote } = mount();
      const option = getByRole('button', { name: previewPolls[0].optionB.en });
      pointer(option, 'pointerdown', 190, 150);
      pointer(option, 'pointermove', 190 + dx / 2, 152);
      expect(card.setPointerCapture).toHaveBeenCalledWith(1);
      pointer(card, 'pointerup', 190 + dx, 152);
      fireEvent.click(option);
      expect(onVote).toHaveBeenCalledExactlyOnceWith(previewPolls[0].id, choice);
      expect(feedback.haptic).toHaveBeenCalledTimes(1);
    });
  }
  it('does not vote or vibrate during vertical scrolling or cancellation', () => {
    const { card, getByRole, onVote } = mount();
    pointer(card, 'pointerdown', 190, 150);
    pointer(card, 'pointermove', 180, 280);
    pointer(card, 'pointercancel', 180, 280);
    fireEvent.click(getByRole('button', { name: previewPolls[0].optionA.en }));
    expect(card.setPointerCapture).not.toHaveBeenCalled();
    expect(onVote).not.toHaveBeenCalled();
    expect(feedback.haptic).not.toHaveBeenCalled();
  });
  it('does not vote for a short horizontal drag', () => {
    const { card, getByRole, onVote } = mount();
    pointer(card, 'pointerdown', 190, 150);
    pointer(card, 'pointerup', 150, 150);
    fireEvent.click(getByRole('button', { name: previewPolls[0].optionA.en }));
    expect(onVote).not.toHaveBeenCalled();
  });
  for (const extra of [{ pending: true }, { revealed: true }]) {
    it(`ignores selection when ${Object.keys(extra)[0]}`, () => {
      const { card, onVote } = mount('split', extra);
      pointer(card, 'pointerdown', 190, 150);
      pointer(card, 'pointerup', 50, 150);
      expect(onVote).not.toHaveBeenCalled();
      expect(feedback.haptic).not.toHaveBeenCalled();
    });
  }
});
