import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PullToRefresh from './PullToRefresh';

afterEach(cleanup);
const point = (x: number, y: number) => ({ clientX: x, clientY: y });
function setup(scrollY = 0) {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: scrollY });
  const refresh = vi.fn().mockResolvedValue(undefined);
  render(<PullToRefresh onRefresh={refresh}><p data-testid="surface">Feed</p><button>Option</button></PullToRefresh>);
  return { refresh, surface: screen.getByTestId('surface') };
}
function pull(surface: HTMLElement, dx = 0, dy = 200) {
  fireEvent.touchStart(surface, { touches: [point(100, 100)] });
  fireEvent.touchMove(surface, { touches: [point(100, 103)] });
  fireEvent.touchMove(surface, { touches: [point(100 + dx, 100 + dy)] });
  fireEvent.touchEnd(surface, { touches: [] });
}
describe('pull-down refresh', () => {
  it('refreshes once on lift after a downward pull, including small initial movement', async () => {
    const { refresh, surface } = setup();
    fireEvent.touchStart(surface, { touches: [point(100, 100)] });
    fireEvent.touchMove(surface, { touches: [point(100, 103)] });
    fireEvent.touchMove(surface, { touches: [point(100, 300)] });
    await act(async () => { fireEvent.touchEnd(surface, { touches: [] }); });
    expect(refresh).toHaveBeenCalledTimes(1);
  });
  it('does not refresh away from the top', () => {
    const { refresh, surface } = setup(100);
    pull(surface);
    expect(refresh).not.toHaveBeenCalled();
  });
  it('does not refresh on a sideways swipe', () => {
    const { refresh, surface } = setup();
    pull(surface, 200, 20);
    expect(refresh).not.toHaveBeenCalled();
  });
  it('leaves option touches alone', () => {
    const { refresh } = setup();
    pull(screen.getByRole('button', { name: 'Option' }));
    expect(refresh).not.toHaveBeenCalled();
  });
  it('does not refresh on a short pull', () => {
    const { refresh, surface } = setup();
    pull(surface, 0, 80);
    expect(refresh).not.toHaveBeenCalled();
  });
  it('cancels when a second finger joins', () => {
    const { refresh, surface } = setup();
    fireEvent.touchStart(surface, { touches: [point(100, 100)] });
    fireEvent.touchMove(surface, { touches: [point(100, 300)] });
    fireEvent.touchMove(surface, { touches: [point(100, 300), point(150, 300)] });
    fireEvent.touchEnd(surface, { touches: [] });
    expect(refresh).not.toHaveBeenCalled();
  });
});