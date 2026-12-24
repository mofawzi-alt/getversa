import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ update: vi.fn(), refresh: vi.fn(), error: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' }, profile: { id: 'u1' }, refreshProfile: mocks.refresh }) }));
vi.mock('@/hooks/useT', () => ({ useT: () => ({ t: (key: string) => key }) }));
vi.mock('@/lib/visitTracking', () => ({ trackSignupStep: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: mocks.error, success: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => ({ update: (row: unknown) => { mocks.update(row); return { eq: () => Promise.resolve({ error: null }) }; } }) } }));
import CompleteDemographicsModal from './CompleteDemographicsModal';

// jsdom has no ResizeObserver, which the tick box uses once ticked.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const choose = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('required profile screen', () => {
  beforeEach(() => vi.clearAllMocks());

  it('has no skip or close and saves nothing until age range, gender, country, city and the 18+ box are all filled', async () => {
    render(<CompleteDemographicsModal />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    choose('Age range', '25-34');
    choose('Gender', 'Female');
    choose('Country', 'Jordan');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(mocks.error).toHaveBeenCalledWith('Please select your city');
    expect(mocks.update).not.toHaveBeenCalled();
    choose('City', 'Amman');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(mocks.error).toHaveBeenLastCalledWith("Please confirm you're 18 or older");
    expect(mocks.update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox', { name: "I'm 18 or older" }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());
    expect(mocks.update).toHaveBeenCalledWith({ age_range: '25-34', gender: 'Female', country: 'Jordan', city: 'Amman', nationality: 'Jordan', city_of_residence: 'Amman' });
  });
});
