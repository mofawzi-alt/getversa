/** Genuine votes a question needs before any percentage or winner is shown, on every screen. */
export const MIN_RESULT_VOTES = 10;

export const resultsReady = (totalVotes: number | null | undefined) => Number(totalVotes) >= MIN_RESULT_VOTES;

const toArabicDigits = (n: number) => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/** Arabic count agreement for votes: صوت واحد, صوتين, ٣–١٠ أصوات, ١١+ صوت. */
export function arabicVotes(n: number): string {
  if (n === 1) return 'صوت واحد';
  if (n === 2) return 'صوتين';
  return `${toArabicDigits(n)} ${n >= 3 && n <= 10 ? 'أصوات' : 'صوت'}`;
}

/** Before the person chooses, under the minimum: "X votes · choose to see the result". */
export function chooseLabel(totalVotes: number | null | undefined, lang: string = 'en'): string {
  const n = Math.max(0, Math.floor(Number(totalVotes) || 0));
  if (lang === 'ar') return n === 0 ? 'اختار وشوف النتيجة' : `${arabicVotes(n)} · اختار وشوف النتيجة`;
  return n === 0 ? 'Choose to see the result' : `${n} ${n === 1 ? 'vote' : 'votes'} · choose to see the result`;
}

/** After the person's own choice, the line shown instead of percentages below the minimum: "X people voted, results at 10 votes". */
export function lowVoteLabel(totalVotes: number | null | undefined, lang: string = 'en'): string {
  const n = Math.max(0, Math.floor(Number(totalVotes) || 0));
  if (n === 0) return lang === 'ar' ? 'النتيجة عند ١٠ أصوات' : 'Results at 10 votes';
  if (lang === 'ar') return `${toArabicDigits(n)} صوّتوا، النتيجة عند ١٠ أصوات`;
  return `${n} ${n === 1 ? 'person' : 'people'} voted, results at 10 votes`;
}
