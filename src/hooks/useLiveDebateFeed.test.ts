import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ query: {} as any, requests: [] as any[], from: vi.fn(), rpc: vi.fn() }));
vi.mock('@tanstack/react-query', () => ({ useInfiniteQuery: (options: any) => { mocks.query = options; return options; }, useQueryClient: () => ({ fetchQuery: (options: any) => options.queryFn() }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mocks.from, rpc: mocks.rpc } }));
import { useLiveDebateFeed } from './useLiveDebateFeed';
import { VIDEO_TEST_IDS, VIDEO_TEST_START } from '@/lib/homeVideoTest';

describe('Home V2 newly published questions', () => {
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-01-01T00:00:00Z'));
    mocks.requests = [];
    mocks.rpc.mockClear();
    // The priority list is unavailable unless a test supplies it: the feed must then keep its weighted order.
    mocks.rpc.mockImplementation((name: string) => Promise.resolve(name === 'get_home_feed_candidates' ? { data: null, error: new Error('unavailable') } : { data: [] }));
    mocks.from.mockImplementation(() => {
      const request: any = { orders: [], filters: [] };
      mocks.requests.push(request);
      const chain: any = {};
      for (const method of ['select', 'eq', 'ilike', 'or', 'gte', 'order', 'range', 'limit', 'in']) {
        chain[method] = (...args: any[]) => {
          request.filters.push([method, ...args]);
          if (method === 'order') request.orders.push(args[0]);
          return chain;
        };
      }
      chain.then = (resolve: any) => Promise.resolve({ data: request.filters.some((f: any[]) => f[0] === 'in' && f[2]?.[0] === VIDEO_TEST_IDS[0])
        ? VIDEO_TEST_IDS.map(id => ({ id })) : request.orders[0] === 'created_at'
        ? [{ id: 'new-low-weight', weight_score: 0 }, { id: 'older-0', weight_score: 100 }]
        : Array.from({ length: 40 }, (_, i) => ({ id: `older-${i}`, weight_score: 100 })), error: null }).then(resolve);
      return chain;
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('loads all three named video questions on the first Home page during the test only', async () => {
    vi.mocked(Date.now).mockReturnValue(VIDEO_TEST_START);
    useLiveDebateFeed(true, true);
    const page = await mocks.query.queryFn({ pageParam: 0 });
    expect(page.polls.slice(0, 3).map((p: any) => p.id)).toEqual([...VIDEO_TEST_IDS]);
    const videoRequest = mocks.requests.find(r => r.filters.some((f: any[]) => f[0] === 'in' && f[2]?.[0] === VIDEO_TEST_IDS[0]));
    expect(videoRequest.filters).toContainEqual(['eq', 'is_active', true]);
    expect(videoRequest.filters.some((f: any[]) => f[0] === 'or' && f[1].startsWith('starts_at.is.null'))).toBe(true);
    expect(videoRequest.filters.some((f: any[]) => f[0] === 'or' && f[1].startsWith('ends_at.is.null'))).toBe(true);
    expect(new Set(page.polls.map((p: any) => p.id)).size).toBe(page.polls.length);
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

  it('orders the main Home feed by the approved priority list and asks only for those questions', async () => {
    const recent = new Date(Date.now() - 86400000).toISOString();
    const old = new Date(Date.now() - 90 * 86400000).toISOString();
    mocks.rpc.mockImplementation((name: string) => Promise.resolve(name === 'get_home_feed_candidates'
      ? { data: [{ poll_id: 'older-1', real_votes: 6, released_at: old }, { poll_id: 'older-2', real_votes: 9, released_at: old }, { poll_id: 'stale', real_votes: 2, released_at: old }, { poll_id: 'older-3', real_votes: 0, released_at: recent }], error: null }
      : { data: [] }));
    useLiveDebateFeed(true, true);
    const page = await mocks.query.queryFn({ pageParam: 0 });
    const main = mocks.requests.find(r => r.filters.some((f: any[]) => f[0] === 'in'));
    expect(main.filters).toContainEqual(['in', 'id', ['older-2', 'older-1', 'older-3']]);
    expect(main.filters).toContainEqual(['eq', 'is_active', true]);
    expect(page.nextPage).toBeUndefined();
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

  it('continues category pagination through a page containing only expired questions', async () => {
    mocks.from.mockImplementation(() => {
      const chain: any = {};
      for (const method of ['select', 'eq', 'ilike', 'or', 'order', 'range']) chain[method] = () => chain;
      chain.then = (resolve: any) => Promise.resolve({ data: Array.from({ length: 40 }, (_, i) => ({ id: String(i), ends_at: '2020-01-01T00:00:00Z' })), error: null }).then(resolve);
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
    mocks.rpc.mockClear();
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

  it('keeps video questions in the feed', async () => {
    mocks.from.mockImplementation(() => {
      const chain: any = {};
      for (const method of ['select', 'eq', 'ilike', 'or', 'order', 'range']) chain[method] = () => chain;
      chain.then = (resolve: any) => Promise.resolve({ data: [{ id: 'full', video_url: 'https://x/full.mp4', image_a_url: '/a.jpg', image_b_url: '/b.jpg' }, { id: 'old', image_a_url: '/video.mp4', image_b_url: '/b.jpg' }], error: null }).then(resolve);
      return chain;
    });
    useLiveDebateFeed(true, false, 'Money');
    const page = await mocks.query.queryFn({ pageParam: 0 });
    expect(page.polls.map((p: any) => p.id)).toEqual(['full', 'old']);
  });
});
