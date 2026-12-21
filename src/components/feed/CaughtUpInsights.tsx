import { genuineResultsRpc } from '@/lib/genuineCounts';
import LowVotes from '@/components/poll/LowVotes';
import { resultsReady } from '@/lib/resultGate';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Flame, RefreshCw, Users, TrendingUp } from 'lucide-react';
import { Loader2 } from 'lucide-react';
import { getPollDisplayImageSrc } from '@/lib/pollImages';

const CATEGORIES = [
  { key: 'all', label: 'All' },
  { key: 'lifestyle', label: 'Lifestyle' },
  { key: 'food', label: 'Food' },
  { key: 'culture', label: 'Culture' },
  { key: 'fashion', label: 'Fashion' },
  { key: 'tech', label: 'Tech' },
  { key: 'travel', label: 'Travel' },
];

interface TrendingInsight {
  id: string;
  question: string;
  option_a: string;
  option_b: string;
  totalVotes: number;
  percentA: number;
  percentB: number;
  category: string | null;
  image_a_url: string | null;
  image_b_url: string | null;
}

export default function CaughtUpInsights({ onRefresh }: { onRefresh: () => void }) {
  const { user } = useAuth();
  const [activeCategory, setActiveCategory] = useState('all');

  const { data: insights, isLoading } = useQuery({
    queryKey: ['trending-insights', user?.id],
    queryFn: async () => {
      const { data: polls } = await supabase
        .from('polls')
        .select('id, question, option_a, option_b, category, image_a_url, image_b_url, created_at')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(50);

      if (!polls || polls.length === 0) return [];

      const pollIds = polls.map(p => p.id);
      const { data: results } = await genuineResultsRpc(pollIds);

      const resultsMap = new Map(
        results?.map((r: any) => [r.poll_id, r]) || []
      );

      return polls
        .map(p => {
          const r = resultsMap.get(p.id);
          return {
            id: p.id,
            question: p.question,
            option_a: p.option_a,
            option_b: p.option_b,
            category: p.category,
            image_a_url: p.image_a_url,
            image_b_url: p.image_b_url,
            totalVotes: (r?.total_votes as number) || 0,
            percentA: (r?.percent_a as number) || 0,
            percentB: (r?.percent_b as number) || 0,
          };
        })
        .filter(p => p.totalVotes > 0)
        .sort((a, b) => b.totalVotes - a.totalVotes)
        .slice(0, 15);
    },
    staleTime: 1000 * 60 * 60,
  });

  const filtered = insights?.filter(i =>
    activeCategory === 'all' || (i.category?.toLowerCase() === activeCategory)
  );

  if (isLoading) {
    return (
      <div className="text-center mt-12">
        <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
      </div>
    );
  }

  if (!insights || insights.length === 0) {
    return (
      <div className="space-y-6 mt-6 animate-fade-in">
        <div className="text-center space-y-2">
          <div className="text-4xl">✨</div>
          <h2 className="text-xl font-display font-bold">No insights yet</h2>
          <p className="text-sm text-muted-foreground">Check back soon for trending perspectives.</p>
        </div>
        <button
          onClick={onRefresh}
          className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary/90 transition-colors"
        >
          <RefreshCw className="h-4 w-4" />
          Explore More Perspectives
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 mt-4 w-full animate-fade-in">
      {/* Caught-up message */}
      <div className="text-center space-y-1">
        <div className="text-3xl">✨</div>
        <h2 className="text-lg font-display font-bold">You've explored your current dimensions.</h2>
        <p className="text-sm text-muted-foreground">Discover more perspectives below.</p>
      </div>

      {/* Header */}
      <div className="flex items-center gap-2">
        <Flame className="h-5 w-5 text-destructive" />
        <h2 className="text-lg font-display font-bold">Trending Insights</h2>
      </div>

      {/* Category Chips */}
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide -mx-1 px-1">
        {CATEGORIES.map(cat => (
          <button
            key={cat.key}
            onClick={() => setActiveCategory(cat.key)}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              activeCategory === cat.key
                ? 'bg-primary text-primary-foreground'
                : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Insight cards */}
      <div className="space-y-3">
        {filtered && filtered.length > 0 ? (
          filtered.map((insight, i) => {
            const winnerIsA = insight.percentA >= insight.percentB;
            const imageA = getPollDisplayImageSrc({ imageUrl: insight.image_a_url, option: insight.option_a, question: insight.question, side: 'A' });
            const imageB = getPollDisplayImageSrc({ imageUrl: insight.image_b_url, option: insight.option_b, question: insight.question, side: 'B' });
            return (
              <div
                key={insight.id}
                className="rounded-2xl overflow-hidden bg-card border border-border/30 animate-fade-in"
                style={{ animationDelay: `${i * 60}ms` }}
              >
                {/* Split images with percentage overlays */}
                <div className="flex h-40 relative">
                  <div className="w-1/2 h-full relative overflow-hidden">
                    {imageA ? (
                      <img src={imageA} alt={insight.option_a} loading="lazy" decoding="async" className="w-full h-full object-cover bg-muted" />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-muted to-muted/60 flex items-center justify-center">
                        <span className="text-xs text-muted-foreground font-medium">{insight.option_a}</span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                    {winnerIsA && resultsReady(insight.totalVotes) && (
                      <div className="absolute top-2 left-2 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-primary/90 text-primary-foreground text-[9px] font-bold">
                        <TrendingUp className="h-2.5 w-2.5" /> Winner
                      </div>
                    )}
                    <div className="absolute bottom-2 left-2 right-1">
                      <p className="text-white text-xs font-bold drop-shadow-lg truncate">{insight.option_a}</p>
                      {resultsReady(insight.totalVotes) && <span className="text-base font-bold text-primary drop-shadow-lg">{insight.percentA}%</span>}
                    </div>
                  </div>
                  <div className="absolute inset-y-0 left-1/2 w-px bg-background/15 z-10" />
                  <div className="w-1/2 h-full relative overflow-hidden">
                    {imageB ? (
                      <img src={imageB} alt={insight.option_b} loading="lazy" decoding="async" className="w-full h-full object-cover bg-muted" />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-muted to-muted/60 flex items-center justify-center">
                        <span className="text-xs text-muted-foreground font-medium">{insight.option_b}</span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                    {!winnerIsA && resultsReady(insight.totalVotes) && (
                      <div className="absolute top-2 right-2 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-accent/90 text-accent-foreground text-[9px] font-bold">
                        <TrendingUp className="h-2.5 w-2.5" /> Winner
                      </div>
                    )}
                    <div className="absolute bottom-2 left-1 right-2 text-right">
                      <p className="text-white text-xs font-bold drop-shadow-lg truncate">{insight.option_b}</p>
                      {resultsReady(insight.totalVotes) && <span className="text-base font-bold text-accent drop-shadow-lg">{insight.percentB}%</span>}
                    </div>
                  </div>
                </div>

                {/* Card footer */}
                <div className="px-3 py-2.5 flex items-center justify-between">
                  <h3 className="text-xs font-bold text-foreground truncate flex-1">{insight.question}</h3>
                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
                    {insight.category && (
                      <span className="px-1.5 py-0.5 rounded-full text-[8px] font-bold bg-primary/10 text-primary">
                        {insight.category}
                      </span>
                    )}
                    <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                      <Users className="h-2.5 w-2.5" /> {resultsReady(insight.totalVotes) ? insight.totalVotes : <LowVotes total={insight.totalVotes} />}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <div className="text-center py-6 text-sm text-muted-foreground">
            No insights in this category yet.
          </div>
        )}
      </div>

      {/* Primary CTA */}
      <button
        onClick={onRefresh}
        className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary/90 transition-colors"
      >
        <RefreshCw className="h-4 w-4" />
        Explore More Perspectives
      </button>
    </div>
  );
}
