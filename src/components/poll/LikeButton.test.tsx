import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mocks = vi.hoisted(() => ({ user: null as null | { id: string }, navigate: vi.fn(), rpc: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('@/hooks/useT', () => ({ useT: () => ({ t: (s: string) => s, lang: 'en' }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock('react-router-dom', async original => ({ ...(await original<typeof import('react-router-dom')>()), useNavigate: () => mocks.navigate }));
import LikeButton from './LikeButton';

const A = '20000000-0000-0000-0000-000000000001', B = '20000000-0000-0000-0000-000000000002';
const mount = (ids: string[], onCard = vi.fn()) => ({ onCard, ...render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
  <div onClick={onCard} onPointerDown={onCard}>{ids.map(id => <LikeButton key={id} pollId={id} />)}</div>
</QueryClientProvider></MemoryRouter>) });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user = null;
  mocks.rpc.mockImplementation(async (name: string, args: any) => name === 'get_poll_likes'
    ? { data: [{ poll_id: A, like_count: 3, liked: false }], error: null }
    : { data: [{ like_count: args.p_liked ? 4 : 3, liked: args.p_liked }], error: null });
});

describe('Like button', () => {
  it('reads two cards with one request, shows the count and hides it at zero', async () => {
    const view = mount([A, B]);
    await waitFor(() => expect(view.getAllByTestId('like-count')).toHaveLength(1));
    expect(view.getByTestId('like-count').textContent).toBe('3');
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('get_poll_likes', { p_poll_ids: [A, B] });
  });
  it('sends a signed-out visitor to Join and saves nothing', async () => {
    const view = mount([A]);
    await waitFor(() => view.getByTestId('like-count'));
    fireEvent.click(view.getByTestId('like-button'));
    expect(mocks.navigate).toHaveBeenCalledWith('/auth?mode=signup');
    expect(mocks.rpc).not.toHaveBeenCalledWith('set_poll_like', expect.anything());
  });
  it('likes and unlikes for a member without touching the card underneath', async () => {
    mocks.user = { id: 'u1' };
    const view = mount([A]);
    await waitFor(() => view.getByTestId('like-count'));
    const button = view.getByTestId('like-button');
    fireEvent.pointerDown(button);
    fireEvent.click(button);
    await waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('true'));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('set_poll_like', { p_poll_id: A, p_liked: true }));
    await waitFor(() => expect(view.getByTestId('like-count').textContent).toBe('4'));
    fireEvent.click(button);
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('set_poll_like', { p_poll_id: A, p_liked: false }));
    await waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('false'));
    expect(view.onCard).not.toHaveBeenCalled();
  });
  it('shows nothing on a card without a stored question', () => {
    const view = mount(['preview-1']);
    expect(view.queryByTestId('like-button')).toBeNull();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
