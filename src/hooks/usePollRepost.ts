import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { NO_LIKES, isLikeableId, type PollLike } from '@/lib/pollLikes';
import { repostBatcher, repostToggler } from '@/lib/pollReposts';

/** Repost count and state for one question; cards on screen share one batched request, with no live connection. */
export function usePollRepost(pollId?: string | null, onError?: () => void) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const repostable = isLikeableId(pollId);
  const queryKey = ['poll-repost', user?.id ?? 'visitor', pollId];
  const { data } = useQuery({
    queryKey,
    enabled: repostable,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    queryFn: async () => (repostToggler.pending(queryKey.join(':')) ? (queryClient.getQueryData<PollLike>(queryKey) ?? NO_LIKES) : repostBatcher.load(pollId as string)),
  });
  const toggle = () => {
    if (!user || !repostable) return;
    queryClient.cancelQueries({ queryKey });
    repostToggler.toggle({
      key: queryKey.join(':'),
      pollId: pollId as string,
      read: () => queryClient.getQueryData<PollLike>(queryKey),
      write: value => queryClient.setQueryData(queryKey, value),
      onError,
    });
  };
  return { count: data?.count ?? 0, reposted: !!data?.liked, repostable, signedIn: !!user, toggle };
}
