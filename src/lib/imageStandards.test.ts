import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { editorialImageStandard, realPersonNote } from '../../supabase/functions/_shared/image-standards';

const PATHS = ['generate-calendar-image', 'batch-create-polls', 'generate-poll', 'regen-poll-images'];
const source = (name: string) => readFileSync(`supabase/functions/${name}/index.ts`, 'utf8');

describe('question image standard', () => {
  const text = editorialImageStandard({
    question: 'Iftar at home or out?', chosen: 'At home', other: 'Restaurant', category: 'Food',
  });

  it('gives the image generator the full question and both options', () => {
    expect(text).toContain('Question: "Iftar at home or out?"');
    expect(text).toContain('THIS IMAGE shows the option: "At home"');
    expect(text).toContain('shows the option: "Restaurant"');
  });

  it('asks for a distinct pair with equal quality, and requires authentic photos for real identities', () => {
    expect(text).toContain('must be strongly distinct');
    expect(text).toContain('equally appealing');
    expect(text).toContain('authentic photograph supplied by the VERSA team is required');
    expect(text).toMatch(/any alcohol/);
  });

  it('carries the owner rule: Egyptian people, everyday middle-class settings, no readable text', () => {
    expect(text).toContain('must clearly look Egyptian or Arab');
    expect(text).toContain('Middle-class and ordinary, never luxury');
    expect(text).toContain('a real mix of ages and of both genders');
    expect(text).toContain('nothing written on clothes');
  });

  it('never asks for a celebrity likeness, name text or poster', () => {
    const note = realPersonNote('Some Actor');
    expect(note).toContain('Do not create a likeness or lookalike');
    expect(note).toContain('do not write the name');
  });

  it.each(PATHS)('%s uses the shared standard and none of the retired rules', (name) => {
    const src = source(name);
    expect(src).toContain('editorialImageStandard(');
    const imageText = name === 'generate-poll' ? src.slice(0, src.indexOf('const systemPrompt')) : src.split('const UAE_BLOCK')[0];
    for (const retired of [/gen z/i, /status signal/i, /LUXURY BASELINE/, /completely different worlds/, /at least 3 of/, /MUST appear as large, bold/]) {
      expect(imageText).not.toMatch(retired);
    }
  });
});
