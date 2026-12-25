import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), user: { id: 'member' } as { id: string } | null }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mocks.rpc } }));
import DemographicTeaser from './DemographicTeaser';
import { previewPolls } from './previewData';
function mount(votes: number) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><DemographicTeaser poll={{ ...previewPolls[0], id: 'poll', sourceKind: 'poll', evidenceKind: 'recorded', votes, optionA: { en: 'Feteer', ar: 'فطير' }, optionB: { en: 'Koshary', ar: 'كشري' } }} lang="en" t={(key, vars) => key.replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k]))} /></QueryClientProvider>);
}
beforeEach(() => { mocks.user = { id: 'member' }; mocks.rpc.mockReset(); });
describe('consumer demographic display', () => {
  it('shows no demographic hint below twenty votes', () => {
    const view = mount(19);
    expect(view.container.textContent).toBe(''); expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('shows exactly one server-approved line at twenty, never full figures or an unlock promise', async () => {
    mocks.rpc.mockResolvedValue({ data: [{ group_kind: 'gender', group_label: 'female', preferred_choice: 'A' }] });
    const view = mount(20);
    await waitFor(() => expect(view.getByTestId('demographic-teaser').textContent).toBe('Women picked Feteer more'));
    expect(view.container.textContent).not.toContain('%'); expect(view.container.textContent).not.toContain('breakdown');
    expect(view.queryAllByTestId('demographic-teaser')).toHaveLength(1);
  });
  it('shows nothing when the server finds no qualifying five-vote group', async () => {
    mocks.rpc.mockResolvedValue({ data: [] }); const view = mount(20);
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalled()); expect(view.container.textContent).toBe('');
  });
  it('does not request demographic evidence for guests', () => {
    mocks.user = null; const view = mount(100);
    expect(view.container.textContent).toBe(''); expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
