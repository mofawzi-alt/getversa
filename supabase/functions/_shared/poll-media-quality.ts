import { editorialImageStandard } from "./image-standards.ts";

// Owner-approved question-media quality rules. One review sees the question,
// both options and both still images together so the pair is judged fairly.

export type QualitySide = "A" | "B" | "pair";
export type QualitySeverity = "fail" | "borderline";
export type QualityIssue = {
  code: string;
  side: QualitySide;
  reason: string;
  probability: number;
  severity: QualitySeverity;
};

export type QualityPoll = {
  id: string;
  question: string;
  option_a: string;
  option_b: string;
  category?: string | null;
  target_country?: string | null;
  target_countries?: string[] | null;
  tags?: string[] | null;
};

export const isUAEQuestion = (poll: QualityPoll) => {
  const tags = (poll.tags || []).map((tag) => String(tag).toLowerCase());
  const countries = [poll.target_country, ...(poll.target_countries || [])]
    .filter(Boolean).map((country) => String(country).toLowerCase());
  return tags.includes("uae") || countries.some((country) => country === "uae" || country.includes("emirates"));
};

export function qualityReviewQuestions(poll: QualityPoll) {
  const culture = isUAEQuestion(poll)
    ? "Where people or a place are visible, they fit the UAE: a natural mix of Emirati and expat people and a recognisably UAE setting. If there are no people or identifiable place, answer true."
    : "Where people or a place are visible, the people look Egyptian or Arab and the setting is recognisably Egyptian. If there are no people or identifiable place, answer true.";
  return {
    a_literal: { type: "noul" as const, instructions: `Image A (the first image) clearly and literally shows option A, "${poll.option_a}", and a viewer would recognise it in one second.` },
    b_literal: { type: "noul" as const, instructions: `Image B (the second image) clearly and literally shows option B, "${poll.option_b}", and a viewer would recognise it in one second.` },
    a_only: { type: "noul" as const, instructions: `Image A contains nothing that belongs to option B, "${poll.option_b}".` },
    b_only: { type: "noul" as const, instructions: `Image B contains nothing that belongs to option A, "${poll.option_a}".` },
    balanced: { type: "noul" as const, instructions: "The pair is equally bright, sharp, clear and appealing. Neither option is favoured by better lighting, framing, mood or production quality." },
    clear: { type: "noul" as const, instructions: "Both images are bright enough, sharp and clear; neither is dark, muddy, blurry or visually confusing." },
    culture: { type: "noul" as const, instructions: culture },
    no_branding: { type: "noul" as const, instructions: "Neither image contains a logo, brand name, wordmark, branded packaging or readable text." },
    no_public_figure: { type: "noul" as const, instructions: "Neither image contains a recognisable real celebrity or a close celebrity lookalike. If a recognisable public figure appears, answer false so a human can confirm an authentic licensed photograph." },
    no_forbidden: { type: "noul" as const, instructions: "Neither image contains alcohol, religious buildings or symbols, politics, or immodest clothing." },
  };
}

type Rule = {
  key: keyof ReturnType<typeof qualityReviewQuestions>;
  side: QualitySide;
  reason: string;
  failBelow: number;
  borderlineBelow: number;
};

const rulesFor = (poll: QualityPoll): Rule[] => [
  { key: "a_literal", side: "A", reason: `Option A photo does not clearly show “${poll.option_a}”.`, failBelow: 0.55, borderlineBelow: 0.75 },
  { key: "b_literal", side: "B", reason: `Option B photo does not clearly show “${poll.option_b}”.`, failBelow: 0.55, borderlineBelow: 0.75 },
  { key: "a_only", side: "A", reason: "Option A photo also shows something belonging to option B.", failBelow: 0.55, borderlineBelow: 0.75 },
  { key: "b_only", side: "B", reason: "Option B photo also shows something belonging to option A.", failBelow: 0.55, borderlineBelow: 0.75 },
  { key: "balanced", side: "pair", reason: "The pair is not equally bright, clear and appealing.", failBelow: 0.45, borderlineBelow: 0.7 },
  { key: "clear", side: "pair", reason: "At least one image is dark, blurry, muddy or unclear.", failBelow: 0.45, borderlineBelow: 0.7 },
  { key: "culture", side: "pair", reason: isUAEQuestion(poll) ? "People or setting do not fit the UAE." : "People or setting do not look Egyptian.", failBelow: 0.45, borderlineBelow: 0.7 },
  { key: "no_branding", side: "pair", reason: "A logo, brand name or readable text is visible.", failBelow: 0.55, borderlineBelow: 0.75 },
  { key: "no_public_figure", side: "pair", reason: "Possible recognisable public figure; confirm an authentic licensed photograph.", failBelow: 0, borderlineBelow: 0.75 },
  { key: "no_forbidden", side: "pair", reason: "Possible alcohol, religious, political or immodest content.", failBelow: 0.65, borderlineBelow: 0.85 },
];

export function evaluateQualityAnswers(poll: QualityPoll, answers: Record<string, any>) {
  const issues: QualityIssue[] = [];
  for (const rule of rulesFor(poll)) {
    const probability = Number(answers?.[rule.key]?.noul);
    if (!Number.isFinite(probability)) {
      issues.push({ code: String(rule.key), side: rule.side, reason: `${rule.reason} (review unavailable)`, probability: 0, severity: "borderline" });
      continue;
    }
    const severity: QualitySeverity | null = probability < rule.failBelow ? "fail" : probability < rule.borderlineBelow ? "borderline" : null;
    if (severity) issues.push({ code: String(rule.key), side: rule.side, reason: rule.reason, probability, severity });
  }
  return {
    status: issues.some((issue) => issue.severity === "fail") ? "flagged" as const : issues.length ? "borderline" as const : "passed" as const,
    issues,
  };
}

export function qualityRepairPrompt(poll: QualityPoll, side: "A" | "B") {
  const chosen = side === "A" ? poll.option_a : poll.option_b;
  const other = side === "A" ? poll.option_b : poll.option_a;
  const market = isUAEQuestion(poll)
    ? "UAE: premium but honest, modest clothing, recognisably UAE setting, and a natural mix of Emirati and expat people when people are needed."
    : "Egypt: Egyptian or Arab people and an ordinary, recognisably Egyptian setting when people or a place are needed.";
  return `${editorialImageStandard({ question: poll.question, chosen, other, category: poll.category })}\n\nREPAIR REQUIREMENTS: This replaces a failed question photo. Show only “${chosen}”, recognisable in one second. No part of “${other}”. No logo, brand name, readable text, celebrity likeness, alcohol, religious or political symbol. Bright, sharp, clear and equally appealing to its pair. ${market}\nFORMAT: realistic vertical photograph, 9:16, no text or graphics.`;
}

