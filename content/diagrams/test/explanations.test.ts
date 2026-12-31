import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  batchHeader,
  parseExplanations,
  readExplanations,
  writeAll,
  writeSummary,
} from '../src/explanations.ts';

const content = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const ta = {
  theory: 'வேலையும் சக்தியும் ஒரே பரிமாணம் கொண்டவை.',
  formula: 'W = F s',
  steps: ['[W] = ML²T⁻²', '[E] = ML²T⁻²'],
  wrong_options: { '1': 'அ', '3': 'இ', '4': 'ஈ', '5': 'உ' },
  what_if: { '1': 'அ?', '3': 'இ?', '4': 'ஈ?', '5': 'உ?' },
};
const si = {
  theory: 'කාර්යය සහ ශක්තිය එකම මාන ඇත.',
  steps: ['[W] = ML²T⁻²'],
  wrong_options: { '1': 'අ', '3': 'ඇ', '4': 'ඈ', '5': 'ඉ' },
};
const file = (q: Record<string, unknown> = {}) => ({
  year: 2021,
  written_by: 'claude-opus-5-5',
  questions: [{ number: 1, answer: 2, ta, si, ...q }],
});
const answers = new Map([[1, 2]]);

describe('AD-05 hand-written explanations', () => {
  it('reads both mediums with every part', () => {
    const items = parseExplanations(2021, file(), answers);
    expect(items.map((i) => i.medium)).toEqual(['ta', 'si']);
    expect(items[0]).toMatchObject({ number: 1, answer: 2, writtenBy: 'claude-opus-5-5' });
    expect(items[0]!.explanation.formula).toBe('W = F s');
  });

  it('refuses an explanation for an answer that is not the marking scheme’s', () => {
    expect(() => parseExplanations(2021, file({ answer: 3 }), answers)).toThrow(
      /not the marking scheme/,
    );
    expect(() => parseExplanations(2021, file({ number: 7 }), answers)).toThrow(/not in that/);
  });

  it('needs the theory, steps and a reason for each wrong option', () => {
    const { theory: _t, ...noTheory } = ta;
    expect(() => parseExplanations(2021, file({ ta: noTheory }), answers)).toThrow(/theory/);
    expect(() => parseExplanations(2021, file({ ta: { ...ta, steps: [] } }), answers)).toThrow(
      /steps/,
    );
    const missing = { ...ta, wrong_options: { '1': 'a', '3': 'c', '4': 'd' } };
    expect(() => parseExplanations(2021, file({ ta: missing }), answers)).toThrow(
      /wrong_options must cover/,
    );
    const right = { ...ta, what_if: { '2': 'x' } };
    expect(() => parseExplanations(2021, file({ ta: right }), answers)).toThrow(
      /names the right answer/,
    );
    expect(() => parseExplanations(2021, file({ ta: { ...ta, hint: 'x' } }), answers)).toThrow(
      /unknown part/,
    );
  });

  it('checks each medium is in its own script', () => {
    expect(() =>
      parseExplanations(
        2021,
        file({
          si: {
            ...si,
            theory: ta.theory,
            steps: ['x'],
            wrong_options: { '1': 'a', '3': 'c', '4': 'd', '5': 'e' },
          },
        }),
        answers,
      ),
    ).toThrow(/Sinhala/);
  });

  it('every file in content/explanations is valid and matches the official answers', () => {
    const items = readExplanations(join(content, 'explanations'), join(content, 'papers'));
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      const wrong = [1, 2, 3, 4, 5].filter((n) => n !== item.answer).map(String);
      expect(Object.keys(item.explanation.wrong_options).sort()).toEqual(wrong);
      expect(Object.keys(item.explanation.what_if ?? {}).sort()).toEqual(wrong);
    }
  });

  it('writes each one and sums up what happened', async () => {
    const items = parseExplanations(2021, file(), answers);
    const results = await writeAll(items, async (item) => {
      if (item.medium === 'si') throw new Error('rate_limited');
      return 'written';
    });
    expect(results.map((r) => r.status)).toEqual(['written', 'failed']);
    const summary = writeSummary(results);
    expect(summary).toContain('Written: 1');
    expect(summary).toContain('2021 si Q1 (rate_limited)');
  });
});

describe('AD-15 batch header', () => {
  it('names the batch after the GitHub run', () => {
    expect(batchHeader('explanations', '12345678')).toEqual({
      'x-fizzix-batch': 'explanations/12345678',
    });
  });

  it('falls back to a local name for a missing or odd run id', () => {
    expect(batchHeader('explanations', undefined, 42)).toEqual({
      'x-fizzix-batch': 'explanations/local-42',
    });
    expect(batchHeader('explanations', 'a b', 42)['x-fizzix-batch']).toBe('explanations/local-42');
  });
});
