import { describe, expect, it } from 'vitest';
import { evaluateQualityAnswers, qualityReviewQuestions } from '../../supabase/functions/_shared/poll-media-quality';

const poll = { id: 'p1', question: 'Rooftop dinner or street food?', option_a: 'Rooftop dinner', option_b: 'Street food' };
const passing = () => Object.fromEntries(Object.keys(qualityReviewQuestions(poll)).map(key => [key, { noul: 1 }]));

describe('question media quality rules', () => {
  it('passes a pair when every rule is satisfied', () => {
    expect(evaluateQualityAnswers(poll, passing()).status).toBe('passed');
  });

  it('flags a photo that does not show its own option', () => {
    const answers = passing();
    answers.a_literal = { noul: 0.1 };
    const result = evaluateQualityAnswers(poll, answers);
    expect(result.status).toBe('flagged');
    expect(result.issues.find(issue => issue.code === 'a_literal')?.side).toBe('A');
  });

  it('sends a possible public figure to human review instead of auto-failing', () => {
    const answers = passing();
    answers.no_public_figure = { noul: 0.1 };
    expect(evaluateQualityAnswers(poll, answers).status).toBe('borderline');
  });
});
