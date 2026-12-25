// Weekly taste recap wording, built on the one taste identity (same names as the app).
import { LEANING_AR, LEANINGS, NEUTRAL_NAME, PAIR_NAMES, SINGLE_NAMES, type Leaning } from "./taste-identity-names.ts";

/** Stays off until the owner approves the new identity for release; the sender keeps its current wording meanwhile. */
export const IDENTITY_RECAP_LIVE = false;
const FULL_IDENTITY_CHOICES = 20;

export type RecapInput = { lang?: string | null; key?: string | null; female?: boolean | null; choices: number; shift?: string | null; weekChoices: number };

function nameFor(key: string | null | undefined, ar: boolean, female: boolean): { name: string; clear: boolean } {
  const parts = (key ?? "").split("+").filter((part): part is Leaning => (LEANINGS as readonly string[]).includes(part));
  const entry = parts.length >= 2 ? PAIR_NAMES[`${parts[0]}+${parts[1]}`] ?? SINGLE_NAMES[parts[0]] : parts.length === 1 ? SINGLE_NAMES[parts[0]] : NEUTRAL_NAME;
  return { name: !ar ? entry.en : female ? entry.arF : entry.ar, clear: parts.length > 0 };
}

export function weeklyRecapCopy(input: RecapInput): { title: string; body: string } {
  const ar = input.lang === "ar";
  const { name, clear } = nameFor(input.key, ar, !!input.female);
  const n = input.weekChoices;
  const shift = input.shift && (LEANINGS as readonly string[]).includes(input.shift) ? input.shift as Leaning : null;
  if (ar) {
    const title = "ملخّص ذوقك الأسبوعي";
    if (!clear) return { title, body: `${n} اختيار الأسبوع ده. لسه مفيش ميل واضح — كمّل اختيار.` };
    if (input.choices < FULL_IDENTITY_CHOICES) {
      return { title, body: `لحد دلوقتي شكلك «${name}». فاضل ${FULL_IDENTITY_CHOICES - input.choices} اختيار وهويّتك تكمل.` };
    }
    return { title, body: `الأسبوع ده: ${n} اختيار. إنت «${name}».${shift ? ` والشهر ده مِلت أكتر ناحية ${LEANING_AR[shift]}.` : ""}` };
  }
  const title = "Your weekly taste recap";
  if (!clear) return { title, body: `${n} choices this week. No clear leaning yet — keep choosing.` };
  if (input.choices < FULL_IDENTITY_CHOICES) {
    return { title, body: `So far you look like ${name}. ${FULL_IDENTITY_CHOICES - input.choices} more choices for your full identity.` };
  }
  return { title, body: `This week: ${n} choices. You are ${name}.${shift ? ` You moved toward ${shift} this month.` : ""}` };
}
