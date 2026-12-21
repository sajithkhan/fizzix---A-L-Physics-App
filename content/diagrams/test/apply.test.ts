import { describe, expect, it } from 'vitest';
import { applyAll, isInfrastructure, reasonOf, summaryMarkdown, type Deps } from '../src/apply.ts';
import { pictureHash, type Redraw } from '../src/layout.ts';

const pic = (svg: string) => ({ file: `${svg}.svg`, svg, hash: pictureHash(svg) });
const ID = '0b0e7a1c-1111-4222-8333-944455556666';

function fakes(over: Partial<Deps> = {}) {
  const uploads: string[] = [];
  const calls: unknown[] = [];
  const deps: Deps = {
    findQuestion: async (_y, _m, n) => (n === 99 ? null : ID),
    upload: async (path) => {
      uploads.push(path);
    },
    redraw: async (args) => {
      calls.push(args);
      return { created: true };
    },
    render: (svg) => new TextEncoder().encode(svg),
    ...over,
  };
  return { deps, uploads, calls };
}

const diagramOnly: Redraw = {
  year: 2026,
  medium: 'ta',
  number: 19,
  diagram: pic('a'),
  options: null,
};
const withOptions: Redraw = {
  year: 2026,
  medium: 'si',
  number: 30,
  diagram: null,
  options: [pic('1'), pic('2'), pic('3'), pic('4'), pic('5')],
};

describe('applyAll', () => {
  it('uploads the pictures under hashed names, then makes the new version', async () => {
    const { deps, uploads, calls } = fakes();
    const results = await applyAll([diagramOnly, withOptions], deps);
    expect(results.map((r) => r.outcome)).toEqual(['new_version', 'new_version']);
    expect(uploads).toEqual([
      `${ID}/diagram-r${pictureHash('a')}.png`,
      ...['1', '2', '3', '4', '5'].map((s, i) => `${ID}/option-${i + 1}-r${pictureHash(s)}.png`),
    ]);
    expect(calls[0]).toEqual({ questionId: ID, diagramPath: uploads[0], optionPaths: null });
    expect(calls[1]).toEqual({ questionId: ID, diagramPath: null, optionPaths: uploads.slice(1) });
  });

  it('reports a question that is already up to date', async () => {
    const { deps } = fakes({ redraw: async () => ({ created: false }) });
    expect((await applyAll([diagramOnly], deps))[0]!.outcome).toBe('unchanged');
  });

  it('skips a question that is not imported, storing nothing', async () => {
    const { deps, uploads } = fakes();
    const r = await applyAll([{ ...diagramOnly, number: 99 }], deps);
    expect(r[0]!.outcome).toBe('not_imported');
    expect(uploads).toEqual([]);
  });

  it('goes on after a failed question and reports only its code', async () => {
    const { deps } = fakes({
      redraw: async ({ optionPaths }) => {
        if (optionPaths) throw new Error('option_is_text');
        return { created: true };
      },
    });
    const r = await applyAll([withOptions, diagramOnly], deps);
    expect(r.map((x) => [x.outcome, x.reason])).toEqual([
      ['failed', 'option_is_text'],
      ['new_version', undefined],
    ]);
    expect(isInfrastructure('option_is_text')).toBe(false);
    expect(isInfrastructure('upload_failed')).toBe(true);
    expect(reasonOf(new Error('duplicate key value violates unique constraint "x"'))).toBe('error');
  });

  it('writes a summary that lists what needs a look', () => {
    const md = summaryMarkdown([
      { year: 2026, medium: 'ta', number: 19, outcome: 'new_version' },
      { year: 2026, medium: 'si', number: 30, outcome: 'failed', reason: 'option_is_text' },
      { year: 2026, medium: 'si', number: 32, outcome: 'not_imported' },
    ]);
    expect(md).toContain('New versions waiting for review: 1');
    expect(md).toContain('| 2026 | Sinhala | 30 | option_is_text |');
    expect(md).toContain('| 2026 | Sinhala | 32 | not_imported |');
  });
});
