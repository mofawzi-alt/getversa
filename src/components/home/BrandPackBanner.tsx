import { useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { useActiveBrandCampaigns } from '@/hooks/useActiveBrandCampaign';
import { Sparkles, ArrowRight, Moon } from 'lucide-react';
import { useT } from '@/hooks/useT';
import { bidiSafeTitle } from '@/lib/ramadanIdentity';

const AUTO_ROTATE_MS = 5000;
const SWIPE_THRESHOLD = 40;

export default function BrandPackBanner({ className = 'mb-3' }: { className?: string }) {
  const { t, lang, isRTL } = useT();
  const navigate = useNavigate();
  const { data: campaigns } = useActiveBrandCampaigns();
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
        className="overflow-hidden rounded-2xl"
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
          className="w-full px-4 py-3 rounded-2xl bg-gradient-to-r from-primary to-[hsl(15,85%,55%)] text-primary-foreground shadow-md flex items-center gap-3 active:scale-[0.99] transition-all duration-300 animate-fade-in"
        >
          {campaign.brand_logo_url ? (
            <img
              src={campaign.brand_logo_url}
              alt={brand}
              className="w-10 h-10 rounded-full object-cover bg-white/20 border-2 border-white/30 flex-shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
          )}
          <div className="flex-1 text-left min-w-0">
            <div className="text-[11px] uppercase tracking-wider opacity-90 font-semibold">{t('Brand Pack')}</div>
            <div className="text-sm font-bold truncate">{brand}</div>
            <div className="text-xs opacity-90">
              {campaign.unvoted_polls} {campaign.unvoted_polls === 1 ? t('quick question') : t('quick questions')}
            </div>
          </div>
          <ArrowRight className="w-5 h-5 flex-shrink-0" />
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
