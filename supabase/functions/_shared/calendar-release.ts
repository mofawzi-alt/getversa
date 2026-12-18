// Pure helpers for Calendar releases. No imports, so app tests can exercise them too.
// Release times are Africa/Cairo local wall-clock times (DST-aware via IANA zone).

export type ReleaseMode = "morning" | "timed";
export interface CairoNow { date: string; time: string; hour: number }
export interface ReleaseRow { release_date: string; release_time: string | null }

export function cairoNow(now: Date = new Date()): CairoNow {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const m: Record<string, string> = {};
  for (const p of parts) m[p.type] = p.value;
  const hour = parseInt(m.hour, 10) % 24;
  return { date: `${m.year}-${m.month}-${m.day}`, time: `${String(hour).padStart(2, "0")}:${m.minute}`, hour };
}

export function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "9:05", "09:05" or "09:05:00" -> "09:05"; empty -> null; anything else -> undefined (invalid). */
export function normalizeReleaseTime(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(text);
  if (!match) return undefined;
  const h = Number(match[1]);
  const min = Number(match[2]);
  if (h > 23 || min > 59) return undefined;
  return `${String(h).padStart(2, "0")}:${match[2]}`;
}

/**
 * Morning run: only rows without a time, on the given dates (unchanged behaviour).
 * Timed run: only rows with a time that has arrived today, plus yesterday's
 * timed rows that were missed. Never before the configured date and time.
 */
export function isDue(row: ReleaseRow, now: CairoNow, mode: ReleaseMode, dates: string[] = [now.date]): boolean {
  const time = normalizeReleaseTime(row.release_time);
  if (time === undefined) return false;
  if (mode === "morning") return time === null && dates.includes(row.release_date);
  if (time === null) return false;
  if (row.release_date === now.date) return time <= now.time;
  return row.release_date === shiftDate(now.date, -1);
}

export function batchKey(row: ReleaseRow): string {
  return `${row.release_date}T${normalizeReleaseTime(row.release_time) ?? "morning"}`;
}

/** Window (Cairo) of timed rows releasing during the next clock hour, for approval warnings. */
export function nextHourWindow(now: CairoNow): { date: string; from: string; to: string } {
  const next = (now.hour + 1) % 24;
  const hh = String(next).padStart(2, "0");
  return { date: next === 0 ? shiftDate(now.date, 1) : now.date, from: `${hh}:00:00`, to: `${hh}:59:59` };
}

/**
 * The link row that adds a newly published question to its chosen editorial collection.
 * Null when the row names no collection or the collection is not a VERSA editorial one,
 * so a Calendar row can never attach a question to a commercial campaign.
 */
export function collectionLinkRow(
  row: { collection_id?: string | null; question: string },
  pollId: string,
  collection: { id: string; is_editorial?: boolean | null } | null | undefined,
): { campaign_id: string; poll_id: string; entity_name: string } | null {
  if (!row.collection_id || !collection || collection.id !== row.collection_id || collection.is_editorial !== true) return null;
  return { campaign_id: collection.id, poll_id: pollId, entity_name: row.question };
}
