// CSV import/export utilities for the Poll Calendar
export interface CalendarCsvRow {
  release_date: string;
  /** Optional Cairo release time, HH:MM (24h). Empty keeps the normal morning release. */
  release_time?: string;
  category?: string;
  question: string;
  option_a: string;
  option_b: string;
  question_ar?: string;
  option_a_ar?: string;
  option_b_ar?: string;
  subtitle_ar?: string;
  why_viral?: string;
  source?: string;
  image_a_url?: string;
  image_b_url?: string;
  target_country?: string;
  target_age_range?: string;
  target_gender?: string;
  /** Optional editorial collection (its title or ID). The question is linked to it once published. */
  collection?: string;
}

export const CSV_HEADERS = [
  'release_date',
  'category',
  'question',
  'option_a',
  'option_b',
  'question_ar',
  'option_a_ar',
  'option_b_ar',
  'subtitle_ar',
  'why_viral',
  'source',
  'image_a_url',
  'image_b_url',
  'target_country',
  'target_age_range',
  'target_gender',
  'release_time',
  'collection',
];

export interface CollectionOption { id: string; name: string; name_ar?: string | null }

/** Collection title or ID -> its ID; empty -> null; no single match -> undefined. */
export function resolveCollection(value: string | null | undefined, collections: CollectionOption[]): string | null | undefined {
  const text = (value ?? '').trim();
  if (!text) return null;
  const key = text.toLowerCase().replace(/\s+/g, ' ');
  const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const matches = collections.filter(c => c.id.toLowerCase() === key || norm(c.name) === key || (c.name_ar && norm(c.name_ar) === key));
  return matches.length === 1 ? matches[0].id : undefined;
}

/** "9:05" / "09:05" / "09:05:00" -> "09:05"; empty -> null; invalid -> undefined. */
export function normalizeReleaseTime(value: string | null | undefined): string | null | undefined {
  const text = (value ?? '').trim();
  if (!text) return null;
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(text);
  if (!match) return undefined;
  if (Number(match[1]) > 23 || Number(match[2]) > 59) return undefined;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

export const CSV_TEMPLATE = [
  CSV_HEADERS.join(','),
  '2026-04-21,Money,Do you trust mobile wallets as much as cash?,Yes — fully,No — cash is safer,,,,,Instapay fee launch sparked debate,Instapay news,,,Egypt,,,,',
  '2026-04-22,Food,Have you switched to a cheaper food brand?,Yes — I changed brands,No — I kept my usual,,,,,Food inflation is the daily pain point,CAPMAS data,,,Egypt,,,21:00,',

].join('\n');

export function downloadCsvTemplate() {
  // Inside the Lovable preview window, downloads are blocked — open the
  // template file in a new tab instead, where Safari downloads it normally.
  if (window.self !== window.top) {
    const w = window.open('/poll-calendar-template.csv', '_blank');
    if (w) return;
  }
  const blob = new Blob(['\uFEFF' + CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'poll-calendar-template.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Revoking immediately can cancel the download in Safari
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Tiny CSV parser supporting quoted fields and escaped quotes
function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') { inQuotes = false; }
      else cur += ch;
    } else {
      if (ch === ',') { out.push(cur); cur = ''; }
      else if (ch === '"') { inQuotes = true; }
      else cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export function parseCalendarCsv(text: string): { rows: CalendarCsvRow[]; errors: string[] } {
  const errors: string[] = [];
  const rows: CalendarCsvRow[] = [];
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { rows, errors: ['Empty file'] };

  const header = parseCsvLine(lines[0].replace(/^\uFEFF/, '')).map((h) => h.trim().toLowerCase());
  const idx = (k: string) => header.indexOf(k);

  const required = ['release_date', 'question', 'option_a', 'option_b'];
  for (const r of required) {
    if (idx(r) === -1) errors.push(`Missing required column: ${r}`);
  }
  if (errors.length > 0) return { rows, errors };

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const get = (k: string) => {
      const j = idx(k);
      return j >= 0 ? (cols[j] ?? '').trim() : '';
    };

    const release_date = get('release_date');
    const question = get('question');
    const option_a = get('option_a');
    const option_b = get('option_b');

    if (!release_date || !question || !option_a || !option_b) {
      errors.push(`Row ${i + 1}: missing required field`);
      continue;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(release_date)) {
      errors.push(`Row ${i + 1}: release_date must be YYYY-MM-DD`);
      continue;
    }

    // Optional column: files without it, or rows with it empty, keep the morning release.
    const release_time = normalizeReleaseTime(get('release_time'));
    if (release_time === undefined) {
      errors.push(`Row ${i + 1}: release_time must be HH:MM in 24-hour Cairo time (for example 21:00)`);
      continue;
    }

    rows.push({
      release_date,
      ...(release_time ? { release_time } : {}),
      category: get('category') || undefined,
      question,
      option_a,
      option_b,
      question_ar: get('question_ar') || undefined,
      option_a_ar: get('option_a_ar') || undefined,
      option_b_ar: get('option_b_ar') || undefined,
      subtitle_ar: get('subtitle_ar') || undefined,
      why_viral: get('why_viral') || undefined,
      source: get('source') || undefined,
      image_a_url: get('image_a_url') || undefined,
      image_b_url: get('image_b_url') || undefined,
      target_country: get('target_country') || 'Egypt',
      target_age_range: get('target_age_range') || undefined,
      target_gender: get('target_gender') || undefined,
      ...(get('collection') ? { collection: get('collection') } : {}),
    });
  }

  return { rows, errors };
}
