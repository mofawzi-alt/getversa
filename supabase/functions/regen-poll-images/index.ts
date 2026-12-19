import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";
import { compressToJpeg } from "../_shared/compressImage.ts";
import { editorialImageStandard, realPersonNote } from "../_shared/image-standards.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Heuristic: detect product/brand vs behavior options
function isProductOrBrand(s: string): boolean {
  const t = s.trim();
  if (!t) return false;
  const wordCount = t.split(/\s+/).length;
  if (wordCount >= 4) return false;
  const firstChar = t[0];
  const looksProper = firstChar === firstChar.toUpperCase() && /[A-Za-z]/.test(firstChar);
  return looksProper && wordCount <= 3;
}

// Heuristic: detect celebrity / public figure names (2-4 capitalized words, no common product words)
function isCelebrityName(s: string): boolean {
  const t = s.trim();
  if (!t) return false;
  const words = t.split(/\s+/);
  if (words.length < 2 || words.length > 4) return false;
  // All words should start with uppercase (proper noun pattern)
  const allCapitalized = words.every(w => /^[A-Z\u0600-\u06FF]/.test(w));
  if (!allCapitalized) return false;
  // Exclude common product/brand patterns
  const productWords = /^(iphone|samsung|galaxy|coca|pepsi|nike|adidas|vodafone|orange|etisalat|noon|amazon|uber|careem|netflix|shahid|youtube|instagram|tiktok|facebook|twitter|whatsapp|spotify|apple|google|microsoft|toyota|bmw|mercedes|hyundai|kia)$/i;
  if (words.some(w => productWords.test(w))) return false;
  return true;
}

// Brand disambiguation: map ambiguous brand names to their product category for image gen
const BRAND_CONTEXT: Record<string, string> = {
  apple: 'Apple (the tech company — iPhone, MacBook, AirPods). Show a sleek modern SMARTPHONE or LAPTOP. NOT the fruit.',
  orange: 'Orange (the telecom company). Show a MOBILE PHONE with a SIM card or cellular signal. NOT the fruit.',
  amazon: 'Amazon (the e-commerce platform). Show ONLINE SHOPPING / package delivery. NOT a rainforest.',
  uber: 'Uber (the ride-hailing app). Show a RIDE-HAILING car pickup scene with a phone.',
  noon: 'Noon (the Middle East e-commerce platform). Show ONLINE SHOPPING / package delivery.',
  dove: 'Dove (the personal care brand). Show SOAP, SHAMPOO, or BODY WASH. NOT the bird.',
  puma: 'Puma (the sportswear brand). Show SNEAKERS or ATHLETIC WEAR. NOT the animal.',
  jaguar: 'Jaguar (the luxury car brand). Show a LUXURY SEDAN. NOT the animal.',
  boss: 'Boss (Hugo Boss fashion brand). Show FASHION / PERFUME. NOT a manager.',
  mango: 'Mango (the fashion brand). Show CLOTHING / FASHION. NOT the fruit.',
  sprite: 'Sprite (the lemon-lime soda). Show a CLEAR FIZZY DRINK in a can/glass.',
  galaxy: 'Samsung Galaxy (smartphone). Show a SMARTPHONE.',
  safari: 'Safari (the web browser or the travel experience, based on context).',
};

function getBrandHint(subject: string, question: string): string {
  const key = subject.toLowerCase().trim();
  const hint = BRAND_CONTEXT[key];
  if (!hint) return '';
  return `\n\n⚠️ BRAND DISAMBIGUATION — CRITICAL: "${subject}" refers to ${hint} This is NOT the literal word meaning. Generate imagery of the BRAND/PRODUCT, never the literal object/animal/fruit.`;
}

const PROMPT_TPL = (subject: string, question: string, otherOption: string, category: string) => {
  const bothCelebrities = isCelebrityName(subject) && isCelebrityName(otherOption);
  
  if (bothCelebrities) {
    return `${editorialImageStandard({ question, chosen: subject, other: otherOption, category })}

${realPersonNote(subject)}

FORMAT: vertical 9:16.`;
  }

  const isProduct = isProductOrBrand(subject) && isProductOrBrand(otherOption);
  const mode = isProduct ? 'HYBRID' : 'LIFESTYLE';
  const brandHint = getBrandHint(subject, question);

  const hybridBlock = `MODE: HYBRID (product-in-context). Show ONE person who fits the audience of the question actively USING, HOLDING, OPENING, EATING, DRINKING, OR INTERACTING WITH a generic version of the product "${subject}" inside a real-life moment that ALSO matches the question topic "${question}". The product must be CLEARLY VISIBLE and recognizable as the correct CATEGORY (e.g. soda can, chocolate bar, food delivery bag, smartphone, sneakers) but with NO logos, NO wordmarks, NO brand colors, NO packaging text, and NO invented brand or packaging design. If the actual identity of the real product or brand is essential to the comparison, an authentic photograph is required instead — do not imitate it. The human interaction is mandatory — never a static product-only shot.${brandHint}`;

  const lifestyleBlock = `MODE: LIFESTYLE (behavior). The QUESTION is "${question}" and this option means "${subject}".

⚠️ ZERO INTERPRETATION RULE — ABSOLUTE LAW ⚠️
You MUST NOT generate a "related", "associated", or "lifestyle adjacent" scene.
You MUST generate ONLY the literal physical action that the option "${subject}" describes in the context of "${question}".
If the option says "exercise" → show EXERCISING. Not food. Not couch (unless option = sedentary). Not coffee. EXERCISING.
If the option says "skincare" → show APPLYING SKINCARE TO FACE. Not a bathroom shelf. Not makeup.
If the option says "mobile wallet" → show TAPPING PHONE TO PAY at a terminal/QR.
If the option says "cash" → show HANDS EXCHANGING PAPER MONEY.
If the option says "ingredients matter" → show person READING THE INGREDIENT LABEL on packaging.
If the option says "brand matters" → show person HOLDING/CHOOSING a branded-looking package and inspecting the front.

ACTION MAPPING — MANDATORY 2-STEP:
Step 1: Convert "${subject}" → ONE specific physical action a human performs.
Step 2: Render ONLY that action, full-body or hands-visible, with the action filling at least 50% of the frame.

EXACT ACTION LIBRARY (use the closest match, render literally):
- exercise / workout / gym / active → person mid-rep lifting weights, running on a street, doing yoga, sweating at a gym
- sedentary / no exercise / lazy → person slumped on couch with phone, snacks visible, NOT exercising
- cook / cooking / home meals → hands chopping at a cutting board, stove visible, ingredients laid out
- order in / delivery → person at door receiving a paper delivery bag from a courier, OR unpacking takeout containers on a table
- smoke → person holding/lighting a cigarette
- vape → person exhaling vapor cloud, vape pen visible
- study → person hunched over books/laptop, focused, notes visible
- sleep early → dark bedroom, person under covers, phone face-down
- sleep late → person awake on phone in bed at night, blue light on face
- travel → airport terminal with rolling suitcase, OR plane window seat with passport
- scroll social media → extreme close-up of phone in hands, app feed visible (no logos), face reflected
- morning routine → bathroom mirror, brushing teeth or applying product
- skincare → fingertips applying cream/serum directly to cheek/forehead, mirror reflection
- makeup → applying mascara/lipstick close-up, mirror or pouch visible
- coffee at home → pouring from french press / moka pot in a kitchen
- coffee at cafe → barista handing cup across counter, or person sipping at a cafe table
- mobile payment / wallet → phone tapped on POS terminal or scanning QR code at register
- cash payment → hands exchanging banknotes at a counter
- card payment → hand inserting/tapping a plastic card at a POS terminal
- read ingredient label → person holding a product close to face, eyes on the back-of-pack ingredient list
- choose by brand → person picking a clearly-branded-looking package off a shelf, inspecting the front
- gym workout → barbell/dumbbells, gym mirror, athletic wear
- home workout → yoga mat in living room, bodyweight exercise
- shop online → person on couch with phone, shopping cart on screen, packages nearby
- shop in store → person walking through a retail aisle holding items
- group hangout → 3-5 friends laughing together at a cafe/rooftop
- solo time → one person alone reading/listening to music in a calm setting

If the question/option is not in this list, derive the SINGLE most literal physical action and render it. NEVER substitute with food, delivery, or shopping unless those ARE the literal action.

REJECTION TEST: If a stranger glanced at this image for 1 second, would they say the EXACT word "${subject}"? If no → you are generating wrong. The action must be unmistakable.`;

  // Detect explicit venue/location in the question and lock to it
  const ql = question.toLowerCase();
  const sl = subject.toLowerCase();
  let locationLock = '';
  if (ql.includes('supermarket') || sl.includes('supermarket')) {
    locationLock = `\n\n🔒 LOCATION LOCK: Scene MUST be INSIDE A MODERN EGYPTIAN SUPERMARKET (Gourmet / Seoudi / Carrefour / Spinneys style) — clean bright indoor aisles, white tiled floors, organized shelves with generic packaged goods. ABSOLUTELY FORBIDDEN: outdoor street markets, wet alleys, souks, vendors, stalls, crates on the ground, tuk-tuks, motorbikes. If your scene is outdoors → WRONG.`;
  } else if (ql.includes('food market') || sl.includes('food market') || sl.includes('souk') || ql.includes('souk')) {
    locationLock = `\n\n🔒 LOCATION LOCK: Scene MUST be at a traditional outdoor Egyptian food market / souk — open-air stalls, fresh produce piled high, vendors, baskets, warm chaotic atmosphere.`;
  } else if (ql.includes('gym')) {
    locationLock = `\n\n🔒 LOCATION LOCK: Scene MUST be inside a modern gym (mirrors, equipment, dumbbells, athletic wear) unless the option explicitly opposes the gym.`;
  } else if (ql.includes('cafe') || ql.includes('café')) {
    locationLock = `\n\n🔒 LOCATION LOCK: Scene MUST be inside a modern Cairo cafe (espresso machine, wood tables, plants, soft daylight).`;
  } else if (ql.includes('butcher')) {
    locationLock = sl.includes('supermarket')
      ? `\n\n🔒 LOCATION LOCK: Scene MUST be at the refrigerated meat counter INSIDE a modern supermarket (cold case, plastic-wrapped trays, price labels). NOT a butcher shop.`
      : `\n\n🔒 LOCATION LOCK: Scene MUST be inside a traditional butcher shop (hanging meat, white tile, butcher in apron with cleaver, wooden block).`;
  }

  return `VERSA QUESTION IMAGE STANDARD — VERSION 3.0
Last updated: December 2026
Apply to every question image generated for the VERSA platform without exception.

${editorialImageStandard({ question, chosen: subject, other: otherOption, category })}

${isProduct ? hybridBlock : lifestyleBlock}${locationLock}

SAME-CATEGORY OPTIONS: If "${subject}" and "${otherOption}" belong to the same category, separate them through the specific action, objects, place and social setting each option really involves — never through better lighting, a happier mood or a more attractive treatment for one side.

EGYPTIAN CULTURAL ACCURACY: Coffee shops show a local ahwa or a modern specialty cafe, whichever the option means — never a generic international chain look. Food scenes show real Egyptian context — home kitchen, street food setting, family table. People look like real Egyptians of the age the question is about; women may or may not wear hijab, never stereotype. Social settings are grounded in real Egyptian places — homes, streets, compounds, rooftops, campuses, markets, the North Coast — chosen because the option implies them, not to raise or lower its status. Never a generic stock-photo setting that could be any country.

EMOTIONAL AUTHENTICITY: The emotion shown must be the natural result of the action — not performed for the camera. The subject must appear unaware of being photographed — caught in a real moment. RIGHT: people laughing while eating street food with friends. WRONG: a person smiling at the camera while holding a product — that is advertising, not authenticity.

CATEGORY NOTES: Food and consumer goods: show the product being eaten, drunk or used — never just sitting on a surface; food must look genuinely appetising for BOTH options. Money: show the real act of the financial choice. Telecom and tech: show the device in active use. Lifestyle: let the real environment tell the story. Egypt and culture questions: maximum Egyptian authenticity; generic images are unacceptable.

FORMAT: vertical 9:16. Mode: ${mode}.`;
};

function slugify(s: string) {
  return (s.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 30).replace(/^_|_$/g, '')) || 'img';
}

async function genImage(apiKey: string, prompt: string): Promise<Uint8Array | null> {
  const r = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'google/gemini-3.1-flash-image-preview',
      messages: [{ role: 'user', content: prompt }],
      modalities: ['image', 'text'],
    }),
  });
  if (!r.ok) { console.log('gen fail', r.status, await r.text().catch(()=>'')); return null; }
  const d = await r.json();
  const url = d.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (!url) return null;
  const m = url.match(/^data:image\/\w+;base64,(.+)$/);
  if (!m) return null;
  const bin = atob(m[1]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

const UAE_BLOCK = `

🇦🇪 UAE OVERRIDE (THIS POLL IS FOR THE UAE — THESE RULES REPLACE ALL EGYPT / CAIRO RULES ABOVE):
- SETTING: unmistakably the UAE at its best — Dubai & Abu Dhabi skylines, Dubai Marina, Downtown Dubai, Louvre Abu Dhabi, Saadiyat & Jumeirah beaches, premium malls, upscale villas and apartments, manicured parks, spotless modern streets, smart-city services, luxury cafes and restaurants. Never show Egypt, Cairo, run-down streets, clutter or poverty.
- LOOK: premium, polished, aspirational luxury lifestyle; bright clean golden-hour or crisp daylight; high-end editorial feel.
- CONSERVATIVE: all people modestly dressed (shoulders and knees covered); abayas / shaylas and kanduras where natural, alongside modest modern clothing; family-friendly, respectful, no revealing clothing, no romantic intimacy, no alcohol, nothing political or religious.
- PEOPLE (only if people appear): the UAE is very multicultural — show a natural MIX of Emirati, Arab, South Asian, East Asian, European, and African expats; vary across images; never stereotype.`;

function isUAEPoll(poll: any) {
  const tags = (poll.tags || []).map((t: string) => String(t).toLowerCase());
  const tc = [poll.target_country, ...(poll.target_countries || [])].filter(Boolean).map((c: string) => c.toLowerCase());
  return tags.includes('uae') || tc.some((c: string) => c === 'uae' || c.includes('emirates'));
}

async function processOne(supabase: any, apiKey: string, poll: any) {
  const extra = isUAEPoll(poll) ? UAE_BLOCK : '';
  const [rawA, rawB] = await Promise.all([
    genImage(apiKey, PROMPT_TPL(poll.option_a, poll.question, poll.option_b, poll.category || 'Lifestyle') + extra),
    genImage(apiKey, PROMPT_TPL(poll.option_b, poll.question, poll.option_a, poll.category || 'Lifestyle') + extra),
  ]);
  if (!rawA || !rawB) return { id: poll.id, status: 'gen_failed' };
  const [ja, jb] = await Promise.all([compressToJpeg(rawA as Uint8Array), compressToJpeg(rawB as Uint8Array)]);
  const a = ja || rawA, b = jb || rawB;
  const short = poll.id.slice(0, 8);
  const pa = `regen/${short}_a_${slugify(poll.option_a)}.${ja ? 'jpg' : 'png'}`;
  const pb = `regen/${short}_b_${slugify(poll.option_b)}.${jb ? 'jpg' : 'png'}`;
  const [ua, ub] = await Promise.all([
    supabase.storage.from('poll-images').upload(pa, a, { contentType: ja ? 'image/jpeg' : 'image/png', upsert: true }),
    supabase.storage.from('poll-images').upload(pb, b, { contentType: jb ? 'image/jpeg' : 'image/png', upsert: true }),
  ]);
  if (ua.error || ub.error) return { id: poll.id, status: 'upload_failed', err: ua.error?.message || ub.error?.message };
  const urlA = supabase.storage.from('poll-images').getPublicUrl(pa).data.publicUrl;
  const urlB = supabase.storage.from('poll-images').getPublicUrl(pb).data.publicUrl;
  const { error } = await supabase.from('polls').update({ image_a_url: urlA, image_b_url: urlB }).eq('id', poll.id);
  if (error) return { id: poll.id, status: 'db_failed', err: error.message };
  return { id: poll.id, status: 'ok' };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const apiKey = Deno.env.get('LOVABLE_API_KEY')!;
    const body = await req.json(); // { polls: [{id, option_a, option_b, question, category}] } or { tag, limit }
    let polls = body?.polls;
    // Optional mode: resolve polls server-side by tag when they are missing images.
    if ((!Array.isArray(polls) || polls.length === 0) && body?.tag) {
      let q = supabase
        .from('polls')
        .select('id, question, option_a, option_b, category, tags, target_country, target_countries')
        .contains('tags', [body.tag]);
      if (Array.isArray(body.ids) && body.ids.length) q = q.in('id', body.ids);
      else q = q.is('image_a_url', null);
      const { data } = await q.limit(Number(body.limit) || 6);
      polls = data || [];
    }
    if (!Array.isArray(polls) || polls.length === 0) {
      return new Response(JSON.stringify({ error: 'no polls' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    // Process in parallel batches of 3 for stability
    const results: any[] = [];
    for (let i = 0; i < polls.length; i += 3) {
      const batch = polls.slice(i, i + 3);
      const r = await Promise.all(batch.map(p => processOne(supabase, apiKey, p).catch(e => ({ id: p.id, status: 'error', err: String(e) }))));
      results.push(...r);
    }
    return new Response(JSON.stringify({ results }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
