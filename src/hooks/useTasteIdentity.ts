import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import type { TasteIdentity } from '@/lib/tasteIdentity';

/** The signed-in member's own identity, with "You vs Egypt", rarity and monthly shift when the server releases them. */
export function useMyTasteIdentity() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['taste-identity', user?.id],
    enabled: !!user,
    staleTime: 1000 * 60 * 5,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_my_taste_identity');
      if (error) throw error;
      return (data ?? null) as unknown as TasteIdentity | null;
    },
  });
}

/** Another member's identity name only (no scores). */
export function useMemberTasteIdentity(userId: string | null | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['member-taste-identity', userId],
    enabled: !!user && !!userId,
    staleTime: 1000 * 60 * 5,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_member_taste_identity', { p_user_id: userId as string });
      if (error) throw error;
      return (data ?? null) as unknown as TasteIdentity | null;
    },
  });
}
