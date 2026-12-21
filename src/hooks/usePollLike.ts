import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { NO_LIKES, isLikeableId, likeBatcher, likeToggler, type PollLike } from '@/lib/pollLikes';

/**
 * Like count and state for one question. Cards on screen share one batched request, the
 * value is cached per question so every screen showing it agrees, and there is no live
 * connection or timed re-check per card.
 */
export function usePollLike(pollId?: string | null, onError?: () => void) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const likeable = isLikeableId(pollId);
  const queryKey = ['poll-like', user?.id ?? 'visitor', pollId];
  const { data } = useQuery({
    queryKey,
    enabled: likeable,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    queryFn: async () => (likeToggler.pending(queryKey.join(':')) ? (queryClient.getQueryData<PollLike>(queryKey) ?? NO_LIKES) : likeBatcher.load(pollId as string)),
  });
  const toggle = () => {
    if (!user || !likeable) return;
    queryClient.cancelQueries({ queryKey });
    likeToggler.toggle({
      key: queryKey.join(':'),
      pollId: pollId as string,
      read: () => queryClient.getQueryData<PollLike>(queryKey),
      write: value => queryClient.setQueryData(queryKey, value),
      onError,
    });
  };
  return { count: data?.count ?? 0, liked: !!data?.liked, likeable, signedIn: !!user, toggle };
}
