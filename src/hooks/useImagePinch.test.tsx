import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pinchGeometry, pinchTransform, useImagePinch } from './useImagePinch';
import { useVoteGesture } from './useVoteGesture';
import { useCallback } from 'react';

afterEach(() => { vi.useRealTimers(); });
function mount() {
  const onVote = vi.fn(), onActive = vi.fn(), onClick = vi.fn();
  function Example() {
    const pinch = useImagePinch(onActive);
    const vote = useVoteGesture(onVote);
    const ref = useCallback((node: HTMLElement | null) => { pinch(node); vote(node); }, [pinch, vote]);
    return <article ref={ref}><button data-vote-side="A" onClick={onClick}><img data-pinch-image alt="A" src="/a.png" /></button><button data-vote-side="B"><img data-pinch-image alt="B" src="/b.png" /></button></article>;
  }
  const view = render(<Example />);
  const a = view.getByAltText('A'), b = view.getByAltText('B');
  vi.spyOn(a, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 200, height: 200, right: 200, bottom: 200 } as DOMRect);
  vi.spyOn(b, 'getBoundingClientRect').mockReturnValue({ left: 200, top: 0, width: 200, height: 200, right: 400, bottom: 200 } as DOMRect);
  return { ...view, a, b, onVote, onActive, onClick };
}
const point = (identifier: number, clientX: number, clientY = 100) => ({ identifier, clientX, clientY });

describe('temporary image pinch', () => {
  it('follows the midpoint, clamps zoom at 3x and never shrinks below normal', () => {
    const start = pinchGeometry(point(1, 50), point(2, 150));
    expect(pinchTransform(start, pinchGeometry(point(1, 0), point(2, 400)))).toEqual({ scale: 3, x: 100, y: 0 });
    expect(pinchTransform(start, pinchGeometry(point(1, 90), point(2, 110))).scale).toBe(1);
  });
  it('zooms only the selected half, cancels a pending vote and swallows the remaining finger and click', () => {
    vi.useFakeTimers();
    const { b, onVote, onActive, onClick, a } = mount();
    fireEvent.touchStart(b, { touches: [point(1, 250)] });
    fireEvent.touchStart(b, { touches: [point(1, 250), point(2, 300)] });
    expect(onActive).toHaveBeenLastCalledWith(true);
    const overlay = document.querySelector('[data-testid="image-pinch-overlay"]')!;
    const photo = overlay.querySelector('img')!;
    expect(photo.src).toContain('/b.png');
    expect(a.style.visibility).toBe('');
    fireEvent.touchMove(b, { touches: [point(1, 200), point(2, 350)] });
    expect(photo.style.transform).toContain('scale(3)');
    fireEvent.touchEnd(b, { touches: [point(1, 200)], changedTouches: [point(2, 350)] });
    expect(photo.style.transform).toContain('scale(1)');
    expect(onActive).toHaveBeenLastCalledWith(true);
    fireEvent.touchEnd(b, { touches: [], changedTouches: [point(1, 200)] });
    fireEvent.click(a.parentElement!, { detail: 1 });
    expect(onActive).toHaveBeenLastCalledWith(false);
    expect(onVote).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
    fireEvent.touchStart(b, { touches: [point(1, 250)] });
    fireEvent.touchEnd(b, { touches: [], changedTouches: [point(1, 250)] });
    expect(onVote).toHaveBeenCalledExactlyOnceWith('B', 'tap');
    act(() => vi.advanceTimersByTime(240));
    expect(document.querySelector('[data-testid="image-pinch-overlay"]')).toBeNull();
    expect(b.style.visibility).toBe('');
  });
  it('leaves a one-finger tap and vertical scrolling untouched', () => {
    const { a, onVote, onActive } = mount();
    fireEvent.touchStart(a, { touches: [point(1, 50)] });
    fireEvent.touchEnd(a, { touches: [], changedTouches: [point(1, 50)] });
    expect(onVote).toHaveBeenCalledExactlyOnceWith('A', 'tap');
    expect(onActive).not.toHaveBeenCalled();
    onVote.mockClear();
    fireEvent.touchStart(a, { touches: [point(1, 50)] });
    const movement = new Event('touchmove', { bubbles: true, cancelable: true });
    Object.assign(movement, { touches: [point(1, 50, 180)] });
    a.dispatchEvent(movement);
    expect(movement.defaultPrevented).toBe(false);
    fireEvent.touchEnd(a, { touches: [], changedTouches: [point(1, 50, 180)] });
    expect(onVote).not.toHaveBeenCalled();
  });
  it('cleans up a cancelled pinch and unmount without retaining zoom', () => {
    const { a, onActive, unmount } = mount();
    fireEvent.touchStart(a, { touches: [point(1, 50), point(2, 100)] });
    fireEvent.touchCancel(a, { touches: [], changedTouches: [] });
    expect(onActive).toHaveBeenLastCalledWith(false);
    unmount();
    expect(document.querySelector('[data-testid="image-pinch-overlay"]')).toBeNull();
    expect(a.style.visibility).toBe('');
  });
});