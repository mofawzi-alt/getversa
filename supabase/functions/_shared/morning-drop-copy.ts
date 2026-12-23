// Wording of the morning Drop notification. A result is quoted only as the name of the
// winning option, and only from a question with ten or more genuine votes; no percentage
// or vote count ever appears in the text.
export const RESULT_MINIMUM = 10;

export interface YesterdayQuestion {
  option_a: string; option_b: string; option_a_ar?: string | null; option_b_ar?: string | null;
  votes_a: number; votes_b: number;
}
export interface Winner { en: string; ar: string }

/** Calendar date in Cairo (YYYY-MM-DD) for an instant. */
export const cairoDate = (at: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);

/** The question released on Cairo's previous calendar day, given when it was released. */
export function releasedYesterday(releasedAt: string | null | undefined, now: Date): boolean {
  if (!releasedAt) return false;
  const released = new Date(releasedAt);
  if (Number.isNaN(released.getTime())) return false;
  const [y, m, d] = cairoDate(now).split("-").map(Number);
  const yesterday = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  return cairoDate(released) === yesterday;
}

/** Yesterday's clearest result: ten or more genuine votes and a real winner (never a tie). The most-voted one leads. */
export function yesterdayWinner(questions: YesterdayQuestion[]): Winner | null {
  const best = questions
    .filter((q) => Number.isInteger(q.votes_a) && Number.isInteger(q.votes_b) && q.votes_a >= 0 && q.votes_b >= 0
      && q.votes_a + q.votes_b >= RESULT_MINIMUM && q.votes_a !== q.votes_b)
    .sort((a, b) => (b.votes_a + b.votes_b) - (a.votes_a + a.votes_b))[0];
  if (!best) return null;
  const a = best.votes_a > best.votes_b;
  const en = (a ? best.option_a : best.option_b)?.trim();
  if (!en) return null;
  return { en, ar: ((a ? best.option_a_ar : best.option_b_ar) || en).trim() };
}

export const isEgypt = (country?: string | null) => ["eg", "egypt", "مصر"].includes((country || "").trim().toLowerCase());
const arabicDigits = (n: number) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);

/**
 * `winner` is Egypt's result, so it leads only for people in Egypt. `fresh` is the number of
 * new questions waiting this morning.
 */
export function morningDropCopy(input: { lang?: string | null; country?: string | null; winner: Winner | null; fresh: number }): { title: string; body: string } {
  const ar = input.lang === "ar";
  const fresh = Number.isInteger(input.fresh) && input.fresh > 0 ? input.fresh : 0;
  const winner = isEgypt(input.country) ? input.winner : null;
  const title = ar ? "مجموعة اليوم" : "Today's Drop";
  if (ar) {
    const n = arabicDigits(fresh);
    if (winner && fresh) return { title, body: `امبارح مصر اختارت ${winner.ar} + ${n} اختيارات جديدة` };
    if (winner) return { title, body: `امبارح مصر اختارت ${winner.ar}` };
    if (fresh) return { title, body: `${n} اختيارات جديدة مستنياك` };
    return { title, body: "اختياراتك مستنياك" };
  }
  const choices = fresh === 1 ? "1 new choice" : `${fresh} new choices`;
  if (winner && fresh) return { title, body: `Yesterday Egypt picked ${winner.en} + ${choices}` };
  if (winner) return { title, body: `Yesterday Egypt picked ${winner.en}` };
  if (fresh) return { title, body: fresh === 1 ? "1 new choice is waiting" : `${fresh} new choices are waiting` };
  return { title, body: "Your choices are waiting" };
}
