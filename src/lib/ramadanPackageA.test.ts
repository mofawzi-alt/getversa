import { describe, expect, it } from 'vitest';
import { parseCalendarCsv, CSV_TEMPLATE } from './calendarCsv';
import { batchKey, cairoNow, isDue, nextHourWindow, normalizeReleaseTime } from '../../supabase/functions/_shared/calendar-release';
import { selectBannerCampaigns } from '@/hooks/useActiveBrandCampaign';

const OLD_HEADER = 'release_date,category,question,option_a,option_b,question_ar,option_a_ar,option_b_ar,subtitle_ar,why_viral,source,image_a_url,image_b_url,target_country,target_age_range,target_gender';

describe('Calendar CSV release_time column', () => {
  it('keeps importing existing files that have no release_time column', () => {
    const { rows, errors } = parseCalendarCsv(`${OLD_HEADER}\n2027-02-10,Food,Konafa or basbousa?,Konafa,Basbousa,كنافة ولا بسبوسة؟,كنافة,بسبوسة,,,,https://a/a.png,https://a/b.png,Egypt,,`);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).not.toHaveProperty('release_time');
    expect(rows[0]).toMatchObject({ question_ar: 'كنافة ولا بسبوسة؟', option_a_ar: 'كنافة', image_a_url: 'https://a/a.png', category: 'Food' });
  });

  it('reads an optional release time and leaves empty values as the morning release', () => {
    const { rows, errors } = parseCalendarCsv(`${OLD_HEADER},release_time\n2027-02-10,Food,Q1?,A,B,,,,,,,,,Egypt,,,21:00\n2027-02-10,Food,Q2?,A,B,,,,,,,,,Egypt,,,\n2027-02-10,Food,Q3?,A,B,,,,,,,,,Egypt,,,9:05`);
    expect(errors).toEqual([]);
    expect(rows.map(r => r.release_time)).toEqual(['21:00', undefined, '09:05']);
  });

  it('rejects an invalid release time instead of guessing', () => {
    const { rows, errors } = parseCalendarCsv(`${OLD_HEADER},release_time\n2027-02-10,Food,Q1?,A,B,,,,,,,,,Egypt,,,9pm\n2027-02-10,Food,Q2?,A,B,,,,,,,,,Egypt,,,24:10`);
    expect(rows).toHaveLength(0);
    expect(errors).toHaveLength(2);
  });

  it('ships a template that the importer accepts', () => {
    const { rows, errors } = parseCalendarCsv(CSV_TEMPLATE);
    expect(errors).toEqual([]);
    expect(rows.map(r => r.release_time)).toEqual([undefined, '21:00']);
  });
});

describe('Timed Calendar releases (Cairo time)', () => {
  const now = { date: '2027-02-10', time: '21:00', hour: 21 };

  it('never publishes before the configured date and time', () => {
    expect(isDue({ release_date: '2027-02-10', release_time: '21:05:00' }, now, 'timed')).toBe(false);
    expect(isDue({ release_date: '2027-02-11', release_time: '00:00:00' }, now, 'timed')).toBe(false);
  });

  it('publishes a timed row once its time has arrived, and catches up a missed row from yesterday', () => {
    expect(isDue({ release_date: '2027-02-10', release_time: '21:00:00' }, now, 'timed')).toBe(true);
    expect(isDue({ release_date: '2027-02-10', release_time: '13:00:00' }, now, 'timed')).toBe(true);
    expect(isDue({ release_date: '2027-02-09', release_time: '23:58:00' }, now, 'timed')).toBe(true);
    expect(isDue({ release_date: '2027-02-08', release_time: '23:58:00' }, now, 'timed')).toBe(false);
  });

  it('keeps rows without a time on the morning release only', () => {
    const row = { release_date: '2027-02-10', release_time: null };
    expect(isDue(row, now, 'morning')).toBe(true);
    expect(isDue(row, now, 'timed')).toBe(false);
    expect(isDue({ release_date: '2027-02-10', release_time: '07:00:00' }, now, 'morning')).toBe(false);
    expect(isDue({ release_date: '2027-02-09', release_time: null }, now, 'morning')).toBe(false);
  });

  it('uses Cairo local time in winter and during daylight saving', () => {
    expect(cairoNow(new Date('2027-02-10T19:00:00Z'))).toEqual({ date: '2027-02-10', time: '21:00', hour: 21 });
    expect(cairoNow(new Date('2026-07-01T18:00:00Z'))).toEqual({ date: '2026-07-01', time: '21:00', hour: 21 });
    expect(cairoNow(new Date('2027-02-10T22:30:00Z'))).toEqual({ date: '2027-02-11', time: '00:30', hour: 0 });
  });

  it('groups a release into one batch and finds next-hour rows for approval warnings', () => {
    expect(batchKey({ release_date: '2027-02-10', release_time: '21:00:00' })).toBe('2027-02-10T21:00');
    expect(normalizeReleaseTime('25:00')).toBeUndefined();
    expect(nextHourWindow({ date: '2027-02-10', time: '12:00', hour: 12 })).toEqual({ date: '2027-02-10', from: '13:00:00', to: '13:59:59' });
    expect(nextHourWindow({ date: '2027-02-10', time: '23:00', hour: 23 })).toEqual({ date: '2027-02-11', from: '00:00:00', to: '00:59:59' });
  });
});

describe('Home campaign banner', () => {
  it('keeps finished brand packs after open packs and leaves editorial collections first', () => {
    const shown = selectBannerCampaigns([
      { id: 'brand-done', is_editorial: false, unvoted_polls: 0 },
      { id: 'brand-open', is_editorial: false, unvoted_polls: 2 },
      { id: 'ramadan', is_editorial: true, unvoted_polls: 0 },
    ]);
    expect(shown.map(c => c.id)).toEqual(['ramadan', 'brand-open', 'brand-done']);
  });
  it('excludes dismissed packs before filling banner slots without hiding editorial collections', () => {
    const shown = selectBannerCampaigns([
      { id: 'dismissed', is_editorial: false, unvoted_polls: 5 },
      { id: 'open', is_editorial: false, unvoted_polls: 3 },
      { id: 'done', is_editorial: false, unvoted_polls: 0 },
      { id: 'editorial', is_editorial: true, unvoted_polls: 0 },
    ], ['dismissed', 'editorial']);
    expect(shown.map(c => c.id)).toEqual(['editorial', 'open', 'done']);
  });
});
