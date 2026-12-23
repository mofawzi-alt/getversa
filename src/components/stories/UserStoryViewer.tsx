import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useImagePinch } from '@/hooks/useImagePinch';
import { createPortal } from 'react-dom';
import { X, Trash2, Eye, TrendingUp, Users, Flame, Crown, Zap, Share2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import type { GroupedUserStories, UserStory } from '@/hooks/useUserStories';
import { useNavigate } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { fetchGenuineResults } from '@/lib/genuineCounts';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { resolveTasteStoryEmoji } from '@/lib/archetypeEmoji';
import { getNativeSafeImageSrc } from '@/lib/pollImages';

interface Props {
  open: boolean;
  group: GroupedUserStories | null;
  onClose: () => void;
  onViewed: (storyId: string) => void;
  onDelete?: (storyId: string) => void;
  onNext?: () => boolean;
  onPrevious?: () => boolean;
}

/** Fetch poll data for stories with incomplete content */
function usePollFallback(pollId: string | undefined, hasData: boolean) {
  return useQuery({
    queryKey: ['story-poll-fallback', pollId],
    queryFn: async () => {
      if (!pollId) return null;
      const { data: poll } = await supabase
        .from('polls')
        .select('id, question, option_a, option_b, image_a_url, image_b_url')
        .eq('id', pollId)
        .single();
      if (!poll) return null;

      // Genuine votes only: a shared result story never shows starter-inflated figures.
      const r = (await fetchGenuineResults([pollId]).catch(() => []))[0];
      if (r && r.total_votes === 0) { r.percent_a = 50; r.percent_b = 50; }
      return {
        ...poll,
        pct_a: r?.percent_a ?? 50,
        pct_b: r?.percent_b ?? 50,
        total_votes: r?.total_votes ?? 0,
        winning_option: (r?.percent_a ?? 50) >= (r?.percent_b ?? 50) ? poll.option_a : poll.option_b,
        winning_pct: Math.max(r?.percent_a ?? 50, r?.percent_b ?? 50),
      };
    },
    enabled: !!pollId && !hasData,
    staleTime: 60000,
  });
}

function storyContent(story: UserStory, fallbackPoll?: any) {
  const c = story.content || {};
  const p = fallbackPoll; // poll fallback when content is incomplete

  switch (story.story_type) {
    case 'poll_result': {
      const optA = c.option_a || p?.option_a;
      const optB = c.option_b || p?.option_b;
      const pctA = c.pct_a ?? p?.pct_a;
      const pctB = c.pct_b ?? p?.pct_b;
      const totalVotes = c.total_votes ?? p?.total_votes ?? 0;
      const winOpt = c.winning_option || p?.winning_option;
      const winPct = c.winning_pct || p?.winning_pct;
      const imgA = c.image_a_url || p?.image_a_url;
      const imgB = c.image_b_url || p?.image_b_url;
      const bg = c.image_url || imgA || imgB;

      const hasResults = pctA != null && pctB != null;
      const gap = hasResults ? Math.abs(Number(pctA) - Number(pctB)) : 0;

      // Dynamic label based on vote state
      let dynamicLabel = 'Live Result';
      if (hasResults) {
        if (gap <= 5) dynamicLabel = 'Close Match 🔥';
        else if (gap >= 40) dynamicLabel = 'Landslide';
        else if (totalVotes >= 500) dynamicLabel = 'Viral Pick';
        else if (totalVotes >= 100) dynamicLabel = 'Community Pick';
        else dynamicLabel = 'Live Result';
      }

      return {
        headline: c.question || p?.question || 'Poll Result',
        primary: hasResults
          ? (winOpt
            ? `${winOpt} wins with ${winPct}%`
            : `${optA}: ${pctA}% vs ${optB}: ${pctB}%`)
          : 'Vote to see results',
        secondary: totalVotes > 0 ? `${Number(totalVotes).toLocaleString()} people voted` : undefined,
        bg,
        splitA: optA && pctA != null ? { label: optA, pct: Number(pctA) } : undefined,
        splitB: optB && pctB != null ? { label: optB, pct: Number(pctB) } : undefined,
        emoji: '📊',
        label: dynamicLabel,
        pollId: c.poll_id,
        totalVotes,
        type: 'poll_result' as const,
      };
    }
    case 'taste_profile':
      return {
        headline: c.archetype || 'My Taste Profile',
        primary: c.description || 'Check out my taste identity',
        secondary: [
          c.personality_name,
          c.top_categories?.length ? c.top_categories.join(' · ') : null,
          c.total_votes ? `${Number(c.total_votes).toLocaleString()} votes` : null,
        ].filter(Boolean).join('  ·  ') || undefined,
        bg: c.card_image || null,
        emoji: resolveTasteStoryEmoji(c),
        label: 'Taste Profile',
        type: 'taste_profile' as const,
      };
    case 'achievement':
      return {
        headline: c.badge_name || c.title || 'Achievement Unlocked!',
        primary: c.description || '🏆',
        secondary: c.detail,
        bg: c.icon_url || null,
        emoji: '🏆',
        label: 'Achievement',
        type: 'achievement' as const,
      };
    case 'duel_result':
      return {
        headline: c.opponent ? `vs ${c.opponent}` : 'Duel Result',
        primary: c.won ? '🏆 Victory!' : c.tied ? '🤝 Dead Even' : '💀 Defeated',
        secondary: c.score || undefined,
        bg: c.image_url || null,
        emoji: c.won ? '🏆' : c.tied ? '⚔️' : '💀',
        label: 'Arena Result',
        type: 'duel_result' as const,
        duelOutcome: (c.won ? 'won' : c.tied ? 'tied' : 'lost') as 'won' | 'tied' | 'lost',
        opponent: c.opponent || null,
      };
    default:
      return {
        headline: 'Story',
        primary: '',
        emoji: '✨',
        label: 'Story',
        type: 'default' as const,
      };
  }
}

const STORY_THEMES: Record<string, {
  gradient: string;
  glow: string;
  accent: string;
  icon: typeof Flame;
  secondaryGlow?: string;
}> = {
  poll_result: {
    gradient: 'linear-gradient(160deg, #0a1628 0%, #0f2440 30%, #1a3a5f 60%, #2563eb 100%)',
    glow: 'radial-gradient(ellipse at 50% 30%, rgba(37,99,235,0.4) 0%, transparent 70%)',
    accent: '#3b82f6',
    icon: TrendingUp,
  },
  taste_profile: {
    gradient: 'linear-gradient(160deg, #0f0524 0%, #1a0a3e 20%, #2d1b69 40%, #6d28d9 70%, #a855f7 100%)',
    glow: 'radial-gradient(ellipse at 40% 25%, rgba(168,85,247,0.5) 0%, transparent 60%)',
    secondaryGlow: 'radial-gradient(ellipse at 70% 60%, rgba(236,72,153,0.35) 0%, transparent 55%)',
    accent: '#c084fc',
    icon: Zap,
  },
  achievement: {
    gradient: 'linear-gradient(160deg, #1a0a00 0%, #3d1c00 30%, #7a3d00 60%, #b87333 100%)',
    glow: 'radial-gradient(ellipse at 50% 30%, rgba(251,191,36,0.4) 0%, transparent 70%)',
    accent: '#fbbf24',
    icon: Crown,
  },
  duel_result: {
    gradient: 'linear-gradient(160deg, #1a0022 0%, #2d0041 30%, #5b21b6 60%, #7c3aed 100%)',
    glow: 'radial-gradient(ellipse at 50% 30%, rgba(139,92,246,0.4) 0%, transparent 70%)',
    accent: '#a78bfa',
    icon: Flame,
  },
};

/** Animated Arena Result hero — VS clash with floating sparkles */
function DuelHero({ outcome, opponent, username, accent }: { outcome: 'won' | 'tied' | 'lost'; opponent: string | null; username: string; accent: string }) {
  const heroEmoji = outcome === 'won' ? '🏆' : outcome === 'tied' ? '⚔️' : '💀';
  const sparkles = outcome === 'won'
    ? ['✨', '🎉', '⭐', '🔥', '💫', '👑']
    : outcome === 'tied'
    ? ['⚡', '✨', '🔥', '💥', '⚔️', '✨']
    : ['💔', '😤', '⚡', '💀', '🥀', '✨'];
  const positions = [
    { top: '8%', left: '12%' },
    { top: '14%', right: '14%' },
    { top: '38%', left: '4%' },
    { top: '42%', right: '6%' },
    { bottom: '12%', left: '18%' },
    { bottom: '6%', right: '20%' },
  ];

  const initial = (username || '?')[0].toUpperCase();
  const oppInitial = (opponent || '?')[0].toUpperCase();

  return (
    <div className="relative w-full h-full flex items-center justify-center">
      {/* Floating sparkles */}
      {sparkles.map((s, i) => (
        <motion.span
          key={i}
          className="absolute text-3xl select-none"
          style={positions[i] as any}
          initial={{ opacity: 0, scale: 0, y: 20 }}
          animate={{
            opacity: [0, 1, 0.85, 1],
            scale: [0, 1.1, 0.95, 1],
            y: [20, -10, 0, -8],
            rotate: [0, -8, 8, 0],
          }}
          transition={{
            delay: 0.2 + i * 0.08,
            duration: 3.2,
            repeat: Infinity,
            repeatType: 'reverse',
            ease: 'easeInOut',
          }}
        >
          {s}
        </motion.span>
      ))}

      {/* VS clash composition */}
      <div className="relative flex items-center justify-center gap-2">
        <motion.div
          initial={{ x: -40, opacity: 0, scale: 0.6 }}
          animate={{ x: 0, opacity: 1, scale: 1 }}
          transition={{ type: 'spring', damping: 14, delay: 0.05 }}
          className="w-16 h-16 rounded-full flex items-center justify-center text-white font-extrabold text-2xl ring-4"
          style={{
            background: `linear-gradient(135deg, ${accent}, ${accent}aa)`,
            boxShadow: `0 8px 30px ${accent}80`,
            ['--tw-ring-color' as any]: `${accent}40`,
          }}
        >
          {initial}
        </motion.div>

        <motion.div
          initial={{ scale: 0, rotate: -90 }}
          animate={{ scale: [0, 1.3, 1], rotate: 0 }}
          transition={{ delay: 0.2, duration: 0.6, type: 'spring', damping: 10 }}
          className="text-white font-black text-3xl mx-1 drop-shadow-[0_4px_20px_rgba(255,255,255,0.4)]"
          style={{ textShadow: `0 0 24px ${accent}` }}
        >
          VS
        </motion.div>

        <motion.div
          initial={{ x: 40, opacity: 0, scale: 0.6 }}
          animate={{ x: 0, opacity: 1, scale: 1 }}
          transition={{ type: 'spring', damping: 14, delay: 0.05 }}
          className="w-16 h-16 rounded-full flex items-center justify-center text-white font-extrabold text-2xl bg-white/15 backdrop-blur-md border border-white/25"
        >
          {oppInitial}
        </motion.div>
      </div>

      {/* Big outcome emoji floating above */}
      <motion.span
        className="absolute text-[110px] leading-none select-none"
        style={{
          top: '-8%',
          filter: `drop-shadow(0 8px 30px ${accent}cc) drop-shadow(0 0 50px ${accent}80)`,
        }}
        initial={{ scale: 0, y: -30, rotate: -20 }}
        animate={{
          scale: [0, 1.2, 1],
          y: [-30, 0, -6, 0],
          rotate: [-20, 8, -4, 0],
        }}
        transition={{
          delay: 0.35,
          duration: 1.2,
          y: { delay: 1.2, duration: 2.4, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' },
        }}
      >
        {heroEmoji}
      </motion.span>
    </div>
  );
}

export default function UserStoryViewer({ open, group, onClose, onViewed, onDelete, onNext, onPrevious }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [idx, setIdx] = useState(0);
  const pinching = useRef(false);
  const pinchRef = useImagePinch(active => { pinching.current = active; });
  const stories = group?.stories || [];
  const story = stories[idx];
  const isOwn = user?.id === group?.user_id;

  // Determine if we need poll fallback data — also fetch when images are missing
  const needsFallback = story?.story_type === 'poll_result' &&
    story?.content?.poll_id &&
    (!story?.content?.image_a_url && !story?.content?.image_b_url && !story?.content?.image_url);
  const { data: fallbackPoll } = usePollFallback(
    story?.content?.poll_id,
    !needsFallback
  );

  useEffect(() => { setIdx(0); }, [group?.user_id]);

  useEffect(() => {
    if (story && !isOwn) onViewed(story.id);
  }, [story?.id, isOwn, onViewed]);

  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (!open || !story) return;
    setProgress(0);
    const duration = 6000;
    const interval = 50;
    let elapsed = 0;
    const timer = setInterval(() => {
      if (pinching.current) return;
      elapsed += interval;
      setProgress(Math.min((elapsed / duration) * 100, 100));
      if (elapsed >= duration) {
        clearInterval(timer);
        goNext();
      }
    }, interval);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, story?.id]);

  const goNext = useCallback(() => {
    if (idx < stories.length - 1) setIdx(i => i + 1);
    else if (onNext && onNext()) { /* handled */ }
    else onClose();
  }, [idx, stories.length, onNext, onClose]);

  const goPrev = useCallback(() => {
    if (idx > 0) setIdx(i => i - 1);
    else if (onPrevious) onPrevious();
  }, [idx, onPrevious]);

  const handleTap = useCallback((e: React.MouseEvent) => {
    const x = e.clientX;
    const w = window.innerWidth;
    if (x < w * 0.3) goPrev();
    else goNext();
  }, [goPrev, goNext]);

  if (!open || !story || !group) return null;

  const content = storyContent(story, fallbackPoll);
  const timeAgo = formatDistanceToNow(new Date(story.created_at), { addSuffix: true });
  const theme = STORY_THEMES[story.story_type] || STORY_THEMES.poll_result;
  const safeStoryImage = getNativeSafeImageSrc(content.bg || story.image_url, null);
  const hasImage = !!safeStoryImage;
  const ThemeIcon = theme.icon;

  return createPortal(
    <div
      ref={pinchRef}
      className="fixed inset-0 z-[9999] bg-black flex flex-col"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {/* Progress bars */}
      <div className="absolute top-0 left-0 right-0 flex gap-1 px-3 pt-[calc(env(safe-area-inset-top)+8px)] z-20">
        {stories.map((s, i) => (
          <div key={s.id} className="flex-1 h-[3px] bg-white/20 rounded-full overflow-hidden">
            <motion.div
              className="h-full rounded-full"
              style={{ backgroundColor: theme.accent }}
              initial={{ width: '0%' }}
              animate={{ width: i < idx ? '100%' : i === idx ? `${progress}%` : '0%' }}
              transition={{ ease: 'linear', duration: 0.05 }}
            />
          </div>
        ))}
      </div>

      {/* Header */}
      <div
        className="absolute top-0 left-0 right-0 flex items-center gap-3 px-4 z-20"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 22px)' }}
      >
        <Avatar className="h-9 w-9 ring-2 ring-white/30">
          {group.avatar_url && <AvatarImage src={group.avatar_url} />}
          <AvatarFallback className="text-xs bg-white/20 text-white font-bold">
            {(group.username || '?')[0].toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <span className="text-white text-sm font-bold truncate block">
            {group.username || 'User'}
          </span>
          <span className="text-white/50 text-[10px]">{timeAgo}</span>
        </div>
        {isOwn && (
          <>
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (window.confirm('Delete this story?')) {
                  onDelete?.(story.id);
                  if (stories.length > 1) {
                    setIdx(idx >= stories.length - 1 ? Math.max(0, idx - 1) : idx);
                  } else onClose();
                }
              }}
              className="p-2 text-white/50 hover:text-white transition"
            >
              <Trash2 className="w-4.5 h-4.5" />
            </button>
            <span className="flex items-center gap-1 text-white/40 text-xs">
              <Eye className="w-3.5 h-3.5" />
              {story.views_count}
            </span>
          </>
        )}
        <button onClick={onClose} className="p-2 text-white/60 hover:text-white transition">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Content area — tap zones */}
      <div className="flex-1 relative overflow-hidden" onClick={handleTap}>
        {/* Background */}
        {hasImage ? (
          <>
            <img data-pinch-image
              src={safeStoryImage!}
              alt=""
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
          </>
        ) : (
          <>
            <div className="absolute inset-0" style={{ background: theme.gradient }} />
            <div className="absolute inset-0" style={{ background: theme.glow }} />
            {theme.secondaryGlow && (
              <div className="absolute inset-0" style={{ background: theme.secondaryGlow }} />
            )}
            {/* Decorative floating orbs */}
            <div
              className="absolute w-48 h-48 rounded-full blur-[60px] opacity-30"
              style={{ background: theme.accent, top: '10%', right: '-10%' }}
            />
            <div
              className="absolute w-32 h-32 rounded-full blur-[50px] opacity-20"
              style={{ background: theme.accent, bottom: '30%', left: '10%' }}
            />
            {/* Center hero: expressive emoji for typed stories, fallback to theme icon */}
            <div className="absolute inset-0 flex items-center justify-center" style={{ paddingBottom: '35%' }}>
              {story.story_type === 'duel_result' ? (
                <DuelHero
                  outcome={(content as any).duelOutcome || 'won'}
                  opponent={(content as any).opponent}
                  username={group.username || 'You'}
                  accent={theme.accent}
                />
              ) : content.emoji && content.emoji !== '✨' && story.story_type !== 'poll_result' ? (
                <motion.span
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', damping: 12 }}
                  className="text-[140px] leading-none drop-shadow-[0_8px_30px_rgba(0,0,0,0.5)]"
                  style={{ filter: `drop-shadow(0 0 40px ${theme.accent}80)` }}
                >
                  {content.emoji}
                </motion.span>
              ) : (
                <motion.div
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', damping: 12 }}
                >
                  <ThemeIcon className="w-24 h-24 opacity-70" style={{ color: theme.accent }} strokeWidth={1} />
                </motion.div>
              )}
            </div>
          </>
        )}

        {/* Floating accent glow orb */}
        <div
          className="absolute w-64 h-64 rounded-full opacity-20 blur-3xl"
          style={{ background: theme.accent, bottom: '20%', left: '-10%' }}
        />

        {/* Story content */}
        <div className="absolute bottom-0 left-0 right-0 p-6 pb-8 flex flex-col gap-3">
          {/* Type badge */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
            className="flex items-center gap-2"
          >
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-bold uppercase tracking-wider backdrop-blur-md"
              style={{
                backgroundColor: `${theme.accent}30`,
                color: theme.accent,
                border: `1px solid ${theme.accent}40`,
              }}
            >
              <ThemeIcon className="w-3 h-3" />
              {content.label}
            </span>
          </motion.div>

          {/* Headline */}
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="text-white text-[32px] font-extrabold leading-[1.15] drop-shadow-lg"
          >
            {content.headline}
          </motion.h2>

          {/* Primary text */}
          {content.primary && (
            <motion.p
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 }}
              className="text-white/90 text-xl font-semibold"
            >
              {content.primary}
            </motion.p>
          )}

          {/* Results split bar — redesigned */}
          {content.splitA && content.splitB && (
            <motion.div
              initial={{ opacity: 0, scaleX: 0 }}
              animate={{ opacity: 1, scaleX: 1 }}
              transition={{ delay: 0.35, type: 'spring', damping: 20 }}
              className="w-full"
            >
              <div className="flex items-center justify-between text-[13px] text-white/70 font-medium mb-1.5">
                <span>{content.splitA.label}</span>
                <span>{content.splitB.label}</span>
              </div>
              <div className="w-full rounded-full overflow-hidden h-10 flex bg-white/10 backdrop-blur-md border border-white/10">
                <motion.div
                  className="h-full flex items-center justify-center text-base font-extrabold text-white"
                  style={{ backgroundColor: `${theme.accent}cc` }}
                  initial={{ width: '50%' }}
                  animate={{ width: `${content.splitA.pct}%` }}
                  transition={{ delay: 0.5, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                >
                  {content.splitA.pct > 15 && `${content.splitA.pct}%`}
                </motion.div>
                <div className="h-full flex-1 flex items-center justify-center text-base font-extrabold text-white/80">
                  {content.splitB.pct > 15 && `${content.splitB.pct}%`}
                </div>
              </div>
            </motion.div>
          )}

          {/* Secondary / social proof */}
          {content.secondary && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4 }}
              className="flex items-center gap-2 text-white/60 text-base"
            >
              <Users className="w-3.5 h-3.5" />
              <span>{content.secondary}</span>
            </motion.div>
          )}

          {/* CTA buttons */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="flex items-center gap-3 mt-1"
          >
            {content.pollId && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                  navigate(`/poll/${content.pollId}`);
                }}
                className="px-5 py-2.5 rounded-full font-bold text-sm transition-all active:scale-95"
                style={{
                  backgroundColor: theme.accent,
                  color: '#fff',
                  boxShadow: `0 4px 20px ${theme.accent}60`,
                }}
              >
                Vote Now →
              </button>
            )}
          </motion.div>
        </div>

        {/* Subtle watermark */}
        <div className="absolute bottom-2 right-4 text-white/15 text-[10px] font-bold tracking-widest uppercase">
          Versa
        </div>
      </div>
    </div>,
    document.body
  );
}
