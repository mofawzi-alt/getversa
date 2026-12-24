import { PRESENTATION_STYLES } from '@/lib/cardTemplates';
import { useState, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Loader2, Upload, X, Calendar, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import QuestionVideoField from '@/components/admin/QuestionVideoField';
import { isVideoFile } from '@/lib/pollVideo';
import { QUESTION_MEDIA_ACCEPT, questionUploadProblem } from '@/lib/questionUpload';
import { uploadQuestionVideo } from '@/lib/pollVideoUpload';

interface Poll {
  id: string;
  question: string;
  option_a: string;
  option_b: string;
  image_a_url: string | null;
  image_b_url: string | null;
  category: string | null;
  intent_tag: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean | null;
  target_gender: string | null;
  target_age_range: string | null;
  target_country: string | null;
  target_countries: string[] | null;
  expiry_type?: string | null;
  batch_slot?: string | null;
  is_hot_take?: boolean | null;
  video_url?: string | null;
  video_poster_url?: string | null;
  video_a_url?: string | null;
  video_b_url?: string | null;
}

interface PollEditDialogProps {
  poll: Poll | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function PollEditDialog({ poll, open, onOpenChange }: PollEditDialogProps) {
  const queryClient = useQueryClient();
  const [question, setQuestion] = useState('');
  const [optionA, setOptionA] = useState('');
  const [optionB, setOptionB] = useState('');
  const [questionAr, setQuestionAr] = useState('');
  const [optionAAr, setOptionAAr] = useState('');
  const [optionBAr, setOptionBAr] = useState('');
  const [imageAUrl, setImageAUrl] = useState('');
  const [imageBUrl, setImageBUrl] = useState('');
  const [category, setCategory] = useState('');
  const [presentationStyle, setPresentationStyle] = useState('');
  const [intentTag, setIntentTag] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [imageAPreview, setImageAPreview] = useState('');
  const [imageBPreview, setImageBPreview] = useState('');
  const [imageAFile, setImageAFile] = useState<File | null>(null);
  const [imageBFile, setImageBFile] = useState<File | null>(null);
  // Videos the question already has (cleared when replaced or removed) and a newly chosen full-card video.
  const [videoA, setVideoA] = useState('');
  const [videoB, setVideoB] = useState('');
  const [fullVideo, setFullVideo] = useState('');
  const [fullPoster, setFullPoster] = useState('');
  const [fullVideoFile, setFullVideoFile] = useState<File | null>(null);
  const imageAInputRef = useRef<HTMLInputElement>(null);
  const imageBInputRef = useRef<HTMLInputElement>(null);
  const [targetCountries, setTargetCountries] = useState<string[]>([]);
  const [targetGenders, setTargetGenders] = useState<string[]>([]);
  const [targetAgeRanges, setTargetAgeRanges] = useState<string[]>([]);
  const [expiryType, setExpiryType] = useState<'evergreen' | 'trending' | 'campaign'>('trending');
  const [batchSlot, setBatchSlot] = useState<'morning' | 'afternoon' | 'evening' | 'none'>('none');
  const [isHotTake, setIsHotTake] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  const generateAIImages = async () => {
    if (!poll) return;
    if (!question.trim() || !optionA.trim() || !optionB.trim()) {
      toast.error('Fill question and both options first');
      return;
    }
    setIsGenerating(true);
    const t = toast.loading('Generating AI images...');
    try {
      const { data, error } = await supabase.functions.invoke('regen-poll-images', {
        body: { polls: [{ id: poll.id, question, option_a: optionA, option_b: optionB }] },
      });
      if (error) throw error;
      const result = data?.results?.[0];
      if (result?.status !== 'ok') throw new Error(result?.err || result?.status || 'Generation failed');
      // Re-fetch updated poll URLs
      const { data: fresh } = await supabase
        .from('polls')
        .select('image_a_url, image_b_url')
        .eq('id', poll.id)
        .single();
      if (fresh) {
        setImageAUrl(fresh.image_a_url || '');
        setImageBUrl(fresh.image_b_url || '');
        setImageAFile(null); setImageAPreview('');
        setImageBFile(null); setImageBPreview('');
        // New pictures no longer match the old option videos.
        setVideoA(''); setVideoB('');
      }
      queryClient.invalidateQueries({ queryKey: ['admin-polls'] });
      queryClient.invalidateQueries({ queryKey: ['campaign-polls', poll.id] });
      toast.success('AI images generated!', { id: t });
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || 'Failed to generate images', { id: t });
    } finally {
      setIsGenerating(false);
    }
  };

  // Sync state when poll changes
  const [lastPollId, setLastPollId] = useState<string | null>(null);
  if (poll && poll.id !== lastPollId) {
    setLastPollId(poll.id);
    setQuestion(poll.question);
    setOptionA(poll.option_a);
    setOptionB(poll.option_b);
    setQuestionAr((poll as any).question_ar || '');
    setOptionAAr((poll as any).option_a_ar || '');
    setOptionBAr((poll as any).option_b_ar || '');
    setImageAUrl(poll.image_a_url || '');
    setImageBUrl(poll.image_b_url || '');
    setVideoA(poll.video_a_url || '');
    setVideoB(poll.video_b_url || '');
    setFullVideo(poll.video_url || '');
    setFullPoster(poll.video_poster_url || '');
    setFullVideoFile(null);
    setCategory(poll.category || '');
    setPresentationStyle((poll as any).presentation_style || '');
    setIntentTag(poll.intent_tag || '');
    setStartsAt(poll.starts_at ? new Date(poll.starts_at).toISOString().slice(0, 16) : '');
    setEndsAt(poll.ends_at ? new Date(poll.ends_at).toISOString().slice(0, 16) : '');
    setImageAPreview('');
    setImageBPreview('');
    setImageAFile(null);
    setImageBFile(null);
    setTargetCountries(poll.target_countries || []);
    setTargetGenders(poll.target_gender ? poll.target_gender.split(',') : []);
    setTargetAgeRanges(poll.target_age_range ? poll.target_age_range.split(',') : []);
    setExpiryType(((poll as any).expiry_type as any) || 'trending');
    setBatchSlot(((poll as any).batch_slot as any) || 'none');
    setIsHotTake(!!(poll as any).is_hot_take);
  }

  const uploadImage = async (file: File): Promise<string | null> => {
    const problem = await questionUploadProblem(file, true);
    if (problem) throw new Error(problem);
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `polls/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from('poll-images').upload(path, file, { contentType: file.type });
    if (error) { console.error(error); return null; }
    return supabase.storage.from('poll-images').getPublicUrl(path).data.publicUrl;
  };

  const handleImageSelect = async (file: File, option: 'A' | 'B') => {
    const problem = await questionUploadProblem(file);
    if (problem) { toast.error(problem); return; }
    // Replacing an option's media drops the video it had; a new video is saved with its own still frame.
    if (option === 'A') setVideoA(''); else setVideoB('');
    if (isVideoFile(file)) {
      const url = URL.createObjectURL(file);
      if (option === 'A') { setImageAFile(file); setImageAPreview(url); } else { setImageBFile(file); setImageBPreview(url); }
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      if (option === 'A') {
        setImageAFile(file);
        setImageAPreview(e.target?.result as string);
      } else {
        setImageBFile(file);
        setImageBPreview(e.target?.result as string);
      }
    };
    reader.readAsDataURL(file);
  };

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!poll) return;
      setIsUploading(true);

      let finalImageA = imageAUrl;
      let finalImageB = imageBUrl;
      let finalVideoA = videoA;
      let finalVideoB = videoB;
      let finalFullVideo = fullVideo;
      let finalFullPoster = fullVideo ? fullPoster : '';
      if (imageAFile && isVideoFile(imageAFile)) {
        const saved = await uploadQuestionVideo(imageAFile);
        finalImageA = saved.stillUrl;
        finalVideoA = saved.videoUrl;
      } else if (imageAFile) {
        const url = await uploadImage(imageAFile);
        if (url) finalImageA = url;
      }
      if (imageBFile && isVideoFile(imageBFile)) {
        const saved = await uploadQuestionVideo(imageBFile);
        finalImageB = saved.stillUrl;
        finalVideoB = saved.videoUrl;
      } else if (imageBFile) {
        const url = await uploadImage(imageBFile);
        if (url) finalImageB = url;
      }
      if (fullVideoFile) {
        const saved = await uploadQuestionVideo(fullVideoFile);
        finalFullVideo = saved.videoUrl;
        finalFullPoster = saved.stillUrl;
        // Screens that show photos only (stories, search, sharing) use the still frame.
        if (!finalImageA) finalImageA = saved.stillUrl;
        if (!finalImageB) finalImageB = saved.stillUrl;
      }

      // Recompute ends_at if expiry type changed to trending and no explicit endsAt
      let computedEndsAt = endsAt ? new Date(endsAt).toISOString() : null;
      if (expiryType === 'evergreen') {
        computedEndsAt = null;
      } else if (expiryType === 'trending' && !endsAt) {
        computedEndsAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
      }

      const { error } = await supabase
        .from('polls')
        .update({
          question,
          option_a: optionA,
          option_b: optionB,
          question_ar: questionAr.trim() || null,
          option_a_ar: optionAAr.trim() || null,
          option_b_ar: optionBAr.trim() || null,
          image_a_url: finalImageA || null,
          image_b_url: finalImageB || null,
          // Written only when this screen knew the question's videos or a new one was added, so an edit never wipes a video it did not load.
          ...(poll.video_url !== undefined || fullVideoFile || finalVideoA || finalVideoB ? {
            video_url: finalFullVideo || null,
            video_poster_url: finalFullPoster || null,
            video_a_url: finalFullVideo ? null : finalVideoA || null,
            video_b_url: finalFullVideo ? null : finalVideoB || null,
          } : {}),
          category: category || null,
          // Written only when this screen loaded the question's style or one was picked, so an edit never clears it by accident.
          ...((poll as any).presentation_style !== undefined || presentationStyle ? { presentation_style: presentationStyle || null } : {}),
          intent_tag: intentTag || null,
          starts_at: startsAt ? new Date(startsAt).toISOString() : null,
          ends_at: computedEndsAt,
          expiry_type: expiryType,
          batch_slot: batchSlot,
          is_hot_take: isHotTake,
          target_countries: targetCountries.length > 0 ? targetCountries : [],
          target_gender: targetGenders.length > 0 ? targetGenders.join(',') : null,
          target_age_range: targetAgeRanges.length > 0 ? targetAgeRanges.join(',') : null,
        } as any)
        .eq('id', poll.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-polls'] });
      toast.success('Poll updated!');
      onOpenChange(false);
      setIsUploading(false);
    },
    onError: (error: any) => {
      toast.error(/video/i.test(error?.message || '') ? error.message : 'Failed to update poll');
      setIsUploading(false);
    },
  });

  if (!poll) return null;

  const currentImageA = imageAPreview || imageAUrl;
  const currentImageB = imageBPreview || imageBUrl;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="left-4 right-4 top-4 max-h-[calc(100dvh-2rem)] w-auto max-w-none translate-x-0 translate-y-0 overflow-y-auto p-4 sm:left-[50%] sm:right-auto sm:top-[50%] sm:w-[calc(100vw-2rem)] sm:max-w-lg sm:translate-x-[-50%] sm:translate-y-[-50%] sm:p-6">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle>Edit Poll</DialogTitle>
          <DialogDescription>Update poll details, images, and schedule.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label>Question</Label>
            <Input value={question} onChange={(e) => setQuestion(e.target.value)} className="bg-secondary" />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>Option A</Label>
              <Input value={optionA} onChange={(e) => setOptionA(e.target.value)} className="bg-secondary" />
            </div>
            <div>
              <Label>Option B</Label>
              <Input value={optionB} onChange={(e) => setOptionB(e.target.value)} className="bg-secondary" />
            </div>
          </div>

          {/* Arabic version — optional */}
          <details className="rounded-lg border border-border p-3">
            <summary className="text-xs font-semibold cursor-pointer text-muted-foreground">
              Arabic version (optional)
            </summary>
            <div className="space-y-3 mt-3" dir="rtl">
              <div>
                <Label className="text-xs">السؤال</Label>
                <Input dir="rtl" value={questionAr} onChange={(e) => setQuestionAr(e.target.value)} className="bg-secondary" />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label className="text-xs">الاختيار أ</Label>
                  <Input dir="rtl" value={optionAAr} onChange={(e) => setOptionAAr(e.target.value)} className="bg-secondary" />
                </div>
                <div>
                  <Label className="text-xs">الاختيار ب</Label>
                  <Input dir="rtl" value={optionBAr} onChange={(e) => setOptionBAr(e.target.value)} className="bg-secondary" />
                </div>
              </div>
            </div>
          </details>

          {/* Images */}
          <div className="flex items-center justify-between gap-2">
            <Label className="text-sm">Images</Label>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={generateAIImages}
              disabled={isGenerating || isUploading}
              className="h-8 text-xs"
            >
              {isGenerating ? (
                <><Loader2 className="h-3 w-3 animate-spin mr-1.5" /> Generating...</>
              ) : (
                <><Sparkles className="h-3 w-3 mr-1.5" /> Generate with AI</>
              )}
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>Image A</Label>
              <p className="text-xs text-muted-foreground">JPG / PNG photo or MP4 video, up to 5 MB. Each video gets its own still frame automatically.</p>
              <input type="file" accept={QUESTION_MEDIA_ACCEPT} data-testid="option-a-media-input" ref={imageAInputRef} onChange={(e) => e.target.files?.[0] && handleImageSelect(e.target.files[0], 'A')} className="hidden" />
              {currentImageA ? (
                <div className="relative mt-2">
                  {imageAFile && isVideoFile(imageAFile)
                    ? <video src={currentImageA} className="w-full h-24 object-cover rounded-lg" muted autoPlay loop playsInline />
                    : <img src={currentImageA} alt="A" className="w-full h-24 object-cover rounded-lg" />}
                  <Button type="button" variant="outline" className="w-full mt-2" onClick={() => imageAInputRef.current?.click()}>Replace photo / video A</Button>
                  {videoA && !imageAFile && <p className="mt-1 text-[11px] text-muted-foreground">Plays a video on Home. <button type="button" className="underline" onClick={() => setVideoA('')}>Remove video</button></p>}
                  <button onClick={() => { setImageAFile(null); setImageAPreview(''); setImageAUrl(''); setVideoA(''); }} className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-full p-1">
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <Button type="button" variant="outline" className="w-full mt-2" onClick={() => imageAInputRef.current?.click()}>
                  <Upload className="h-4 w-4 mr-2" /> Upload
                </Button>
              )}
              {!currentImageA && (
                <Input value={imageAUrl} onChange={(e) => setImageAUrl(e.target.value)} placeholder="Or paste URL..." className="bg-secondary mt-2 text-xs" />
              )}
            </div>
            <div>
              <Label>Image B</Label>
              <p className="text-xs text-muted-foreground">JPG / PNG photo or MP4 video, up to 5 MB. Each video gets its own still frame automatically.</p>
              <input type="file" accept={QUESTION_MEDIA_ACCEPT} data-testid="option-b-media-input" ref={imageBInputRef} onChange={(e) => e.target.files?.[0] && handleImageSelect(e.target.files[0], 'B')} className="hidden" />
              {currentImageB ? (
                <div className="relative mt-2">
                  {imageBFile && isVideoFile(imageBFile)
                    ? <video src={currentImageB} className="w-full h-24 object-cover rounded-lg" muted autoPlay loop playsInline />
                    : <img src={currentImageB} alt="B" className="w-full h-24 object-cover rounded-lg" />}
                  <Button type="button" variant="outline" className="w-full mt-2" onClick={() => imageBInputRef.current?.click()}>Replace photo / video B</Button>
                  {videoB && !imageBFile && <p className="mt-1 text-[11px] text-muted-foreground">Plays a video on Home. <button type="button" className="underline" onClick={() => setVideoB('')}>Remove video</button></p>}
                  <button onClick={() => { setImageBFile(null); setImageBPreview(''); setImageBUrl(''); setVideoB(''); }} className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-full p-1">
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <Button type="button" variant="outline" className="w-full mt-2" onClick={() => imageBInputRef.current?.click()}>
                  <Upload className="h-4 w-4 mr-2" /> Upload
                </Button>
              )}
              {!currentImageB && (
                <Input value={imageBUrl} onChange={(e) => setImageBUrl(e.target.value)} placeholder="Or paste URL..." className="bg-secondary mt-2 text-xs" />
              )}
          </div>
          </div>


          <QuestionVideoField file={fullVideoFile} onFile={setFullVideoFile} existingUrl={fullVideo} onRemoveExisting={() => { setFullVideo(''); setFullPoster(''); }} />

          <div>
            <Label>Presentation style on Home (optional)</Label>
            <select data-testid="presentation-style" value={presentationStyle} onChange={(e) => setPresentationStyle(e.target.value)} className="w-full h-10 px-3 rounded-md bg-secondary border border-border text-sm">
              <option value="">Automatic (from the photos or video)</option>
                {PRESENTATION_STYLES.map(style => <option key={style.value} value={style.value}>{style.label}</option>)}
            </select>
            <p className="mt-1 text-xs text-muted-foreground">Leave on Automatic to let Home choose. A full-card video always uses the video layout.</p>
          </div>

          {/* Category & Intent */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>Category</Label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 px-3 rounded-md bg-secondary border border-border text-sm"
              >
                <option value="">Select a category...</option>
                <option value="Relationships">❤️ Relationships</option>
                <option value="Money">💰 Money</option>
                <option value="Education">🎓 Education</option>
                <option value="Digital Life">📱 Digital Life</option>
                <option value="Food">🍔 Food</option>
                <option value="Entertainment">🎬 Entertainment</option>
                <option value="Lifestyle">🌍 Lifestyle</option>
                <option value="Egypt">🇪🇬 Egypt</option>
              </select>
            </div>
            <div>
              <Label>Intent Tag</Label>
              <Input value={intentTag} onChange={(e) => setIntentTag(e.target.value)} className="bg-secondary" />
            </div>
          </div>

          {/* Schedule */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label className="flex items-center gap-1"><Calendar className="h-3 w-3" /> Starts</Label>
              <Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="bg-secondary text-xs" />
            </div>
            <div>
              <Label className="flex items-center gap-1"><Calendar className="h-3 w-3" /> Ends</Label>
              <Input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="bg-secondary text-xs" />
            </div>
          </div>

          {/* Expiry & Batch */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>Expiry Type</Label>
              <select
                value={expiryType}
                onChange={(e) => setExpiryType(e.target.value as any)}
                disabled={isHotTake}
                className="w-full h-10 px-3 rounded-md bg-secondary border border-border text-sm disabled:opacity-50"
              >
                <option value="evergreen">Evergreen (never expires)</option>
                <option value="trending">Trending (48h)</option>
                <option value="campaign">Campaign (synced)</option>
              </select>
            </div>
            <div>
              <Label>Batch Slot</Label>
              <select
                value={batchSlot}
                onChange={(e) => setBatchSlot(e.target.value as any)}
                className="w-full h-10 px-3 rounded-md bg-secondary border border-border text-sm"
              >
                <option value="none">None (immediate)</option>
                <option value="morning">Morning (9 AM Cairo)</option>
                <option value="afternoon">Afternoon (2 PM Cairo)</option>
                <option value="evening">Evening (7 PM Cairo)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="editIsHotTake"
              checked={isHotTake}
              onChange={(e) => setIsHotTake(e.target.checked)}
              className="h-4 w-4 rounded border-border"
            />
            <Label htmlFor="editIsHotTake" className="text-sm">🔥 Hot Take (forces evergreen)</Label>
          </div>
          {/* Demographics */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Target Gender <span className="text-muted-foreground text-xs">(optional)</span></Label>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {['Male', 'Female'].map(g => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setTargetGenders(prev => prev.includes(g) ? prev.filter(x => x !== g) : [...prev, g])}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                      targetGenders.includes(g)
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-secondary text-muted-foreground border-border'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label>Target Age <span className="text-muted-foreground text-xs">(optional)</span></Label>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {['18-24', '25-34', '35-44', '45+'].map(a => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setTargetAgeRanges(prev => prev.includes(a) ? prev.filter(x => x !== a) : [...prev, a])}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                      targetAgeRanges.includes(a)
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-secondary text-muted-foreground border-border'
                    }`}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Target Countries */}
          <div>
            <Label>Target Countries <span className="text-muted-foreground text-xs">(none = all)</span></Label>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {['Egypt', 'Saudi Arabia', 'United Arab Emirates', 'Qatar', 'Kuwait', 'Bahrain', 'Oman', 'Jordan', 'Lebanon', 'Iraq', 'Palestine'].map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setTargetCountries(prev => prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c])}
                  className={`px-2 py-0.5 rounded-full text-xs font-medium border transition-colors ${
                    targetCountries.includes(c)
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-secondary text-muted-foreground border-border'
                  }`}
                >
                  {c === 'United Arab Emirates' ? 'UAE' : c}
                </button>
              ))}
            </div>
          </div>

          <Button
            onClick={() => updateMutation.mutate()}
            disabled={!question || !optionA || !optionB || updateMutation.isPending || isUploading}
            className="w-full bg-gradient-primary"
          >
            {(updateMutation.isPending || isUploading) ? (
              <><Loader2 className="h-4 w-4 animate-spin mr-2" />{isUploading ? 'Uploading...' : 'Saving...'}</>
            ) : 'Save Changes'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
