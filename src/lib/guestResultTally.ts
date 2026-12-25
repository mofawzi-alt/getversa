import { supabase } from '@/integrations/supabase/client';
const TOKEN_KEY = 'versa_guest_result_token';
export const TALLY_EVENT = 'versa-guest-tally-saved';
export function guestResultToken(): string | null {
  try {
    let token = localStorage.getItem(TOKEN_KEY);
    if (!token) { token = crypto.randomUUID(); localStorage.setItem(TOKEN_KEY, token); }
    return token;
  } catch { return null; }
}
/** Separate anonymous storage: never insert these picks into member votes. */
export async function saveGuestResultPick(pollId: string, choice: 'A' | 'B') {
  const token = guestResultToken();
  if (!token || !/^[0-9a-f-]{36}$/i.test(pollId)) return;
  const { error } = await supabase.rpc('record_guest_result_pick', { p_poll_id: pollId, p_device_token: token, p_choice: choice });
  if (!error) window.dispatchEvent(new CustomEvent(TALLY_EVENT, { detail: pollId }));
}
export async function removeConvertedGuestPick(pollId: string) {
  const token = guestResultToken();
  if (!token || !/^[0-9a-f-]{36}$/i.test(pollId)) return;
  await supabase.rpc('remove_converted_guest_pick', { p_poll_id: pollId, p_device_token: token });
}
