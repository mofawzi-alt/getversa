import { useState } from 'react';
import { MessageCircle, Send } from 'lucide-react';
import ShareButton from '@/components/poll/ShareButton';
import ShareImageCard from '@/components/poll/ShareImageCard';
import SharePollToFriendSheet from '@/components/messages/SharePollToFriendSheet';
import { useAuth } from '@/contexts/AuthContext';
import Button from './PreviewButton';
import type { PreviewLanguage, PreviewPoll } from './previewData';
import { shareOrigin } from '@/lib/sharePreview';

type T = (key: string, vars?: Record<string, string | number>) => string;

/**
 * Home V2 share row. It only arranges the existing share parts: ShareButton (native share sheet and copy link),
 * the WhatsApp link, SharePollToFriendSheet (chat and Add to Story) and the branded ShareImageCard.
 * Results are passed on only when this viewer is already allowed to see them.
 */
export default function PreviewShare({ poll, lang, t, choice, resultsVisible }: {
  poll: PreviewPoll; lang: PreviewLanguage; t: T; choice?: 'A' | 'B'; resultsVisible: boolean;
}) {
  const { user } = useAuth();
  const [friendSheet, setFriendSheet] = useState(false);
  const question = poll.question[lang];
  const optionA = poll.optionA[lang];
  const optionB = poll.optionB[lang];
  const percentA = resultsVisible ? poll.percentA : undefined;
  const percentB = resultsVisible ? 100 - poll.percentA : undefined;
  const pollUrl = `${shareOrigin()}/poll/${poll.id}`;
  const whatsappText = choice && resultsVisible
    ? `I picked ${choice === 'A' ? optionA : optionB} (${choice === 'A' ? percentA : percentB}% agree) 👀\n\n"${question}"\n\nWhat would you choose?`
    : `🗳️ ${question}\n\nA: ${optionA}\nB: ${optionB}`;
  const image = poll.imageA || poll.imageB || poll.heroImage || null;

  return (
    <div className="v2-share-panel mt-1 border-t border-[var(--v2-line)] pb-2 pt-2" onPointerDown={event => event.stopPropagation()}>
      <div className="flex flex-wrap items-center gap-2">
        <ShareButton pollId={poll.id} pollQuestion={question} optionA={optionA} optionB={optionB} percentA={percentA} percentB={percentB} showResults={resultsVisible} />
        <Button type="button" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${whatsappText}\n${pollUrl}`)}`, '_blank')}
          className="flex h-10 items-center gap-1.5 rounded-md border border-[var(--v2-line)] px-3 text-[13px] font-semibold text-[var(--v2-ink)]">
          <MessageCircle className="h-4 w-4" />{t('WhatsApp')}
        </Button>
        {user && (
          <Button type="button" onClick={() => setFriendSheet(true)}
            className="flex h-10 items-center gap-1.5 rounded-md bg-[var(--v2-accent)] px-3 text-[13px] font-bold text-[var(--v2-on-accent)]">
            <Send className="h-4 w-4" />{t('Chat & Story')}
          </Button>
        )}
      </div>
      {choice && resultsVisible && (
        <div className="mt-2">
          <ShareImageCard pollId={poll.id} question={question} optionA={optionA} optionB={optionB} percentA={poll.percentA} percentB={100 - poll.percentA}
            imageAUrl={poll.imageA || null} imageBUrl={poll.imageB || null} choice={choice} />
        </div>
      )}
      {user && (
        <SharePollToFriendSheet pollId={poll.id} pollQuestion={question} optionA={optionA} optionB={optionB} percentA={percentA} percentB={percentB}
          imageUrl={image} open={friendSheet} onOpenChange={setFriendSheet} />
      )}
    </div>
  );
}
