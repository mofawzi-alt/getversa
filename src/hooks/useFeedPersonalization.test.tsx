import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const state = vi.hoisted(() => ({ user: { id: 'u1' } as { id: string } | null, choices: 30, holdout: false, rpc: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: state.user, profile: { category_interests: [] } }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (name: string, args?: unknown) => state.rpc(name, args) } }));
import { useFeedPersonalization } from './useFeedPersonalization';

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>;
const ids = ['m1', 'f1', 'm2', 'f2', 'm3', 'f3'];

beforeEach(() => {
  state.user = { id: 'u1' };
  state.choices = 30;
  state.holdout = false;
  state.rpc.mockReset();
  state.rpc.mockImplementation(async (name: string) => {
    if (name === 'get_my_feed_taste') return { data: { choices: state.choices, holdout: state.holdout, categories: [{ category: 'Food', answered: 20, liked: 3, skipped: 0 }], dimensions: [] }, error: null };
    if (name === 'get_home_feed_signals') return { data: Object.fromEntries(ids.map(id => [id, { category: id.startsWith('f') ? 'Food' : 'Money', shared: false, dimensions: [] }])), error: null };
    return { data: null, error: null };
  });
});

describe('useFeedPersonalization', () => {
  it('arranges the feed for a member with 20+ choices', async () => {
    const { result } = renderHook(() => useFeedPersonalization(), { wrapper });
    await waitFor(() => expect(result.current.active).toBe(true));
    // First slot is everyone's next question, the next two are the member's matches.
    expect(result.current.arrange(ids, id => id).slice(0, 3)).toEqual(['m1', 'f1', 'f2']);
  });

  it('leaves a member under 20 choices on the normal order', async () => {
    state.choices = 19;
    const { result } = renderHook(() => useFeedPersonalization(), { wrapper });
    await waitFor(() => expect(result.current.settled).toBe(true));
    expect(result.current.active).toBe(false);
    expect(result.current.arrange(ids, id => id)).toEqual(ids);
  });

  it('leaves a comparison-group member on the normal order', async () => {
    state.holdout = true;
    const { result } = renderHook(() => useFeedPersonalization(), { wrapper });
    await waitFor(() => expect(result.current.settled).toBe(true));
    expect(result.current.active).toBe(false);
    expect(result.current.arrange(ids, id => id)).toEqual(ids);
  });

  it('reads nothing and changes nothing for a guest', () => {
    state.user = null;
    const { result } = renderHook(() => useFeedPersonalization(), { wrapper });
    expect(result.current).toMatchObject({ active: false, settled: true });
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it('falls back to the normal order when the taste cannot be read', async () => {
    state.rpc.mockImplementation(async () => ({ data: null, error: new Error('down') }));
    const { result } = renderHook(() => useFeedPersonalization(), { wrapper });
    await waitFor(() => expect(result.current.settled).toBe(true), { timeout: 4000 });
    expect(result.current.active).toBe(false);
  });
});
