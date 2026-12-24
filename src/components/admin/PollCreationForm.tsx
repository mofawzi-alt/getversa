import { useState, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, X, Check, Upload, Target, Plus } from 'lucide-react';
import { toast } from 'sonner';
import QuestionVideoField from '@/components/admin/QuestionVideoField';
import { MAX_VIDEO_BYTES, videoFileProblem } from '@/lib/pollVideo';
import { uploadQuestionVideo } from '@/lib/pollVideoUpload';

// Media upload validation constants
const ALLOWED_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4'];
const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB for images
const MAX_VIDEO_SIZE = MAX_VIDEO_BYTES; // 5MB
const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'mp4'];
const VIDEO_EXTENSIONS = ['mp4'];

interface PollCreationFormProps {
  userId: string;
  onClose: () => void;
  onSuccess?: (pollId: string, optionA: string, optionB: string) => void;
  campaignId?: string;
  entityName?: string;
  compact?: boolean;
}

export default function PollCreationForm({ 
  userId, 
  onClose, 
  onSuccess,
  campaignId,
  entityName: initialEntityName,
  compact = false
}: PollCreationFormProps) {
  const queryClient = useQueryClient();
  
  const [question, setQuestion] = useState('');
  const [optionA, setOptionA] = useState('');
  const [optionB, setOptionB] = useState('');
  const [questionAr, setQuestionAr] = useState('');
  const [optionAAr, setOptionAAr] = useState('');
  const [optionBAr, setOptionBAr] = useState('');
  const [imageAUrl, setImageAUrl] = useState('');
  const [imageBUrl, setImageBUrl] = useState('');
  const [imageAFile, setImageAFile] = useState<File | null>(null);
  const [imageBFile, setImageBFile] = useState<File | null>(null);
  const [fullVideoFile, setFullVideoFile] = useState<File | null>(null);
  const [imageAPreview, setImageAPreview] = useState('');
  const [imageBPreview, setImageBPreview] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [category, setCategory] = useState('');
  const [tags, setTags] = useState('');
  const [isDailyPoll, setIsDailyPoll] = useState(true);
  const [weightScore, setWeightScore] = useState(500);
  const [targetGender, setTargetGender] = useState('');
  const [targetAgeRange, setTargetAgeRange] = useState('');
  const [targetCountries, setTargetCountries] = useState<string[]>([]);
  const [intentTag, setIntentTag] = useState('');
  const [tagA, setTagA] = useState('');
  const [tagB, setTagB] = useState('');
  const [showCustomIntentInput, setShowCustomIntentInput] = useState(false);
  const [customIntentName, setCustomIntentName] = useState('');
  const [entityName, setEntityName] = useState(initialEntityName || '');
  const [expiryType, setExpiryType] = useState<'evergreen' | 'trending' | 'campaign'>('trending');
  const [batchSlot, setBatchSlot] = useState<'morning' | 'afternoon' | 'evening' | 'none'>('none');
  const [isHotTake, setIsHotTake] = useState(false);
  const [sendPush, setSendPush] = useState(true);
  
  const imageAInputRef = useRef<HTMLInputElement>(null);
  const imageBInputRef = useRef<HTMLInputElement>(null);

  const isVideoFile = (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    return VIDEO_EXTENSIONS.includes(ext) || file.type.startsWith('video/');
  };

  const handleImageSelect = (file: File, option: 'A' | 'B') => {
    const isVideo = isVideoFile(file);
    const maxSize = isVideo ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE;
    const problem = isVideo ? videoFileProblem(file) : file.size > maxSize ? 'Max 5MB for images' : null;
    if (problem) {
      toast.error(problem);
      return;
    }
    if (isVideo) {
      // For videos, create an object URL for preview
      const url = URL.createObjectURL(file);
      if (option === 'A') {
        setImageAFile(file);
        setImageAPreview(url);
        setImageAUrl('');
      } else {
        setImageBFile(file);
        setImageBPreview(url);
        setImageBUrl('');
      }
    } else {
      const reader = new FileReader();
      reader.onload = (e) => {
        if (option === 'A') {
          setImageAFile(file);
          setImageAPreview(e.target?.result as string);
          setImageAUrl('');
        } else {
          setImageBFile(file);
          setImageBPreview(e.target?.result as string);
          setImageBUrl('');
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const uploadImage = async (file: File): Promise<string | null> => {
    if (!ALLOWED_MEDIA_TYPES.includes(file.type)) {
      toast.error('Allowed: JPEG, PNG, GIF, WebP, MP4');
      return null;
    }

    const isVideo = isVideoFile(file);
    const maxSize = isVideo ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE;
    if (file.size > maxSize) {
      toast.error(`Max ${isVideo ? '5MB' : '5MB'}`);
      return null;
    }

    const fileExt = file.name.split('.').pop()?.toLowerCase();
    if (!fileExt || !ALLOWED_EXTENSIONS.includes(fileExt)) {
      toast.error('Invalid file extension');
      return null;
    }

    const fileName = `${crypto.randomUUID()}.${fileExt}`;
    const filePath = `polls/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('poll-images')
      .upload(filePath, file, {
        contentType: file.type,
      });

    if (uploadError) {
      console.error('Upload error:', uploadError);
      return null;
    }

    const { data } = supabase.storage
      .from('poll-images')
      .getPublicUrl(filePath);

    return data.publicUrl;
  };

  const createPollMutation = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error('Not authenticated');
      
      setIsUploading(true);
      
      // Upload images if files are selected
      let finalImageAUrl = imageAUrl;
      let finalImageBUrl = imageBUrl;
      
      // A video goes to the videos store; its still frame becomes the option's picture.
      let videoAUrl: string | null = null;
      let videoBUrl: string | null = null;
      let fullVideoUrl: string | null = null;
      let fullPosterUrl: string | null = null;
      if (imageAFile && isVideoFile(imageAFile)) {
        const saved = await uploadQuestionVideo(imageAFile);
        finalImageAUrl = saved.stillUrl;
        videoAUrl = saved.videoUrl;
      } else if (imageAFile) {
        const uploadedUrl = await uploadImage(imageAFile);
        if (uploadedUrl) finalImageAUrl = uploadedUrl;
      }
      
      if (imageBFile && isVideoFile(imageBFile)) {
        const saved = await uploadQuestionVideo(imageBFile);
        finalImageBUrl = saved.stillUrl;
        videoBUrl = saved.videoUrl;
      } else if (imageBFile) {
        const uploadedUrl = await uploadImage(imageBFile);
        if (uploadedUrl) finalImageBUrl = uploadedUrl;
      }

      if (fullVideoFile) {
        const saved = await uploadQuestionVideo(fullVideoFile);
        fullVideoUrl = saved.videoUrl;
        fullPosterUrl = saved.stillUrl;
        // Screens that show photos only (stories, search, sharing) use the still frame.
        if (!finalImageAUrl) finalImageAUrl = saved.stillUrl;
        if (!finalImageBUrl) finalImageBUrl = saved.stillUrl;
      }
      
      // Compute ends_at based on expiry type
      const startsAt = new Date();
      let endsAt: Date | null = null;
      if (expiryType === 'trending') {
        endsAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 hours
      }
      // evergreen → null, campaign → null (synced via trigger from campaign.expires_at)
      
      const { data: poll, error } = await supabase
        .from('polls')
        .insert({
          question,
          option_a: optionA,
          option_b: optionB,
          question_ar: questionAr.trim() || null,
          option_a_ar: optionAAr.trim() || null,
          option_b_ar: optionBAr.trim() || null,
          image_a_url: finalImageAUrl || null,
          image_b_url: finalImageBUrl || null,
          video_url: fullVideoUrl,
          video_poster_url: fullPosterUrl,
          video_a_url: fullVideoUrl ? null : videoAUrl,
          video_b_url: fullVideoUrl ? null : videoBUrl,
          category: category,
          tags: tags.trim() ? tags.split(',').map(t => t.trim()).filter(Boolean) : [],
          created_by: userId,
          is_daily_poll: isDailyPoll,
          starts_at: startsAt.toISOString(),
          ends_at: endsAt ? endsAt.toISOString() : null,
          expiry_type: expiryType,
          batch_slot: batchSlot,
          is_hot_take: isHotTake,
          target_gender: targetGender || null,
          target_age_range: targetAgeRange || null,
          target_country: null,
          target_countries: targetCountries.length > 0 ? targetCountries : [],
           intent_tag: intentTag || null,
           option_a_tag: tagA || null,
           option_b_tag: tagB || null,
           weight_score: weightScore,
         } as any)
        .select()
        .single();
      
      if (error) throw error;
      
      // If this is part of a campaign, add to campaign_polls
      if (campaignId && entityName && poll) {
        const { error: campaignError } = await (supabase
          .from('campaign_polls' as any)
          .insert({
            campaign_id: campaignId,
            poll_id: poll.id,
            entity_name: entityName,
          }) as any);
        
        if (campaignError) {
          console.error('Failed to add poll to campaign:', campaignError);
          // Don't throw - poll was created successfully
        }
      }
      
      return poll;
    },
    onSuccess: (poll) => {
      queryClient.invalidateQueries({ queryKey: ['admin-polls'] });
      if (campaignId) {
        queryClient.invalidateQueries({ queryKey: ['campaign-polls', campaignId] });
        queryClient.invalidateQueries({ queryKey: ['campaign-results', campaignId] });
        queryClient.invalidateQueries({ queryKey: ['all-polls-for-campaign'] });
      }
      toast.success(campaignId ? 'Poll created and added to campaign!' : 'Poll created with 24-hour window!');

      // Fire-and-forget push broadcast to all users (bypasses governance cap)
      if (sendPush && poll) {
        supabase.functions.invoke('send-push-notification', {
          body: {
            title: 'New poll on Versa 🔥',
            body: poll.question,
            url: `/home?poll=${poll.id}`,
            poll_id: poll.id,
          },
        }).then(({ error }) => {
          if (error) toast.error('Poll created, but push failed: ' + error.message);
          else toast.success('Push sent to all users');
        });
      }

      if (onSuccess && poll) {
        onSuccess(poll.id, poll.option_a, poll.option_b);
      }

      onClose();
    },
    onError: (error: any) => {
      toast.error(/video/i.test(error?.message || '') ? error.message : 'Failed to create poll');
      setIsUploading(false);
    },
  });

  return (
    <div className={`space-y-4 ${compact ? '' : 'glass rounded-xl p-4'}`}>
      {!compact && (
        <div className="flex justify-between items-center">
          <h3 className="font-semibold">{campaignId ? 'Create Poll for Campaign' : 'Create Poll'}</h3>
          <button onClick={onClose}>
            <X className="h-5 w-5 text-muted-foreground" />
          </button>
        </div>
      )}
      
      {/* Campaign Entity Selection */}
      {campaignId && (
        <div className="p-3 rounded-lg bg-primary/10 border border-primary/20">
          <Label className="text-xs font-medium text-primary">Entity to Track in Campaign</Label>
          <p className="text-xs text-muted-foreground mb-2">
            Which option represents the entity you want to track? (e.g., "Vodafone" in a telecom comparison)
          </p>
          <div className="flex gap-2 flex-wrap">
            {optionA && (
              <Button
                type="button"
                variant={entityName === optionA ? "default" : "outline"}
                size="sm"
                onClick={() => setEntityName(optionA)}
                className="text-xs"
              >
                A: {optionA}
              </Button>
            )}
            {optionB && (
              <Button
                type="button"
                variant={entityName === optionB ? "default" : "outline"}
                size="sm"
                onClick={() => setEntityName(optionB)}
                className="text-xs"
              >
                B: {optionB}
              </Button>
            )}
            <Input
              value={entityName}
              onChange={(e) => setEntityName(e.target.value)}
              placeholder="Or enter custom entity name..."
              className="flex-1 min-w-[150px] h-8 text-xs bg-background"
            />
          </div>
        </div>
      )}
      
      <div className="space-y-3">
        <div>
          <Label>Question</Label>
          <Input 
            value={question} 
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="What do you prefer?"
            className="bg-secondary"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Option A</Label>
            <Input 
              value={optionA} 
              onChange={(e) => setOptionA(e.target.value)}
              placeholder="First option"
              className="bg-secondary"
            />
          </div>
          <div>
            <Label>Option B</Label>
            <Input 
              value={optionB} 
              onChange={(e) => setOptionB(e.target.value)}
              placeholder="Second option"
              className="bg-secondary"
            />
          </div>
        </div>

        {/* Arabic version — optional */}
        <details className="rounded-lg border border-border p-3">
          <summary className="text-xs font-semibold cursor-pointer text-muted-foreground">
            Arabic version (optional — auto-translated if left empty)
          </summary>
          <div className="space-y-3 mt-3" dir="rtl">
            <div>
              <Label className="text-xs">السؤال</Label>
              <Input dir="rtl" value={questionAr} onChange={(e) => setQuestionAr(e.target.value)} className="bg-secondary" />
            </div>
            <div className="grid grid-cols-2 gap-3">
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

        {/* Behavioral tags per option */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-xs text-muted-foreground">Tag A (behavioral)</Label>
            <Input
              value={tagA}
              onChange={(e) => setTagA(e.target.value)}
              placeholder="e.g. convenience"
              className="bg-secondary text-xs"
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Tag B (behavioral)</Label>
            <Input
              value={tagB}
              onChange={(e) => setTagB(e.target.value)}
              placeholder="e.g. price_sensitive"
              className="bg-secondary text-xs"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Image A</Label>
            <input 
              type="file" 
              accept=".jpg,.jpeg,.png,.gif,.webp,.mp4"
              ref={imageAInputRef}
              onChange={(e) => e.target.files?.[0] && handleImageSelect(e.target.files[0], 'A')}
              className="hidden"
            />
            {imageAPreview ? (
              <div className="relative mt-2">
                {imageAFile && isVideoFile(imageAFile) ? (
                  <video src={imageAPreview} className="w-full h-24 object-cover rounded-lg" muted autoPlay loop playsInline />
                ) : (
                  <img src={imageAPreview} alt="Option A" className="w-full h-24 object-cover rounded-lg" />
                )}
                <button 
                  onClick={() => { setImageAFile(null); setImageAPreview(''); }}
                  className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-full p-1"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <Button 
                type="button" 
                variant="outline" 
                className="w-full mt-2"
                onClick={() => imageAInputRef.current?.click()}
              >
                <Upload className="h-4 w-4 mr-2" />
                Upload
              </Button>
            )}
            {!imageAPreview && (
              <Input 
                value={imageAUrl} 
                onChange={(e) => setImageAUrl(e.target.value)}
                placeholder="Or paste URL..."
                className="bg-secondary mt-2 text-xs"
              />
            )}
          </div>
          <div>
            <Label>Image B</Label>
            <input 
              type="file" 
              accept=".jpg,.jpeg,.png,.gif,.webp,.mp4"
              ref={imageBInputRef}
              onChange={(e) => e.target.files?.[0] && handleImageSelect(e.target.files[0], 'B')}
              className="hidden"
            />
            {imageBPreview ? (
              <div className="relative mt-2">
                {imageBFile && isVideoFile(imageBFile) ? (
                  <video src={imageBPreview} className="w-full h-24 object-cover rounded-lg" muted autoPlay loop playsInline />
                ) : (
                  <img src={imageBPreview} alt="Option B" className="w-full h-24 object-cover rounded-lg" />
                )}
                <button 
                  onClick={() => { setImageBFile(null); setImageBPreview(''); }}
                  className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-full p-1"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <Button 
                type="button" 
                variant="outline" 
                className="w-full mt-2"
                onClick={() => imageBInputRef.current?.click()}
              >
                <Upload className="h-4 w-4 mr-2" />
                Upload
              </Button>
            )}
            {!imageBPreview && (
              <Input 
                value={imageBUrl} 
                onChange={(e) => setImageBUrl(e.target.value)}
                placeholder="Or paste URL..."
                className="bg-secondary mt-2 text-xs"
              />
            )}
          </div>
        </div>
        <QuestionVideoField file={fullVideoFile} onFile={setFullVideoFile} />
        <div>
          <Label>Category <span className="text-destructive">*</span></Label>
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
          {!category && <p className="text-xs text-destructive mt-1">Category is required</p>}
        </div>
        <div>
          <Label>Tags <span className="text-muted-foreground text-xs">(optional, comma-separated)</span></Label>
          <Input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="e.g. delivery, food, grocery, ride-hailing, price-sensitive, convenience"
            className="bg-secondary"
          />
        </div>
        <div className="flex items-center gap-3">
          <input 
            type="checkbox" 
            id="isDailyPoll"
            checked={isDailyPoll} 
            onChange={(e) => setIsDailyPoll(e.target.checked)}
            className="h-4 w-4 rounded border-border"
          />
          <Label htmlFor="isDailyPoll" className="text-sm">
            Daily Poll (24-hour visibility)
          </Label>
        </div>

        {/* Expiry behavior */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-sm font-medium">Expiry Type</Label>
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
            {isHotTake && <p className="text-[10px] text-muted-foreground mt-1">Hot takes are forced to evergreen</p>}
          </div>
          <div>
            <Label className="text-sm font-medium">Batch Slot</Label>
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

        <div className="flex items-center gap-3">
          <input
            type="checkbox"
            id="sendPush"
            checked={sendPush}
            onChange={(e) => setSendPush(e.target.checked)}
            className="h-4 w-4 rounded border-border"
          />
          <Label htmlFor="sendPush" className="text-sm">
            🔔 Send push notification to all users on create
          </Label>
        </div>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="checkbox"
            id="isHotTake"
            checked={isHotTake}
            onChange={(e) => setIsHotTake(e.target.checked)}
            className="h-4 w-4 rounded border-border"
          />
          <Label htmlFor="isHotTake" className="text-sm">
            🔥 Hot Take (always evergreen, prioritized)
          </Label>
        </div>

        {/* Weight Score / Priority */}
        <div>
          <Label className="text-sm font-medium">Priority (Weight Score)</Label>
          <div className="flex items-center gap-3 mt-1">
            <Input
              type="number"
              min={1}
              max={1000}
              value={weightScore}
              onChange={(e) => setWeightScore(Number(e.target.value) || 1)}
              className="w-24 h-9 bg-card border-border"
            />
            <span className="text-xs text-muted-foreground">
              Higher = appears sooner in feed (default: 500)
            </span>
          </div>
        </div>
        
        {/* Demographic Targeting */}
        <div className="border-t border-border pt-4 mt-4">
          <div className="flex items-center gap-2 mb-3">
            <Target className="h-4 w-4 text-primary" />
            <Label className="font-semibold">Demographic Targeting (Optional)</Label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="text-xs">Gender</Label>
              <select
                value={targetGender}
                onChange={(e) => setTargetGender(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-input bg-secondary text-sm"
              >
                <option value="">All</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </div>
            <div>
              <Label className="text-xs">Age Range</Label>
              <select
                value={targetAgeRange}
                onChange={(e) => setTargetAgeRange(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-input bg-secondary text-sm"
              >
                <option value="">All</option>
                <option value="13-17">13-17</option>
                <option value="18-24">18-24</option>
                <option value="25-34">25-34</option>
                <option value="35-44">35-44</option>
                <option value="45-54">45-54</option>
                <option value="55+">55+</option>
              </select>
            </div>
            <div className="col-span-3">
              <Label className="text-xs">Target Countries <span className="text-muted-foreground">(select multiple)</span></Label>
              <div className="flex flex-wrap gap-2 mt-2">
                {[
                  { value: 'Egypt', label: 'Egypt' },
                  { value: 'Saudi Arabia', label: 'Saudi Arabia' },
                  { value: 'United Arab Emirates', label: 'UAE' },
                  { value: 'Qatar', label: 'Qatar' },
                  { value: 'Kuwait', label: 'Kuwait' },
                  { value: 'Bahrain', label: 'Bahrain' },
                  { value: 'Oman', label: 'Oman' },
                  { value: 'Jordan', label: 'Jordan' },
                  { value: 'Lebanon', label: 'Lebanon' },
                  { value: 'Iraq', label: 'Iraq' },
                  { value: 'Palestine', label: 'Palestine' },
                  { value: 'Syria', label: 'Syria' },
                  { value: 'Yemen', label: 'Yemen' },
                ].map(c => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setTargetCountries(prev => 
                      prev.includes(c.value) ? prev.filter(x => x !== c.value) : [...prev, c.value]
                    )}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                      targetCountries.includes(c.value) 
                        ? 'bg-primary text-primary-foreground border-primary' 
                        : 'bg-secondary text-muted-foreground border-border hover:border-primary/50'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              {targetCountries.length > 0 && (
                <p className="text-xs text-primary mt-1">Targeting: {targetCountries.join(', ')}</p>
              )}
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Leave as "All" to show poll to everyone
          </p>
        </div>
        
        {/* Poll Intent Tag (Internal Only) */}
        <div className="border-t border-border pt-4 mt-4">
          <div className="flex items-center gap-2 mb-3">
            <span className="h-4 w-4 text-primary">🏷️</span>
            <Label className="font-semibold">Poll Intent (Internal Only)</Label>
          </div>
          {showCustomIntentInput ? (
            <div className="flex gap-2">
              <Input
                value={customIntentName}
                onChange={(e) => setCustomIntentName(e.target.value)}
                placeholder="Enter custom intent tag..."
                className="bg-secondary flex-1"
              />
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  if (customIntentName.trim()) {
                    setIntentTag(customIntentName.trim());
                    setCustomIntentName('');
                    setShowCustomIntentInput(false);
                  }
                }}
                disabled={!customIntentName.trim()}
              >
                <Check className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setShowCustomIntentInput(false);
                  setCustomIntentName('');
                }}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <select
                value={intentTag}
                onChange={(e) => setIntentTag(e.target.value)}
                className="flex-1 h-9 px-3 rounded-md border border-input bg-secondary text-sm"
              >
                <option value="">No tag</option>
                <option value="brand_test">Brand Test</option>
                <option value="concept_test">Concept Test</option>
                <option value="cultural_signal">Cultural Signal</option>
                <option value="fun_engagement">Fun/Engagement</option>
                {intentTag && !['brand_test', 'concept_test', 'cultural_signal', 'fun_engagement', ''].includes(intentTag) && (
                  <option value={intentTag}>{intentTag} (custom)</option>
                )}
              </select>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowCustomIntentInput(true)}
                title="Add custom intent tag"
                className="shrink-0"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          )}
          <p className="text-xs text-muted-foreground mt-2">
            Users don't see this — buyers/admins do
          </p>
        </div>
        
        <Button
          onClick={() => createPollMutation.mutate()}
          disabled={!question || !optionA || !optionB || !category || (campaignId && !entityName) || createPollMutation.isPending || isUploading}
          className="w-full bg-gradient-primary"
        >
          {(createPollMutation.isPending || isUploading) ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
              {isUploading ? 'Uploading...' : 'Creating...'}
            </>
          ) : campaignId ? 'Create Poll & Add to Campaign' : 'Create Poll'}
        </Button>
      </div>
    </div>
  );
}
