import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";
import { extractEntities } from "../_shared/entity-extractor.ts";
import { compressToJpeg } from "../_shared/compressImage.ts";
import { editorialImageStandard, realPersonNote } from "../_shared/image-standards.ts";

/* ── Auto-hook subtitle generator ── */
const HOOK_POOLS: Record<string, string[]> = {
  food: [
    "Be honest…", "Your taste says everything.", "This exposes your vibe.",
    "No neutral answers here.", "People will judge this choice.",
    "This is personal.", "Pick your comfort zone.", "Your cravings, your rules.",
  ],
  lifestyle: [
    "Be honest…", "This says a lot about you.", "Your choice defines your vibe.",
    "No middle ground here.", "Pick your side.",
    "This one's more telling than you think.", "Your answer might be unpopular.",
  ],
  celebrities: [
    "Nobody's neutral on this.", "This will start arguments.",
    "The internet can't agree.", "Pick carefully — people are watching.",
    "This one divides Egypt.", "Hot take incoming.",
  ],
  media: [
    "The ultimate struggle.", "Stop arguing — just vote.",
    "No one agrees on this.", "This is more controversial than it looks.",
    "Choose wisely.", "Your screen time tells the truth.",
  ],
  brands: [
    "This exposes your taste.", "Loyalty check.",
    "Your wallet already voted.", "Brand wars — pick your side.",
    "This choice is personal.", "People will judge this.",
  ],
  social: [
    "Egypt is divided on this.", "Which side of history are you on?",
    "No one agrees on this.", "Your answer might be unpopular.",
    "Don't sit this one out.", "This will start a debate.",
    "The majority might surprise you.",
  ],
  daily: [
    "Quick — don't overthink it.", "Your morning dilemma.",
    "Choose.", "Pick your mission.", "A or B?",
    "Be honest…", "This one's easy — or is it?",
  ],
  _default: [
    "Be honest…", "Pick your side.", "No neutral answers here.",
    "This says a lot about you.", "Your answer might be unpopular.",
    "Are you with the majority?", "This one exposes your taste.",
  ],
};

function generateHook(category: string, _question: string): string {
  const cat = (category || '').toLowerCase();
  let pool: string[];
  if (cat.includes('food') || cat.includes('dining') || cat.includes('restaurant')) pool = HOOK_POOLS.food;
  else if (cat.includes('lifestyle') || cat.includes('fashion') || cat.includes('beauty')) pool = HOOK_POOLS.lifestyle;
  else if (cat.includes('celeb') || cat.includes('entertainment') || cat.includes('music')) pool = HOOK_POOLS.celebrities;
  else if (cat.includes('media') || cat.includes('streaming') || cat.includes('gaming')) pool = HOOK_POOLS.media;
  else if (cat.includes('brand') || cat.includes('tech') || cat.includes('product') || cat.includes('shopping')) pool = HOOK_POOLS.brands;
  else if (cat.includes('social') || cat.includes('opinion') || cat.includes('culture') || cat.includes('politics')) pool = HOOK_POOLS.social;
  else if (cat.includes('daily') || cat.includes('morning') || cat.includes('commute')) pool = HOOK_POOLS.daily;
  else pool = HOOK_POOLS._default;
  return pool[Math.floor(Math.random() * pool.length)];
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Detect celebrity / public figure names
function isCelebrityName(s: string): boolean {
  const t = s.trim();
  if (!t) return false;
  const words = t.split(/\s+/);
  if (words.length < 2 || words.length > 4) return false;
  const allCapitalized = words.every(w => /^[A-Z\u0600-\u06FF]/.test(w));
  if (!allCapitalized) return false;
  const productWords = /^(iphone|samsung|galaxy|coca|pepsi|nike|adidas|vodafone|orange|etisalat|noon|amazon|uber|careem|netflix|shahid|youtube|instagram|tiktok|facebook|twitter|whatsapp|spotify|apple|google|microsoft|toyota|bmw|mercedes|hyundai|kia)$/i;
  if (words.some(w => productWords.test(w))) return false;
  return true;
}

// Real public figures: no likeness, name typography or poster artwork — an authentic photo is required.
function getCelebrityImagePrompt(name: string, otherName: string, question: string, category: string): string {
  return `${editorialImageStandard({ question, chosen: name, other: otherName, category })}

${realPersonNote(name)}

FORMAT: 4:5 portrait.`;
}

// Image prompt with visual_direction support
function buildImagePrompt(subject: string, otherSubject: string, question: string, category: string, visualDirection?: any): string {
  // The visual_direction object, when present, supplies the option-specific scene.
  const sceneDirective = visualDirection
    ? `\n\nSCENE BRIEF FOR THIS OPTION: ${visualDirection.scene}. NATURAL FEELING (arising from the action, not performed): ${visualDirection.emotion}. WHAT SEPARATES THE TWO OPTIONS: ${visualDirection.contrast_type || 'the two different choices'}. ${visualDirection.pair_relationship || ''} Follow the brief for subject, place and action; the standard above wins wherever the brief asks for luxury, status, or a lighting or mood difference between the options.`
    : '';

  return `${editorialImageStandard({ question, chosen: subject, other: otherSubject, category })}${sceneDirective}

FORMAT: 4:5 portrait, close and immersive framing.`;
}

async function generateAndUploadImage(apiKey: string, prompt: string, supabase: any): Promise<string | null> {
  try {
    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-3-pro-image-preview',
        messages: [{ role: 'user', content: prompt }],
        modalities: ['image', 'text']
      }),
    });

    if (!response.ok) {
      console.error('Image generation failed:', response.status);
      return null;
    }

    const data = await response.json();
    const imageDataUrl = data.choices?.[0]?.message?.images?.[0]?.image_url?.url;
    if (!imageDataUrl) return null;

    const base64Match = imageDataUrl.match(/^data:image\/(\w+);base64,(.+)$/);
    if (!base64Match) return null;

    const binaryString = atob(base64Match[2]);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    const jpg = await compressToJpeg(bytes);
    const ext = jpg ? 'jpeg' : base64Match[1];
    const fileName = `ai-generated/${crypto.randomUUID()}.${jpg ? 'jpg' : base64Match[1]}`;
    const { error: uploadError } = await supabase.storage
      .from('poll-images')
      .upload(fileName, jpg || bytes, { contentType: `image/${ext}`, upsert: false });

    if (uploadError) return null;

    return supabase.storage.from('poll-images').getPublicUrl(fileName).data.publicUrl;
  } catch {
    return null;
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const { category, userId, targetAgeRange, targetGender, targetCountry } = await req.json();

    if (!userId) {
      return new Response(JSON.stringify({ error: 'User ID required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { data: adminRole, error: roleError } = await supabase
      .from('user_roles').select('role').eq('user_id', userId).eq('role', 'admin').single();

    if (roleError || !adminRole) {
      return new Response(JSON.stringify({ error: 'Admin access required' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) throw new Error('LOVABLE_API_KEY is not configured');

    const randomSeed = Math.floor(Math.random() * 1000000);
    const timestamp = Date.now();

    const ALLOWED_CATEGORIES = [
      'Relationships', 'Money', 'Education', 'Digital Life',
      'Food', 'Entertainment', 'Lifestyle', 'Egypt',
    ];

    const mappedCategory = category === 'Media' ? 'Entertainment' : category;

    const { data: existingPolls } = await supabase
      .from('polls').select('question').eq('category', mappedCategory || '')
      .order('created_at', { ascending: false }).limit(50);

    const existingQuestions = (existingPolls || []).map((p: any) => p.question);
    const avoidList = existingQuestions.length > 0
      ? `\n\nCRITICAL — AVOID DUPLICATES:\n${existingQuestions.map((q: string) => `- ${q}`).join('\n')}\nYou MUST create something DIFFERENT!`
      : '';

    const systemPrompt = `You are an expert question creator for VERSA, a consumer decision and collective intelligence platform for all eligible audiences.
Questions must reflect their intended market, cultural context and selected target demographics. Respect the selected age range, gender and country when provided. When no specific demographic is selected, use inclusive, age-appropriate language without assuming Gen Z, young adults or any single age group. Preserve the existing UAE rules for UAE audiences.

## POLL FORMAT RULE (MANDATORY)
Every poll option MUST follow this structure: [CHOICE] — [MEANING]
The meaning is a short emotional/psychological descriptor that primes identity.

Examples:
- "Crypto — high risk, high reward"
- "Luxury mall — polished brands and status"
- "Instapay — instant, cashless, modern"
- "Cash — trusted, tangible, in control"
- "Gym — discipline and gains"
- "Home workout — comfort and flexibility"

## POLL QUALITY RULES
Each poll MUST reveal at least TWO of:
- Spending behavior
- Lifestyle preference
- Psychological trait
- Brand tendency

Each poll MUST trigger at least ONE of:
- Identity: "this says something about who I am"
- Aspiration: "this is what I want to become"
- Tension: "I genuinely don't know which side I'm on"
- Curiosity: "I want to know what everyone else chose"

NEVER generate:
- Generic wording with no emotional charge
- Survey-style phrasing ("which do you prefer")
- Political topics or government criticism
- Complex multi-part questions
- Questions with obvious correct answers
- Anything related to alcohol

## QUESTION FORMAT
The question MUST be provocative and identity-revealing. NOT "X vs Y?" but framed as judgment calls:
- "Which one gives rich energy?" 
- "Which choice is a red flag?"
- "Which one says more about your personality?"
- "Which side are you really on?"
The format is: "Option A vs Option B" but the OPTIONS themselves carry emotional weight via their meaning descriptors.

## VISUAL DIRECTION (MANDATORY)
You MUST also output a visual_direction object for image generation. The two scenes must be clearly different in subject, action, objects and place, and equally appealing: same photographic quality for both, no luxury or status cues unless the option is about them, and no lighting or mood difference invented to favour one side. Never describe logos, invented brands, real people's likenesses, posters or series artwork.

## ARABIC VERSION (MANDATORY)
You MUST also output an Egyptian Arabic version (spoken Egyptian dialect, not formal fusha):
- question_ar: same question in natural Egyptian Arabic
- option_a_ar / option_b_ar: same options, translated; keep brand/celebrity names as-is
- subtitle_ar: a short hook line in Egyptian Arabic (e.g. "بجدارة؟ اختار")
For Egyptian audiences, use natural, conversational Egyptian Arabic and equivalent natural English wording, not literal translations. Both versions must convey the same question, answer choices and tone in language appropriate to the intended audience.

{
  "question": "Option A vs Option B",
  "option_a": "Choice A — meaning",
  "option_b": "Choice B — meaning",
  "category": "<category>",
  "question_ar": "Arabic question",
  "option_a_ar": "Arabic option A",
  "option_b_ar": "Arabic option B",
  "subtitle_ar": "Arabic hook",
  "visual_direction": {
    "option_a_scene": "WHO (fitting the audience the question is about) + WHERE + EXACT literal ACTION and objects of option A",
    "option_b_scene": "WHO (fitting the audience the question is about) + WHERE + EXACT literal ACTION and objects of option B",
    "contrast_type": "what differs in subject, action, objects and place, e.g. cooking at home vs ordering delivery",
    "emotion_a": "the natural feeling of someone doing option A",
    "emotion_b": "the natural feeling of someone doing option B, equally positive",
    "pair_relationship": "the core tension between the two options"
  }
}

${avoidList}

## CATEGORY RULE
Category MUST be EXACTLY one of: ${ALLOWED_CATEGORIES.join(', ')}

Category guide:
- Relationships: dating, love, marriage, family, friendship
- Money: banks, fintech, payments, wallets, crypto, salaries, work, business
- Education: school, university, studying, exams, learning
- Digital Life: telecom, apps, gadgets, social media, gaming, AI
- Food: packaged food, snacks, beverages, restaurants, cafes, delivery
- Entertainment: movies, series, music, sports, celebrities
- Lifestyle: beauty, fashion, wellness, travel, shopping, cars, mobility
- Egypt: trending national and cultural debates

${targetAgeRange || targetGender || targetCountry ? `
AUDIENCE TARGETING:
${targetAgeRange ? `- Age: ${targetAgeRange}` : ''}
${targetGender ? `- Gender: ${targetGender}` : ''}
${targetCountry ? `- Country: ${targetCountry}` : ''}` : ''}

Reflect the selected market's culture, brands, food and trends; when no market is selected, focus on Egypt. Respect the selected target audience and preserve existing UAE instructions for UAE questions.
Random seed: ${randomSeed}

Respond with a VALID JSON object only.`;

    const userPrompt = category 
      ? `Create an identity-triggering poll in "${category}" for the selected market and target audience, defaulting to Egypt only when no market is selected. Use inclusive, age-appropriate language when no specific demographic is selected. Seed: ${randomSeed}. Timestamp: ${timestamp}.`
      : `Create an identity-triggering poll about a trending topic relevant to the selected market and target audience, defaulting to Egypt only when no market is selected. Use inclusive, age-appropriate language when no specific demographic is selected. Seed: ${randomSeed}. Timestamp: ${timestamp}.`;

    const MAX_ATTEMPTS = 3;
    let lastError: any = null;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const attemptSeed = randomSeed + attempt * 123456;
      const attemptPrompt = attempt === 0 ? userPrompt
        : userPrompt + `\nATTEMPT ${attempt + 1}: Previous was duplicate. New seed: ${attemptSeed}`;

      const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${LOVABLE_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'google/gemini-2.5-flash',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: attemptPrompt }
          ],
          temperature: Math.min(0.9 + attempt * 0.1, 1.2),
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('AI Gateway error:', response.status, errorText);
        if (response.status === 429) return new Response(JSON.stringify({ error: 'Rate limit exceeded.' }), { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        if (response.status === 402) return new Response(JSON.stringify({ error: 'AI credits exhausted.' }), { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        throw new Error(`AI Gateway error: ${response.status}`);
      }

      const aiData = await response.json();
      const content = aiData.choices?.[0]?.message?.content;
      if (!content) throw new Error('No content in AI response');

      let pollData;
      try {
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          pollData = JSON.parse(jsonMatch[0]);
        } else {
          if (content.toLowerCase().includes('cannot') || content.toLowerCase().includes('refuse')) {
            throw new Error('The AI cannot generate a poll for this category. Try a different topic.');
          }
          throw new Error('No JSON found in response');
        }
      } catch (parseError: any) {
        if (parseError.message.includes('cannot generate') || parseError.message.includes('different topic')) throw parseError;
        throw new Error('Failed to generate poll. Please try a different category.');
      }

      if (!pollData.question || !pollData.option_a || !pollData.option_b) throw new Error('Invalid poll data structure');

      // Clamp category
      const clampCategory = (raw: string | undefined | null): string => {
        const n = (raw || '').trim().toLowerCase();
        const exact = ALLOWED_CATEGORIES.find((c) => c.toLowerCase() === n);
        if (exact) return exact;
        if (/(relationship|dating|love|marriage|family|friend)/.test(n)) return 'Relationships';
        if (/(bank|finance|fintech|money|crypto|payment|wallet|career|work|salary|business|invest)/.test(n)) return 'Money';
        if (/(education|school|university|study|exam|student|learning)/.test(n)) return 'Education';
        if (/(telecom|mobile|phone|network|internet|tech|app|gadget|digital|gaming|social media)/.test(n)) return 'Digital Life';
        if (/(food|drink|snack|beverage|fmcg|coffee|tea|chips|deliver|restaurant|dining|cafe|café)/.test(n)) return 'Food';
        if (/(movie|film|series|tv|celeb|music|sport|football|entertainment|media)/.test(n)) return 'Entertainment';
        if (/(lifestyle|beauty|makeup|skincare|perfume|fashion|wellness|health|travel|shopping|retail|ecommerce|store|car|auto|mobility|ride)/.test(n)) return 'Lifestyle';
        return 'Egypt';

      };
      pollData.category = clampCategory(pollData.category || category);

      // Generate images using visual_direction if available
      const vd = pollData.visual_direction;
      const bothCelebs = isCelebrityName(pollData.option_a) && isCelebrityName(pollData.option_b);

      let promptA: string, promptB: string;
      if (bothCelebs) {
        promptA = getCelebrityImagePrompt(pollData.option_a, pollData.option_b, pollData.question, pollData.category);
        promptB = getCelebrityImagePrompt(pollData.option_b, pollData.option_a, pollData.question, pollData.category);
      } else if (vd) {
        promptA = buildImagePrompt(pollData.option_a, pollData.option_b, pollData.question, pollData.category, {
          scene: vd.option_a_scene,
          emotion: vd.emotion_a,
          contrast_type: vd.contrast_type,
          pair_relationship: vd.pair_relationship,
        });
        promptB = buildImagePrompt(pollData.option_b, pollData.option_a, pollData.question, pollData.category, {
          scene: vd.option_b_scene,
          emotion: vd.emotion_b,
          contrast_type: vd.contrast_type,
          pair_relationship: vd.pair_relationship,
        });
      } else {
        promptA = buildImagePrompt(pollData.option_a, pollData.option_b, pollData.question, pollData.category);
        promptB = buildImagePrompt(pollData.option_b, pollData.option_a, pollData.question, pollData.category);
      }

      const [imageA, imageB] = await Promise.all([
        generateAndUploadImage(LOVABLE_API_KEY, promptA, supabase),
        generateAndUploadImage(LOVABLE_API_KEY, promptB, supabase),
      ]);

      const startsAt = new Date();
      const endsAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      const autoSubtitle = generateHook(pollData.category || category || 'Egypt', pollData.question);

      const { data: poll, error: insertError } = await supabase
        .from('polls')
        .insert({
          question: pollData.question,
          option_a: pollData.option_a,
          option_b: pollData.option_b,
          question_ar: typeof pollData.question_ar === 'string' && pollData.question_ar.trim() ? pollData.question_ar.trim() : null,
          option_a_ar: typeof pollData.option_a_ar === 'string' && pollData.option_a_ar.trim() ? pollData.option_a_ar.trim() : null,
          option_b_ar: typeof pollData.option_b_ar === 'string' && pollData.option_b_ar.trim() ? pollData.option_b_ar.trim() : null,
          subtitle_ar: typeof pollData.subtitle_ar === 'string' && pollData.subtitle_ar.trim() ? pollData.subtitle_ar.trim() : null,
          category: pollData.category || category || 'Egypt',
          created_by: userId,
          is_daily_poll: true,
          starts_at: startsAt.toISOString(),
          ends_at: endsAt.toISOString(),
          image_a_url: imageA,
          image_b_url: imageB,
          target_age_range: targetAgeRange || null,
          target_gender: targetGender || null,
          target_country: targetCountry || null,
          weight_score: 500,
          subtitle: autoSubtitle,
          entities: extractEntities([pollData.question, pollData.option_a, pollData.option_b, autoSubtitle, pollData.category || category || ""].join(" ")),
        })
        .select()
        .single();

      if (insertError) {
        if (insertError.code === '23505') {
          lastError = insertError;
          continue;
        }
        throw new Error('Failed to save poll to database');
      }

      return new Response(JSON.stringify({
        success: true,
        poll: { id: poll.id, question: poll.question, option_a: poll.option_a, option_b: poll.option_b, category: poll.category, image_a_url: poll.image_a_url, image_b_url: poll.image_b_url }
      }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({ ok: false, error: 'Could not generate a unique poll after multiple attempts. Try a different category.', duplicate: true }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: errorMessage }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
