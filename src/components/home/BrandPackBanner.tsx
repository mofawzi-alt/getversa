import { useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { useActiveBrandCampaigns } from '@/hooks/useActiveBrandCampaign';
import { Sparkles, ArrowRight, Moon, X } from 'lucide-react';
import { useT } from '@/hooks/useT';
import { bidiSafeTitle } from '@/lib/ramadanIdentity';
import { useAuth } from '@/contexts/AuthContext';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

const AUTO_ROTATE_MS = 5000;
const SWIPE_THRESHOLD = 40;

export default function BrandPackBanner({ className = 'mb-3' }: { className?: string }) {
  const { t, lang, isRTL } = useT();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: activeCampaigns } = useActiveBrandCampaigns();
  const [hidden, setHidden] = useState<string[]>([]);
  useEffect(() => { setHidden([]); }, [user?.id]);
  const campaigns = activeCampaigns?.filter(c => !hidden.includes(c.id) && (!c.expires_at || Date.parse(c.expires_at) > Date.now()));
  const dismiss = useMutation({
    mutationFn: async (campaignId: string) => {
      if (!user) return;
      const { error } = await supabase.from('brand_pack_banner_dismissals').insert({ user_id: user.id, campaign_id: campaignId });
      if (error && error.code !== '23505') throw error;
    },
    onSuccess: (_, campaignId) => {
      setHidden(ids => [...ids, campaignId]);
      queryClient.invalidateQueries({ queryKey: ['active-brand-campaigns'] });
    },
    onError: () => toast.error(t('Could not dismiss this banner. Try again.')),
  });
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const swiped = useRef(false);

  const count = campaigns?.length ?? 0;

  // Auto-rotate
  useEffect(() => {
    if (count <= 1 || paused) return;
    const t = setInterval(() => {
      setIndex((i) => (i + 1) % count);
    }, AUTO_ROTATE_MS);
    return () => clearInterval(t);
  }, [count, paused]);

  // Reset index if campaigns change
  useEffect(() => {
    if (index >= count && count > 0) setIndex(0);
  }, [count, index]);

  if (!campaigns || campaigns.length === 0) return null;

  const campaign = campaigns[Math.min(index, campaigns.length - 1)];
  const brand = campaign.brand_name || campaign.name;
  const done = Math.max(0, campaign.total_polls - campaign.unvoted_polls);
  const finished = campaign.total_polls > 0 && campaign.unvoted_polls === 0;
  const number = (n: number) => new Intl.NumberFormat(lang === 'ar' ? 'ar-EG-u-nu-arab' : 'en').format(n);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    swiped.current = false;
    setPaused(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const dx = e.touches[0].clientX - touchStartX.current;
    if (Math.abs(dx) > SWIPE_THRESHOLD && !swiped.current) {
      swiped.current = true;
      if (dx < 0) {
        setIndex((i) => (i + 1) % count);
      } else {
        setIndex((i) => (i - 1 + count) % count);
      }
    }
  };

  const handleTouchEnd = () => {
    touchStartX.current = null;
    // Resume auto-rotate after a short delay
    setTimeout(() => setPaused(false), 2000);
  };

  const handleClick = () => {
    if (swiped.current) return;
    navigate(`/campaign/${campaign.id}`);
  };

  return (
    <div className={className}>
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="relative overflow-hidden rounded-2xl"
      >
        {campaign.is_editorial ? (
          // VERSA-owned editorial collection: seasonal look, no brand or sponsor wording.
          <button
            key={campaign.id}
            onClick={handleClick}
            data-testid="collection-banner"
            className="flex w-full items-center gap-3 rounded-2xl bg-foreground px-3.5 py-2.5 text-start text-background shadow-md transition-transform active:scale-[0.99]"
          >
            {campaign.brand_logo_url ? (
              <img src={campaign.brand_logo_url} alt="" className="h-11 w-11 flex-shrink-0 rounded-xl object-cover ring-1 ring-white/20" />
            ) : (
              <span className="grid h-11 w-11 flex-shrink-0 place-items-center rounded-xl bg-white/10 text-background">
                {/ramadan|رمضان/i.test(`${campaign.name} ${campaign.name_ar || ''}`) ? <Moon className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-extrabold uppercase tracking-wider text-white/70">{t('VERSA Collection')}</span>
              <span className="block truncate font-display text-[15px] font-bold leading-tight">{bidiSafeTitle(lang === 'ar' && campaign.name_ar ? campaign.name_ar : campaign.name)}</span>
              <span className="block truncate text-[11px] text-white/75">
                {(lang === 'ar' && campaign.description_ar ? campaign.description_ar : campaign.description)
                  || (campaign.unvoted_polls > 0 ? t('New questions are waiting for you') : t('See the results and new questions'))}
              </span>
            </span>
            {campaign.unvoted_polls > 0 && (
              <span className="grid h-6 min-w-6 flex-shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-extrabold text-primary-foreground">{campaign.unvoted_polls}</span>
            )}
            <ArrowRight className="h-5 w-5 flex-shrink-0 text-background" style={{ transform: isRTL ? 'scaleX(-1)' : undefined }} />
          </button>
        ) : (
        <button
          key={campaign.id}
          onClick={handleClick}
          data-testid="brand-pack-banner"
          className={`w-full px-4 pe-10 ${finished ? 'py-2' : 'py-3'} rounded-2xl bg-gradient-to-r from-primary to-[hsl(15,85%,55%)] text-primary-foreground shadow-md flex items-center gap-3 active:scale-[0.99] transition-all duration-300 animate-fade-in`}
        >
          {!finished && (campaign.brand_logo_url ? (
            <img
              src={campaign.brand_logo_url}
              alt={brand}
              className="w-10 h-10 rounded-full object-cover bg-white/20 border-2 border-white/30 flex-shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
          ))}
          <div className="flex-1 text-start min-w-0">
            <div className="text-[11px] uppercase tracking-wider opacity-90 font-semibold">{finished ? t('See how Egypt answered') : t('Brand Pack')}</div>
            <div className="text-sm font-bold truncate">{finished ? (lang === 'ar' && campaign.name_ar ? campaign.name_ar : campaign.name) : brand}</div>
            {!finished && (
            <div className="text-xs opacity-90">
              {done > 0 ? t('{done} of {total} done · Continue', { done: number(done), total: number(campaign.total_polls) }) : <>{campaign.unvoted_polls} {campaign.unvoted_polls === 1 ? t('quick question') : t('quick questions')}</>}
            </div>
            )}
          </div>
          <ArrowRight className="w-5 h-5 flex-shrink-0" />
        </button>
        )}
        {!campaign.is_editorial && (
          <button
            type="button"
            aria-label={t('Dismiss')}
            data-testid="dismiss-pack-banner"
            disabled={dismiss.isPending}
            onClick={() => dismiss.mutate(campaign.id)}
            className="absolute end-1 top-1 grid h-8 w-8 place-items-center rounded-full text-primary-foreground/80 active:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {count > 1 && (
        <div className="flex items-center justify-center gap-1.5 mt-2">
          {campaigns.map((c, i) => (
            <button
              key={c.id}
              onClick={() => {
                setIndex(i);
                setPaused(true);
                setTimeout(() => setPaused(false), 4000);
              }}
              aria-label={`${t('Show campaign')} ${i + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                i === index ? 'w-5 bg-primary' : 'w-1.5 bg-muted-foreground/30'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
