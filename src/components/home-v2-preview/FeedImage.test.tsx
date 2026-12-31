import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FeedImage from './FeedImage';
import { getFeedImageSrc } from '@/lib/pollImages';

const ORIGINAL = 'https://x.supabase.co/storage/v1/object/public/poll-images/a.png';
const LIGHT = 'https://x.supabase.co/storage/v1/render/image/public/poll-images/a.png?width=1600&quality=80';

describe('Home photos', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('asks for a lighter copy that keeps the whole picture, and leaves other photos alone', () => {
    expect(getFeedImageSrc(ORIGINAL)).toBe(LIGHT);
    expect(getFeedImageSrc(ORIGINAL)).not.toContain('height');
    expect(getFeedImageSrc('https://images.example.com/a.jpg')).toBe('https://images.example.com/a.jpg');
  });

  it('fetches a photo only once its card is near the screen, then keeps it', () => {
    let notify: (hit: boolean) => void = () => {};
    vi.stubGlobal('IntersectionObserver', class {
      constructor(cb: (entries: { isIntersecting: boolean }[]) => void) { notify = hit => cb([{ isIntersecting: hit }]); }
      observe() {}
      disconnect() {}
    });
    const { container } = render(<FeedImage src={ORIGINAL} alt="" />);
    const img = container.querySelector('img')!;
    expect(img.getAttribute('src')).toMatch(/^data:image\/gif/);
    act(() => notify(false));
    expect(img.getAttribute('src')).toMatch(/^data:image\/gif/);
    act(() => notify(true));
    expect(img.getAttribute('src')).toBe(LIGHT);
  });

  it('falls back to the original file when the lighter copy fails', () => {
    const { container } = render(<FeedImage src={ORIGINAL} alt="" />);
    const img = container.querySelector('img')!;
    expect(img.getAttribute('src')).toBe(LIGHT);
    fireEvent.error(img);
    expect(img.getAttribute('src')).toBe(ORIGINAL);
  });
});
