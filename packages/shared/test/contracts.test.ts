import {
  GetPracticeSetRequest,
  GetPracticeSetResponse,
  ReportErrorRequest,
  SubmitAnswerRequest,
  SubmitAnswerResponse,
  toErrorCode,
  ERROR_CODES,
  ERROR_STATUS,
  businessDate,
  maskPhone,
  ServedItem,
  Explanation,
  ReportErrorResponse,
  optionText,
  questionImagePaths,
} from '../src/index.ts';

const ID = '11111111-1111-4111-8111-111111111111';

const servedItem = {
  item_id: ID,
  position: 1,
  stem: 'A ball is thrown up at 20 m/s. Maximum height?',
  options: ['10 m', '20 m', '40 m', '2 m', '200 m'],
  diagram_path: null,
  difficulty: 1,
  source: 'past_paper',
};

describe('GetPracticeSetRequest', () => {
  it('defaults size to 10', () => {
    expect(GetPracticeSetRequest.parse({ unit_id: ID }).size).toBe(10);
  });

  it.each([0, 51, 2.5])('rejects size %p', (size) => {
    expect(GetPracticeSetRequest.safeParse({ unit_id: ID, size }).success).toBe(false);
  });

  it('rejects unknown fields so clients cannot smuggle flags', () => {
    expect(GetPracticeSetRequest.safeParse({ unit_id: ID, premium: true }).success).toBe(false);
  });
});

describe('ST-17 explanation', () => {
  it('carries theory, key formula and numbered steps, all optional', () => {
    const full = { theory: 'At the top v = 0.', formula: 'v² = u² − 2gs', steps: ['a', 'b'] };
    expect(Explanation.parse(full)).toEqual(full);
    expect(Explanation.parse({})).toEqual({});
    expect(Explanation.safeParse({ formula: 3 }).success).toBe(false);
  });
});

describe('ST-19 what if', () => {
  it('is keyed by option number, one change per wrong option', () => {
    const what_if = { '1': 'If u were 14 m s⁻¹', '3': 'If u were 28 m s⁻¹' };
    expect(Explanation.parse({ what_if }).what_if).toEqual(what_if);
    expect(Explanation.safeParse({ what_if: ['a list'] }).success).toBe(false);
  });
});

describe('ST-21 report an error', () => {
  it('takes one of three reasons and an optional note up to 500 characters', () => {
    expect(ReportErrorRequest.safeParse({ item_id: ID, reason: 'wrong_answer' }).success).toBe(
      true,
    );
    expect(ReportErrorRequest.safeParse({ item_id: ID, reason: 'typo' }).success).toBe(false);
    expect(
      ReportErrorRequest.safeParse({ item_id: ID, reason: 'other', note: 'x'.repeat(501) }).success,
    ).toBe(false);
  });
  it('the reply says whether it was already reported', () => {
    expect(ReportErrorResponse.parse({ report_id: ID, already_reported: true })).toEqual({
      report_id: ID,
      already_reported: true,
    });
    expect(ReportErrorResponse.safeParse({ report_id: ID }).success).toBe(false);
  });
});

describe('ST-15 question tags', () => {
  it('each served question says where it comes from', () => {
    expect(ServedItem.parse(servedItem).source).toBe('past_paper');
    expect(ServedItem.safeParse({ ...servedItem, source: 'ai_variant' }).success).toBe(true);
    expect(ServedItem.safeParse({ ...servedItem, source: 'teacher' }).success).toBe(false);
    const { source: _source, ...withoutSource } = servedItem;
    expect(ServedItem.safeParse(withoutSource).success).toBe(false);
  });
});

describe('AD-03 · pictures in questions', () => {
  const QID = '22222222-2222-4222-8222-222222222222';

  it('accepts a cropped diagram in the question folder', () => {
    const item = { ...servedItem, diagram_path: `${QID}/diagram.png` };
    expect(ServedItem.safeParse(item).success).toBe(true);
  });

  it('accepts picture options next to text options', () => {
    const options = [
      'A',
      { image: `${QID}/option-2.png` },
      'C',
      'D',
      { image: `${QID}/option-5.webp` },
    ];
    const parsed = ServedItem.parse({ ...servedItem, options });
    expect(parsed.options[1]).toEqual({ image: `${QID}/option-2.png` });
  });

  it.each([
    '../secret.png',
    'https://evil.example/x.png',
    `${QID}/diagram.gif`,
    `${QID}/sub/diagram.png`,
  ])('rejects a picture path %p', (path) => {
    expect(ServedItem.safeParse({ ...servedItem, diagram_path: path }).success).toBe(false);
    const options = ['A', { image: path }, 'C', 'D', 'E'];
    expect(ServedItem.safeParse({ ...servedItem, options }).success).toBe(false);
  });

  it('rejects an empty option and extra keys on a picture option', () => {
    expect(ServedItem.safeParse({ ...servedItem, options: ['', 'b', 'c', 'd', 'e'] }).success).toBe(
      false,
    );
    const options = ['A', { image: `${QID}/option-2.png`, answer: true }, 'C', 'D', 'E'];
    expect(ServedItem.safeParse({ ...servedItem, options }).success).toBe(false);
  });

  it('optionText gives the text, or nothing for a picture', () => {
    expect(optionText('20 m')).toBe('20 m');
    expect(optionText({ image: `${QID}/option-2.png` })).toBeNull();
    expect(
      questionImagePaths({
        ...servedItem,
        diagram_path: `${QID}/diagram.png`,
        options: ['A', { image: `${QID}/option-2.png` }, 'C', 'D', 'E'],
      }),
    ).toEqual([`${QID}/diagram.png`, `${QID}/option-2.png`]);
  });
});

describe('GetPracticeSetResponse', () => {
  it('accepts a served set without answers', () => {
    const parsed = GetPracticeSetResponse.parse({
      set_id: ID,
      premium: false,
      items: [servedItem],
    });
    expect(parsed.items).toHaveLength(1);
  });

  it('fails if an answer leaks into a served item', () => {
    const leaked = { ...servedItem, correct_option: 2 };
    expect(
      GetPracticeSetResponse.safeParse({ set_id: ID, premium: false, items: [leaked] }).success,
    ).toBe(false);
  });

  it('requires exactly five options', () => {
    const four = { ...servedItem, options: ['a', 'b', 'c', 'd'] };
    expect(
      GetPracticeSetResponse.safeParse({ set_id: ID, premium: false, items: [four] }).success,
    ).toBe(false);
  });
});

describe('SubmitAnswerRequest / Response', () => {
  it.each([0, 6, 1.5])('rejects option %p', (selected) => {
    expect(SubmitAnswerRequest.safeParse({ item_id: ID, selected }).success).toBe(false);
  });

  it('accepts a graded answer', () => {
    const r = SubmitAnswerResponse.parse({
      is_correct: false,
      correct_option: 2,
      explanation: { theory: 'v² = u² − 2gs' },
    });
    expect(r.correct_option).toBe(2);
  });
});

describe('ReportErrorRequest', () => {
  it('limits note length', () => {
    expect(
      ReportErrorRequest.safeParse({ item_id: ID, reason: 'other', note: 'x'.repeat(501) }).success,
    ).toBe(false);
  });
});

describe('error codes', () => {
  it('passes through known codes raised by SQL functions', () => {
    expect(toErrorCode({ message: 'free_limit_reached' })).toBe('free_limit_reached');
  });

  it('hides anything else behind internal', () => {
    expect(
      toErrorCode({ message: 'duplicate key value violates unique constraint "attempts_pkey"' }),
    ).toBe('internal');
    expect(toErrorCode(null)).toBe('internal');
  });

  it('gives every code an HTTP status', () => {
    for (const code of ERROR_CODES) expect(ERROR_STATUS[code]).toBeGreaterThanOrEqual(400);
  });
});

describe('locale helpers', () => {
  it('uses the Colombo business day (UTC+5:30)', () => {
    expect(businessDate(new Date('2026-11-24T18:29:00Z'))).toBe('2026-11-24');
    expect(businessDate(new Date('2026-11-24T18:31:00Z'))).toBe('2026-11-25');
  });

  it('masks phone numbers', () => {
    expect(maskPhone('+94771234567')).toBe('+94*******67');
    expect(maskPhone('0771234567')).toBe('*******67');
    expect(maskPhone('123')).toBe('***');
  });
});
