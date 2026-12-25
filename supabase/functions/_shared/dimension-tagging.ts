// Owner-approved rules (25 Dec 2026) for tagging a question on the five decision dimensions.
// Pure module: no imports, so the app's tests and every server function share one rule set.

export const DIMENSION_SIDES: Record<string, [string, string]> = {
  "Tradition vs Innovation": ["Tradition", "Innovation"],
  "Practicality vs Experience": ["Practicality", "Experience"],
  "Local vs Global": ["Local", "Global"],
  "Budget vs Premium": ["Budget", "Premium"],
  "Health vs Indulgence": ["Health", "Indulgence"],
};

export const MAX_TAGS = 2;

export type QuestionForTagging = { id: string; question: string; option_a: string; option_b: string; category?: string | null };
export type ProposedTag = { dimension: string; a_side: string };
export type Proposal = { id: string; brand_vs_brand: boolean; tags: ProposedTag[] };
export type DimensionWeight = { dimension: string; weight_a: number; weight_b: number };

export const TAGGING_RULES = `You tag two-option consumer questions from Egypt on five decision dimensions. A tag says which side of a dimension each option stands for.

Dimensions and their two sides:
- Tradition vs Innovation: the tried, familiar, old way (Tradition) against the new, digital, modern way (Innovation).
- Practicality vs Experience: function, convenience, effort saved, value (Practicality) against feelings, moments, going out, enjoyment of the experience (Experience).
- Local vs Global: Egyptian, homegrown, Arabic (Local) against international, imported, foreign (Global).
- Budget vs Premium: cheaper, saving, price first (Budget) against paying more for quality, comfort or status (Premium).
- Health vs Indulgence: wellness, fitness, discipline (Health) against treating yourself, comfort food, pleasure (Indulgence).

Rules:
1. Give a tag only when the two options really sit on OPPOSITE sides of that dimension. If only one option fits a side, or both fit the same side, give no tag for that dimension.
2. At most two tags per question. Most questions deserve zero or one. When unsure, give no tag.
3. Brand against brand (two named brands, shops, apps, operators or products): set brand_vs_brand true. Never give Budget vs Premium to such a question. It may get Local vs Global only when one brand is Egyptian-founded and the other is international; the tag follows where each brand is from, nothing else.
4. Pure taste, habit or personality questions with no such contrast get no tag: two local dishes, two colours, morning or night, texting or calling, actor or story, two football clubs.
5. The position of an option (A or B) never decides anything. Read what each option says.
6. Do not stretch: "new car or used car" is Budget vs Premium (used = Budget), not Tradition vs Innovation. "Spend now or save for later" is Budget vs Premium (save = Budget). "Salad or full meal" is Health vs Indulgence, never Local vs Global.
7. How much or how often someone buys is not Budget vs Premium: "switch to a cheaper brand or buy less of the same brand" gets no tag.

Approved examples:
- "Carrefour tech vs Virgin Megastore Egypt — where do you buy gadgets?" -> brand_vs_brand, no tag.
- "Which plan fits your vibe?" Unlimited Plan / Pay-as-you-go -> Budget vs Premium, A = Premium.
- "When using a rides app — what matters most?" Price / Driver quality and safety -> Budget vs Premium, A = Budget.
- "AI tools — using them daily or barely at all?" Daily / Barely -> Tradition vs Innovation, A = Innovation.
- "University — public or private?" -> Budget vs Premium, A = Budget.
- "Do you watch more content in Arabic or in English?" -> Local vs Global, A = Local.
- "Fayrouz vs Sting — better flavoured drink?" -> brand_vs_brand, Local vs Global, A = Local.
- "Do you eat out more than you cook at home?" Eat out or order in / Cook at home — healthier and cheaper -> Practicality vs Experience, A = Experience; and Health vs Indulgence, A = Indulgence.
- "When food prices rise — what do you do first?" Switch to a cheaper brand / Buy less of the same brand -> no tag.
- "Where do you prefer to shop for groceries?" Online delivery / Going to the supermarket -> Tradition vs Innovation, A = Innovation.
- "Do you trust Egyptian-founded apps as much as international ones?" Yes, equally or more / No, international brands feel safer -> Local vs Global, A = Local.
- "Do you discover new restaurants mainly through delivery apps or word of mouth?" -> Tradition vs Innovation, A = Innovation.
- "Which food delivery app do you use most?" Talabat / Elmenus -> brand_vs_brand, Local vs Global, A = Global.
- "How often do you order food delivery in a typical week?" 3 or more times / 1–2 times or less -> Practicality vs Experience, A = Experience.
- "Basbousa or kunafa?" -> no tag. "Do you prefer texting or calling?" -> no tag. "Etisalat vs WE — home internet winner?" -> brand_vs_brand, no tag. "iPhone vs Samsung" -> brand_vs_brand, no tag. "Morning person or night person?" -> no tag. "Do you pick a series for the actor or the story?" -> no tag.

For every question return its id, brand_vs_brand, and tags. In each tag, a_side is the side that OPTION A stands for; option B is then the other side.`;

const ALL_SIDES = Object.values(DIMENSION_SIDES).flat();

export const TAGGING_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["results"],
  properties: {
    results: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "brand_vs_brand", "tags"],
        properties: {
          id: { type: "string" },
          brand_vs_brand: { type: "boolean" },
          tags: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["dimension", "a_side"],
              properties: {
                dimension: { type: "string", enum: Object.keys(DIMENSION_SIDES) },
                a_side: { type: "string", enum: ALL_SIDES },
              },
            },
          },
        },
      },
    },
  },
} as const;

export function taggingInput(questions: QuestionForTagging[]): string {
  return "Tag these questions. Return JSON.\n" + JSON.stringify(questions.map(q => ({
    id: q.id, category: q.category ?? "", question: q.question, option_a: q.option_a, option_b: q.option_b,
  })));
}

/** Turns one model proposal into stored weights, dropping anything the owner's rules do not allow. */
export function cleanTags(proposal: Pick<Proposal, "brand_vs_brand" | "tags"> | null | undefined): DimensionWeight[] {
  const out: DimensionWeight[] = [];
  for (const tag of proposal?.tags ?? []) {
    const sides = DIMENSION_SIDES[tag?.dimension];
    if (!sides) continue;
    const at = sides.indexOf(tag.a_side);
    if (at < 0) continue;
    if (proposal?.brand_vs_brand && tag.dimension === "Budget vs Premium") continue;
    if (out.some(done => done.dimension === tag.dimension)) continue;
    out.push({ dimension: tag.dimension, weight_a: at === 0 ? 1 : -1, weight_b: at === 0 ? -1 : 1 });
    if (out.length === MAX_TAGS) break;
  }
  return out;
}

/** Reads the model's JSON and keeps only answers for the questions that were asked. */
export function parseProposals(text: string, askedIds: string[]): Map<string, DimensionWeight[]> {
  const asked = new Set(askedIds);
  const found = new Map<string, DimensionWeight[]>();
  let parsed: { results?: Proposal[] };
  try { parsed = JSON.parse(text); } catch { return found; }
  for (const row of parsed?.results ?? []) {
    if (row && asked.has(row.id) && !found.has(row.id)) found.set(row.id, cleanTags(row));
  }
  return found;
}
