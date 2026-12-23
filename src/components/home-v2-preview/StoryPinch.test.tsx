import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { StoryViewer, type PreviewStory } from './PreviewOverlays';

afterEach(() => { vi.useRealTimers(); });
it('pauses story time through a pinch, never advances on lift/click, and resumes the remaining time', () => {
  vi.useFakeTimers();
  const onIndexChange = vi.fn(), onClose = vi.fn();
  const story: PreviewStory = { id: 'one', group: 'pulse', image: '/a.png', imageB: '/b.png', optionA: { en: 'A', ar: 'A' }, optionB: { en: 'B', ar: 'B' }, label: { en: 'Daily Pulse', ar: '' }, title: { en: 'Question', ar: '' }, body: { en: 'Body', ar: '' } };
  const view = render(<StoryViewer stories={[story, { ...story, id: 'two' }]} index={0} onIndexChange={onIndexChange} onClose={onClose} lang="en" accent="red" t={s => s} />);
  const image = view.getByAltText('A');
  vi.spyOn(image, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 390, height: 250, right: 390, bottom: 250 } as DOMRect);
  const a = { identifier: 1, clientX: 50, clientY: 100 }, b = { identifier: 2, clientX: 150, clientY: 100 };
  act(() => vi.advanceTimersByTime(1000));
  fireEvent.touchStart(image, { touches: [a, b] });
  act(() => vi.advanceTimersByTime(6500));
  expect(onIndexChange).not.toHaveBeenCalled();
  fireEvent.touchEnd(image, { touches: [], changedTouches: [a, b] });
  fireEvent.click(view.getByRole('button', { name: 'Next' }), { detail: 1 });
  expect(onIndexChange).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(4900));
  expect(onIndexChange).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(100));
  expect(onIndexChange).toHaveBeenCalledExactlyOnceWith(1);
});