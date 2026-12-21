import { describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn() } }));
import { supabase } from '@/integrations/supabase/client';
import { NO_LIKES, createLikeBatcher, createLikeToggler, fetchPollLikes, isLikeableId, type PollLike } from './pollLikes';

const ID = (n: number) => `20000000-0000-0000-0000-00000000000${n}`;
const deferred = <T,>() => { let resolve!: (v: T) => void, reject!: (e: unknown) => void; const promise = new Promise<T>((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const flush = () => new Promise(r => setTimeout(r, 0));

function harness(start: PollLike) {
  let shown = start;
  const calls: { liked: boolean; done: ReturnType<typeof deferred<PollLike>> }[] = [];
  const onError = vi.fn();
  const toggler = createLikeToggler((_id, liked) => { const done = deferred<PollLike>(); calls.push({ liked, done }); return done.promise; });
  const tap = () => toggler.toggle({ key: 'k', pollId: ID(1), read: () => shown, write: v => { shown = v; }, onError });
  return { tap, calls, onError, get shown() { return shown; } };
}

describe('likes are read once per screen of questions', () => {
  it('sends one request for every card that asks at the same moment', async () => {
    const fetcher = vi.fn(async () => new Map([[ID(1), { count: 4, liked: true }]]));
    const batcher = createLikeBatcher(fetcher, 0);
    const results = await Promise.all([batcher.load(ID(1)), batcher.load(ID(2)), batcher.load(ID(3)), batcher.load(ID(1))]);
    expect(fetcher).toHaveBeenCalledExactlyOnceWith([ID(1), ID(2), ID(3)]);
    expect(results).toEqual([{ count: 4, liked: true }, NO_LIKES, NO_LIKES, { count: 4, liked: true }]);
  });
  it('never asks the server about example or live cards without a stored id', async () => {
    expect(isLikeableId('preview-1')).toBe(false);
    expect(await fetchPollLikes(['preview-1', ''])).toEqual(new Map());
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
});

describe('like state stays correct under quick taps and failures', () => {
  it('shows the like at once and keeps the server count when saved', async () => {
    const h = harness({ count: 2, liked: false });
    h.tap();
    expect(h.shown).toEqual({ count: 3, liked: true });
    h.calls[0].done.resolve({ count: 7, liked: true });   // other people liked meanwhile
    await flush();
    expect(h.shown).toEqual({ count: 7, liked: true });
  });
  it('five quick taps send one save at a time and end on the last tap without drifting', async () => {
    const h = harness({ count: 2, liked: false });
    for (let i = 0; i < 5; i++) h.tap();
    expect(h.calls).toHaveLength(1);
    expect(h.shown).toEqual({ count: 3, liked: true });   // odd number of taps = liked, counted once
    h.calls[0].done.resolve({ count: 3, liked: true });
    await flush();
    expect(h.calls).toHaveLength(1);
    expect(h.shown).toEqual({ count: 3, liked: true });
  });
  it('a like then unlike while saving sends the final state afterwards', async () => {
    const h = harness({ count: 2, liked: false });
    h.tap(); h.tap();
    expect(h.shown).toEqual({ count: 2, liked: false });
    h.calls[0].done.resolve({ count: 3, liked: true });
    await flush();
    expect(h.calls.map(c => c.liked)).toEqual([true, false]);
    h.calls[1].done.resolve({ count: 2, liked: false });
    await flush();
    expect(h.shown).toEqual({ count: 2, liked: false });
  });
  it('a failed save puts back the last confirmed state and reports it once', async () => {
    const h = harness({ count: 2, liked: false });
    h.tap();
    h.calls[0].done.reject(new Error('offline'));
    await flush();
    expect(h.shown).toEqual({ count: 2, liked: false });
    expect(h.onError).toHaveBeenCalledTimes(1);
    h.tap();                                               // and the next tap starts cleanly
    expect(h.shown).toEqual({ count: 3, liked: true });
  });
  it('never shows a negative count', () => {
    const h = harness({ count: 0, liked: true });
    h.tap();
    expect(h.shown).toEqual({ count: 0, liked: false });
  });
});
