import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mocks = vi.hoisted(() => ({ user: null as null | { id: string }, navigate: vi.fn(), rpc: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('@/hooks/useT', () => ({ useT: () => ({ t: (s: string) => s, lang: 'en' }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock('react-router-dom', async original => ({ ...(await original<typeof import('react-router-dom')>()), useNavigate: () => mocks.navigate }));
import RepostButton from './RepostButton';

const A = '20000000-0000-0000-0000-000000000001', B = '20000000-0000-0000-0000-000000000002';
const mount = (ids: string[], onCard = vi.fn()) => ({ onCard, ...render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
  <div onClick={onCard} onPointerDown={onCard}>{ids.map(id => <RepostButton key={id} pollId={id} />)}</div>
</QueryClientProvider></MemoryRouter>) });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user = null;
  mocks.rpc.mockImplementation(async (name: string, args: any) => name === 'get_poll_reposts'
    ? { data: [{ poll_id: A, repost_count: 2, reposted: false }], error: null }
    : { data: [{ repost_count: args.p_reposted ? 3 : 2, reposted: args.p_reposted }], error: null });
});

describe('Repost button', () => {
  it('shows the genuine count from one request and nothing at zero', async () => {
    const view = mount([A, B]);
    await waitFor(() => expect(view.getAllByTestId('repost-count')).toHaveLength(1));
    expect(view.getByTestId('repost-count').textContent).toBe('2');
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('get_poll_reposts', { p_poll_ids: [A, B] });
  });
  it('sends a signed-out visitor to Join and saves nothing', async () => {
    const view = mount([A]);
    await waitFor(() => view.getByTestId('repost-count'));
    fireEvent.click(view.getByTestId('repost-button'));
    expect(mocks.navigate).toHaveBeenCalledWith('/auth?mode=signup');
    expect(mocks.rpc).not.toHaveBeenCalledWith('set_poll_repost', expect.anything());
  });
  it('reposts and undoes with one tap each, without answering the question underneath', async () => {
    mocks.user = { id: 'u1' };
    const view = mount([A]);
    await waitFor(() => view.getByTestId('repost-count'));
    const button = view.getByTestId('repost-button');
    fireEvent.pointerDown(button);
    fireEvent.click(button);
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('set_poll_repost', { p_poll_id: A, p_reposted: true }));
    await waitFor(() => expect(view.getByTestId('repost-count').textContent).toBe('3'));
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button);
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('set_poll_repost', { p_poll_id: A, p_reposted: false }));
    await waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('false'));
    expect(view.onCard).not.toHaveBeenCalled();
  });
});
