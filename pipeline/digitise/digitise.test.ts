/**
 * AD-03 · Digitise and tag MCQs
 * AC1 The model suggests the text and options (correcting them is AD-08's review screen).
 * AC2 Diagrams are cropped and stored as images.
 * AC3 Each question is tagged with unit/topic, difficulty 1–3, year and source = past paper.
 * Offline: a fake renderer, model, Storage and database.
 */
import { deepStrictEqual as assertEquals, ok as assert, rejects } from 'node:assert/strict';
import type { Block } from './claude.ts';
import {
  digitiseYear,
  digitiseYears,
  type Deps,
  gather,
  type Gathered,
  type ImportArgs,
  keyAnswer,
  type PaperRow,
  pickPapers,
  summaryMarkdown,
  type YearReport,
} from './digitise.ts';
import { ANSWER_KEY_PROMPT, EXTRACT_PROMPT } from './prompts.ts';
import { boxToRect } from './render.ts';

const ta = (n: number) => `கேள்வி ${n}: ஒரு கம்பியின் தடை என்ன?`;
const si = (n: number) => `ප්‍රශ්නය ${n}: කම්බියක ප්‍රතිරෝධය කුමක්ද?`;
const opts5 = [{ text: '1 Ω' }, { text: '2 Ω' }, { text: '3 Ω' }, { text: '4 Ω' }, { text: '5 Ω' }];
const BOX = { x0: 0.1, y0: 0.2, x1: 0.5, y1: 0.4 };

const PAPERS: PaperRow[] = [
  {
    id: 'p-ta',
    year: 2026,
    locale_code: 'ta',
    kind: 'paper',
    storage_path: '2026/ta.pdf',
    duplicate_of: null,
    uploaded_at: '2026-12-21T08:00:00Z',
  },
  {
    id: 'p-si',
    year: 2026,
    locale_code: 'si',
    kind: 'paper',
    storage_path: '2026/si.pdf',
    duplicate_of: null,
    uploaded_at: '2026-12-21T08:00:01Z',
  },
  {
    id: 'p-key',
    year: 2026,
    locale_code: null,
    kind: 'answers',
    storage_path: '2026/key.pdf',
    duplicate_of: null,
    uploaded_at: '2026-12-21T08:00:02Z',
  },
];

/** Pages: the paper's 50 questions over 5 pages (10 each), then a Paper II page. */
function questionsPage(medium: 'ta' | 'si', page: number) {
  if (page === 6) return { page: 'other', questions: [] };
  const stem = medium === 'ta' ? ta : si;
  return {
    page: 'mcq',
    questions: Array.from({ length: 10 }, (_, i) => {
      const n = (page - 1) * 10 + i + 1;
      return { number: n, stem: stem(n), options: opts5, diagram: null, continues: false };
    }),
  };
}

function fakeDeps(
  over: {
    answers?: Record<string, unknown>;
    page?: (pdf: string, medium: 'ta' | 'si', page: number) => unknown;
    existing?: Record<string, number[]>;
    importError?: (a: ImportArgs) => string | null;
    papers?: PaperRow[];
  } = {},
) {
  const calls = {
    uploads: [] as string[],
    removed: [] as string[],
    imports: [] as ImportArgs[],
    asks: 0,
    crops: [] as unknown[],
  };
  let id = 0;
  const pdfOf = (bytes: string) => bytes.split('#');
  const deps: Deps = {
    papers: () => Promise.resolve(over.papers ?? PAPERS),
    download: (path) => Promise.resolve(`/tmp/${path.split('/')[1]}`),
    existingNumbers: (paperId) => Promise.resolve(new Set(over.existing?.[paperId] ?? [])),
    uploadImage: (path) => {
      calls.uploads.push(path);
      return Promise.resolve();
    },
    removeImages: (paths) => {
      calls.removed.push(...paths);
      return Promise.resolve();
    },
    importQuestion: (a) => {
      calls.imports.push(a);
      const err = over.importError?.(a);
      return err ? Promise.reject(new Error(err)) : Promise.resolve({ created: true });
    },
    renderer: {
      pageCount: (pdf) => Promise.resolve(pdf.endsWith('key.pdf') ? 3 : 8),
      pageSize: () => Promise.resolve({ width: 595, height: 842 }),
      modelImage: (pdf, page) => Promise.resolve(new TextEncoder().encode(`${pdf}#${page}`)),
      crop: (pdf, page, dpi, rect) => {
        calls.crops.push([pdf, page, dpi, rect]);
        return Promise.resolve(new Uint8Array([137, 80, 78, 71]));
      },
    },
    ask: (content: Block[]) => {
      calls.asks++;
      const text = content.find((b) => b.type === 'text') as { text: string };
      const image = content.find((b) => b.type === 'image') as
        { source: { data: string } } | undefined;
      const [pdf, page] = image ? pdfOf(atob(image.source.data)) : ['', ''];
      if (text.text === ANSWER_KEY_PROMPT.text) {
        if (page !== '2') return Promise.resolve({ found: false, answers: {} });
        const answers: Record<string, unknown> = {};
        for (let n = 1; n <= 50; n++) answers[n] = ((n - 1) % 5) + 1;
        return Promise.resolve({ found: true, answers: { ...answers, ...over.answers } });
      }
      if (text.text.startsWith('You are tagging')) {
        return Promise.resolve({
          tags: Array.from({ length: 50 }, (_, i) => ({
            number: i + 1,
            topic: '8.1',
            difficulty: (i % 3) + 1,
          })),
        });
      }
      const medium = text.text.includes('Tamil medium') ? 'ta' : 'si';
      return Promise.resolve(
        (over.page ?? ((_p, m, pg) => questionsPage(m, pg)))(pdf!, medium, Number(page)),
      );
    },
    topics: new Map([
      ['8.1', 'Basic concepts of current electricity'],
      ['3.3', 'Properties of waves'],
    ]),
    newId: () => `q${++id}`,
    model: 'claude-test',
  };
  return { deps, calls };
}

Deno.test(
  'a full year: 50 questions in each medium imported as drafts, with key, topic and level',
  async () => {
    const { deps, calls } = fakeDeps();
    const report = await digitiseYear(2026, deps);
    assertEquals(report.status, 'done');
    assertEquals(report.answers, 50);
    assertEquals(report.media.ta, {
      found: 50,
      imported: 50,
      ready: 0,
      alreadyThere: 0,
      problems: [],
    });
    assertEquals(report.media.si?.imported, 50);
    assertEquals(calls.imports.length, 100);
    assertEquals(calls.imports[6], {
      question_id: 'q7',
      paper_id: 'p-ta',
      number: 7,
      stem: ta(7),
      options: ['1 Ω', '2 Ω', '3 Ω', '4 Ω', '5 Ω'],
      diagram_path: null,
      correct_option: 2,
      topic: '8.1',
      difficulty: 1,
      prompt_version: EXTRACT_PROMPT.version,
      model: 'claude-test',
    });
    const si7 = calls.imports.find((a) => a.paper_id === 'p-si' && a.number === 7)!;
    assertEquals([si7.stem, si7.correct_option, si7.topic], [si(7), 2, '8.1']);
  },
);

Deno.test(
  'reading stops at Paper II, and the answer key stops once 50 answers are read',
  async () => {
    const { deps, calls } = fakeDeps();
    await digitiseYear(2026, deps);
    // key: pages 1-2 of 3; each paper: pages 1-5 (50 found); tagging once.
    assertEquals(calls.asks, 2 + 5 + 5 + 1);
  },
);

Deno.test('AC2: a diagram and a picture option are cropped, stored and linked', async () => {
  const { deps, calls } = fakeDeps({
    page: (_pdf, m, pg) => {
      const page = questionsPage(m, pg) as {
        page: string;
        questions: Array<Record<string, unknown>>;
      };
      if (pg === 1) {
        page.questions[2] = {
          number: 3,
          stem: m === 'ta' ? ta(3) : si(3),
          options: [{ text: 'A' }, { figure: BOX }, { text: 'C' }, { text: 'D' }, { text: 'E' }],
          diagram: BOX,
          continues: false,
        };
      }
      return page;
    },
  });
  await digitiseYear(2026, deps);
  const q3 = calls.imports.find((a) => a.paper_id === 'p-ta' && a.number === 3)!;
  assertEquals(q3.diagram_path, 'q3/diagram.png');
  assertEquals(q3.options[1], { image: 'q3/option-2.png' });
  assert(calls.uploads.includes('q3/diagram.png') && calls.uploads.includes('q3/option-2.png'));
  // Cut from page 1 at 200 dpi, padded: 595x842 pt → 1653x2339 px.
  assertEquals(calls.crops[0], [
    '/tmp/ta.pdf',
    1,
    200,
    boxToRect(BOX, { width: 595, height: 842 }, 200),
  ]);
});

Deno.test('a question split over two pages is joined', () => {
  const into = new Map<number, Gathered>();
  gather(
    into,
    {
      number: 12,
      stem: 'முதல் பகுதி',
      options: [{ text: 'a' }, { text: 'b' }],
      diagram: null,
      continues: true,
    },
    3,
  );
  gather(
    into,
    {
      number: 12,
      stem: 'இரண்டாம் பகுதி',
      options: [{ text: 'c' }, { text: 'd' }, { figure: BOX }],
      diagram: BOX,
      continues: false,
    },
    4,
  );
  const q = into.get(12)!;
  assertEquals(q.stem, 'முதல் பகுதி\nஇரண்டாம் பகுதி');
  assertEquals(q.options.length, 5);
  assertEquals(q.options[4], { figure: { page: 4, box: BOX } });
  assertEquals(q.diagram, { page: 4, box: BOX });
});

Deno.test('doubtful questions are left out and reported, never guessed', async () => {
  const { deps, calls } = fakeDeps({
    answers: { '32': 'ALL', '39': [1, 5], '40': [4] },
    page: (_pdf, m, pg) => {
      const page = questionsPage(m, pg) as {
        page: string;
        questions: Array<Record<string, unknown>>;
      };
      if (pg === 1) {
        page.questions[0] = { ...page.questions[0], options: opts5.slice(0, 4) }; // Q1: 4 options
        page.questions[1] = { ...page.questions[1], stem: 'Ajhf;fpy; tpir' }; // Q2: legacy font codes
        page.questions.splice(4, 1); // Q5 missing
      }
      return page;
    },
  });
  const report = await digitiseYear(2026, deps);
  assertEquals(report.disputed, [32, 39]);
  assertEquals(report.media.ta?.problems, [
    { number: 1, reason: 'options_not_5' },
    { number: 2, reason: 'wrong_script' },
    { number: 5, reason: 'not_found' },
    { number: 32, reason: 'disputed_answer' },
    { number: 39, reason: 'disputed_answer' },
  ]);
  assertEquals(report.media.ta?.imported, 45);
  assertEquals(
    calls.imports.find((a) => a.paper_id === 'p-ta' && a.number === 40)?.correct_option,
    4,
  );
});

Deno.test('re-running skips what is already imported, before cutting any picture', async () => {
  const done = Array.from({ length: 50 }, (_, i) => i + 1);
  const all = fakeDeps({ existing: { 'p-ta': done, 'p-si': done } });
  assertEquals(await digitiseYear(2026, all.deps), {
    year: 2026,
    status: 'skipped',
    reason: 'already_digitised',
    answers: 0,
    disputed: [],
    media: {},
  });
  assertEquals(all.calls.asks, 0);

  const half = fakeDeps({ existing: { 'p-ta': done } });
  const report = await digitiseYear(2026, half.deps);
  assertEquals(report.media.ta?.alreadyThere, 50);
  assertEquals(report.media.ta?.imported, 0);
  assertEquals(report.media.si?.imported, 50);
});

Deno.test('a failed import removes its pictures and is reported by code', async () => {
  const { deps, calls } = fakeDeps({
    page: (_pdf, m, pg) => {
      const page = questionsPage(m, pg) as {
        page: string;
        questions: Array<Record<string, unknown>>;
      };
      if (pg === 1) page.questions[0] = { ...page.questions[0], diagram: BOX };
      return page;
    },
    importError: (a) =>
      a.number === 1 && a.paper_id === 'p-ta'
        ? 'invalid_topic'
        : a.number === 2 && a.paper_id === 'p-ta'
          ? 'secret db host down'
          : null,
  });
  const report = await digitiseYear(2026, deps);
  assertEquals(calls.removed, ['q1/diagram.png']);
  assertEquals(report.media.ta?.problems, [
    { number: 1, reason: 'invalid_topic' },
    { number: 2, reason: 'import_failed' },
  ]);
});

Deno.test('dry run reads and checks everything but stores nothing', async () => {
  const { deps, calls } = fakeDeps();
  const report = await digitiseYear(2026, deps, { dryRun: true });
  assertEquals(report.media.ta?.ready, 50);
  assertEquals(calls.imports.length + calls.uploads.length, 0);
});

Deno.test('missing files are reported for the year', async () => {
  const noKey = fakeDeps({ papers: PAPERS.filter((p) => p.kind !== 'answers') });
  assertEquals((await digitiseYear(2026, noKey.deps)).reason, 'no_marking_scheme');
  const onlyKey = fakeDeps({ papers: PAPERS.filter((p) => p.kind === 'answers') });
  assertEquals((await digitiseYear(2026, onlyKey.deps)).reason, 'no_question_paper');
});

Deno.test('a model that fails after retries stops the run (no half-guessed year)', async () => {
  const { deps } = fakeDeps();
  deps.ask = () => Promise.reject(new Error('claude_http_401'));
  await rejects(digitiseYear(2026, deps), /claude_http_401/);
});

Deno.test('duplicates from AD-02 are ignored; the first upload is used', () => {
  const dup = {
    ...PAPERS[0]!,
    id: 'p-ta-2',
    duplicate_of: 'p-ta',
    uploaded_at: '2026-12-22T00:00:00Z',
  };
  assertEquals(pickPapers([dup, ...PAPERS]).ta?.id, 'p-ta');
});

Deno.test('answer key entries', () => {
  assertEquals(keyAnswer(3), 3);
  assertEquals(keyAnswer([4]), 4);
  assertEquals(keyAnswer([1, 5]), 'disputed_answer');
  assertEquals(keyAnswer('ALL'), 'disputed_answer');
  assertEquals(keyAnswer(undefined), 'no_answer');
});

Deno.test('the summary shows counts, left-out questions and tokens', async () => {
  const { deps } = fakeDeps({ answers: { '32': 'ALL' } });
  const report = await digitiseYear(2026, deps);
  const md = summaryMarkdown(
    [
      report,
      {
        year: 2025,
        status: 'skipped',
        reason: 'already_digitised',
        answers: 0,
        disputed: [],
        media: {},
      },
    ],
    {
      input_tokens: 1200,
      output_tokens: 300,
    },
  );
  assert(md.includes('### 2026'), md);
  assert(md.includes('Answer key: 50 of 50 read, several answers accepted for 32'), md);
  assert(md.includes('| Tamil | 50 | 49 | 0 | 0 | 1 |'), md);
  assert(md.includes('- Q32: the scheme accepts several answers'), md);
  assert(md.includes('### 2025: already done (already_digitised)'), md);
  assert(md.includes('Model tokens: 1200 in, 300 out.'), md);
});

Deno.test('a box becomes padded pixels kept on the page', () => {
  assertEquals(boxToRect({ x0: 0, y0: 0.99, x1: 0.2, y1: 1 }, { width: 72, height: 72 }, 100), {
    x: 0,
    y: 97,
    w: 22,
    h: 3,
  });
});

Deno.test('one failed year is reported and the next still runs', async () => {
  const seen: number[] = [];
  const ok = (year: number): YearReport => ({
    year,
    status: 'done',
    answers: 50,
    disputed: [],
    media: {},
  });
  const reports = await digitiseYears([2022, 2021, 2020], (y: number) => {
    seen.push(y);
    return y === 2021
      ? Promise.reject(new Error('claude_http_400: invalid_request_error: image too large'))
      : Promise.resolve(ok(y));
  });
  assertEquals(seen, [2022, 2021, 2020]);
  assertEquals(
    reports.map((r) => [r.year, r.status, r.reason]),
    [
      [2022, 'done', undefined],
      [2021, 'failed', 'claude_http_400: invalid_request_error: image too large'],
      [2020, 'done', undefined],
    ],
  );
});

Deno.test('no credit or a refused key stops the rest (they would all fail)', async () => {
  const seen: number[] = [];
  const reports = await digitiseYears([2022, 2021, 2020], (y: number) => {
    seen.push(y);
    return Promise.reject(
      new Error('claude_http_400: invalid_request_error: Your credit balance is too low'),
    );
  });
  assertEquals(seen, [2022]);
  assertEquals(reports[2]?.reason, 'not run (claude_http_400)');
  assert(
    summaryMarkdown(reports, { input_tokens: 0, output_tokens: 0 }).includes(
      '### 2021: not done (not run (claude_http_400))',
    ),
  );
});

Deno.test('pages go to the model as JPEG', async () => {
  const { deps } = fakeDeps();
  const types: string[] = [];
  const ask = deps.ask;
  deps.ask = (content) => {
    for (const b of content) if (b.type === 'image') types.push(b.source.media_type);
    return ask(content);
  };
  await digitiseYear(2026, deps);
  assert(types.length > 0 && types.every((t) => t === 'image/jpeg'));
});
