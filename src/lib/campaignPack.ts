/** A question carrying this tag is shown only inside its brand pack, never as a separate Home card. */
export const PACK_ONLY_TAG = 'pack-only';
export const isPackOnly = (poll: { tags?: string[] | null }) => !!poll.tags?.includes(PACK_ONLY_TAG);

/** Pack questions in the owner's order (series_order), unnumbered ones last, oldest first. */
export function orderPack<T extends { id: string; series_order?: number | null; created_at?: string | null }>(polls: T[]): T[] {
  return [...polls].sort((a, b) =>
    (a.series_order ?? Infinity) - (b.series_order ?? Infinity)
    || String(a.created_at ?? '').localeCompare(String(b.created_at ?? ''))
    || a.id.localeCompare(b.id));
}

/** Index of the next unanswered question after `after`; ids.length means the summary. */
export function nextPackStep(ids: string[], answered: Record<string, unknown>, after: number): number {
  for (let i = after + 1; i < ids.length; i++) if (!answered[ids[i]]) return i;
  return ids.length;
}

/** "vs Egypt" only for a pack aimed at Egypt alone; any other pack is compared with everyone. */
export function packSummaryTitle(targetCountries: string[] | null | undefined): string {
  const list = (targetCountries || []).map(c => String(c).trim().toLowerCase()).filter(Boolean);
  return list.length > 0 && list.every(c => c === 'egypt' || c === 'eg') ? 'Your picks vs Egypt' : 'Your picks vs everyone';
}
