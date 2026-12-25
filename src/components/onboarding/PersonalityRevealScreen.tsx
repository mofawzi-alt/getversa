import { Button } from '@/components/ui/button';
import { useT } from '@/hooks/useT';
import TasteIdentityCard from '@/components/taste/TasteIdentityCard';

/** After the first questions: an early read of the member's one taste identity ("So far you look like…"). */
export default function PersonalityRevealScreen({ onComplete }: { onComplete: () => void }) {
  const { t } = useT();
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 bg-background p-6">
      <div className="w-full max-w-sm"><TasteIdentityCard /></div>
      <Button onClick={onComplete} className="w-full max-w-sm">{t('Keep choosing')}</Button>
    </div>
  );
}
