import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import InsightCard, { insightReady } from './InsightCard';
import { previewPolls, type PreviewPoll } from './previewData';

const poll = (votesA: number, votesB: number, extra: Partial<PreviewPoll> = {}): PreviewPoll => ({
  ...previewPolls[0], sourceKind: 'poll', evidenceKind: 'recorded', votesA, votesB, votes: votesA + votesB,
  percentA: Math.round((votesA / (votesA + votesB)) * 100), ...extra,
});
const mount = (p: PreviewPoll, choice?: 'A' | 'B') => render(<InsightCard poll={p} choice={choice} lang="en" t={(s, v) => s.replace(/\{(\w+)\}/g, (_, k) => String(v?.[k]))} label="Egypt said" onOpen={() => {}} />);

describe('"Egypt said" results card', () => {
  it('shows only real results: ten or more genuine votes, live data, on a question the person answered', () => {
    expect(insightReady(poll(8, 7), 'A')).toBe(true);
    expect(insightReady(poll(5, 4), 'A')).toBe(false);
    expect(insightReady(poll(8, 7))).toBe(false);
    expect(insightReady(poll(8, 7, { evidenceKind: 'example' }), 'A')).toBe(false);
    expect(insightReady(poll(8, 7, { sourceKind: 'live' }), 'A')).toBe(false);
    expect(mount(poll(5, 4), 'A').container.firstChild).toBeNull();
  });
  it('shows the percentages, the vote count and which side the person is on, from the recorded votes', () => {
    const view = mount(poll(8, 7), 'B');
    expect(view.getByTestId('insight-figure').textContent).toBe('53% vs 47%');
    expect(view.getByTestId('insight-count').textContent).toBe('Based on 15 votes');
    expect(view.getByTestId('insight-mine').textContent).toBe("You're with the 47%");
    expect(view.getByText('Egypt said')).toBeTruthy();
  });
});
