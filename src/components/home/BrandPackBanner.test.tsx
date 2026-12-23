import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BrandPackBanner from './BrandPackBanner';

const state = vi.hoisted(() => ({ campaigns: [] as any[], user: { id: 'person-a' }, insert: vi.fn() }));
vi.mock('@/hooks/useActiveBrandCampaign', () => ({ useActiveBrandCampaigns: () => ({ data: state.campaigns }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock('@/hooks/useT', () => ({ useT: () => ({ lang: 'en', isRTL: false, t: (s: string, vars: any = {}) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k]) }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => ({ insert: state.insert }) } }));
const campaign = { id: 'pack-a', name: 'valU vs Bank Cards: Installments Pulse', brand_name: 'valU', total_polls: 5, unvoted_polls: 5, is_editorial: false };
function Location() { return <span data-testid="location">{useLocation().pathname}</span>; }
function show() { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><BrandPackBanner /><Location /></MemoryRouter></QueryClientProvider>); }
afterEach(cleanup);
beforeEach(() => { state.user = { id: 'person-a' }; state.campaigns = [{ ...campaign }]; state.insert.mockReset().mockResolvedValue({ error: null }); });
describe('Home brand pack banner', () => {
  it('keeps the unstarted banner and opens the existing pack', () => {
    show(); expect(screen.getByTestId('brand-pack-banner')).toHaveTextContent('5 quick questions');
    fireEvent.click(screen.getByTestId('brand-pack-banner'));
    expect(screen.getByTestId('location')).toHaveTextContent('/campaign/pack-a');
  });
  it('shows genuine personal progress and opens the pack resume destination', () => {
    state.campaigns[0].unvoted_polls = 3; show();
    expect(screen.getByTestId('brand-pack-banner')).toHaveTextContent('2 of 5 done · Continue');
    fireEvent.click(screen.getByTestId('brand-pack-banner'));
    expect(screen.getByTestId('location')).toHaveTextContent('/campaign/pack-a');
  });
  it('shows a compact finished banner with campaign name and opens the existing summary destination', () => {
    state.campaigns[0].unvoted_polls = 0; show();
    const banner = screen.getByTestId('brand-pack-banner');
    expect(banner).toHaveTextContent('See how Egypt answered'); expect(banner).toHaveTextContent(campaign.name);
    expect(banner).toHaveClass('py-2'); expect(banner).not.toHaveTextContent('quick questions');
    fireEvent.click(banner); expect(screen.getByTestId('location')).toHaveTextContent('/campaign/pack-a');
  });
  it('dismisses only the selected campaign for the current user, without opening it', async () => {
    state.campaigns.push({ ...campaign, id: 'pack-b', brand_name: 'Other pack' }); show();
    fireEvent.click(screen.getByTestId('dismiss-pack-banner'));
    await waitFor(() => expect(state.insert).toHaveBeenCalledWith({ user_id: 'person-a', campaign_id: 'pack-a' }));
    await waitFor(() => expect(screen.getByTestId('brand-pack-banner')).toHaveTextContent('Other pack'));
    expect(screen.queryByRole('button', { name: 'Show campaign 2' })).not.toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/');
    cleanup(); state.user = { id: 'person-b' }; state.campaigns = [{ ...campaign }]; show();
    expect(screen.getByTestId('brand-pack-banner')).toBeVisible();
  });
  it('hides ended packs and shows nothing when no active campaigns are returned', () => {
    state.campaigns[0].expires_at = '2000-01-01T00:00:00Z'; show();
    expect(screen.queryByTestId('brand-pack-banner')).not.toBeInTheDocument(); cleanup(); state.campaigns = []; show();
    expect(screen.queryByTestId('brand-pack-banner')).not.toBeInTheDocument();
  });
});
