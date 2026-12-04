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
      for (const method of ['select', 'eq', 'or', 'gte', 'order', 'range', 'limit']) {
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
});