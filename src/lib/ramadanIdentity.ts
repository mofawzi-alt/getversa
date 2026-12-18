/** Approved bilingual identity of the Ramadan 2027 collection. Shown as-is in both languages; never reworded. */
export const RAMADAN_IDENTITY = 'رمضان برأيك · Egypt decides.';

/**
 * Keeps closing punctuation attached to a Latin ending when a mixed Arabic/Latin title
 * is shown in a right-to-left layout ("Egypt decides." must not render as ".Egypt decides").
 */
export function bidiSafeTitle(title: string): string {
  return /[A-Za-z0-9][.!?:]+$/.test(title) ? `${title}\u200E` : title;
}
