import { describe, expect, it } from "vitest";
import { applySegmentNotes, buildRealSegments, dropInvented, type SegmentVote } from "../../supabase/functions/generate-decision-intelligence/segments";

const votes = (n: number, choice: string, extra: Partial<SegmentVote>, start = 0): SegmentVote[] =>
  Array.from({ length: n }, (_, i) => ({ choice, userId: `u${start + i}`, ...extra }));

describe("Decision Intelligence audience groups", () => {
  it("lists only age, gender and city groups with 10 or more recorded votes", () => {
    const all = [
      ...votes(8, "A", { gender: "female", age: "18-24", city: "Cairo" }),
      ...votes(4, "B", { gender: "female", age: "25-34", city: "Giza" }, 100),
      ...votes(9, "B", { gender: "male", age: "25-34", city: "unknown" }, 200),
    ];
    const names = buildRealSegments(all, [], "Tea", "Coffee").map((s) => s.segment_name);
    expect(names).toEqual(["Gender: female", "Age: 25-34"]);
  });

  it("counts size and preference itself", () => {
    const all = [...votes(9, "A", { gender: "female" }), ...votes(3, "B", { gender: "female" }, 50), ...votes(8, "B", {}, 90)];
    const [seg] = buildRealSegments(all, [], "Tea", "Coffee");
    expect(seg).toMatchObject({ votes: 12, size_pct: 60, preference: "A", preference_label: "Tea", preference_pct: 75, preference_strength: "strong" });
  });

  it("adds a decision-dimension group only from members' real scores with enough votes", () => {
    const all = votes(12, "B", {});
    const leans = all.map((v, i) => ({ userId: v.userId!, dimension: "Budget vs Premium", score: i < 10 ? -2 : 4, voteCount: i === 0 ? 1 : 3 }));
    const segs = buildRealSegments(all, leans, "Tea", "Coffee");
    expect(segs).toEqual([]); // 9 Premium-leaning with enough history, 2 Budget-leaning
    const more = buildRealSegments(all, leans.map((l) => ({ ...l, voteCount: 3 })), "Tea", "Coffee");
    expect(more.map((s) => s.segment_name)).toEqual(["Premium-leaning (Budget vs Premium)"]);
  });

  it("never lets the model add a group or an invented label", () => {
    const segs = buildRealSegments(votes(10, "A", { gender: "male" }), [], "Tea", "Coffee");
    const out = applySegmentNotes(segs, [
      { key: "gender:male", description: "The Proud Local picks tea", brand_implication: "Lead with tea for men." },
      { key: "persona:hybrid", description: "x", brand_implication: "y" },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].description).toBe("100% chose Tea (10 votes).");
    expect(out[0].brand_implication).toBe("Lead with tea for men.");
    expect(dropInvented([{ r: "Target The Cultural Hybrid" }, { r: "Target women 18-24" }])).toEqual([{ r: "Target women 18-24" }]);
  });
});
