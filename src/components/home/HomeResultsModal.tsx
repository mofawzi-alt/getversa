import { resultsReady } from '@/lib/resultGate';
import LowVotes from '@/components/poll/LowVotes';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Users } from 'lucide-react';
import ShareButton from '@/components/poll/ShareButton';
import ShareToStoryButton from '@/components/stories/ShareToStoryButton';
import { useGenderSplitTeaser } from '@/hooks/useGenderSplitTeaser';
import PWAInstallPrompt from '@/components/PWAInstallPrompt';
import { getNativeSafeImageSrc } from '@/lib/pollImages';
import { useT } from '@/hooks/useT';

interface HomeResultsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  poll: {
    id: string;
    question: string;
    option_a: string;
    option_b: string;
    image_a_url: string | null;
    image_b_url: string | null;
    percentA: number;
    percentB: number;
    totalVotes: number;
    category: string | null;
  } | null;
  imageA: string;
  imageB: string;
  headerLabel?: string;
}

export default function HomeResultsModal({ open, onOpenChange, poll, imageA, imageB, headerLabel }: HomeResultsModalProps) {
  const { t } = useT();
  const { data: genderTeaser } = useGenderSplitTeaser(
    poll?.id || '',
    poll?.option_a || '',
    poll?.option_b || '',
    poll?.percentA || 0,
    poll?.percentB || 0,
  );

  if (!poll) return null;

  const isWinnerA = poll.percentA >= poll.percentB;
  const safeImageA = getNativeSafeImageSrc(poll.image_a_url || imageA);
  const safeImageB = getNativeSafeImageSrc(poll.image_b_url || imageB);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 rounded-2xl overflow-hidden max-w-sm border-border/30 bg-card">
        {/* Split images */}
        <div className="flex h-44 relative">
          <div className="w-1/2 h-full relative overflow-hidden">
            <img src={safeImageA} alt={poll.option_a} loading="lazy" decoding="async" className="w-full h-full object-cover bg-muted" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
            <div className="absolute bottom-2 left-2 right-1">
              <p className="text-white text-xs font-bold drop-shadow-lg truncate">{poll.option_a}</p>
            </div>
          </div>
          <div className="absolute inset-y-0 left-1/2 w-px bg-background/15 z-10" />
          <div className="w-1/2 h-full relative overflow-hidden">
            <img src={safeImageB} alt={poll.option_b} loading="lazy" decoding="async" className="w-full h-full object-cover bg-muted" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
            <div className="absolute bottom-2 left-1 right-2 text-right">
              <p className="text-white text-xs font-bold drop-shadow-lg truncate">{poll.option_b}</p>
            </div>
          </div>
        </div>

        {/* Results below image */}
        {resultsReady(poll.totalVotes) ? <>
        <div className="flex justify-between items-center px-4 pt-2">
          <div className="flex flex-col items-center flex-1">
            <span className="text-2xl font-bold text-option-a">{poll.percentA}%</span>
          </div>
          <div className="flex flex-col items-center flex-1">
            <span className="text-2xl font-bold text-option-b">{poll.percentB}%</span>
          </div>
        </div>
        </> : <p className="px-4 pt-3 text-sm font-semibold text-foreground"><LowVotes total={poll.totalVotes} /></p>}

        {/* Info */}
        <div className="px-4 py-3 space-y-2">
          {headerLabel && (
            <p className="text-[10px] font-bold uppercase tracking-wider text-primary">
              {headerLabel}
            </p>
          )}
          <h3 className="text-sm font-bold text-foreground">{poll.question}</h3>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {poll.totalVotes} {t('votes')}</span>
              {poll.category && <span className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-bold text-[10px]">{poll.category}</span>}
            </div>
            {resultsReady(poll.totalVotes) ? <>
            <div className="flex items-center gap-1">
              <ShareToStoryButton
                storyType="poll_result"
                content={{
                  poll_id: poll.id,
                  question: poll.question,
                  option_a: poll.option_a,
                  option_b: poll.option_b,
                  pct_a: poll.percentA,
                  pct_b: poll.percentB,
                  total_votes: poll.totalVotes,
                  winning_option: poll.percentA >= poll.percentB ? poll.option_a : poll.option_b,
                  winning_pct: Math.max(poll.percentA, poll.percentB),
                  image_a_url: poll.image_a_url,
                  image_b_url: poll.image_b_url,
                }}
                imageUrl={poll.percentA >= poll.percentB ? poll.image_a_url : poll.image_b_url}
                variant="icon"
              />
              <ShareButton
                pollId={poll.id}
                pollQuestion={poll.question}
                optionA={poll.option_a}
                optionB={poll.option_b}
                percentA={poll.percentA}
                percentB={poll.percentB}
                showResults={true}
                variant="icon"
              />
            </div>
            </> : null}
          </div>

          {/* Bars */}
          {resultsReady(poll.totalVotes) ? <>
          <div className="space-y-2 pt-1">
            <Bar label={poll.option_a} percent={poll.percentA} isWinner={isWinnerA} side="A" />
            <Bar label={poll.option_b} percent={poll.percentB} isWinner={!isWinnerA} side="B" />
          </div>
          </> : null}

          {genderTeaser && (
            <p className="text-[11px] text-muted-foreground text-center pt-1">{genderTeaser.text}</p>
          )}

          {/* Install-to-home-screen nudge after first vote */}
          <PWAInstallPrompt />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Bar({ label, percent, isWinner, side }: { label: string; percent: number; isWinner: boolean; side: 'A' | 'B' }) {
  const color = side === 'A' ? 'bg-option-a' : 'bg-option-b';
  return (
    <div>
      <div className="flex items-start justify-between gap-2 mb-0.5">
        <span dir="auto" className="min-w-0 flex-1 whitespace-normal break-words text-[clamp(0.625rem,2.8vw,0.75rem)] leading-tight font-medium text-foreground">{label}</span>
        <span className={`shrink-0 text-xs font-bold ${isWinner ? 'text-foreground' : 'text-muted-foreground'}`}>{percent}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${percent}%`, transition: 'width 0.5s ease-out' }} />
      </div>
    </div>
  );
}
