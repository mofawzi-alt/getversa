import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode } from 'react';
const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
import { useVisiblePickResult } from './useVisiblePickResult';
import { TALLY_EVENT } from '@/lib/guestResultTally';
const id = '20000000-0000-0000-0000-000000000001';
function wrapper({ children }: { children: ReactNode }) { return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>; }
describe('live result refresh', () => {
  it('uses shared guest counts once, refreshes on a saved pick and unlocks only at ten member votes', async () => {
    rpc.mockResolvedValueOnce({ data: [{ real_a: 1, real_b: 1, guest_a: 1, guest_b: 0 }] });
    const view = renderHook(() => useVisiblePickResult(id, 1, 1, 'A', true), { wrapper });
    await waitFor(() => expect(view.result.current?.visibleTotal).toBe(3));
    expect(view.result.current?.votesA).toBe(2);
    rpc.mockResolvedValueOnce({ data: [{ real_a: 7, real_b: 3, guest_a: 0, guest_b: 0 }] });
    window.dispatchEvent(new CustomEvent(TALLY_EVENT, { detail: id }));
    await waitFor(() => expect(view.result.current?.mode).toBe('full'));
    expect(view.result.current?.total).toBe(10);
    view.unmount();
  });
});
