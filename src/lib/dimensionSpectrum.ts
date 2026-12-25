/**
 * Where a decision-dimension score sits on its slider, 0 (far left) to 100 (far right).
 * Stored scores are positive toward the first-named side ("Budget" in "Budget vs Premium"),
 * the side the labels call Saver / Homegrown / Rooted, and that side is drawn on the left.
 * So a positive score must sit left of the middle; drawing it on the right contradicted the label.
 */
export function spectrumPercent(score: number): number {
  const clamped = Math.max(-6, Math.min(6, Number(score) || 0));
  return ((6 - clamped) / 12) * 100;
}
