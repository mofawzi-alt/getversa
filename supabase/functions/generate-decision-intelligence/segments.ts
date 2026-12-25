// Audience groups for the Decision Intelligence report, built from recorded votes only.
// Every name, size and preference here is counted, never written by the model, so a report
// cannot carry a group that no real data produced (owner rule, 25 Dec 2026).

export const MIN_GROUP_VOTES = 10;

export interface SegmentVote { choice: string; gender?: string | null; age?: string | null; city?: string | null; userId?: string | null }
export interface DimensionLean { userId: string; dimension: string; score: number; voteCount: number }

export interface RealSegment {
  key: string;
  segment_type: "gender" | "age" | "city" | "dimension";
  segment_name: string;
  votes: number;
  size_pct: number;
  preference: "A" | "B" | "tie";
  preference_label: string;
  preference_pct: number;
  preference_strength: "strong" | "moderate" | "slight";
  description: string;
  brand_implication: string;
}

const known = (v?: string | null) => {
  const s = (v ?? "").trim();
  return s && s.toLowerCase() !== "unknown" ? s : null;
};

function build(key: string, type: RealSegment["segment_type"], name: string, a: number, b: number, total: number, optionA: string, optionB: string): RealSegment {
  const votes = a + b;
  const pctA = Math.round((a / votes) * 100);
  const preference = a === b ? "tie" : a > b ? "A" : "B";
  const pct = preference === "B" ? 100 - pctA : pctA;
  const margin = Math.abs(pctA - (100 - pctA));
  const label = preference === "tie" ? "Evenly split" : preference === "A" ? optionA : optionB;
  return {
    key, segment_type: type, segment_name: name, votes,
    size_pct: Math.round((votes / total) * 100),
    preference, preference_label: label, preference_pct: pct,
    preference_strength: margin >= 20 ? "strong" : margin >= 10 ? "moderate" : "slight",
    description: preference === "tie"
      ? `Evenly split between ${optionA} and ${optionB} (${votes} votes).`
      : `${pct}% chose ${label} (${votes} votes).`,
    brand_implication: "",
  };
}

/** Age, gender, city and decision-dimension groups with at least 10 recorded votes each. */
export function buildRealSegments(votes: SegmentVote[], leans: DimensionLean[], optionA: string, optionB: string): RealSegment[] {
  const valid = votes.filter((v) => v.choice === "A" || v.choice === "B");
  const total = valid.length;
  if (total === 0) return [];
  const groups = new Map<string, { type: RealSegment["segment_type"]; name: string; a: number; b: number }>();
  const add = (key: string, type: RealSegment["segment_type"], name: string, choice: string) => {
    const g = groups.get(key) ?? { type, name, a: 0, b: 0 };
    if (choice === "A") g.a++; else g.b++;
    groups.set(key, g);
  };

  const leanByUser = new Map<string, DimensionLean[]>();
  for (const l of leans) {
    if (l.voteCount < 2 || l.score === 0) continue;
    const list = leanByUser.get(l.userId) ?? [];
    list.push(l);
    leanByUser.set(l.userId, list);
  }

  for (const v of valid) {
    const gender = known(v.gender), age = known(v.age), city = known(v.city);
    if (gender) add(`gender:${gender}`, "gender", `Gender: ${gender}`, v.choice);
    if (age) add(`age:${age}`, "age", `Age: ${age}`, v.choice);
    if (city) add(`city:${city}`, "city", `City: ${city}`, v.choice);
    for (const l of (v.userId && leanByUser.get(v.userId)) || []) {
      // A positive running score leans to the first side of the pair, a negative one to the second.
      const [first, second] = l.dimension.split(" vs ");
      const side = (l.score > 0 ? first : second) ?? l.dimension;
      add(`dimension:${l.dimension}:${side}`, "dimension", `${side}-leaning (${l.dimension})`, v.choice);
    }
  }

  const order = { gender: 0, age: 1, city: 2, dimension: 3 };
  return [...groups.entries()]
    .filter(([, g]) => g.a + g.b >= MIN_GROUP_VOTES)
    .map(([key, g]) => build(key, g.type, g.name, g.a, g.b, total, optionA, optionB))
    .sort((x, y) => order[x.segment_type] - order[y.segment_type] || y.votes - x.votes);
}

// Labels the report used to print although nothing calculates them.
const INVENTED = /archetype|personality type|persona\b|the ambitious egyptian|the proud local|the urban pragmatist|the gen z disruptor|the established professional|the cultural hybrid|maverick|curator|\brebel\b|the architect|the analyst|the commander|the spark|the ambassador|the dynamo/i;

export const mentionsInventedLabel = (text: unknown) => typeof text === "string" && INVENTED.test(text);

/** Adds the model's wording to counted groups; wording for unknown groups or with invented labels is dropped. */
export function applySegmentNotes(segments: RealSegment[], notes: unknown): RealSegment[] {
  const byKey = new Map<string, { description?: unknown; brand_implication?: unknown }>();
  if (Array.isArray(notes)) for (const n of notes) if (n && typeof n.key === "string") byKey.set(n.key, n);
  return segments.map((s) => {
    const n = byKey.get(s.key);
    if (!n) return s;
    const text = (v: unknown) => (typeof v === "string" && v.trim() && !mentionsInventedLabel(v) ? v.trim() : "");
    return { ...s, description: text(n.description) || s.description, brand_implication: text(n.brand_implication) };
  });
}

/** Keeps only list items whose text carries no invented label. */
export function dropInvented<T>(items: unknown): T[] {
  if (!Array.isArray(items)) return [];
  return items.filter((it) => !Object.values(it ?? {}).some(mentionsInventedLabel)) as T[];
}
