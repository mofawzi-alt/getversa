import { describe, expect, it } from 'vitest';
import { previewPolls } from './previewData';
import { qualifyingFindings } from './EditorialStrip';
import { demoBreakdownVisible, isEarlyResult, variedCategoryOrder } from './previewState';
import { VERSA_CATEGORIES } from '@/lib/categoryMeta';
import { canShowPercentages, previewSwipeChoice, DEFAULT_DROP_SIZE, defaultDropSettings, dropProgress, dropSnapshot, dropStorageKey, editorialDay, marketCode, nextDropAt, restoreDrop, validDropSize, validEvidence } from './previewState';

const t = (key: string, vars: Record<string, string | number> = {}) => key.replace(/\{(\w+)\}/g, (_, k) => String(vars[k]));

describe('Home V2 integrated preview rules', () => {
  it('keeps all eight original category choices independent of loaded questions', () => {
    expect([...VERSA_CATEGORIES]).toEqual(['Relationships', 'Money', 'Education', 'Digital Life', 'Food', 'Entertainment', 'Lifestyle', 'Egypt']);
  });
  it('varies categories when other eligible content exists without losing ranked items', () => {
    const items = [{ id: 1, cat: 'Money' }, { id: 2, cat: 'Money' }, { id: 3, cat: 'Food' }, { id: 4, cat: 'Food' }, { id: 5, cat: 'Education' }];
    expect(variedCategoryOrder(items, p => p.cat).map(p => p.id)).toEqual([1, 3, 2, 4, 5]);
    expect(items.map(p => p.id)).toEqual([1, 2, 3, 4, 5]);
  });
  it('shows percentages from the first genuine vote, labelled early below ten', () => {
    expect(canShowPercentages(0, 'recorded')).toBe(false);
    expect(canShowPercentages(1, 'recorded')).toBe(false);
    expect(canShowPercentages(9, 'recorded')).toBe(false);
    expect(canShowPercentages(10, 'recorded')).toBe(true);
    expect(isEarlyResult(0, 'recorded')).toBe(true);
    expect(isEarlyResult(9, 'recorded')).toBe(true);
    expect(isEarlyResult(10, 'recorded')).toBe(false);
  });
  it('never displays percentages from unavailable evidence even above ten', () => {
    expect(canShowPercentages(100, 'unavailable')).toBe(false);
    expect(canShowPercentages(100, undefined)).toBe(false);
  });
  it('shows only approved findings with at least ten votes overall and in the segment', () => {
    const f = (total: number, seg: number) => ({ id: `${total}-${seg}`, total_votes: total, detail: { segment: { total: seg } } }) as any;
    expect(qualifyingFindings([f(29, 14), f(9, 9), f(30, 9)]).map(x => x.id)).toEqual(['29-14']);
  });
  it('shows a people-like-you breakdown only from ten matching votes', () => {
    expect(demoBreakdownVisible(19)).toBe(false);
    expect(demoBreakdownVisible(20)).toBe(true);
  });
  it('uses original left A / right B swipe mapping only for decisive horizontal gestures', () => {
    expect(previewSwipeChoice(-100, 5)).toBe('A');
    expect(previewSwipeChoice(100, 5)).toBe('B');
    expect(previewSwipeChoice(48, 0)).toBe('B');
    expect(previewSwipeChoice(-48, 10)).toBe('A');
    expect(previewSwipeChoice(47, 0)).toBeNull();
  });
  it('preserves vertical discovery scroll without recording votes', () => {
    expect(previewSwipeChoice(90, -180)).toBeNull();
    expect(previewSwipeChoice(-90, 180)).toBeNull();
  });
  it('defaults to five independently of ten published questions', () => {
    expect(DEFAULT_DROP_SIZE).toBe(5);
    expect(restoreDrop(null, Array.from({ length: 10 }, (_, i) => String(i)), DEFAULT_DROP_SIZE)).toHaveLength(5);
  });
  it('supports independent admin configuration and rejects invalid capacity', () => {
    expect(validDropSize(3)).toBe(3);
    expect(restoreDrop(null, ['a','b','c','d','e'], 3)).toEqual(['a','b','c']);
    expect(validDropSize(0)).toBe(5);
    expect(validDropSize(2.5)).toBe(5);
  });
  it('changing capacity does not discard the saved editorial selection or its completion', () => {
    const snapshot = dropSnapshot('["a","b","c","d","e"]', ['a','b','c','d','e','f'], 3, { a:'A', b:'A', c:'A', d:'B', e:'B' });
    expect(snapshot).toEqual(['a','b','c','d','e']);
    expect(dropProgress(snapshot.slice(0,3), { a:'A', b:'A', c:'A' })).toBe(3);
  });
  it('restores selection order after reopen and adds fresh content without replacing it', () => {
    expect(restoreDrop('["b","a"]', ['new','a','b','c','d','e'], 5)).toEqual(['b','a','new','c','d']);
  });
  it('isolates progress selection by account', () => {
    expect(dropStorageKey('one','EG','2026-12-04')).not.toBe(dropStorageKey('two','EG','2026-12-04'));
  });
  it('isolates progress selection by market', () => {
    expect(dropStorageKey('one','EG','2026-12-04')).not.toBe(dropStorageKey('one','AE','2026-12-04'));
  });
  it('isolates progress selection by editorial day', () => {
    expect(dropStorageKey('one','EG','2026-12-04')).not.toBe(dropStorageKey('one','EG','2026-12-05'));
  });
  it('counts only recorded choices in the selected Drop, not skips or unrelated votes', () => {
    expect(dropProgress(['a','b','c','d','e'], { a:'A', c:'B', elsewhere:'A' })).toBe(2);
  });
  it('keeps voted closed questions in the current day but never repeats them in a fresh day', () => {
    expect(restoreDrop('["closed","a"]', ['a','b','c'], 3, { closed:'A', a:'B' })).toEqual(['closed','a','b']);
    expect(restoreDrop(null, ['a','b','c','d','e','f'], 5, { a:'A', b:'B' })).toEqual(['c','d','e','f']);
  });
  it('uses 7 AM Africa/Cairo in winter', () => {
    const eg = defaultDropSettings('EG');
    expect(editorialDay(new Date('2026-12-04T04:59:00Z'), eg)).toBe('2026-12-03');
    expect(editorialDay(new Date('2026-12-04T05:00:00Z'), eg)).toBe('2026-12-04');
    expect(nextDropAt(new Date('2026-12-04T04:59:00Z'), eg)?.toISOString()).toBe('2026-12-04T05:00:00.000Z');
  });
  it('uses 7 AM Africa/Cairo in summer without fixed UTC offsets', () => {
    const eg = defaultDropSettings('EG');
    expect(editorialDay(new Date('2026-07-01T03:59:00Z'), eg)).toBe('2026-06-30');
    expect(editorialDay(new Date('2026-07-01T04:00:00Z'), eg)).toBe('2026-07-01');
    expect(nextDropAt(new Date('2026-07-01T03:59:00Z'), eg)?.toISOString()).toBe('2026-07-01T04:00:00.000Z');
  });
  it('handles Cairo DST transition nights', () => {
    expect(nextDropAt(new Date('2026-04-23T12:00:00Z'), defaultDropSettings('EG'))?.toISOString()).toBe('2026-04-24T04:00:00.000Z');
    expect(nextDropAt(new Date('2026-10-29T12:00:00Z'), defaultDropSettings('EG'))?.toISOString()).toBe('2026-10-30T05:00:00.000Z');
  });
  it('does not claim other-market schedules are active', () => {
    expect(defaultDropSettings('AE').active).toBe(false);
    expect(editorialDay(new Date('2026-12-04T05:00:00Z'), defaultDropSettings('AE'))).toBeNull();
    expect(defaultDropSettings('UNKNOWN').timeZone).toBe('');
  });
  it('uses Dubai timing only when a preview admin activates that market', () => {
    const ae = { ...defaultDropSettings('AE'), active: true };
    expect(nextDropAt(new Date('2026-12-04T02:59:00Z'), ae)?.toISOString()).toBe('2026-12-04T03:00:00.000Z');
    expect(marketCode('United Arab Emirates')).toBe('AE');
  });
  it('never substitutes prototype counts when evidence is unavailable', () => {
    expect(validEvidence(28412, 100, 'unavailable')).toEqual({ kind:'unavailable', total:0, percentA:0 });
    expect(validEvidence(null, 3, 'recorded').kind).toBe('unavailable');
  });
  it('keeps examples distinct from human evidence and handles zero votes honestly', () => {
    expect(validEvidence(3, 1, 'example')).toEqual({ kind:'example', total:4, percentA:75 });
    expect(validEvidence(0, 0, 'recorded')).toEqual({ kind:'recorded', total:0, percentA:0 });
  });
});
