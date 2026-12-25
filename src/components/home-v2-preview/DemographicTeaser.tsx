import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { demographicTeaserText } from '@/lib/demographicTeaser';
import type { PreviewT } from './PreviewCard';
import type { PreviewPoll } from './previewData';

export default function DemographicTeaser({ poll, t, lang }: { poll: PreviewPoll; t: PreviewT; lang: 'en' | 'ar' }) {
  const { user } = useAuth();
  const enabled = !!user && poll.sourceKind === 'poll' && poll.evidenceKind === 'recorded' && poll.votes >= 20;
  const { data } = useQuery({ queryKey: ['consumer-demographic-teaser', user?.id, poll.id, poll.votes], enabled, staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_consumer_demographic_teaser', { p_poll_id: poll.id });
      if (error) return null;
      return data?.[0] ?? null;
    },
  });
  if (!enabled) return null;
  const line = demographicTeaserText(data, poll.optionA[lang], poll.optionB[lang], t);
  return line ? <p data-testid="demographic-teaser" className="mb-0 mt-2 text-[10px] font-semibold text-[var(--v2-muted)]">{line}</p> : null;
}
