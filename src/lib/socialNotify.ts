import { supabase } from '@/integrations/supabase/client';

export type SocialEvent =
  | 'duel_created'
  | 'duel_accepted'
  | 'duel_declined'
  | 'duel_cancelled'
  | 'duel_progress'
  | 'message_sent';

/**
 * Ask the server to send the push for a person-to-person event.
 * The server checks the event really happened and decides who is notified and
 * what the notification says, so nothing here controls recipients or content.
 */
export async function notifySocialEvent(params: {
  event: SocialEvent;
  duel_id?: string;
  conversation_id?: string;
  category?: string;
  source?: 'list' | 'detail' | 'poll';
}) {
  try {
    await supabase.functions.invoke('notify-social-event', { body: params });
  } catch (e) {
    console.warn('Social notification failed (non-blocking):', e);
  }
}
