import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { pictureHash, readRedraws, type Redraw } from '../src/layout.ts';
import {
  type HandQuestion,
  importAll,
  type ImportDeps,
  importHand,
  importSummary,
  parseYear,
  readHandPapers,
} from '../src/papers.ts';

const pic = (svg: string) => ({ file: `${svg}.svg`, svg, hash: pictureHash(svg) });
const ID = '0b0e7a1c-1111-4222-8333-944455556666';
const PAPER = 'b0000000-0000-0000-0000-000000000021';
const TA = 'ஒரு பொருளின் வேகம் எது?';
const SI = 'වස්තුවේ ප්‍රවේගය කුමක් ද?';
const words = ['1 m s⁻¹', '2 m s⁻¹', '3 m s⁻¹', '4 m s⁻¹', '5 m s⁻¹'];

const drawings: Redraw[] = [
  { year: 2021, medium: 'ta', number: 2, diagram: pic('d'), options: null },
  {
    year: 2021,
    medium: 'si',
    number: 3,
    diagram: null,
    options: [pic('1'), pic('2'), pic('3'), pic('4'), pic('5')],
  },
];

const q = (over: Record<string, unknown> = {}) => ({
  number: 1,
  answer: 3,
  topic: '1.3',
  difficulty: 2,
  ta: { stem: TA, options: words },
  si: { stem: SI, options: words },
  ...over,
});
const year = (questions: unknown[], over: Record<string, unknown> = {}) => ({
  year: 2021,
  read_by: 'claude-opus-5-5',
  questions,
  ...over,
});

describe('parseYear', () => {
  it('reads each question in both mediums', () => {
    const qs = parseYear(2021, year([q()]), []);
    expect(qs.map((x) => [x.medium, x.number, x.stem, x.answer])).toEqual([
      ['si', 1, SI, 3],
      ['ta', 1, TA, 3],
    ]);
    expect(qs[0]).toMatchObject({
      topic: '1.3',
      difficulty: 2,
      diagram: null,
      readBy: 'claude-opus-5-5',
    });
  });

  it('takes the question’s diagram from its drawings', () => {
    const [ta] = parseYear(2021, year([q({ number: 2, si: undefined })]), drawings);
    expect(ta!.diagram).toEqual(drawings[0]!.diagram);
  });

  it('uses the drawing for an option written as null', () => {
    const qs = parseYear(
      2021,
      year([
        q({ number: 3, ta: undefined, si: { stem: SI, options: [null, null, null, null, null] } }),
      ]),
      drawings,
    );
    expect(qs[0]!.options).toEqual(drawings[1]!.options);
  });

  it.each([
    ['the year differs from the file', year([q()], { year: 2020 }), 'year does not match'],
    ['nobody is named as the reader', year([q()], { read_by: '' }), 'read_by'],
    ['a question appears twice', year([q(), q()]), 'Q1: appears twice'],
    ['the answer is not 1 to 5', year([q({ answer: 6 })]), 'answer must be 1 to 5'],
    ['the topic is not a code', year([q({ topic: 'Waves' })]), 'topic must be'],
    ['the difficulty is not 1 to 3', year([q({ difficulty: 0 })]), 'difficulty'],
    ['there is no medium', year([q({ ta: undefined, si: undefined })]), 'neither ta nor si'],
    [
      'the stem is in the wrong script',
      year([q({ ta: { stem: SI, options: words } })]),
      'not in Tamil',
    ],
    [
      'an option is missing',
      year([q({ si: { stem: SI, options: words.slice(1) } })]),
      'five options',
    ],
    [
      'an option is empty',
      year([q({ si: { stem: SI, options: ['', ...words.slice(1)] } })]),
      'option 1 must be',
    ],
    [
      'a picture option has no drawing',
      year([q({ si: { stem: SI, options: [null, ...words.slice(1)] } })]),
      'option-1.svg is missing',
    ],
  ])('refuses a file where %s', (_why, data, message) => {
    expect(() => parseYear(2021, data, drawings)).toThrow(message);
  });

  it('refuses words for an option that has a drawing', () => {
    expect(() => parseYear(2021, year([q({ number: 3, ta: undefined })]), drawings)).toThrow(
      'Q3 si: option 1 has words and a drawing',
    );
  });
});

describe('readHandPapers', () => {
  it('reads every year file in the folder', () => {
    const dir = mkdtempSync(join(tmpdir(), 'papers-'));
    writeFileSync(join(dir, '2021.json'), JSON.stringify(year([q()])));
    writeFileSync(join(dir, 'README.md'), 'notes');
    expect(readHandPapers(dir, [])).toHaveLength(2);
  });

  it('refuses a file not named after its year', () => {
    const dir = mkdtempSync(join(tmpdir(), 'papers-'));
    writeFileSync(join(dir, '2021-ta.json'), '{}');
    expect(() => readHandPapers(dir, [])).toThrow('unexpected file: 2021-ta.json');
  });

  it('accepts every hand-read paper in the repo', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    expect(() =>
      readHandPapers(join(here, '..', '..', 'papers'), readRedraws(join(here, '..'))),
    ).not.toThrow();
  });
});

function fakes(over: Partial<ImportDeps> = {}) {
  const uploads: string[] = [];
  const removed: string[] = [];
  const calls: Array<Parameters<ImportDeps['importQuestion']>[0]> = [];
  const deps: ImportDeps = {
    findPaper: async (y) => (y === 2021 ? PAPER : null),
    findQuestion: async () => null,
    upload: async (path) => {
      uploads.push(path);
    },
    remove: async (paths) => {
      removed.push(...paths);
    },
    importQuestion: async (a) => {
      calls.push(a);
      return { created: true };
    },
    render: (svg) => new TextEncoder().encode(svg),
    newId: () => ID,
    ...over,
  };
  return { deps, uploads, removed, calls };
}

const withPictures: HandQuestion = {
  year: 2021,
  medium: 'si',
  number: 3,
  stem: SI,
  options: ['a', pic('2'), 'c', 'd', 'e'],
  diagram: pic('d'),
  answer: 2,
  topic: '1.3',
  difficulty: 1,
  readBy: 'claude-opus-5-5',
};

describe('importHand', () => {
  it('stores the pictures under hashed names and imports a draft', async () => {
    const { deps, uploads, calls } = fakes();
    expect((await importHand(withPictures, deps)).outcome).toBe('imported');
    const diagram = `${ID}/diagram-r${pictureHash('d')}.png`;
    const option = `${ID}/option-2-r${pictureHash('2')}.png`;
    expect(uploads).toEqual([diagram, option]);
    expect(calls).toEqual([
      {
        questionId: ID,
        paperId: PAPER,
        number: 3,
        stem: SI,
        options: ['a', { image: option }, 'c', 'd', 'e'],
        diagramPath: diagram,
        answer: 2,
        topic: '1.3',
        difficulty: 1,
        readBy: 'claude-opus-5-5',
      },
    ]);
  });

  it('skips a question that is already imported, storing nothing', async () => {
    const { deps, uploads, calls } = fakes({ findQuestion: async () => 'someone' });
    expect((await importHand(withPictures, deps)).outcome).toBe('already_there');
    expect(uploads).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('skips a year whose paper is not registered', async () => {
    const { deps, uploads } = fakes();
    expect((await importHand({ ...withPictures, year: 2014 }, deps)).outcome).toBe('no_paper');
    expect(uploads).toEqual([]);
  });

  it('removes its pictures when another run imported the question first', async () => {
    const { deps, uploads, removed } = fakes({ importQuestion: async () => ({ created: false }) });
    expect((await importHand(withPictures, deps)).outcome).toBe('already_there');
    expect(removed).toEqual(uploads);
  });

  it('reports a refused question by its code and removes its pictures', async () => {
    const { deps, uploads, removed } = fakes({
      importQuestion: async () => {
        throw new Error('invalid_topic');
      },
    });
    expect(await importHand(withPictures, deps)).toEqual({
      year: 2021,
      medium: 'si',
      number: 3,
      outcome: 'failed',
      reason: 'invalid_topic',
    });
    expect(removed).toEqual(uploads);
  });

  it('never reports database details', async () => {
    const { deps } = fakes({
      importQuestion: async () => {
        throw new Error('duplicate key value violates unique constraint "x"');
      },
    });
    expect((await importHand(withPictures, deps)).reason).toBe('error');
  });
});

describe('importSummary', () => {
  it('counts each year and medium and lists what was not imported', async () => {
    const { deps } = fakes({
      importQuestion: async (a) => {
        if (a.number === 4) throw new Error('invalid_topic');
        return { created: true };
      },
    });
    const results = await importAll(
      [withPictures, { ...withPictures, number: 4 }, { ...withPictures, year: 2014 }],
      deps,
    );
    const text = importSummary(results);
    expect(text).toContain('| 2021 | Sinhala | 1 | 0 | 0 | 1 |');
    expect(text).toContain('| 2014 | Sinhala | 0 | 0 | 1 | 0 |');
    expect(text).toContain('- 2021 Sinhala Q4: invalid_topic');
  });

  it('says so when there is nothing yet', () => {
    expect(importSummary([])).toContain('No hand-read papers yet.');
  });
});
