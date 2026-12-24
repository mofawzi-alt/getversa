/** Filler lines repeated across many questions. They say nothing about the question, so Home cards leave them out. */
const DECORATIVE = new Set([
  'be honest', 'pick your side', 'this says a lot about you', 'your answer might be unpopular', 'are you with the majority',
  'no neutral answers here', 'your choice defines your vibe', 'no middle ground here', 'this is personal', 'pick your comfort zone',
  'this exposes your vibe', 'nobodys neutral on this', 'the internet cant agree', 'people will judge this choice',
  'your taste says everything', 'your wallet already voted', 'pick carefully people are watching', 'this one divides egypt',
  'loyalty check', 'brand wars pick your side', 'this will start arguments', 'this choice is personal', 'this exposes your taste',
  'this one exposes your taste', 'choose wisely', 'this ones more telling than you think',
]);

const normalise = (value: string) => value.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** True for a repeated filler subtitle; a subtitle written for its own question is kept. */
export const isDecorativeSubtitle = (subtitle?: string | null): boolean => !!subtitle && DECORATIVE.has(normalise(subtitle));
