import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ query: {} as any, requests: [] as any[], from: vi.fn(), rpc: vi.fn() }));
vi.mock('@tanstack/react-query', () => ({ useInfiniteQuery: (options: any) => { mocks.query = options; return options; } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mocks.from, rpc: mocks.rpc } }));
import { useLiveDebateFeed } from './useLiveDebateFeed';

describe('Home V2 newly published questions', () => {
  beforeEach(() => {
    mocks.requests = [];
    mocks.rpc.mockResolvedValue({ data: [] });
    mocks.from.mockImplementation(() => {
      const request: any = { orders: [], filters: [] };
      mocks.requests.push(request);
      const chain: any = {};
      for (const method of ['select', 'eq', 'ilike', 'or', 'gte', 'order', 'range', 'limit']) {
        chain[method] = (...args: any[]) => {
          request.filters.push([method, ...args]);
          if (method === 'order') request.orders.push(args[0]);
          return chain;
        };
      }
      chain.then = (resolve: any) => Promise.resolve({ data: request.orders[0] === 'created_at'
        ? [{ id: 'new-low-weight', weight_score: 0 }, { id: 'older-0', weight_score: 100 }]
        : Array.from({ length: 40 }, (_, i) => ({ id: `older-${i}`, weight_score: 100 })), error: null }).then(resolve);
      return chain;
    });
  });

  it('includes new low-weight questions ahead of the first 40 weighted questions without duplicates', async () => {
    useLiveDebateFeed(true, true);
    const page = await mocks.query.queryFn({ pageParam: 0 });
    expect(page.polls[0].id).toBe('new-low-weight');
    expect(page.polls).toHaveLength(41);
    expect(page.nextPage).toBe(1);
    const fresh = mocks.requests.find(r => r.orders[0] === 'created_at');
    expect(fresh.filters).toContainEqual(['eq', 'is_active', true]);
    expect(fresh.filters.some((f: any[]) => f[0] === 'or' && f[1].startsWith('starts_at.is.null'))).toBe(true);
    expect(mocks.query.refetchInterval).toBe(30_000);
  });

  it('retrieves the selected category directly on every page, independently of Home', async () => {
    useLiveDebateFeed(true, false, 'Education');
    expect(mocks.query.queryKey).toEqual(['live-debate-feed-infinite', 'home-v2-category', 'Education']);
    const first = await mocks.query.queryFn({ pageParam: 0 });
    expect(first.nextPage).toBe(1);
    await mocks.query.queryFn({ pageParam: 1 });
    expect(mocks.requests).toHaveLength(2);
    expect(mocks.requests[0].filters).toContainEqual(['ilike', 'category', 'Education']);
    expect(mocks.requests[1].filters).toContainEqual(['ilike', 'category', 'Education']);
    expect(mocks.requests[1].filters).toContainEqual(['range', 40, 79]);
  });

  it('continues category pagination through a page containing only excluded videos', async () => {
    mocks.from.mockImplementation(() => {
      const chain: any = {};
      for (const method of ['select', 'eq', 'ilike', 'or', 'order', 'range']) chain[method] = () => chain;
      chain.then = (resolve: any) => Promise.resolve({ data: Array.from({ length: 40 }, (_, i) => ({ id: String(i), image_a_url: '/video.mp4' })), error: null }).then(resolve);
      return chain;
    });
    useLiveDebateFeed(true, false, 'Money');
    const page = await mocks.query.queryFn({ pageParam: 0 });
    expect(page.polls).toEqual([]);
    expect(page.nextPage).toBe(1);
  });

  it('finishes an empty published category without inventing questions', async () => {
    mocks.from.mockImplementation(() => {
      const chain: any = {};
      for (const method of ['select', 'eq', 'ilike', 'or', 'order', 'range']) chain[method] = () => chain;
      chain.then = (resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve);
      return chain;
    });
    useLiveDebateFeed(true, false, 'Education');
    const page = await mocks.query.queryFn({ pageParam: 0 });
    expect(page.polls).toEqual([]);
    expect(page.nextPage).toBeUndefined();
  });

  it('loads an editorial collection from its linked questions, published and unexpired only, newest release first', async () => {
    mocks.from.mockImplementation((table: string) => {
      const request: any = { table, filters: [] };
      mocks.requests.push(request);
      const chain: any = {};
      for (const method of ['select', 'eq', 'ilike', 'or', 'order', 'range']) chain[method] = (...args: any[]) => { request.filters.push([method, ...args]); return chain; };
      chain.then = (resolve: any) => Promise.resolve({ data: [{ poll: { id: 'newest', category: 'Food' } }, { poll: { id: 'older', category: 'Entertainment' } }], error: null }).then(resolve);
      return chain;
    });
    useLiveDebateFeed(true, false, undefined, 'ramadan-id');
    expect(mocks.query.queryKey).toEqual(['live-debate-feed-infinite', 'home-v2-collection', 'ramadan-id']);
    const page = await mocks.query.queryFn({ pageParam: 0 });
    // Same question rows and IDs, in the order the server returned them.
    expect(page.polls.map((p: any) => p.id)).toEqual(['newest', 'older']);
    const links = mocks.requests.find(r => r.table === 'campaign_polls');
    expect(links.filters).toContainEqual(['eq', 'campaign_id', 'ramadan-id']);
    expect(links.filters).toContainEqual(['eq', 'poll.is_active', true]);
    expect(links.filters.some((f: any[]) => f[0] === 'or' && f[1].startsWith('starts_at.is.null,starts_at.lte.'))).toBe(true);
    expect(links.filters.some((f: any[]) => f[0] === 'or' && f[1].startsWith('ends_at.is.null,ends_at.gt.'))).toBe(true);
    expect(links.filters).toContainEqual(['order', 'poll(starts_at)', { ascending: false, nullsFirst: false }]);
  });

  it('preserves the classic feed and pagination behavior', async () => {
    useLiveDebateFeed(true);
    const page = await mocks.query.queryFn({ pageParam: 0 });
    expect(mocks.query.queryKey).toEqual(['live-debate-feed-infinite']);
    expect(mocks.requests).toHaveLength(1);
    expect(page.polls).toHaveLength(40);
    useLiveDebateFeed(true, true);
    mocks.requests = [];
    await mocks.query.queryFn({ pageParam: 1 });
    expect(mocks.requests).toHaveLength(1);
  });

  it('reports genuine totals only, never starter-inflated ones', async () => {
    mocks.rpc.mockImplementation((name: string) => Promise.resolve(name === 'get_genuine_poll_counts'
      ? { data: [{ poll_id: 'older-0', real_votes_a: 3, real_votes_b: 1 }] }
      : { data: [{ poll_id: 'older-0', total_votes: 1004, votes_a: 503, votes_b: 501 }] }));
    useLiveDebateFeed(true);
    const page = await mocks.query.queryFn({ pageParam: 0 });
    expect(mocks.rpc.mock.calls.every(([name]: [string]) => name === 'get_genuine_poll_counts')).toBe(true);
    expect(page.polls.find((p: any) => p.id === 'older-0')).toMatchObject({ totalVotes: 4, votesA: 3, votesB: 1, percentA: 75, percentB: 25 });
    expect(page.polls.find((p: any) => p.id === 'older-1')).toMatchObject({ totalVotes: 0, percentA: 50, percentB: 50 });
  });
});
