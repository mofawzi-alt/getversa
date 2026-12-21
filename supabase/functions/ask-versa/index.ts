import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { extractEntities } from "../_shared/entity-extractor.ts";
const wordStartIn = (hay: string, v: string): boolean => {
  if (!v) return false;
  let i = hay.indexOf(v);
  while (i !== -1) {
    const prev = i === 0 ? "" : hay[i - 1];
    if (!prev || !/[a-z0-9]/i.test(prev)) return true;
    i = hay.indexOf(v, i + 1);
  }
  return false;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const CATEGORY_MAP: Record<string, string[]> = {
  "brands": ["Lifestyle", "Food"],
  "business & startups": ["Money"],
  "fintech & money": ["Money"],
  "style & design": ["Lifestyle"],
  "entertainment": ["Entertainment"],
  "sports": ["Entertainment"],
  "wellness & habits": ["Lifestyle"],
  "the pulse": ["Egypt"],
  "egypt": ["Egypt"],
  "beauty": ["Lifestyle"],
  "food & drinks": ["Food"],
  "food": ["Food"],
  "restaurant": ["Food"],
  "restaurants": ["Food"],
  "dining": ["Food"],
  "cafe": ["Food"],
  "coffee": ["Food"],
  "delivery": ["Food"],
  "lifestyle": ["Lifestyle"],
  "personality": ["Lifestyle"],
  "relationships": ["Relationships"],
  "dating": ["Relationships"],
  "marriage": ["Relationships"],
  "family": ["Relationships"],
  "fashion": ["Lifestyle"],
  "clothing": ["Lifestyle"],
  "telecom": ["Digital Life"],
  "tech": ["Digital Life"],
  "technology": ["Digital Life"],
  "phones": ["Digital Life"],
  "mobile": ["Digital Life"],
  "digital life": ["Digital Life"],
  "social media": ["Digital Life"],
  "gaming": ["Digital Life"],
  "cars": ["Lifestyle"],
  "travel": ["Lifestyle"],
  "education": ["Education"],
  "university": ["Education"],
  "school": ["Education"],
  "money": ["Money"],
  "banking": ["Money"],
  "investing": ["Money"],
  "work": ["Money"],
};

const KNOWN_CATEGORIES = Object.keys(CATEGORY_MAP);

const AI_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL_FAST = "google/gemini-2.5-flash-lite"; // extraction + factual fallback
const MODEL_SMART = "google/gemini-2.5-flash";     // verdict writing (medium + complex) — fast + high quality

const ROUTE_COSTS = { simple: 1, medium: 3, complex: 8 } as const;
const ROUTE_MODEL: Record<string, string> = {
  simple: MODEL_FAST,
  medium: MODEL_SMART,
  complex: MODEL_SMART,
};

// Genuine votes a question (or any group inside it) needs before Ask Versa states a number.
const MIN_REAL_VOTES = 10;

const FILTER_TOOL = {
  type: "function",
  function: {
    name: "extract_poll_filters",
    description: "Classify a user question about Egyptian opinion polls and extract structured filter criteria.",
    parameters: {
      type: "object",
      properties: {
        intent: {
          type: "string",
          description: `Classify the user's intent EXACTLY as one of:
- "preference": asks which option people prefer / pick / choose / lean toward / love more / vote for, OR asks for opinions/comparisons between two things. e.g. "iPhone or Samsung?", "Do Egyptians prefer Coke or Pepsi?", "Which fast food brand wins with 18-24?", "AUC or GUC?", "private or public uni?". SHORT QUERIES naming brands/schools/products (even just "AUC", "uni", "GUC or AUC") are ALWAYS "preference" — the user wants Versa opinion data. When in doubt between preference and factual, choose PREFERENCE.
- "factual": asks for a number, fact, definition, news, market data, technical info — anything Versa polls cannot answer. e.g. "iPhone market size?", "Who founded Apple?", "When did Vodafone enter Egypt?". NEVER classify brand/product/school comparisons or short entity names as factual.
- "offscope": rude, harmful, nonsensical, code-help, math homework, personal life advice unrelated to consumer preferences. NEVER classify short brand/school/product names as offscope.`,
        },
        keywords: { type: "array", items: { type: "string" }, description: "Key topical terms (lowercase)." },
        entities: { type: "array", items: { type: "string" }, description: "Named brands, products, people, or places explicitly mentioned (canonical form, lowercase). Include common synonyms inline, e.g. 'iphone' not 'apple iphone 15 pro'. For 'iPhone vs Samsung' return ['iphone','samsung']. For 'iPhone market size' return ['iphone']." },
        category: { type: "string", description: `One of: ${KNOWN_CATEGORIES.join(", ")}, or "any".` },
        gender: { type: "string", description: 'One of: male, female, any.' },
        age_range: { type: "string", description: 'One of: under_18, 18-24, 25-34, 35-44, 45+, any.' },
        controversial: { type: "boolean" },
        intent_summary: { type: "string", description: "One-sentence rephrasing of intent." },
        route: {
          type: "string",
          description: "simple = single poll/brand fact lookup; medium = one demographic OR one category summary; complex = synthesis across multiple polls/demographics or brand intelligence. Must be exactly 'simple', 'medium', or 'complex'.",
        },
      },
      required: ["intent", "keywords", "entities", "route"],
    },
  },
};

// Brand/entity synonyms — extend as the catalogue grows.
// Each canonical key maps to a list of substrings we'll look for in poll text.
const ENTITY_SYNONYMS: Record<string, string[]> = {
  iphone: ["iphone", "apple"],
  samsung: ["samsung", "galaxy"],
  coke: ["coke", "coca", "cola"],
  pepsi: ["pepsi"],
  vodafone: ["vodafone"],
  orange: ["orange"],
  etisalat: ["etisalat"],
  we: ["we telecom", "we mobile"],
  talabat: ["talabat"],
  elmenus: ["elmenus"],
  uber: ["uber"],
  careem: ["careem"],
  costa: ["costa"],
  cilantro: ["cilantro"],
  starbucks: ["starbucks"],
  carrefour: ["carrefour"],
  spinneys: ["spinneys"],
  ahly: ["ahly", "ahli"],
  zamalek: ["zamalek"],
  apartment: ["apartment", "apt", "flat", "home"],
  apt: ["apartment", "apt", "flat", "home"],
  // Egyptian universities
  auc: ["auc", "american university"],
  guc: ["guc", "german university"],
  bue: ["bue", "british university"],
  msa: ["msa"],
  misr: ["misr university", "misr international"],
  ain_shams: ["ain shams", "عين شمس"],
  cairo_uni: ["cairo university", "جامعة القاهرة"],
  giu: ["giu", "german international"],
  fut: ["fut", "future university"],
  uni: ["university", "uni", "college", "جامعة"],
  // Education
  private: ["private"],
  public: ["public"],
  // Restaurants / dining
  restaurant: ["restaurant", "dining", "eat", "food"],
  mcdonalds: ["mcdonalds", "mcdonald", "ماكدونالدز"],
  kfc: ["kfc", "kentucky"],
  hardees: ["hardees", "هارديز"],
  buffalo: ["buffalo burger", "بافلو"],
  shawarma: ["shawarma", "شاورما"],
  koshary: ["koshary", "koshari", "كشري"],
  // More brands
  noon: ["noon"],
  amazon: ["amazon", "أمازون"],
  jumia: ["jumia", "جوميا"],
  ikea: ["ikea", "ايكيا"],
  zara: ["zara", "زارا"],
  nike: ["nike", "نايك"],
  adidas: ["adidas", "أديداس"],
};

function expandEntityVariants(entity: string): string[] {
  const e = entity.toLowerCase().trim();
  if (!e) return [];
  const direct = ENTITY_SYNONYMS[e];
  if (direct) return direct;
  // Look up by partial match (e.g. "iphone 15 pro" → iphone synonyms)
  for (const [key, synonyms] of Object.entries(ENTITY_SYNONYMS)) {
    if (e.includes(key)) return synonyms;
  }
  return [e];
}

async function callAI(apiKey: string, model: string, payload: any) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10_000);
  const resp = await fetch(AI_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, ...payload }),
    signal: controller.signal,
  });
  clearTimeout(timeoutId);
  return resp;
}

async function readJsonSafely(resp: Response) {
  const text = await resp.text().catch(() => "");
  if (!text.trim()) return null;
  try { return JSON.parse(text); } catch { return null; }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const body = await req.json();
    const {
      question,
      mode: rawMode,
      viewer,
      history,
      stage = "preview", // "preview" or "confirm"
    } = body as {
      question?: string;
      mode?: "decide" | "research" | "auto";
      viewer?: { age_range?: string; city?: string; gender?: string; country?: string; ask_level?: number };
      history?: Array<{ role: "user" | "assistant"; content: string }>;
      stage?: "preview" | "confirm";
    };
    const askLevel = viewer?.ask_level ?? 4; // default to full access if not provided

    // ---- Country context: Ask Versa adapts to the viewer's country ----
    const rawCountry = (viewer?.country || "").trim();
    const isUAEViewer = /emirat|\buae\b|الإمارات|الامارات/i.test(rawCountry);
    const isEgyptViewer = !isUAEViewer && (/egypt|مصر/i.test(rawCountry) || rawCountry.toLowerCase() === "eg");
    const countryCtx = isUAEViewer
      ? {
          key: "AE",
          name: "United Arab Emirates",
          place: "the UAE",
          people: "people in the UAE",
          demonym: "UAE residents",
          cities: "Dubai/Abu Dhabi/Sharjah",
          nameAr: "الإمارات",
          peopleAr: "الناس في الإمارات",
          arabic: "Reply in clear Gulf-flavoured Arabic (خليجي مبسط) — natural and conversational, NOT Egyptian slang and NOT heavy Modern Standard Arabic.",
        }
      : isEgyptViewer || !rawCountry
      ? {
          key: "EG",
          name: "Egypt",
          place: "Egypt",
          people: "Egyptians",
          demonym: "Egyptians",
          cities: "Cairo/Alexandria",
          nameAr: "مصر",
          peopleAr: "المصريين",
          arabic: "Reply in Egyptian Arabic (عامية مصرية) — conversational, natural Cairo street tone. NOT Modern Standard Arabic.",
        }
      : {
          key: "GLOBAL",
          name: rawCountry,
          place: rawCountry,
          people: `people in ${rawCountry}`,
          demonym: `people in ${rawCountry}`,
          cities: "major cities",
          nameAr: rawCountry,
          peopleAr: `الناس في ${rawCountry}`,
          arabic: "Reply in simple, modern conversational Arabic understood across the Arab world — avoid heavy local slang.",
        };
    const PLACE = countryCtx.place;
    const PEOPLE = countryCtx.people;
    const PLACE_AR = countryCtx.nameAr;
    const PEOPLE_AR = countryCtx.peopleAr;

    // ---- Auto-route mode from question shape ----
    // "X or Y?", "vs", explicit comparison, 2+ entities → decide (pick a side).
    // Otherwise → research (broader sentiment exploration).
    const autoDetectMode = (q: string): "decide" | "research" => {
      const ql = (q || "").toLowerCase();
      // Real comparison = "X or Y", "X vs Y", "X ولا Y" — NOT every "?" question.
      const hasComparison = /\b(or|vs|versus|ولا)\b/.test(ql);
      const isShort = ql.trim().split(/\s+/).length <= 6;
      const exploratory = /\b(how (do|are|much|many|do they|are they)|what (do|are|do they|are they)|why|feel|feels|feeling|think|thinks|thinking|trends?|patterns?|sentiment|divided|attitude|attitudes|culture|differences?|opinions?|views?)\b/.test(ql);
      if (exploratory && !hasComparison) return "research";
      if (hasComparison || isShort) return "decide";
      return "research";
    };
    const mode: "decide" | "research" = (rawMode === "decide" || rawMode === "research")
      ? rawMode
      : autoDetectMode(question || "");

    if (!question || typeof question !== "string" || question.trim().length < 3) {
      return new Response(JSON.stringify({ error: "Please ask a fuller question." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- Language detection: Arabic vs English ----
    // Any Arabic Unicode char in the question → respond in Egyptian Arabic (عامية).
    const isArabic = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(question);
    const arabicInstruction = isArabic
      ? `\n\nIMPORTANT: The user wrote in Arabic. ${countryCtx.arabic} Keep brand names in their original form (iPhone, Talabat, Vodafone, etc.). Numbers and percentages in Arabic numerals are fine.`
      : "";

    // Identify caller
    const authHeader = req.headers.get("Authorization") || "";
    let userId: string | null = null;
    let userBalance = 0;
    if (authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7);
      const { data: userData } = await supabase.auth.getUser(token);
      userId = userData?.user?.id ?? null;
      if (userId) {
        const { data: u } = await supabase.from("users").select("ask_credits, age_range, city").eq("id", userId).maybeSingle();
        userBalance = u?.ask_credits ?? 0;
        // Own-group lines use the account's saved age and city, never values sent by the app.
        if (viewer) { viewer.age_range = u?.age_range || undefined; viewer.city = u?.city || undefined; }
      }
    }

    // Trim history
    const trimmedHistory = Array.isArray(history) ? history.slice(-6) : [];
    const historyMessages = trimmedHistory.map((h) => ({
      role: h.role,
      content: String(h.content || "").slice(0, 500),
    }));

    // Generic follow-up detection: short imperative-style asks like
    // "show me the polls", "more polls", "show polls to vote on", "any polls?"
    // These have no standalone topical content — they refer to the previous user question.
    // We rewrite them to include the prior topic so extraction + matching stay on-topic.
    const lastUserTurn = [...trimmedHistory].reverse().find((h) => h.role === "user");
    const looksLikeGenericFollowup = (() => {
      const q = question.toLowerCase().trim();
      if (q.length > 80) return false;
      return /^(show|give|bring|list|find|any|more|other|related|what about|polls?|votes?|versa)/.test(q)
        && /(poll|vote|data|result|opinion|think|prefer|versa)/.test(q);
    })();
    let effectiveQuestion = question;
    if (looksLikeGenericFollowup && lastUserTurn) {
      effectiveQuestion = `${question} (about: ${lastUserTurn.content})`;
      console.log("Generic follow-up detected — rewrote with prior context:", effectiveQuestion);
    }

    // ---- 1. Extract filters + classify route (always uses fast model) ----
    let extractResp: Response | null = null;
    try {
      extractResp = await callAI(LOVABLE_API_KEY, MODEL_FAST, {
        messages: [
          {
            role: "system",
            content: `You classify questions for an opinion-poll app called Versa (audience: ${countryCtx.name}), then extract filters.

Step 1 — INTENT (mandatory, exact value):
- "preference": user is asking which option people PREFER, PICK, CHOOSE, LEAN toward, LOVE more, vote for, or "X or Y?". This is what Versa's polls answer. IMPORTANT: if the user mentions "versa opinion", "versa votes", "what do users think", "any opinions", or asks for poll/vote data on a topic — this is ALWAYS "preference", never "factual". The user is asking for Versa poll results.
- "factual": user wants a number, fact, definition, market size, news, history, technical info, formula, or anything Versa votes cannot answer (e.g. "iPhone market size?", "Who founded Vodafone?", "When did Talabat launch?"). Do NOT classify as factual if the user is asking for opinions, preferences, or what people think.
- "offscope": anything Versa shouldn't answer at all — rude, harmful, hate speech, illegal, code-writing requests ("write me python code"), math homework ("solve 2x+5=11"), personal advice unrelated to consumer choices ("should I dump my partner"), medical/legal advice, gibberish. When in doubt between factual and offscope, prefer factual.

Step 2 — ENTITIES: every brand/product/person/place explicitly named, in canonical lowercase form. "iPhone vs Samsung" → ["iphone","samsung"]. "iPhone market size" → ["iphone"]. "How divided are Egyptians on Ahly vs Zamalek" → ["ahly","zamalek"]. NEVER hallucinate entities not in the question.

Step 3 — Other filters (only set demographics when the question explicitly mentions them) and "route" complexity:
- simple: single poll/brand fact lookup
- medium: one demographic filter OR one category summary
- complex: synthesis across multiple polls/demographics

Categories: ${KNOWN_CATEGORIES.join(", ")}.
If conversation history is provided, the new question may be a FOLLOW-UP — infer underlying topic and merge entities from prior turns.

Reply with ONLY a single JSON object (no prose, no markdown):
{"intent": "preference"|"factual"|"offscope", "keywords": ["..."], "entities": ["..."], "category": "any" or one of the categories above, "route": "simple"|"medium"|"complex", "controversial": false, "intent_summary": "...", "gender": "", "age_range": ""}
- "keywords" = the SUBJECT words of the question (things, activities, topics) e.g. "best mall or grocery in new cairo?" → ["mall","grocery"].
- "entities" = named brands/places/people only, lowercase, e.g. ["new cairo"]. Never hallucinate.
- keywords/entities MUST be arrays of lowercase strings, never a single string.`,
        },
        ...historyMessages,
        { role: "user", content: effectiveQuestion },
        ],
        response_format: { type: "json_object" },
      });

    } catch (e) {
      console.error("AI extract failed before response", e);
    }

    // Helper: extract JSON args from a Groq tool_use_failed body or message content
    const recoverFiltersFromText = (text: string): any | null => {
      if (!text) return null;
      // Try every {...} block, prefer ones containing "keywords" or "route"
      const matches = text.match(/\{[\s\S]*?\}/g) || [];
      for (const m of matches.reverse()) {
        try {
          const parsed = JSON.parse(m);
          if (parsed && typeof parsed === "object" && ("keywords" in parsed || "route" in parsed || "category" in parsed)) {
            return parsed;
          }
        } catch { /* keep looking */ }
      }
      return null;
    };

    let filters: any = null;

    // Helper: retry without tool calling (uses JSON mode — far more reliable than Groq tool schema)
    const jsonModeRetry = async (): Promise<any | null> => {
      try {
        const retryResp = await callAI(LOVABLE_API_KEY, MODEL_FAST, {
          messages: [
            {
              role: "system",
              content: `Reply with ONLY a single JSON object (no prose, no markdown). Keys:
{"intent": "preference"|"factual"|"offscope", "keywords": ["..."], "entities": ["..."], "category": "any" or one of (${KNOWN_CATEGORIES.join(", ")}), "route": "simple"|"medium"|"complex", "controversial": false, "intent_summary": "..."}
Rules:
- keywords/entities MUST be JSON arrays of lowercase strings (NEVER a single string).
- "preference" = user asks which option people prefer, what users think/vote/opinion (Versa polls answer this). If the user says "versa opinion", "any opinions", "what do users think" → ALWAYS "preference".
- "factual" = needs a number/fact/news Versa votes can't answer. NOT for opinion questions.
- "offscope" = harmful, code, math homework, gibberish.`,
            },
            ...historyMessages,
            { role: "user", content: effectiveQuestion },
          ],
          response_format: { type: "json_object" },
        });
        if (!retryResp.ok) {
          await retryResp.text().catch(() => "");
          return null;
        }
        const rd = await readJsonSafely(retryResp);
        if (!rd) return null;
        const content = rd.choices?.[0]?.message?.content || "";
        try { return JSON.parse(content); } catch { return recoverFiltersFromText(content); }
      } catch (e) {
        console.error("JSON-mode retry failed", e);
        return null;
      }
    };

    if (!extractResp || !extractResp.ok) {
      if (!extractResp) {
        filters = { keywords: question.toLowerCase().split(/\s+/).filter((w) => w.length >= 3).slice(0, 6), route: "simple", category: "any", intent: "preference" };
        console.log("AI extract unavailable — using minimal filters fallback");
      }
      if (!extractResp) {
        // Skip response-body recovery when fetch failed or timed out.
      } else {
      const errBody = await extractResp.text().catch(() => "");
      console.error(`Groq extract failed ${extractResp.status}:`, errBody);
      if (extractResp.status === 429) return new Response(JSON.stringify({ error: "Too many requests, try again in a moment." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      if (extractResp.status === 402) return new Response(JSON.stringify({ error: "AI credits exhausted." }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });

      if (extractResp.status === 400) {
        try {
          const errJson = JSON.parse(errBody);
          const failedGen = errJson?.error?.failed_generation || errJson?.error?.message || "";
          filters = recoverFiltersFromText(failedGen);
          if (filters) console.log("Recovered filters from 400 error body");
        } catch { /* ignore */ }
      }
      }

      if (!filters) {
        filters = await jsonModeRetry();
        if (filters) console.log("Recovered filters via JSON-mode retry");
      }

      if (!filters) {
        filters = { keywords: question.toLowerCase().split(/\s+/).filter((w) => w.length >= 3).slice(0, 6), route: "simple", category: "any", intent: "preference" };
        console.log("Synthesized minimal filters fallback");
      }
    } else {
      const extractData = await readJsonSafely(extractResp) || {};
      const toolCall = extractData.choices?.[0]?.message?.tool_calls?.[0];
      if (toolCall) {
        try { filters = JSON.parse(toolCall.function.arguments); } catch { /* fall through */ }
      }
      if (!filters) {
        const content = extractData.choices?.[0]?.message?.content || "";
        try { filters = JSON.parse(content); } catch { filters = recoverFiltersFromText(content); }
      }

      if (!filters) {
        filters = await jsonModeRetry();
      }
      if (!filters) {
        filters = { keywords: question.toLowerCase().split(/\s+/).filter((w) => w.length >= 3).slice(0, 6), route: "simple", category: "any", intent: "preference" };
        console.log("No filter extracted — using question synthesis fallback");
      }
    }
    const normalizeTerm = (value: string) => value.toLowerCase().replace(/[^a-z0-9\s&+-]/g, " ").replace(/\s+/g, " ").trim();
    const STOP_TERMS = new Set(["which", "what", "who", "last", "longer", "better", "best", "more", "less", "with", "without", "than", "vs", "or", "and", "should", "would", "could", "from", "about", "that", "this", "they", "them", "their", "have", "like", "just", "really", "very", "much", "most", "some", "other", "each", "every", "between", "into", "over", "under", "after", "before", "during", "through"]);
    const normalizeList = (value: unknown, minLength = 2): string[] => {
      const rawItems = Array.isArray(value)
        ? value
        : typeof value === "string"
          ? value.split(/,|\n|\||\/|\bvs\b|\bor\b|\band\b/gi)
          : [];

      return Array.from(new Set(rawItems
        .map((item: any) => (item && typeof item === "object")
          ? String(item.value ?? item.name ?? item.entity ?? "")
          : String(item || ""))
        .map((item) => normalizeTerm(item))
        .flatMap((item) => item.split(/\s+/))
        .map((item) => item.trim())
        .filter((item) => item.length >= minLength && !STOP_TERMS.has(item))));

    };
    const normalizeOptionalString = (value: unknown) => typeof value === "string" ? value.trim() : "";
    const normalizeBoolean = (value: unknown) => {
      if (typeof value === "boolean") return value;
      if (typeof value === "string") return value.trim().toLowerCase() === "true";
      return false;
    };

    const keywords = normalizeList(filters?.keywords, 3);
    const rawEntities = normalizeList(filters?.entities, 2);
    const category = normalizeOptionalString(filters?.category).toLowerCase();
    const gender = normalizeOptionalString(filters?.gender).toLowerCase();
    const age_range = normalizeOptionalString(filters?.age_range).toLowerCase();
    const controversial = normalizeBoolean(filters?.controversial);
    const intent_summary = normalizeOptionalString(filters?.intent_summary);
    const route = normalizeOptionalString(filters?.route).toLowerCase();
    const rawIntent = normalizeOptionalString(filters?.intent).toLowerCase();

    let intent = (["preference", "factual", "offscope"].includes(rawIntent)
      ? rawIntent
      : "preference") as "preference" | "factual" | "offscope";

    // Short-query safety net: if ≤4 words and contains a known entity synonym, force preference.
    // This catches "AUC", "uni", "GUC or AUC", "Vodafone or Orange" etc.
    {
      const wordCount = question.trim().split(/\s+/).length;
      if (wordCount <= 5 && intent !== "preference") {
        const qLower = question.toLowerCase();
        const hasKnownEntity = Object.entries(ENTITY_SYNONYMS).some(([, synonyms]) =>
          synonyms.some((s) => qLower.includes(s))
        );
        const hasComparison = /\b(or|vs|versus|ولا|و)\b/i.test(qLower) || /\?/.test(qLower);
        if (hasKnownEntity || hasComparison) {
          console.log(`Short-query override: "${question}" from ${intent} → preference`);
          intent = "preference";
        }
      }
    }

    // Research-mode override: in research mode, opinion/comparison/lifestyle/attitude questions
    // are exactly what Versa polls answer ("Cairo vs Alexandria lifestyle", "How do students feel about X").
    // Only treat as factual when the question is clearly a hard lookup (year/date/market size/who-founded).
    // Override: opinion/sentiment-shaped questions ("how do X feel about Y",
    // "do Egyptians prefer A or B") are exactly what Versa polls answer.
    // Only keep "factual" when it's clearly a hard lookup (year/market size/who-founded).
    if (intent === "factual") {
      const q = question.toLowerCase();
      const hardLookup = /\b(when did|what year|how many|market size|market share|revenue|founded by|who founded|population of|gdp|currency|capital of|ceo of|headquarters)\b/.test(q);
      const opinionShape = /\b(vs|versus|or |feel|feels|feeling|think|thinks|prefer|love|like|hate|differences?|lifestyle|attitudes?|opinions?|divided|split|culture|trend|popular|wins?|better|views?|sentiment)\b/.test(q);
      if (!hardLookup || opinionShape) {
        intent = "preference";
      }
    }
    const safeRoute = (["simple", "medium", "complex"].includes(route) ? route : "simple") as "simple" | "medium" | "complex";
    const cost = ROUTE_COSTS[safeRoute];
    const model = ROUTE_MODEL[safeRoute];

    // Inject known entities from the raw question if the extraction missed them
    const qWords = question.toLowerCase().split(/[\s,?!.]+/).filter(Boolean);
    const injectedEntities: string[] = [];
    for (const [key] of Object.entries(ENTITY_SYNONYMS)) {
      if (key === "uni" || key === "private" || key === "public") continue; // too generic to auto-inject
      if (qWords.includes(key) && !rawEntities.includes(key)) {
        injectedEntities.push(key);
      }
    }
    if (injectedEntities.length > 0) {
      console.log("Injected missed entities:", injectedEntities);
    }
    const cleanedEntities: string[] = Array.from(new Set([...rawEntities, ...injectedEntities].filter((e) => e.length >= 2 && !STOP_TERMS.has(e))));
    const requiredEntityVariants = cleanedEntities.map((e) => expandEntityVariants(e));

    // ---- Concept expansion: concept words → related keywords + category hints ----
    // Fixes questions like "how do students feel about online learning" that have no
    // hard entities. We expand "students" → ["school","university","education"...] and
    // map them to the closest category so matchers can find related polls.
    const CONCEPT_EXPANSION: Record<string, { keywords: string[]; categories: string[] }> = {
      students: { keywords: ["student", "school", "university", "college", "uni", "class", "campus", "studying", "education"], categories: ["Education"] },
      student: { keywords: ["student", "school", "university", "college", "uni", "class", "campus", "studying", "education"], categories: ["Education"] },
      learning: { keywords: ["learn", "study", "class", "school", "university", "online class", "hybrid", "in-person", "remote", "education"], categories: ["Education"] },
      online: { keywords: ["online", "remote", "virtual", "hybrid", "digital", "zoom"], categories: [] },
      school: { keywords: ["school", "student", "class", "university", "education"], categories: ["Education"] },
      university: { keywords: ["university", "uni", "college", "campus", "student", "auc", "guc"], categories: ["Education"] },
      college: { keywords: ["college", "university", "uni", "campus", "student"], categories: ["Education"] },
      work: { keywords: ["work", "job", "career", "office", "remote", "hybrid", "workplace", "employer"], categories: ["Money"] },
      job: { keywords: ["job", "work", "career", "salary", "employer", "office"], categories: ["Money"] },
      youth: { keywords: ["youth", "young", "gen z", "teen", "teenager", "student"], categories: ["Education"] },
      teens: { keywords: ["teen", "teenager", "youth", "young", "gen z", "student"], categories: ["Education"] },
      women: { keywords: ["women", "woman", "girl", "female", "lady"], categories: [] },
      men: { keywords: ["men", "man", "guy", "male", "boy"], categories: [] },
      parents: { keywords: ["parent", "mom", "dad", "father", "mother", "family", "kids"], categories: ["Relationships"] },
      marriage: { keywords: ["marriage", "wedding", "married", "spouse", "husband", "wife", "engagement"], categories: ["Relationships"] },
      dating: { keywords: ["dating", "date", "relationship", "partner", "boyfriend", "girlfriend", "love"], categories: ["Relationships"] },
      relationship: { keywords: ["relationship", "partner", "dating", "love", "marriage"], categories: ["Relationships"] },
      fitness: { keywords: ["fitness", "gym", "workout", "exercise", "training", "sport"], categories: ["Lifestyle"] },
      health: { keywords: ["health", "wellness", "fitness", "diet", "mental", "doctor"], categories: ["Lifestyle"] },
      money: { keywords: ["money", "salary", "savings", "income", "rent", "afford", "expensive", "cheap", "budget"], categories: ["Money"] },
      saving: { keywords: ["save", "saving", "savings", "money", "budget", "afford"], categories: ["Money"] },
      spending: { keywords: ["spend", "spending", "money", "afford", "expensive", "budget"], categories: ["Money"] },
      politics: { keywords: ["politics", "government", "vote", "election", "policy"], categories: ["Lifestyle"] },
      news: { keywords: ["news", "media", "current", "events"], categories: ["Entertainment"] },
      religion: { keywords: ["religion", "faith", "islam", "muslim", "christian", "pray"], categories: ["Lifestyle"] },
      music: { keywords: ["music", "song", "artist", "playlist", "spotify", "anghami"], categories: ["Entertainment"] },
      movie: { keywords: ["movie", "film", "cinema", "netflix", "watch", "series"], categories: ["Entertainment"] },
      film: { keywords: ["movie", "film", "cinema", "netflix", "watch", "series"], categories: ["Entertainment"] },
      tv: { keywords: ["tv", "series", "show", "netflix", "shahid", "watch"], categories: ["Entertainment"] },
      shopping: { keywords: ["shop", "shopping", "buy", "store", "mall", "online shopping"], categories: ["Lifestyle"] },
      housing: { keywords: ["housing", "rent", "apartment", "flat", "home", "compound", "buy"], categories: ["Lifestyle"] },
      rent: { keywords: ["rent", "rental", "apartment", "flat", "housing"], categories: ["Lifestyle"] },
      transport: { keywords: ["transport", "car", "uber", "careem", "bus", "metro", "commute"], categories: ["Lifestyle"] },
      commute: { keywords: ["commute", "transport", "traffic", "uber", "metro", "drive"], categories: ["Lifestyle"] },
      traffic: { keywords: ["traffic", "commute", "transport", "drive", "uber"], categories: ["Lifestyle"] },
      egyptians: { keywords: [], categories: [] }, // pure concept, no narrowing
      egyptian: { keywords: [], categories: [] },
      people: { keywords: [], categories: [] },
      everyone: { keywords: [], categories: [] },
    };

    const conceptKeywords: string[] = [];
    const conceptCategories: string[] = [];
    const qLower = (question || "").toLowerCase();
    for (const [concept, expansion] of Object.entries(CONCEPT_EXPANSION)) {
      // Match whole-word so "online" doesn't fire on "wineline"
      const re = new RegExp(`\\b${concept}\\b`, "i");
      if (re.test(qLower)) {
        conceptKeywords.push(...expansion.keywords);
        conceptCategories.push(...expansion.categories);
      }
    }
    if (conceptKeywords.length > 0 || conceptCategories.length > 0) {
      console.log("Concept expansion fired:", { conceptKeywords: Array.from(new Set(conceptKeywords)), conceptCategories: Array.from(new Set(conceptCategories)) });
    }

    const topicalTerms = Array.from(new Set([...cleanedEntities, ...keywords, ...conceptKeywords]
      .map((term: string) => normalizeTerm(String(term || "")))
      .filter((term: string) => term.length >= 3 && !STOP_TERMS.has(term))));
    const categoryBuckets = Array.from(new Set([
      ...(category && category !== "any" ? (CATEGORY_MAP[category] || []) : []),
      ...conceptCategories,
    ]));

    // ---- 1a. Self-referential guard: questions about Versa the app itself ----
    // Detect "what is versa", "how does versa work", "who made versa", "is versa free", etc.
    // Returns a clear product explanation, no charge, no DB hit.
    {
      const q = question.toLowerCase().trim();
      // Match English "versa" or Arabic spellings (ڤيرسا / فيرسا / ڤرسا)
      const mentionsVersa = /\bversa\b/.test(q) || /(ڤيرسا|فيرسا|ڤرسا|ڤيرزا|فيرزا)/.test(question);
      // If the user is asking for Versa opinions/data/votes (not about the app itself), skip self-ref guard
      const askingForVersaData = /\b(opinion|vote|result|data|think|prefer|say|feel|poll)\b/.test(q)
        || /(رأي|تصويت|نتيجة|بيقول|بيفضل)/.test(question);
      const aboutShape = !askingForVersaData && (
        /\b(what(?:'?s| is)?|whats|whts|wat|wht|who(?:'?s| is| made| owns| built| created)|how(?: do(?:es)?| can)|why|is|are|does|tell me about|explain|describe|about)\b/.test(q)
        || /(إيه|ايه|ما هي|ما هو|مين|إزاي|ازاي|عن|يعني|بتعمل|بيعمل|بتشتغل|بيشتغل|التطبيق|الأبلكيشن|الابلكيشن)/.test(question)
      );
      // Short bare queries like "versa", "versa?", "what is this app"
      const bareSelf = /^(versa\??|what(?:'s| is)? (?:this|the) app\??|what does this app do\??|how does this app work\??|about (?:this )?app\??)$/i.test(q)
        || /^(ڤيرسا|فيرسا|ڤرسا)\??$/.test(question.trim());
      if (bareSelf || (mentionsVersa && aboutShape)) {
        const summary = isArabic
          ? `ڤيرسا هي محرك آراء ${PLACE_AR}.\n\nكل يوم، ${PEOPLE_AR} بيختاروا بين حاجتين — براندات، أكل، لايف ستايل، فلوس، ثقافة. كل اختيار ده داتا سلوكية حقيقية متسجلة بالسن والجنس والمدينة.\n\nكل ما تصوّت أكتر، ڤيرسا بتعرف أكتر إيه اللي ${PLACE_AR} بتفضّله فعلاً — مش اللي الناس بتقول إنها بتفضّله، لأ، اللي بيختاروه بجد.\n\nاسألني أي حاجة عن رأي ${PLACE_AR}. هقولك الداتا بتقول إيه.`
          : `Versa is the opinion engine for ${PLACE}.\n\nEvery day, ${PEOPLE} swipe to choose between two things — brands, food, lifestyle, money, culture. Every choice is real behavioral data tagged by age, gender, and city.\n\nThe more you vote, the more Versa learns what ${PLACE} actually prefers — not what people say they prefer, but what they actually choose.\n\nAsk me anything about what ${PLACE} thinks. I'll tell you what the data says.`;
        let queryId: string | null = null;
        if (userId) {
          const { data: inserted } = await supabase.from("ask_versa_queries").insert({
            user_id: userId, question, mode, route: safeRoute,
            credits_charged: 0, answered: true, low_data: true,
            model_used: null, total_votes_considered: 0, matched_poll_count: 0,
            category_hint: null,
          }).select("id").maybeSingle();
          queryId = inserted?.id ?? null;
        }
        return new Response(JSON.stringify({
          stage: "about",
          summary,
          notice: "About Versa",
          credits_balance: userBalance,
          route: safeRoute,
          mode,
          query_id: queryId,
        }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    // ---- 1b. Off-scope or factual short-circuit (no charge, no DB hit) ----
    if (intent === "offscope") {
      let queryId: string | null = null;
      if (userId) {
        const { data: inserted } = await supabase.from("ask_versa_queries").insert({
          user_id: userId, question, mode, route: safeRoute,
          credits_charged: 0, answered: false, low_data: true,
          model_used: model, total_votes_considered: 0, matched_poll_count: 0,
          category_hint: category && category !== "any" ? category : null,
        }).select("id").maybeSingle();
        queryId = inserted?.id ?? null;
      }
      return new Response(JSON.stringify({
        stage: "offscope",
        summary: isArabic
          ? `ڤيرسا متخصصة في أسئلة تفضيلات المستهلك — حاجات ${PEOPLE_AR} بيصوّتوا عليها زي البراندات، الأكل، اللايف ستايل، أو العلاقات. جرّب سؤال زي "كوكا ولا بيبسي؟" أو "الطلبة رأيهم إيه في التعليم أونلاين؟".`
          : `Versa is built for consumer preference questions — things ${PEOPLE} vote on, like brands, food, lifestyle, or relationships. Try a question like "Coke or Pepsi?" or "What do students think about online learning?".`,
        credits_balance: userBalance,
        route: safeRoute,
        mode,
        query_id: queryId,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (intent === "factual") {
      // Honest general-knowledge answer, clearly labeled. No vote data, no charge.
      let factualAnswer = "I can answer this from general knowledge, but it's not from Versa votes.";
      try {
        const factResp = await callAI(LOVABLE_API_KEY, MODEL_FAST, {
          messages: [
            { role: "system", content: "You answer factual questions in 2-3 short sentences. Be direct, accurate, and cite a rough year if possible. If you don't know, say so. Never invent statistics." + arabicInstruction },
            { role: "user", content: question },
          ],
        });
        if (factResp.ok) {
          const fd = await readJsonSafely(factResp) || {};
          factualAnswer = fd.choices?.[0]?.message?.content?.trim() || factualAnswer;
        }
      } catch (e) {
        console.error("factual answer failed", e);
      }

      let queryId: string | null = null;
      if (userId) {
        const { data: inserted } = await supabase.from("ask_versa_queries").insert({
          user_id: userId, question, mode, route: safeRoute,
          credits_charged: 0, answered: true, low_data: true,
          model_used: MODEL_FAST, total_votes_considered: 0, matched_poll_count: 0,
          category_hint: category && category !== "any" ? category : null,
        }).select("id").maybeSingle();
        queryId = inserted?.id ?? null;
      }

      return new Response(JSON.stringify({
        stage: "factual",
        summary: factualAnswer,
        notice: "General knowledge — not from Versa votes.",
        credits_balance: userBalance,
        route: safeRoute,
        mode,
        query_id: queryId,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }


    // ---- Country relevance: never answer a UAE user with polls targeted at Egypt only ----
    const pollCountryTargets = (p: any): string[] => {
      const out: string[] = [];
      if (p?.target_country) out.push(String(p.target_country));
      if (Array.isArray(p?.target_countries)) out.push(...p.target_countries.map((c: any) => String(c)));
      return out.filter(Boolean);
    };
    // If the question itself names a country/city (e.g. "theme park in Dubai?"),
    // that country's polls are allowed even when the viewer lives elsewhere.
    const qAsk = String(question || "").toLowerCase();
    const askedAboutUAE = /\b(uae|emirates|dubai|abu dhabi|sharjah|ajman|ras al khaimah|fujairah|yas)\b|دبي|ابوظبي|أبوظبي|الإمارات|الامارات/.test(qAsk);
    const askedAboutEgypt = /\b(egypt|cairo|alexandria|giza|sahel|gouna|hurghada|sharm)\b|مصر|القاهرة|اسكندرية|الساحل/.test(qAsk);
    const isUAETarget = (hay: string) => /emirat|uae|\bae\b/.test(hay);
    const isEGTarget = (hay: string) => /egypt|مصر|\beg\b/.test(hay);
    const onlyUAE = askedAboutUAE && !askedAboutEgypt;
    const onlyEG = askedAboutEgypt && !askedAboutUAE;
    // Well-known places that tie an untargeted poll to one country.
    const EG_PLACE_RE = /\b(egypt|egyptian|cairo|alexandria|alex|giza|sahel|gouna|hurghada|sharm|zamalek|maadi|heliopolis|tagamoa|city stars|mall of arabia|mall of egypt|cairo festival|ahly|talabat egypt|elmenus|cilantro)\b|مصر|القاهرة|اسكندرية|الساحل/;
    const UAE_PLACE_RE = /\b(uae|emirates|emirati|dubai|abu dhabi|sharjah|ajman|yas|mall of the emirates|dubai mall|deliveroo)\b|دبي|ابوظبي|أبوظبي|الإمارات|الامارات/;
    const pollText = (p: any) => `${p?.question || ""} ${p?.option_a || ""} ${p?.option_b || ""} ${p?.subtitle || ""}`.toLowerCase();
    const pollMatchesViewerCountry = (p: any): boolean => {
      const targets = pollCountryTargets(p);
      const hay = targets.join(" ").toLowerCase();
      // Question names exactly one country → never show the other country's polls.
      if (onlyUAE && (isEGTarget(hay) || (targets.length === 0 && EG_PLACE_RE.test(pollText(p))))) return false;
      if (onlyEG && (isUAETarget(hay) || (targets.length === 0 && UAE_PLACE_RE.test(pollText(p))))) return false;
      if (targets.length === 0) return true; // untargeted poll = everyone
      if (askedAboutUAE && isUAETarget(hay)) return true;
      if (askedAboutEgypt && isEGTarget(hay)) return true;
      if (!rawCountry) return true;          // unknown viewer country = don't filter
      if (countryCtx.key === "AE") return isUAETarget(hay);
      if (countryCtx.key === "EG") return isEGTarget(hay);
      return hay.includes(rawCountry.toLowerCase());
    };
    // Keep only polls the viewer's country can see, and put country-specific polls first.
    const prioritizeByCountry = (rows: any[]): any[] => {
      const kept = (rows || []).filter(pollMatchesViewerCountry);
      const targeted = kept.filter((r) => pollCountryTargets(r).length > 0);
      const untargeted = kept.filter((r) => pollCountryTargets(r).length === 0);
      return [...targeted, ...untargeted];
    };

    // ---- 2. Query polls ----
    const buildQuery = (useCategory: boolean, useKeywords: boolean) => {
      let q = supabase
        .from("polls")
        .select("id, question, subtitle, option_a, option_b, image_a_url, image_b_url, category, created_at, baseline_votes_a, baseline_votes_b, target_country, target_countries")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(80);

      if (useCategory) {
        if (categoryBuckets.length === 0) return null;
        q = q.in("category", categoryBuckets);
      }

      if (useKeywords) {
        const orFilters: string[] = [];
        for (const term of topicalTerms.slice(0, 5)) {
          orFilters.push(`question.ilike.%${term}%`);
          orFilters.push(`option_a.ilike.%${term}%`);
          orFilters.push(`option_b.ilike.%${term}%`);
          orFilters.push(`subtitle.ilike.%${term}%`);
        }
        if (orFilters.length === 0) return null;
        q = q.or(orFilters.join(","));
      }

      return q;
    };

    let polls: any[] = [];

    // ---- 2a. Entity-overlap fast path (EN + AR aware) ----
    // Extract canonical entity tags from the user's question and any prior turn,
    // then match polls whose `entities` array overlaps. This catches "Sahel" → polls
    // tagged ["sahel"], and Arabic spellings like "فودافون" → ["vodafone"], even
    // when literal substring matching on poll text would miss.
    const queryEntityKeys = extractEntities(`${effectiveQuestion} ${lastUserTurn?.content ?? ""}`);
    if (queryEntityKeys.length > 0) {
      const { data: entityPolls, error: entityErr } = await supabase
        .from("polls")
        .select("id, question, subtitle, option_a, option_b, image_a_url, image_b_url, category, created_at, baseline_votes_a, baseline_votes_b, target_country, target_countries")
        .eq("is_active", true)
        .overlaps("entities", queryEntityKeys)
        .order("created_at", { ascending: false })
        .limit(80);
      const entityFiltered = prioritizeByCountry(entityPolls || []);
      if (!entityErr && entityFiltered.length > 0) {
        polls = entityFiltered;
        console.log(`Entity match: ${queryEntityKeys.join(",")} → ${entityPolls.length} polls`);
      }
    }

    // ---- 2b. Fallback: legacy category + keyword ilike attempts ----
    {
      // Always widen with the text search too: many questions carry no entity tags.
      const attempts: Array<[boolean, boolean]> = mode === "decide"
        ? [[true, true], [false, true]]
        : [[true, true], [false, true], [true, false]];
      // Names/places in the question (e.g. "Dubai") must appear in the poll; if the
      // category-limited search finds none containing them, keep searching wider.
      const namedTerms = normalizeList(filters?.entities, 3).map((e: string) => e.toLowerCase());
      const hasNamed = (p: any) => namedTerms.length === 0 || namedTerms.some((e: string) =>
        [p.question, p.option_a, p.option_b, p.subtitle].filter(Boolean).join(" ").toLowerCase().includes(e));
      for (const [useCat, useKw] of attempts) {
        const queryBuilder = buildQuery(useCat, useKw);
        if (!queryBuilder) continue;
        const { data, error } = await queryBuilder;
        if (error) throw error;
        const filtered = prioritizeByCountry(data || []);
        if (filtered.length > 0) {
          // Merge results from narrower and wider searches (no duplicates).
          const seen = new Set(polls.map((p: any) => p.id));
          polls = [...polls, ...filtered.filter((p: any) => !seen.has(p.id))];
          if (namedTerms.length === 0) break;
        }
      }
    }

    // ---- 2c. The question asked word for word (as the suggestion chips send it) always matches itself,
    // however old it is; the searches above only look at the newest questions.
    {
      const wording = question.trim().replace(/[?؟]+\s*$/, "").replace(/[,()"]/g, "%").trim();
      if (wording.length >= 4) {
        const cols = "id, question, subtitle, option_a, option_b, image_a_url, image_b_url, category, created_at, baseline_votes_a, baseline_votes_b, target_country, target_countries";
        const [en, ar] = await Promise.all([
          supabase.from("polls").select(cols).eq("is_active", true).ilike("question", `${wording}%`).limit(5),
          supabase.from("polls").select(cols).eq("is_active", true).ilike("question_ar", `${wording}%`).limit(5),
        ]);
        const worded = prioritizeByCountry([...(en.data || []), ...(ar.data || [])]).map((p: any) => ({ ...p, _exactQuestion: true }));
        if (worded.length > 0) {
          const ids = new Set(worded.map((p: any) => p.id));
          polls = [...worded, ...polls.filter((p: any) => !ids.has(p.id))];
        }
      }
    }

    // ---- 3. Vote stats (fetched lazily, only for the polls we actually matched) ----
    const statsMap = new Map<string, any>();
    const loadStatsFor = async (pollIds: string[]) => {
      const missing = pollIds.filter((id) => !statsMap.has(id));
      if (missing.length === 0) return;
      const { data: votes } = await supabase
        .from("votes")
        .select("poll_id, choice, voter_gender, voter_age_range, voter_city")
        .in("poll_id", missing);

      votes?.forEach((v: any) => {
        const s = statsMap.get(v.poll_id) || {
          a: 0, b: 0, total: 0,
          viewerAge: { a: 0, b: 0, total: 0 },
          viewerCity: { a: 0, b: 0, total: 0 },
          genderM: { a: 0, b: 0, total: 0 },
          genderF: { a: 0, b: 0, total: 0 },
        };
        const isA = v.choice === "A" || v.choice === "a";
        const isB = v.choice === "B" || v.choice === "b";
        if (isA) s.a++; else if (isB) s.b++;
        s.total++;
        if (viewer?.age_range && v.voter_age_range === viewer.age_range) {
          if (isA) s.viewerAge.a++; else if (isB) s.viewerAge.b++;
          s.viewerAge.total++;
        }
        if (viewer?.city && v.voter_city && v.voter_city.toLowerCase() === viewer.city.toLowerCase()) {
          if (isA) s.viewerCity.a++; else if (isB) s.viewerCity.b++;
          s.viewerCity.total++;
        }
        if (v.voter_gender === "male") {
          if (isA) s.genderM.a++; else if (isB) s.genderM.b++;
          s.genderM.total++;
        } else if (v.voter_gender === "female") {
          if (isA) s.genderF.a++; else if (isB) s.genderF.b++;
          s.genderF.total++;
        }
        statsMap.set(v.poll_id, s);
      });
    };

    // Attach vote stats to an already-matched poll list (mutates and returns it).
    const attachStats = async (list: any[]) => {
      await loadStatsFor(list.map((p) => p.id));
      for (const p of list) {
        const rawStats = statsMap.get(p.id) || { a: 0, b: 0, total: 0, viewerAge: { a: 0, b: 0, total: 0 }, viewerCity: { a: 0, b: 0, total: 0 }, genderM: { a: 0, b: 0, total: 0 }, genderF: { a: 0, b: 0, total: 0 } };
        const realTotal = rawStats.total;
        const baselineActive = false; // starter votes are never counted in Ask Versa
        const baseA = baselineActive ? (p.baseline_votes_a || 0) : 0;
        const baseB = baselineActive ? (p.baseline_votes_b || 0) : 0;
        const s = {
          ...rawStats,
          a: rawStats.a + baseA,
          b: rawStats.b + baseB,
          total: rawStats.total + baseA + baseB,
          realTotal,
          baselineActive,
        };
        const split = s.total > 0 ? s.a / s.total : 0.5;
        p._stats = s;
        p._controversyScore = 1 - Math.abs(split - 0.5) * 2;
      }
      return list;
    };


    // Generate stem variants so "rent" matches "renting", "rents", "rented".
    const expandStemVariants = (term: string): string[] => {
      const t = term.toLowerCase().trim();
      if (t.length < 3) return [t];
      const variants = new Set<string>([t]);
      // Plural / -s
      if (!t.endsWith("s")) variants.add(t + "s"); else variants.add(t.replace(/s$/, ""));
      // -ing / -ed (only for verb-like terms)
      if (t.length >= 4 && !t.endsWith("ing") && !t.endsWith("ed")) {
        variants.add(t + "ing");
        variants.add(t + "ed");
        if (t.endsWith("e")) {
          variants.add(t.slice(0, -1) + "ing");
          variants.add(t + "d");
        }
      }
      return Array.from(variants);
    };

    // Weak adjective terms: common in questions but too generic to match polls on their own.
    // A poll must match at least one NON-weak term to count as relevant.
    const WEAK_TERMS = new Set(["private", "public", "best", "good", "bad", "big", "small", "new", "old", "first", "top", "real", "free", "cheap", "expensive", "fast", "slow", "hot", "cold", "long", "short", "high", "low", "early", "late", "open", "close", "full", "half", "online", "offline", "local", "global", "modern", "classic", "daily", "weekly"]);

    const topicalTermVariants = topicalTerms.map((t) => expandStemVariants(t));
    const topicalTermIsWeak = topicalTerms.map((t) => WEAK_TERMS.has(t));

    const getPollTopicalHitCount = (poll: any) => {
      if (topicalTermVariants.length === 0) return 0;
      const haystack = normalizeTerm([poll.question, poll.subtitle, poll.option_a, poll.option_b, poll.category].filter(Boolean).join(" "));
      return topicalTermVariants.reduce((count, variants) => count + (variants.some((v) => wordStartIn(haystack, v)) ? 1 : 0), 0);
    };

    // Count only non-weak topical hits — used to filter out false positives
    const getPollStrongHitCount = (poll: any) => {
      if (topicalTermVariants.length === 0) return 0;
      const haystack = normalizeTerm([poll.question, poll.subtitle, poll.option_a, poll.option_b, poll.category].filter(Boolean).join(" "));
      return topicalTermVariants.reduce((count, variants, idx) => {
        if (topicalTermIsWeak[idx]) return count;
        return count + (variants.some((v) => wordStartIn(haystack, v)) ? 1 : 0);
      }, 0);
    };

    // Entity gate: with 2+ entities require all (e.g. "iphone vs samsung" → both must appear).
    // With a single entity, also require it (avoids false matches like "apt" matching everything),
    // BUT we will softly relax this later if it produces zero polls.
    const pollMatchesAllEntities = (poll: any) => {
      if (requiredEntityVariants.length === 0) return true;
      const haystack = normalizeTerm([poll.question, poll.subtitle, poll.option_a, poll.option_b].filter(Boolean).join(" "));
      return requiredEntityVariants.every((variants) => variants.some((v) => haystack.includes(v)));
    };

    // Count how many of the required entities a poll matches (for partial-match ranking)
    const getPollEntityHitCount = (poll: any) => {
      if (requiredEntityVariants.length === 0) return 0;
      const haystack = normalizeTerm([poll.question, poll.subtitle, poll.option_a, poll.option_b].filter(Boolean).join(" "));
      return requiredEntityVariants.reduce((count, variants) => count + (variants.some((v) => haystack.includes(v)) ? 1 : 0), 0);
    };

    // SUBJECT TERMS: the topic words that are NOT entity names (e.g. "mall", "grocery"
    // in "best mall or grocery in New Cairo?"). A poll that only matches the entity
    // ("New Cairo or Zamalek?") is NOT about the subject, so it must not answer.
    const entityTermSet = new Set(
      (cleanedEntities || []).map((e: string) => normalizeTerm(String(e || "")))
    );
    const subjectTermVariants = topicalTerms
      .filter((t, i) => !topicalTermIsWeak[i] && !entityTermSet.has(t))
      .map((t) => expandStemVariants(t));

    const getPollSubjectHitCount = (poll: any) => {
      if (subjectTermVariants.length === 0) return 0;
      const haystack = normalizeTerm([poll.question, poll.subtitle, poll.option_a, poll.option_b, poll.category].filter(Boolean).join(" "));
      return subjectTermVariants.reduce((count, variants) => count + (variants.some((v) => wordStartIn(haystack, v)) ? 1 : 0), 0);
    };

    const enrichedPollList = polls.map((p) => {
      const topicalHits = getPollTopicalHitCount(p);
      const strongHits = getPollStrongHitCount(p);
      const entityMatch = pollMatchesAllEntities(p);
      const entityHits = getPollEntityHitCount(p);
      const subjectHits = getPollSubjectHitCount(p);
      return { ...p, _stats: { a: 0, b: 0, total: 0, realTotal: 0, baselineActive: false, viewerAge: { a: 0, b: 0, total: 0 }, viewerCity: { a: 0, b: 0, total: 0 }, genderM: { a: 0, b: 0, total: 0 }, genderF: { a: 0, b: 0, total: 0 } }, _controversyScore: 0, _topicalHits: topicalHits, _strongHits: strongHits, _entityMatch: entityMatch, _entityHits: entityHits, _subjectHits: subjectHits };
    });


    // VAGUE-QUESTION GUARD (decide mode): no specific A vs B → ask a clarifier instead of guessing.
    // Triggers when the user has 0 entities AND ≤1 generic topical term (e.g. "best place to eat",
    // "what should I wear tonight", "where to go out"). Research mode is more permissive.
    // BUT: skip if the raw question contains a known entity synonym (e.g. "auc", "guc", "vodafone")
    const questionContainsKnownEntity = (() => {
      const qLower = question.toLowerCase();
      const qWords = qLower.split(/[\s,?!.]+/).filter(Boolean);
      return Object.entries(ENTITY_SYNONYMS).some(([key]) =>
        qWords.includes(key) || qLower.includes(key)
      );
    })();
    const looksVague = mode === "decide"
      && requiredEntityVariants.length === 0
      && topicalTerms.length <= 1
      && !questionContainsKnownEntity;

    if (looksVague) {
      // Ask Lovable AI for 3 concrete A-vs-B reframings of the user's broad question.
      let clarifications: Array<{ label: string; question: string }> = [];
      try {
        const clarResp = await callAI(LOVABLE_API_KEY, MODEL_FAST, {
          messages: [
            {
              role: "system",
              content: `You turn a vague consumer question from ${PLACE} into 3 specific A-vs-B choices Versa can answer from polls.
Rules:
- Each clarifier MUST be a concrete pair of two named options ${PEOPLE} would actually choose between.
- Use brands, places, or lifestyle behaviours common in ${PLACE} (${countryCtx.cities} context welcome).
- Keep each rewritten question under 9 words, ending with "?".
- "label" = short 2-4 word chip text. "question" = full rephrased question to send back.
Examples:
  "best place to eat" → [
    {"label":"Street food vs fine dining","question":"Street food or fine dining?"},
    {"label":"Talabat vs Elmenus","question":"Talabat or Elmenus tonight?"},
    {"label":"Eat out vs cook home","question":"Eat out or cook at home?"}
  ]
  "what should I wear" → [
    {"label":"Denim vs leather","question":"Denim jacket or leather jacket?"},
    {"label":"Modest vs trendy","question":"Modest aesthetic or trendy aesthetic?"},
    {"label":"Sneakers vs loafers","question":"Sneakers or loafers for going out?"}
  ]` + arabicInstruction + (isArabic ? `\n${countryCtx.arabic} Brand names stay in their original form.` : ""),
            },
            { role: "user", content: question },
          ],
          response_format: { type: "json_object" },
        });
        if (clarResp.ok) {
          const cd = await readJsonSafely(clarResp) || {};
          const raw = cd.choices?.[0]?.message?.content || "";
          try {
            const parsed = JSON.parse(raw);
            const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.clarifications) ? parsed.clarifications : (Array.isArray(parsed?.options) ? parsed.options : []));
            clarifications = arr
              .filter((c: any) => c && typeof c.label === "string" && typeof c.question === "string")
              .slice(0, 3);
          } catch { /* fall through */ }
        }
      } catch (e) {
        console.error("clarifier generation failed", e);
      }

      // Fallback chips if the AI call failed.
      if (clarifications.length === 0) {
        clarifications = isArabic
          ? [
              { label: "كوكا ولا بيبسي", question: "كوكا ولا بيبسي؟" },
              { label: "طلبات ولا المنيوز", question: "طلبات ولا المنيوز الليلة؟" },
              { label: "القاهرة ولا الساحل", question: "القاهرة ولا الساحل الويك إند ده؟" },
            ]
          : [
              { label: "Coke vs Pepsi", question: "Coke or Pepsi?" },
              { label: "Talabat vs Elmenus", question: "Talabat or Elmenus tonight?" },
              { label: "Cairo vs Sahel", question: "Cairo or Sahel this weekend?" },
            ];
      }

      let queryId: string | null = null;
      if (userId) {
        const { data: inserted } = await supabase.from("ask_versa_queries").insert({
          user_id: userId, question, mode, route: safeRoute,
          credits_charged: 0, answered: false, low_data: true,
          model_used: MODEL_FAST, total_votes_considered: 0, matched_poll_count: 0,
          category_hint: category && category !== "any" ? category : null,
        }).select("id").maybeSingle();
        queryId = inserted?.id ?? null;
      }

      return new Response(JSON.stringify({
        stage: "clarify",
        summary: "That's a broad one — pick a specific match-up so I can pull a clear verdict from real votes:",
        clarifications,
        credits_balance: userBalance,
        route: safeRoute,
        mode,
        query_id: queryId,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Check if we have any non-weak topical terms
    const hasStrongTerms = topicalTerms.some((_, i) => !topicalTermIsWeak[i]);
    const hasSubjectTerms = subjectTermVariants.length > 0;
    // A poll may only answer the question if it touches the SUBJECT of the question
    // (not just the place/brand mentioned in it).
    const passesSubjectGate = (p: any) => !hasSubjectTerms || p._subjectHits >= 1;

    let matchedPolls = enrichedPollList.filter((p: any) => {
      if (p._exactQuestion) return true;
      if (!p._entityMatch) return false;
      // Without entities, require at least one topical hit OR a category match.
      if (topicalTerms.length === 0) {
        if (categoryBuckets.length === 0) return false;
        return categoryBuckets.includes(p.category);
      }
      if (p._topicalHits < 1) return false;
      // If the question has strong (non-weak) terms, require at least one strong hit.
      // This prevents "private university" from matching "Private Moments" (only weak "private" hit).
      if (hasStrongTerms && p._strongHits < 1) return false;
      if (!passesSubjectGate(p)) return false;
      return true;
    });

    // Only a question that passed the full match may be answered; looser matches are shown as "closest questions".
    const exactMatch = matchedPolls.length > 0;

    // Soft relax: if entity gate killed everything, try partial entity matches first,
    // then fall back to topical-only. This prevents "Costa or Cilantro?" from showing
    // irrelevant polls like "TikTok or Instagram" just because they have high votes.
    if (matchedPolls.length === 0 && requiredEntityVariants.length > 0) {
      // First try: polls matching at least one entity
      const partialEntityMatches = enrichedPollList.filter((p: any) => p._entityHits > 0 && p._topicalHits >= 1 && passesSubjectGate(p));
      if (partialEntityMatches.length > 0) {
        console.log(`Entity gate killed all ${requiredEntityVariants.length} entities — falling back to ${partialEntityMatches.length} partial entity matches`);
        matchedPolls = partialEntityMatches;
      } else {
        // Second try: topical only (no entity match at all)
        const topicalOnly = enrichedPollList.filter((p: any) => p._topicalHits >= 1 && passesSubjectGate(p));
        if (topicalOnly.length > 0) {
          console.log(`Entity gate killed all ${requiredEntityVariants.length} entities — falling back to ${topicalOnly.length} topical matches`);
          matchedPolls = topicalOnly;
        }
      }
    } else if (matchedPolls.length === 0 && topicalTerms.length > 0) {
      const topicalOnly = enrichedPollList.filter((p: any) => p._topicalHits >= 1 && passesSubjectGate(p));
      if (topicalOnly.length > 0) {
        console.log(`No entity matches — falling back to ${topicalOnly.length} topical matches`);
        matchedPolls = topicalOnly;
      }
    }

    // Final relax: if still empty and we have a category, fall back to category matches.
    // Skipped when the question has clear subject terms — a same-category poll about a
    // different subject would answer the wrong question.
    if (matchedPolls.length === 0 && categoryBuckets.length > 0 && !hasSubjectTerms) {
      const catOnly = enrichedPollList.filter((p: any) => categoryBuckets.includes(p.category));
      if (catOnly.length > 0) {
        console.log(`Topical gate killed everything — falling back to ${catOnly.length} category matches`);
        matchedPolls = catOnly;
      }
    }

    // Rank by relevance first (no vote data needed), keep a small window, then load votes.
    matchedPolls.sort((a: any, b: any) => (Number(!!b._exactQuestion) - Number(!!a._exactQuestion)) || (b._subjectHits - a._subjectHits) || (b._entityHits - a._entityHits) || (b._topicalHits - a._topicalHits));
    matchedPolls = matchedPolls.slice(0, 24);
    await attachStats(matchedPolls);

    if (controversial) {
      matchedPolls = matchedPolls.filter((p: any) => p._stats.total >= 5).sort((a: any, b: any) => (b._entityHits - a._entityHits) || (b._topicalHits - a._topicalHits) || (b._controversyScore - a._controversyScore));
    } else {
      matchedPolls.sort((a: any, b: any) => (Number(!!b._exactQuestion) - Number(!!a._exactQuestion)) || (b._subjectHits - a._subjectHits) || (b._entityHits - a._entityHits) || (b._topicalHits - a._topicalHits) || (b._stats.total - a._stats.total));
    }

    matchedPolls = matchedPolls.slice(0, mode === "decide" ? 5 : 12);


    // ---- 3b. Relevance validation ----
    // Check if matched polls ACTUALLY answer the user's question.
    // E.g. "best restaurant in cairo" matching "Cairo vs Sahel" is NOT relevant.
    // We do a quick AI check on the top poll to verify semantic relevance.
    let relevanceOverride = false;
    // Relevance check intentionally disabled — it was rejecting genuinely related polls
    // (e.g. "How do students feel about online learning?" matched "Online vs Real Life" and
    // "private vs public school" but the AI gate marked them "not relevant"). Matcher
    // filters + concept expansion are now strong enough to keep results on-topic.

    // If relevance check failed, provide a smart AI-powered answer instead of forcing irrelevant poll data
    if (relevanceOverride) {
      let smartAnswer = "";
      try {
        const smartResp = await callAI(LOVABLE_API_KEY, MODEL_SMART, {
          messages: [
            {
              role: "system",
              content: `You are Versa, the public sentiment engine for ${PLACE}. The user asked a question but Versa doesn't have direct poll data on this exact topic.

CRITICAL: Be honest. Do NOT pretend you have data when you don't. Versa's value is REAL poll results from REAL people — never fake it.

Your job:
1. Clearly state that Versa doesn't have direct poll data on this specific topic yet (1 sentence).
2. If there are related topics Versa DOES have data on, briefly mention them and suggest a specific A-vs-B question the user could ask instead.
3. Keep it to 2-3 sentences max. No generic AI advice or opinions.

Tone: Honest, direct, helpful — never preachy or generic.
${isArabic ? `\n${countryCtx.arabic} Keep brand/place names in their original form.` : ""}
Do NOT give your own opinion or advice. Only point users toward real vote data.`,
            },
            ...historyMessages,
            { role: "user", content: question },
          ],
        });
        if (smartResp.ok) {
          const sd = await readJsonSafely(smartResp) || {};
          smartAnswer = sd.choices?.[0]?.message?.content?.trim() || "";
        }
      } catch (e) {
        console.error("Smart answer generation failed:", e);
      }

      if (!smartAnswer) {
        smartAnswer = isArabic
          ? `ڤيرسا معندهاش بول مباشر على الموضوع ده بالظبط. جرب سؤال مقارنة زي "كوكا ولا بيبسي؟" أو "نايكي ولا أديداس؟" — هقولك ${PEOPLE_AR} بيختاروا إيه.`
          : `Versa doesn't have a direct poll on this exact topic yet. Try a comparison question like "Coke or Pepsi?" or "Nike or Adidas?" — I'll tell you what ${PLACE} picks.`;
      }

      // Suggest related polls the user can vote on
      let suggestedPolls: any[] = [];
      let votedIds = new Set<string>();
      if (userId) {
        const { data: votedRows } = await supabase.from("votes").select("poll_id").eq("user_id", userId);
        votedIds = new Set((votedRows || []).map((v: any) => v.poll_id));
      }

      // Use the matched polls but clearly label them as "related" not "answers"
      suggestedPolls = matchedPolls
        .filter((p: any) => !votedIds.has(p.id))
        .slice(0, 3)
        .map((p: any) => ({
          id: p.id, question: p.question,
          option_a: p.option_a, option_b: p.option_b,
          image_a_url: p.image_a_url, image_b_url: p.image_b_url,
          category: p.category,
        }));

      let queryId: string | null = null;
      if (userId) {
        const { data: inserted } = await supabase.from("ask_versa_queries").insert({
          user_id: userId, question, mode, route: safeRoute,
          credits_charged: 0, answered: true, low_data: true,
          model_used: MODEL_SMART, total_votes_considered: matchedPolls.reduce((acc: number, p: any) => acc + (p._stats?.total || 0), 0),
          matched_poll_count: matchedPolls.length,
          category_hint: category && category !== "any" ? category : null,
        }).select("id").maybeSingle();
        queryId = inserted?.id ?? null;
      }

      return new Response(JSON.stringify({
        stage: "smart_answer",
        summary: smartAnswer,
        suggested_polls: suggestedPolls,
        credits_balance: userBalance,
        route: safeRoute,
        mode,
        query_id: queryId,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const totalVotes = matchedPolls.reduce((acc: number, p: any) => acc + (p._stats?.total || 0), 0);
    const totalRealVotes = matchedPolls.reduce((acc: number, p: any) => acc + (p._stats?.realTotal || 0), 0);
    const anyBaselineActive = matchedPolls.some((p: any) => p._stats?.baselineActive);

    // ---- 4. Guardrail: answer only an exact match with at least 10 genuine votes ----
    const answerable = exactMatch ? matchedPolls.filter((p: any) => (p._stats?.realTotal || 0) >= MIN_REAL_VOTES) : [];
    if (answerable.length === 0) {
      // Only suggest TOPICALLY RELEVANT polls (matched by keyword/category).
      // Don't fall back to random recent polls — that creates a confusing UX
      // where someone asks "iPhone vs Samsung" and gets cosmetics suggestions.
      let suggestedPolls: any[] = [];

      let votedIds = new Set<string>();
      if (userId) {
        const { data: votedRows } = await supabase
          .from("votes")
          .select("poll_id")
          .eq("user_id", userId);
        votedIds = new Set((votedRows || []).map((v: any) => v.poll_id));
      }

      const mapPoll = (p: any) => ({
        id: p.id,
        question: p.question,
        option_a: p.option_a,
        option_b: p.option_b,
        image_a_url: p.image_a_url,
        image_b_url: p.image_b_url,
        category: p.category,
      });

      // Tier 1: matched polls (keyword/category hits)
      if (matchedPolls.length > 0) {
        suggestedPolls = matchedPolls
          .filter((p: any) => !votedIds.has(p.id))
          .slice(0, 3)
          .map(mapPoll);
        // If user voted on all matched, still re-show them so they see what data exists.
        if (suggestedPolls.length === 0) {
          suggestedPolls = matchedPolls.slice(0, 3).map(mapPoll);
        }
      }

      // Tier 2: same-category fallback (both decide and research). When no matched polls
      // exist (e.g. "safest ride app" finds nothing under transport entities), still surface
      // a few related polls so users have something to vote on.
      if (suggestedPolls.length < 3 && categoryBuckets.length > 0) {
        const { data: catPolls } = await supabase
          .from("polls")
          .select("id, question, option_a, option_b, image_a_url, image_b_url, category, target_country, target_countries")
          .eq("is_active", true)
          .in("category", categoryBuckets)
          .order("created_at", { ascending: false })
          .limit(20);
        const seen = new Set(suggestedPolls.map((p) => p.id));
        for (const p of prioritizeByCountry(catPolls || [])) {
          if (suggestedPolls.length >= 3) break;
          if (seen.has(p.id) || votedIds.has(p.id)) continue;
          // In decide mode require a topical hit so suggestions stay on-topic
          // (avoids showing random category polls when the user asked about a specific brand).
          if (mode === "decide" && topicalTerms.length > 0 && getPollTopicalHitCount(p) === 0) continue;
          suggestedPolls.push(mapPoll(p));
          seen.add(p.id);
        }
      }

      // Tier 3: keyword-only recent polls — last resort so guardrail is never empty
      // when the user has clear topical terms (e.g. "ride app" → search recent polls
      // mentioning ride/uber/careem even without a category match).
      if (suggestedPolls.length === 0 && topicalTerms.length > 0) {
        const orFilters: string[] = [];
        for (const term of topicalTerms.slice(0, 5)) {
          orFilters.push(`question.ilike.%${term}%`);
          orFilters.push(`option_a.ilike.%${term}%`);
          orFilters.push(`option_b.ilike.%${term}%`);
        }
        if (orFilters.length > 0) {
          const { data: kwPolls } = await supabase
            .from("polls")
            .select("id, question, option_a, option_b, image_a_url, image_b_url, category, target_country, target_countries")
            .eq("is_active", true)
            .or(orFilters.join(","))
            .order("created_at", { ascending: false })
            .limit(10);
          const seen = new Set(suggestedPolls.map((p) => p.id));
          for (const p of prioritizeByCountry(kwPolls || [])) {
            if (suggestedPolls.length >= 3) break;
            if (seen.has(p.id) || votedIds.has(p.id)) continue;
            suggestedPolls.push(mapPoll(p));
            seen.add(p.id);
          }
        }
      }

      const closestVotes = exactMatch && matchedPolls[0] ? (matchedPolls[0]._stats?.realTotal || 0) : 0;
      const summary = exactMatch && matchedPolls.length > 0
        ? (isArabic
            ? `${closestVotes} صوّتوا، النتيجة عند ١٠ أصوات. صوّت على الأسئلة دي عشان النتيجة تظهر.`
            : `Not enough votes yet: ${closestVotes} ${closestVotes === 1 ? "person" : "people"} voted, results at 10 votes. Vote on these to unlock the answer.`)
        : suggestedPolls.length > 0
          ? (isArabic
              ? `ڤيرسا لسه معندهاش سؤال عن الموضوع ده بالظبط. دي أقرب أسئلة موجودة.`
              : `Versa doesn't have a question on this exact topic yet. These are the closest questions.`)
          : (isArabic
              ? `ڤيرسا لسه معندهاش سؤال عن الموضوع ده.`
              : `Versa doesn't have a question on this topic yet.`);

      // Log (no charge)
      let queryId: string | null = null;
      if (userId) {
        const { data: inserted } = await supabase.from("ask_versa_queries").insert({
          user_id: userId,
          question,
          mode,
          route: safeRoute,
          credits_charged: 0,
          answered: false,
          low_data: true,
          model_used: model,
          total_votes_considered: totalVotes,
          matched_poll_count: matchedPolls.length,
          category_hint: category && category !== "any" ? category : null,
        }).select("id").maybeSingle();
        queryId = inserted?.id ?? null;
      }

      return new Response(
        JSON.stringify({
          stage: "guardrail",
          summary,
          low_data: true,
          credits_balance: userBalance,
          suggested_polls: suggestedPolls,
          route: safeRoute,
          mode,
          query_id: queryId,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    matchedPolls = answerable;
    const answerVotes = matchedPolls.reduce((acc: number, p: any) => acc + (p._stats?.realTotal || 0), 0);

    // Breakdown lines are written here from stored votes; a group needs 10 genuine votes.
    const breakdownFor = (p: any): string => {
      const st = p._stats; const lines: string[] = [];
      const pct = (g: any) => Math.round((g.a / g.total) * 100);
      if (st.genderM.total >= MIN_REAL_VOTES && st.genderF.total >= MIN_REAL_VOTES) {
        lines.push(isArabic ? `الرجالة: ${pct(st.genderM)}% ${p.option_a} · الستات: ${pct(st.genderF)}% ${p.option_a}` : `Men: ${pct(st.genderM)}% ${p.option_a} · Women: ${pct(st.genderF)}% ${p.option_a}`);
      }
      if (viewer?.age_range && st.viewerAge.total >= MIN_REAL_VOTES) lines.push(`${viewer.age_range}: ${pct(st.viewerAge)}% ${p.option_a}`);
      if (viewer?.city && st.viewerCity.total >= MIN_REAL_VOTES) lines.push(`${viewer.city}: ${pct(st.viewerCity)}% ${p.option_a}`);
      return lines.length ? lines.join(" · ") : (isArabic ? "مفيش أصوات كفاية لسه للتفصيل." : "Not enough votes yet for a breakdown.");
    };

    // ---- 5. PREVIEW stage: return cost + teaser, no charge ----
    if (stage === "preview") {
      // Build a quick teaser from the top poll without LLM call (cheap)
      const top = matchedPolls[0];
      const s = top._stats;
      const pctA = s.total > 0 ? Math.round((s.a / s.total) * 100) : 50;
      const pctB = 100 - pctA;
      const winnerLabel = pctA >= pctB ? top.option_a : top.option_b;
      const winnerPct = Math.max(pctA, pctB);
      const teaser = mode === "decide"
        ? `${winnerPct}% of ${PEOPLE} lean toward ${winnerLabel}…`
        : `Across ${matchedPolls.length} related polls and ${answerVotes} votes, here's what the data says…`;

      return new Response(
        JSON.stringify({
          stage: "preview",
          route: safeRoute,
          cost,
          credits_balance: userBalance,
          can_afford: userBalance >= cost,
          teaser,
          matched_poll_count: matchedPolls.length,
          total_votes: answerVotes,
          real_votes: answerVotes,
          baseline_active: false,
          mode,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ---- 6. CONFIRM stage: charge credits, then build full answer ----
    if (!userId) {
      return new Response(JSON.stringify({ error: "Sign in to use Ask Versa." }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: spendData, error: spendErr } = await supabase.rpc("spend_ask_credits", {
      p_user_id: userId,
      p_amount: cost,
    });
    if (spendErr) throw spendErr;
    if (!spendData?.success) {
      return new Response(JSON.stringify({
        error: "Not enough credits.",
        credits_balance: spendData?.balance ?? 0,
        cost,
      }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const newBalance = spendData.balance;

    // Build 5-part structured insight using selected model
    let summary = intent_summary || "Here's what I found.";
    let verdict: any = null;
    let insight_parts: any = null;

    // Compute gender split data for all matched polls
    const genderInsights = matchedPolls.map((p: any) => {
      const s = p._stats;
      const mTotal = s.genderM?.total || 0;
      const fTotal = s.genderF?.total || 0;
      const mPctA = mTotal > 0 ? Math.round((s.genderM.a / mTotal) * 100) : null;
      const fPctA = fTotal > 0 ? Math.round((s.genderF.a / fTotal) * 100) : null;
      return { question: p.question, option_a: p.option_a, option_b: p.option_b, mPctA, fPctA, mTotal, fTotal };
    }).filter((g: any) => g.mTotal >= 5 && g.fTotal >= 5);

    // --- Level-based prompt construction ---
    // Level 1: simple result sentence only
    // Level 2: result + 1 conversational demographic highlight
    // Level 3: result + 1 highlight + people-like-me
    // Level 4: result + 2 highlights + people-like-me
    const highlightCount = askLevel <= 1 ? 0 : askLevel === 2 ? 1 : askLevel === 3 ? 1 : 2;
    const includePeopleLikeMe = askLevel >= 3;

    // Compute "people like me" line from dimension scores
    let peopleLikeMeLine: string | null = null;
    if (includePeopleLikeMe && userId) {
      try {
        const topPoll = matchedPolls[0];
        if (topPoll) {
          // Get user's top dimension scores
          const { data: userDims } = await supabase
            .from("user_dimension_scores")
            .select("dimension_id, score")
            .eq("user_id", userId)
            .order("vote_count", { ascending: false })
            .limit(3);
          
          if (userDims && userDims.length > 0) {
            // Find similar users based on shared top dimensions
            const dimIds = userDims.map((d: any) => d.dimension_id);
            const { data: similarUsers } = await supabase
              .from("user_dimension_scores")
              .select("user_id")
              .in("dimension_id", dimIds)
              .neq("user_id", userId)
              .limit(200);
            
            const similarUserIds = [...new Set((similarUsers || []).map((r: any) => r.user_id))].slice(0, 100);
            
            if (similarUserIds.length >= MIN_REAL_VOTES) {
              const { data: similarVotes } = await supabase
                .from("votes")
                .select("choice")
                .eq("poll_id", topPoll.id)
                .in("user_id", similarUserIds);
              
              if (similarVotes && similarVotes.length >= MIN_REAL_VOTES) {
                const sA = similarVotes.filter((v: any) => v.choice === "A" || v.choice === "a").length;
                const sTotal = similarVotes.length;
                const topS = topPoll._stats;
                const winnerSide = topS.total > 0 && topS.a >= topS.b ? "A" : "B";
                const winnerLabel = winnerSide === "A" ? topPoll.option_a : topPoll.option_b;
                const similarPct = Math.round(((winnerSide === "A" ? sA : sTotal - sA) / sTotal) * 100);
                peopleLikeMeLine = `People like you chose ${winnerLabel} ${similarPct}% of the time.`;
              }
            }
          }
        }
      } catch (e) {
        console.error("People-like-me computation failed:", e);
      }
    }

    // Build level-appropriate prompt instructions
    const levelInstructions = askLevel <= 1
      ? `Reply with ONLY a JSON object: {"verdict": "Max 25 words. Lead with the % + winner, then one short reason. Example: '68% pick Coke — the nostalgia factor still wins, even with Gen Z.'"}
Rules: 1-2 sentences. Real numbers only. No fluff.`
      : `Reply ONLY with valid JSON, no markdown, no backticks.
{
  "verdict": "Max 25 words. The headline number + one sharp reason. Example: '72% picked Nike — Adidas only wins with men over 35 who care about heritage.'",
  ${highlightCount >= 1 ? `"highlight_1": "Max 20 words. One 'wait, really?' demographic contrast with real numbers. Example: 'But Cairo women flipped — 58% chose Adidas, the only group that did.'",` : ""}
  ${highlightCount >= 2 ? `"highlight_2": "Max 20 words. A second contrast from a DIFFERENT angle (age, city, gender). Example: 'Under-25s split 50/50 — older voters decided this poll.'",` : ""}
  "cultural_context": "Max 20 words. One emotional connection to local identity in ${PLACE}. Concrete, not academic.",
  "action_line": "Max 12 words. Direct pick. Example: 'Go with Nike — ${PLACE} agrees, especially Gen Z.'"
}

CRITICAL RULES:
- Verdict 25 words MAX. Highlights 20 words MAX. Action 12 words MAX. This is mobile, not an essay.
- The goal is "wait, really?" — surprise, contrast, identity tension.
- Lead with real numbers. Never vague.
- NEVER tables, lists, or 3+ sentence fields.
- NEVER "In conclusion", "Overall", "Based on analysis". Just the insight.
- Think viral tweet with sharp insight, not report paragraph.`;

    if (mode === "decide") {
      const top = matchedPolls[0];
      const s = top._stats;
      const pctA = s.total > 0 ? Math.round((s.a / s.total) * 100) : 50;
      const pctB = 100 - pctA;
      const winnerSide = pctA >= pctB ? "A" : "B";
      const winnerLabel = winnerSide === "A" ? top.option_a : top.option_b;
      const winnerPct = Math.max(pctA, pctB);

      let viewerLine: string | null = null;
      if (viewer?.age_range && s.viewerAge.total >= MIN_REAL_VOTES) {
        const vPctA = Math.round((s.viewerAge.a / s.viewerAge.total) * 100);
        const vPct = winnerSide === "A" ? vPctA : 100 - vPctA;
        viewerLine = `${vPct}% of ${viewer.age_range} agree`;
      }

      // The sentence may only restate this one question's overall result. The model never sees
      // the user's wording or any other question, and its text is checked before use.
      const loserLabel = winnerSide === "A" ? top.option_b : top.option_a;
      const plainVerdict = isArabic
        ? `${winnerPct}% اختاروا ${winnerLabel} و${100 - winnerPct}% اختاروا ${loserLabel} (${s.total} صوت).`
        : `${winnerPct}% picked ${winnerLabel}, ${100 - winnerPct}% picked ${loserLabel} (${s.total} votes).`;
      const verdictIsSafe = (text: string): boolean => {
        if (!text || text.length > 220) return false;
        const latin = text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
        const pollWords = `${top.question} ${top.option_a} ${top.option_b}`.toLowerCase();
        const allowed = new Set([String(winnerPct), String(100 - winnerPct), String(s.total)]);
        const nums = (latin.match(/\d+(?:[.,]\d+)?/g) || []).filter((n) => !pollWords.includes(n));
        if (!nums.includes(String(winnerPct)) || nums.some((n) => !allowed.has(n))) return false;
        const groups = latin.toLowerCase().match(/\b(men|women|male|males|female|females|boys|girls|guys|age|aged|ages|under|over|older|younger|young|old|gen ?z|millennials?|students?|class|income|rich|poor|wealthy|cairo|alexandria|giza|capital|city|cities|residents?|upper|lower|middle|married|single)\b|رجال|الرجالة|ستات|نساء|بنات|شباب|السن|القاهرة|اسكندرية|إسكندرية|طبقة|دخل|المحافظات/g) || [];
        return groups.every((g) => pollWords.includes(g));
      };
      let verdictText = plainVerdict;
      try {
        const insightResp = await callAI(LOVABLE_API_KEY, model, {
          messages: [
            { role: "system", content: `You restate ONE poll result in a single short sentence (max 20 words). Use ONLY the facts given. Do not add reasons, opinions, culture or advice. Do not mention any other brand, product, place or question. Do not mention any group of people (age, gender, city, income, class or any other). Do not use any number that is not given. Reply with ONLY JSON: {"verdict": "..."}` + arabicInstruction },
            { role: "user", content: `Question: "${top.question}"\n${winnerLabel}: ${winnerPct}%\n${loserLabel}: ${100 - winnerPct}%\nVotes: ${s.total}` },
          ],
          response_format: { type: "json_object" },
        });
        if (insightResp.ok) {
          const rd = await readJsonSafely(insightResp) || {};
          const candidate = String(JSON.parse(rd.choices?.[0]?.message?.content || "{}")?.verdict || "").trim();
          if (verdictIsSafe(candidate)) verdictText = candidate;
        }
      } catch (e) {
        console.error("verdict phrasing failed, using the plain sentence", e);
      }
      const parts: any = { verdict: verdictText };

      if (askLevel >= 2) {
        insight_parts = { verdict: verdictText, why: "", demographic_split: breakdownFor(top), cultural_context: "", action_line: "" };
      }

      // Build confidence line
      const confidenceLine = `📊 ${totalRealVotes > 0 ? totalRealVotes.toLocaleString() : totalVotes.toLocaleString()} real votes from ${matchedPolls.length} poll${matchedPolls.length > 1 ? 's' : ''}`;

      // Build summary with people-like-me and confidence
      let fullSummary = parts.verdict || `${winnerPct}% of ${PEOPLE} pick ${winnerLabel}.`;
      if (peopleLikeMeLine) fullSummary += ` ${peopleLikeMeLine}`;

      verdict = {
        poll_id: top.id,
        question: top.question,
        option_a: top.option_a, option_b: top.option_b,
        image_a_url: top.image_a_url, image_b_url: top.image_b_url,
        winner_side: winnerSide,
        winner_label: winnerLabel,
        winner_pct: winnerPct,
        loser_pct: 100 - winnerPct,
        total_votes: s.total,
        real_votes: s.realTotal,
        baseline_active: !!s.baselineActive,
        reason: parts.verdict || `${winnerPct}% of ${PEOPLE} pick ${winnerLabel}.`,
        viewer_line: viewerLine,
      };
      summary = fullSummary;
    } else {
      // Research mode — same level-based approach
      // Research answers are written here, one question at a time, from stored votes only.
      const lead = matchedPolls[0];
      const ls = lead._stats;
      const leadA = Math.round((ls.a / ls.total) * 100);
      const leadWinner = leadA >= 50 ? lead.option_a : lead.option_b;
      const leadPct = Math.max(leadA, 100 - leadA);
      const researchVerdict = isArabic
        ? `${matchedPolls.length} سؤال عليه أصوات كفاية. في "${lead.question}": ${leadPct}% اختاروا ${leadWinner} (${ls.total} صوت).`
        : `${matchedPolls.length} ${matchedPolls.length === 1 ? "question has" : "questions have"} enough votes. In "${lead.question}", ${leadPct}% picked ${leadWinner} (${ls.total} votes).`;
      const parts: any = { verdict: researchVerdict };

      if (askLevel >= 2) {
        insight_parts = { verdict: researchVerdict, why: "", demographic_split: breakdownFor(lead), cultural_context: "", action_line: "" };
      }

      const confidenceLine = `📊 ${totalRealVotes > 0 ? totalRealVotes.toLocaleString() : totalVotes.toLocaleString()} real votes across ${matchedPolls.length} poll${matchedPolls.length > 1 ? 's' : ''}`;
      let fullSummary = parts.verdict || summary;
      if (peopleLikeMeLine) fullSummary += ` ${peopleLikeMeLine}`;
      summary = fullSummary;
    }

    // Enriched poll cards
    const enrichedPolls = matchedPolls.map((p: any) => {
      const s = p._stats;
      const pctA = s.total > 0 ? Math.round((s.a / s.total) * 100) : 50;
      const pctB = 100 - pctA;
      let viewer_age_line: string | null = null;
      if (viewer?.age_range && s.viewerAge.total >= MIN_REAL_VOTES) {
        const vA = Math.round((s.viewerAge.a / s.viewerAge.total) * 100);
        viewer_age_line = `${viewer.age_range}: ${p.option_a} ${vA}% / ${p.option_b} ${100 - vA}% (n=${s.viewerAge.total})`;
      }
      let viewer_city_line: string | null = null;
      if (viewer?.city && s.viewerCity.total >= MIN_REAL_VOTES) {
        const vA = Math.round((s.viewerCity.a / s.viewerCity.total) * 100);
        viewer_city_line = `${viewer.city}: ${p.option_a} ${vA}% / ${p.option_b} ${100 - vA}% (n=${s.viewerCity.total})`;
      }
      let gender_teaser: string | null = null;
      if (s.genderM.total >= MIN_REAL_VOTES && s.genderF.total >= MIN_REAL_VOTES) {
        const mA = s.genderM.a / s.genderM.total;
        const fA = s.genderF.a / s.genderF.total;
        const mWinSide = mA >= 0.5 ? "A" : "B";
        const fWinSide = fA >= 0.5 ? "A" : "B";
        if (mWinSide !== fWinSide) {
          const mPct = Math.round(Math.max(mA, 1 - mA) * 100);
          const fPct = Math.round(Math.max(fA, 1 - fA) * 100);
          gender_teaser = `Men lean ${mWinSide === "A" ? p.option_a : p.option_b} (${mPct}%), women lean ${fWinSide === "A" ? p.option_a : p.option_b} (${fPct}%)`;
        }
      }
      return {
        id: p.id, question: p.question, subtitle: p.subtitle,
        option_a: p.option_a, option_b: p.option_b,
        image_a_url: p.image_a_url, image_b_url: p.image_b_url,
        category: p.category,
        percent_a: pctA, percent_b: pctB, total_votes: s.total,
        real_votes: s.realTotal,
        baseline_active: !!s.baselineActive,
        viewer_age_line, viewer_city_line, gender_teaser,
      };
    });

    // Log answered query
    await supabase.from("ask_versa_queries").insert({
      user_id: userId,
      question,
      mode,
      route: safeRoute,
      credits_charged: cost,
      answered: true,
      low_data: false,
      model_used: model,
      total_votes_considered: totalVotes,
      matched_poll_count: matchedPolls.length,
      category_hint: category && category !== "any" ? category : null,
    });

    return new Response(
      JSON.stringify({
        stage: "answer",
        summary,
        verdict,
        insight_parts,
        filters,
        polls: enrichedPolls,
        count: enrichedPolls.length,
        mode,
        route: safeRoute,
        credits_charged: cost,
        credits_balance: newBalance,
        total_votes: answerVotes,
        real_votes: answerVotes,
        baseline_active: false,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("ask-versa error:", e);
    return new Response(JSON.stringify({
      error: "Ask Versa is taking too long. Please try again.",
      fallback: true,
    }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
