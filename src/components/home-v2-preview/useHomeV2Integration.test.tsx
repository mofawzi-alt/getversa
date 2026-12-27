import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const mocks = vi.hoisted(() => ({ auth: { user: null, profile: null, isAdmin: false, loading: false } as any,
  feed: vi.fn(), from: vi.fn(), insert: vi.fn(), navigate: vi.fn(), migrate: vi.fn(), rpc: vi.fn(),
  creditsRefetch: vi.fn(), voteCount: 0 }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/hooks/useLiveDebateFeed', () => ({ useLiveDebateFeed: mocks.feed }));
vi.mock('@/hooks/useFriendsOnPolls', () => ({ useFriendsOnPolls: () => ({ data: {} }) }));
vi.mock('@/hooks/useAskCredits', () => ({ useAskCredits: () => ({ data: 0, refetch: mocks.creditsRefetch }) }));
vi.mock('@/hooks/useT', () => ({ useT: () => ({ t: (key: string) => key }) }));
vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('@/lib/guestVoteMigration', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/guestVoteMigration')>(), migrateGuestVotesToUser: mocks.migrate,
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mocks.from, rpc: mocks.rpc } }));
vi.mock('@/lib/genuineCounts', () => ({ fetchGenuineCounts: vi.fn().mockResolvedValue([]), fetchGenuineWindowCounts: vi.fn().mockResolvedValue([]) }));
import { useHomeV2Integration } from './useHomeV2Integration';

const sourcePolls = Array.from({ length: 7 }, (_, i) => ({ id: `poll-${i}`, question: `Question ${i}`,
  option_a: 'A', option_b: 'B', image_a_url: '/a.png', image_b_url: '/b.png', category: 'Lifestyle',
  target_country: i === 0 ? 'Egypt' : 'UAE' }));
function mount(enableUnlockProgress = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(() => useHomeV2Integration(null, null, enableUnlockProgress), { wrapper });
}

describe('Home V2 guest access', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    mocks.auth = { user: null, profile: null, isAdmin: false, loading: false };
    mocks.migrate.mockResolvedValue(0);
    mocks.voteCount = 4;
    mocks.insert.mockImplementation(async () => { mocks.voteCount += 1; return { error: null }; });
    mocks.creditsRefetch.mockResolvedValue({ data: 0 });
    mocks.rpc.mockResolvedValue({ data: [], error: null });
    mocks.feed.mockReturnValue({ data: { pages: [{ polls: sourcePolls }] }, isLoading: false });
    mocks.from.mockImplementation((table: string) => {
      const chain: any = {};
      let selectOptions: any;
      for (const method of ['in', 'eq', 'gt', 'order', 'limit', 'maybeSingle']) chain[method] = () => chain;
      chain.select = (_columns: string, options?: unknown) => { selectOptions = options; return chain; };
      chain.insert = mocks.insert;
      chain.then = (resolve: any, reject: any) => Promise.resolve(table === 'votes' && selectOptions?.head
        ? { data: null, count: mocks.voteCount, error: null }
        : table === 'users' ? { data: { current_streak: 0 }, error: null }
          : { data: [], error: null }).then(resolve, reject);
      return chain;
    });
  });

  it('enables the real feed for signed-out guests and does not guess their market or demographics', async () => {
    mocks.feed.mockReturnValue({ data: { pages: [{ polls: [...sourcePolls,
      { ...sourcePolls[0], id: 'targeted', target_gender: 'Female' },
      { ...sourcePolls[0], id: 'age-targeted', target_age_range: '25-34' },
      { ...sourcePolls[0], id: 'example', tags: ['home-v2-example'] }] }] }, isLoading: false });
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(() => expect(mocks.feed).toHaveBeenCalledWith(true, true, undefined, undefined, expect.any(Function), expect.any(Function)));
    expect(result.current.polls.map(p => p.id)).toEqual(sourcePolls.map(p => p.id));
    expect(result.current.dropIds).toEqual([]);
    expect(mocks.migrate).not.toHaveBeenCalled();
  });

  it('persists five guest choices, prevents duplicates, saves the sixth before Sign Up and saves nothing after it, without awarding credits or writing votes', async () => {
    const { result, unmount } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    for (let i = 0; i < 5; i++) {
      let unlock: unknown;
      await act(async () => { unlock = await result.current.vote(`poll-${i}`, 'A'); });
      expect(unlock).toBeNull();
    }
    await act(async () => { await result.current.vote('poll-0', 'B'); });
    expect(localStorage.getItem('versa_guest_votes')).toBe('5');
    expect(JSON.parse(localStorage.getItem('versa_guest_voted_polls') || '[]')).toHaveLength(5);
    expect(JSON.parse(localStorage.getItem('versa_guest_votes_data') || '[]')[0]).toEqual({ pollId: 'poll-0', choice: 'A', category: 'Lifestyle' });
    expect(result.current.votes['poll-0']).toBe('A');
    await act(async () => { await result.current.vote('poll-5', 'B'); });
    expect(mocks.navigate).toHaveBeenCalledWith('/auth?mode=signup&reason=vote');
    expect(sessionStorage.getItem('versa_vote_intent')).toBe('poll-5');
    expect(JSON.parse(localStorage.getItem('versa_guest_votes_data') || '[]')[5]).toEqual({ pollId: 'poll-5', choice: 'B', category: 'Lifestyle' });
    await act(async () => { await result.current.vote('poll-6', 'A'); });
    expect(mocks.navigate).toHaveBeenCalledTimes(2);
    expect(JSON.parse(localStorage.getItem('versa_guest_votes_data') || '[]')).toHaveLength(6);
    expect(result.current.votes['poll-5']).toBeUndefined();
    expect(result.current.award).toBe(0);
    expect(result.current.polls[0].votes).toBe(0);
    expect(mocks.insert).not.toHaveBeenCalled();
    unmount();
    const restored = mount();
    await waitFor(() => expect(restored.result.current.votes['poll-0']).toBe('A'));
  });

  it('returns the exact before/after progress for /home while the ordinary preview path does not request unlock progress', async () => {
    mocks.auth = { user: { id: 'member' }, profile: { country: 'Egypt', gender: 'Female', age_range: '25-34', city: 'Cairo' }, isAdmin: false, loading: false };
    const clientModule = await import('@/integrations/supabase/client');
    const channel: any = { on: () => channel, subscribe: () => channel };
    Object.assign(clientModule.supabase, { channel: () => channel, removeChannel: vi.fn() });

    const regular = mount();
    await waitFor(() => expect(regular.result.current.loading).toBe(false));
    await act(async () => { await regular.result.current.vote('poll-0', 'A'); });
    expect(mocks.rpc).not.toHaveBeenCalledWith('get_user_voting_traits', expect.anything());
    regular.unmount();

    mocks.voteCount = 4;
    const home = mount(true);
    await waitFor(() => expect(home.result.current.loading).toBe(false));
    let progress: any;
    await act(async () => { progress = await home.result.current.vote('poll-0', 'A'); });
    expect(progress).toEqual({ previousVotes: 4, votes: 5, previousStreak: 0, streak: 0, traitTag: undefined, traitCount: undefined, includeIdentity: true });
    home.unmount();
  });

  it('still waits for authentication and keeps member market targeting and existing guest migration', async () => {
    mocks.auth.loading = true;
    const guest = mount();
    expect(mocks.feed).toHaveBeenCalledWith(false, true, undefined, undefined, expect.any(Function), expect.any(Function));
    guest.unmount();
    mocks.auth = { user: { id: 'member' }, profile: { country: 'Egypt' }, isAdmin: false, loading: false };
    // The realtime subscription contract is not relevant to this guest regression.
    const clientModule = await import('@/integrations/supabase/client');
    const channel: any = { on: () => channel, subscribe: () => channel };
    Object.assign(clientModule.supabase, { channel: () => channel, removeChannel: vi.fn() });
    const { result } = mount();
    expect(result.current.polls.map(p => p.id)).toEqual(['poll-0']);
    await waitFor(() => expect(mocks.migrate).toHaveBeenCalledWith('member', mocks.auth.profile));
  });

  it('shows a full-card video with the question and options on top, and option videos side by side, with photos as their stills', async () => {
    mocks.feed.mockReturnValue({ data: { pages: [{ polls: [
      { ...sourcePolls[0], id: 'full', presentation_style: 'type', video_url: 'https://x/full.mp4', video_poster_url: 'https://x/still.jpg', video_a_url: 'https://x/ignored.mp4' },
      { ...sourcePolls[0], id: 'sides', video_b_url: 'https://x/b.mp4' },
      { ...sourcePolls[0], id: 'photo' }] }] }, isLoading: false });
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    const [full, sides, photo] = ['full', 'sides', 'photo'].map(id => result.current.polls.find(p => p.id === id)!);
    expect(full).toMatchObject({ format: 'video', video: 'https://x/full.mp4', heroImage: 'https://x/still.jpg', imageA: '/a.png', imageB: '/b.png' });
    expect(full.videoA).toBeUndefined();
    expect(sides).toMatchObject({ format: 'compare', videoB: 'https://x/b.mp4', imageB: '/b.png' });
    expect(sides.video).toBeUndefined();
    expect(photo).toMatchObject({ heroImage: '/a.png', imageA: '/a.png', imageB: '/b.png' });
    expect(photo.video ?? photo.videoA ?? photo.videoB).toBeUndefined();
  });
});
