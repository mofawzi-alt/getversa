import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dropVideo, resetVideoPrefetch, takeVideo, warmVideo } from './videoPrefetch';

const mp4 = () => new Response(new Blob(['video-bytes'], { type: 'video/mp4' }), { status: 200 });
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setTimeout(resolve, 0)); };
let made = 0;
const revoked: string[] = [];

beforeEach(() => {
  made = 0; revoked.length = 0;
  URL.createObjectURL = vi.fn(() => `blob:ready-${++made}`);
  URL.revokeObjectURL = vi.fn((url: string) => { revoked.push(url); });
  Object.defineProperty(navigator, 'connection', { configurable: true, value: undefined });
});
afterEach(() => { resetVideoPrefetch(); vi.unstubAllGlobals(); });

describe('getting the next question video ready', () => {
  it('fetches the original file once and hands the ready copy to the card', async () => {
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => mp4());
    vi.stubGlobal('fetch', fetcher);
    warmVideo('https://x/a.mp4');
    warmVideo('https://x/a.mp4');
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toBe('https://x/a.mp4');
    expect(takeVideo('https://x/a.mp4')?.src).toBe('blob:ready-1');
  });

  it('stops an unfinished fetch when the card arrives first, so the file is not downloaded twice', async () => {
    let signal: AbortSignal | undefined;
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => { signal = init.signal!; return new Promise(() => {}); }));
    warmVideo('https://x/slow.mp4');
    await settle();
    expect(takeVideo('https://x/slow.mp4')).toBeNull();
    expect(signal?.aborted).toBe(true);
  });

  it('never fetches early for people saving data or on a very slow connection', async () => {
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => mp4());
    vi.stubGlobal('fetch', fetcher);
    Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true } });
    warmVideo('https://x/a.mp4');
    Object.defineProperty(navigator, 'connection', { configurable: true, value: { effectiveType: '2g' } });
    warmVideo('https://x/b.mp4');
    await settle();
    expect(fetcher).not.toHaveBeenCalled();
    expect(takeVideo('https://x/a.mp4')).toBeNull();
  });

  it('keeps only a few ready videos: lets go of watched ones first, never one that is playing or the next one up', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => mp4()));
    for (const n of [1, 2]) { warmVideo(`https://x/${n}.mp4`); await settle(); }
    takeVideo('https://x/1.mp4')!.release();
    const playing = takeVideo('https://x/2.mp4')!;
    for (const n of [3, 4, 5, 6]) { warmVideo(`https://x/${n}.mp4`); await settle(); }
    expect(revoked).toEqual(['blob:ready-1']);
    warmVideo('https://x/7.mp4');
    await settle();
    expect(revoked).toEqual(['blob:ready-1', 'blob:ready-7']);
    expect(revoked).not.toContain(playing.src);
    expect(takeVideo('https://x/3.mp4')?.src).toBe('blob:ready-3');
  });

  it('ignores a failed or missing file and lets a copy that will not play be forgotten', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.includes('gone') ? new Response('', { status: 404 }) : mp4())));
    warmVideo('https://x/gone.mp4');
    warmVideo('https://x/ok.mp4');
    await settle();
    expect(takeVideo('https://x/gone.mp4')).toBeNull();
    dropVideo('https://x/ok.mp4');
    expect(takeVideo('https://x/ok.mp4')).toBeNull();
  });
});
