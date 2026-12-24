import { useEffect, useMemo, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { VIDEO_ACCEPT } from '@/lib/pollVideo';
import { questionUploadProblem } from '@/lib/questionUpload';

interface Props {
  /** A newly chosen video, not saved yet. */
  file: File | null;
  onFile: (file: File | null) => void;
  /** The video the question already has, when editing. */
  existingUrl?: string;
  onRemoveExisting?: () => void;
}

/** Admin field for a question's one full-card video (MP4, 5 MB at most). */
export default function QuestionVideoField({ file, onFile, existingUrl, onRemoveExisting }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const shown = preview || existingUrl || '';
  const choose = async (picked: File | undefined) => {
    if (!picked) return;
    const problem = await questionUploadProblem(picked);
    if (problem) { toast.error(problem); return; }
    onFile(picked);
  };
  return (
    <div>
      <Label>Full-card video (optional)</Label>
      <p className="text-xs text-muted-foreground mt-1">
        One MP4 up to 5 MB. It plays muted on Home behind the question and both options, and replaces any option videos. A still picture is saved from it automatically.
      </p>
      <input type="file" accept={VIDEO_ACCEPT} ref={input} className="hidden" data-testid="full-video-input"
        onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }} />
      {shown ? (
        <div className="relative mt-2">
          <video src={shown} className="w-full h-32 object-cover rounded-lg bg-muted" muted autoPlay loop playsInline />
          <button type="button" aria-label="Remove video" onClick={() => { if (file) onFile(null); else onRemoveExisting?.(); }}
            className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-full p-1">
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <Button type="button" variant="outline" className="w-full mt-2" onClick={() => input.current?.click()}>
          <Upload className="h-4 w-4 mr-2" />
          Upload video
        </Button>
      )}
    </div>
  );
}
