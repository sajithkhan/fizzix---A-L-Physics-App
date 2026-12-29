/**
 * ST-29 · build my model paper: tick units, a count per unit (steps of 5, minimum 5) and a
 * difficulty (1, 2, 3 or mixed). Unticking a unit removes its questions from the total.
 */
import {
  ModelPaperPrint,
  CreatePaperShareResponse,
  SharedPaper,
  shareToken,
  whatsAppShareUrl,
  FinishModelPaperResponse,
  SavePaperAnswerResponse,
  StartModelPaperResponse,
  formatCountdown,
  ModelPaperPreview,
  toModelPaperRequest,
  PAPER_COUNT_MIN,
  PAPER_MAX,
  PAPER_MINUTES_FULL,
  canAddToPaper,
  paperMinutes,
  PAPER_COUNT_STEP,
  PAPER_LEVELS,
  paperTotal,
  setPaperLevel,
  stepPaperCount,
  togglePaperUnit,
  type PaperPick,
} from '../src/index.ts';

const A = '10000000-0000-4000-8000-000000000001';
const B = '10000000-0000-4000-8000-000000000002';

describe('ST-29 paper builder model', () => {
  it('levels are 1, 2, 3 and mixed; counts step by 5 from 5', () => {
    expect(PAPER_LEVELS).toEqual([1, 2, 3, 'mixed']);
    expect(PAPER_COUNT_STEP).toBe(5);
    expect(PAPER_COUNT_MIN).toBe(5);
  });

  it('ticking a unit adds it with 5 questions at level 1', () => {
    expect(togglePaperUnit([], A)).toEqual([{ unitId: A, count: 5, level: 1 }]);
  });

  it('unticking a unit removes it and its questions from the total', () => {
    let picks: readonly PaperPick[] = togglePaperUnit(togglePaperUnit([], A), B);
    picks = stepPaperCount(picks, B, 1);
    expect(paperTotal(picks)).toBe(15);
    picks = togglePaperUnit(picks, B);
    expect(picks.map((p) => p.unitId)).toEqual([A]);
    expect(paperTotal(picks)).toBe(5);
  });

  it('+ and − step by 5 and never go below 5', () => {
    let picks: readonly PaperPick[] = togglePaperUnit([], A);
    picks = stepPaperCount(picks, A, 1);
    picks = stepPaperCount(picks, A, 1);
    expect(picks[0]!.count).toBe(15);
    picks = stepPaperCount(picks, A, -1);
    expect(picks[0]!.count).toBe(10);
    picks = stepPaperCount(stepPaperCount(picks, A, -1), A, -1);
    expect(picks[0]!.count).toBe(5);
  });

  it('a unit that is not ticked cannot be stepped or given a level', () => {
    const picks = togglePaperUnit([], A);
    expect(stepPaperCount(picks, B, 1)).toBe(picks);
    expect(setPaperLevel(picks, B, 2)).toBe(picks);
  });

  it('each unit keeps its own difficulty', () => {
    let picks: readonly PaperPick[] = togglePaperUnit(togglePaperUnit([], A), B);
    picks = setPaperLevel(picks, A, 'mixed');
    picks = setPaperLevel(picks, B, 3);
    expect(picks).toEqual([
      { unitId: A, count: 5, level: 'mixed' },
      { unitId: B, count: 5, level: 3 },
    ]);
  });

  it('the total is 0 with nothing ticked', () => {
    expect(paperTotal([])).toBe(0);
  });
});

/**
 * ST-30 · keep the paper at 50 MCQs or fewer: "X / 50 MCQ" and the estimated time (50 MCQs
 * = 2 hours, scaled); at 50, + and new ticks are blocked.
 */
describe('ST-30 paper limit and time', () => {
  const units = Array.from(
    { length: 12 },
    (_, i) => `10000000-0000-4000-8000-0000000001${String(i).padStart(2, '0')}`,
  );
  const fill = (n: number): readonly PaperPick[] =>
    units.slice(0, n).reduce<readonly PaperPick[]>((all, u) => togglePaperUnit(all, u), []);

  it('the real exam is 50 MCQs in 2 hours', () => {
    expect(PAPER_MAX).toBe(50);
    expect(PAPER_MINUTES_FULL).toBe(120);
  });

  it('time is scaled from 50 MCQs = 120 minutes', () => {
    expect(paperMinutes(50)).toBe(120);
    expect(paperMinutes(25)).toBe(60);
    expect(paperMinutes(5)).toBe(12);
    expect(paperMinutes(15)).toBe(36);
    expect(paperMinutes(0)).toBe(0);
  });

  it('+ is blocked once the paper is at 50', () => {
    let picks = fill(1);
    for (let i = 0; i < 20; i++) picks = stepPaperCount(picks, units[0]!, 1);
    expect(paperTotal(picks)).toBe(50);
    expect(canAddToPaper(picks)).toBe(false);
  });

  it('a new tick is blocked at 50; at 45 it still fits', () => {
    const nine = fill(9);
    expect(paperTotal(nine)).toBe(45);
    expect(canAddToPaper(nine)).toBe(true);
    const ten = togglePaperUnit(nine, units[9]!);
    expect(paperTotal(ten)).toBe(50);
    expect(togglePaperUnit(ten, units[10]!)).toBe(ten);
  });

  it('at 50 a unit can still be lowered or unticked, which frees room', () => {
    const ten = fill(10);
    const lowered = togglePaperUnit(ten, units[0]!);
    expect(paperTotal(lowered)).toBe(45);
    expect(canAddToPaper(lowered)).toBe(true);
  });
});

/**
 * ST-31 · generate and preview: the request the app sends to public.create_model_paper and
 * the preview it gets back (strict: no answer, no item ids).
 */
describe('ST-31 create_model_paper contract', () => {
  const A = '10000000-0000-4000-8000-000000000001';
  const B = '10000000-0000-4000-8000-000000000002';
  const preview = {
    set_id: '20000000-0000-4000-8000-000000000001',
    number: 3,
    total: 15,
    minutes: 36,
    premium: false,
    units: [
      { unit_id: A, requested: 10, served: 10, difficulty: 2 },
      { unit_id: B, requested: 5, served: 5, difficulty: null },
    ],
    first: { stem: 'A ball is thrown up…', options: ['1', '2', '3', '4', '5'], diagram_path: null },
  };

  it('sends each pick with mixed as null difficulty', () => {
    const picks: PaperPick[] = [
      { unitId: A, count: 10, level: 2 },
      { unitId: B, count: 5, level: 'mixed' },
    ];
    expect(toModelPaperRequest(picks)).toEqual([
      { unit_id: A, count: 10, difficulty: 2 },
      { unit_id: B, count: 5, difficulty: null },
    ]);
  });

  it('reads the preview', () => {
    const parsed = ModelPaperPreview.parse(preview);
    expect(parsed.units[1]!.difficulty).toBeNull();
    expect(parsed.first.stem).toBe('A ball is thrown up…');
  });

  it('refuses a preview that carries an answer or explanation', () => {
    expect(
      ModelPaperPreview.safeParse({ ...preview, first: { ...preview.first, correct_option: 2 } })
        .success,
    ).toBe(false);
    expect(ModelPaperPreview.safeParse({ ...preview, items: [] }).success).toBe(false);
  });
});

/** ST-32 · sitting the paper: what the app reads from start / save / finish. */
describe('ST-32 sit the paper contracts', () => {
  const ITEM = '20000000-0000-4000-8000-000000000001';
  const UNIT = '10000000-0000-4000-8000-000000000001';
  const SET = '30000000-0000-4000-8000-000000000001';
  const item = {
    item_id: ITEM,
    position: 1,
    unit_id: UNIT,
    stem: 'Q',
    options: ['1', '2', '3', '4', '5'],
    diagram_path: null,
    difficulty: 1,
    source: 'past_paper',
  };

  it('a started paper has questions without answers', () => {
    const start = {
      set_id: SET,
      time_limit_seconds: 1440,
      seconds_left: 1400,
      items: [item],
      answers: [],
    };
    expect(StartModelPaperResponse.parse(start).items[0]!.unit_id).toBe(UNIT);
    expect(
      StartModelPaperResponse.safeParse({ ...start, items: [{ ...item, correct_option: 2 }] })
        .success,
    ).toBe(false);
  });

  it('a saved answer says nothing about being right', () => {
    expect(SavePaperAnswerResponse.safeParse({ saved: true, seconds_left: 5 }).success).toBe(true);
    expect(
      SavePaperAnswerResponse.safeParse({ saved: true, seconds_left: 5, is_correct: true }).success,
    ).toBe(false);
  });

  it('the result has each answer and explanation; a blank has no selection', () => {
    const result = FinishModelPaperResponse.parse({
      set_id: SET,
      total: 1,
      answered: 0,
      score: 0,
      time_taken_seconds: 1440,
      time_limit_seconds: 1440,
      units: [{ unit_id: UNIT, total: 1, correct: 0 }],
      items: [
        {
          item_id: ITEM,
          position: 1,
          unit_id: UNIT,
          selected: null,
          is_correct: false,
          correct_option: 2,
          explanation: { theory: 'Why' },
        },
      ],
    });
    expect(result.items[0]!.selected).toBeNull();
  });

  it('formats a countdown', () => {
    expect(formatCountdown(0)).toBe('0:00');
    expect(formatCountdown(65)).toBe('1:05');
    expect(formatCountdown(7200)).toBe('2:00:00');
    expect(formatCountdown(-3)).toBe('0:00');
  });
});

describe('ST-33 share the paper', () => {
  const paper = {
    app_name: 'Fizzix',
    download_url: 'https://play.google.com/store/apps/details?id=lk.fizzix.app',
    medium: 'ta',
    total: 1,
    minutes: 2,
    units: [{ names: { ta: 'அளவீடு' }, count: 1 }],
    items: [{ position: 1, stem: 'வினா', options: ['1', '2', '3', '4', '5'], diagram_path: null }],
  };

  it('the shared page takes questions only', () => {
    expect(SharedPaper.parse(paper).items).toHaveLength(1);
    const leaked = { ...paper, items: [{ ...paper.items[0], correct_option: 2 }] };
    expect(SharedPaper.safeParse(leaked).success).toBe(false);
    expect(SharedPaper.safeParse({ ...paper, explanation: {} }).success).toBe(false);
  });

  it('the link is https and the token is 22 safe characters', () => {
    expect(CreatePaperShareResponse.safeParse({ url: 'http://x.test/p/a' }).success).toBe(false);
    expect(shareToken.safeParse('AbCdEfGhIjKlMnOpQr_-12').success).toBe(true);
    expect(shareToken.safeParse("x' or 1=1").success).toBe(false);
  });

  it('the WhatsApp link carries the message', () => {
    expect(whatsAppShareUrl('வினாத்தாள் https://a.test/p/x?y=1&z')).toBe(
      'https://wa.me/?text=' + encodeURIComponent('வினாத்தாள் https://a.test/p/x?y=1&z'),
    );
  });
});

describe('ST-34 print the paper', () => {
  const print = {
    number: 2,
    total: 1,
    minutes: 2,
    medium: 'si',
    units: [{ unit_id: '6f3b23c3-b190-5bfa-9f5a-3cb577516bfe', count: 1 }],
    items: [
      { position: 1, stem: 'ප්‍රශ්නය', options: ['1', '2', '3', '4', '5'], diagram_path: null },
    ],
  };
  it('takes questions only, never an answer', () => {
    expect(ModelPaperPrint.parse(print).number).toBe(2);
    const leaked = { ...print, items: [{ ...print.items[0], correct_option: 2 }] };
    expect(ModelPaperPrint.safeParse(leaked).success).toBe(false);
  });
});
