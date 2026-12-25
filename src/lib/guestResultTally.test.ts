import { beforeEach, describe, expect, it, vi } from 'vitest';
const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
import { guestResultToken, saveGuestResultPick, removeConvertedGuestPick } from './guestResultTally';
const id = '20000000-0000-0000-0000-000000000001';
describe('guest-only result storage', () => {
  beforeEach(() => { localStorage.clear(); rpc.mockReset(); rpc.mockResolvedValue({ error: null }); });
  it('uses one device token and the separate guest RPC, never member vote insertion', async () => {
    const token = guestResultToken();
    await saveGuestResultPick(id, 'A');
    await saveGuestResultPick(id, 'A');
    expect(guestResultToken()).toBe(token);
    expect(rpc).toHaveBeenCalledWith('record_guest_result_pick', { p_poll_id: id, p_device_token: token, p_choice: 'A' });
  });
  it('removes only the matching guest copy after account conversion', async () => {
    await removeConvertedGuestPick(id);
    expect(rpc).toHaveBeenCalledWith('remove_converted_guest_pick', { p_poll_id: id, p_device_token: guestResultToken() });
  });
});
