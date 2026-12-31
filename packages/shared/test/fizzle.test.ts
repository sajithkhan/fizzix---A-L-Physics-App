import { FizzleResponse, FizzleSharePage, fizzleSeconds, fizzleShareText } from '../src/index.ts';

const week = Array.from({ length: 7 }, (_, i) => ({ day: `2026-12-2${i + 3}`, correct: null }));
const base = {
  day: '2026-12-31',
  seconds: 60,
  streak: 3,
  week,
  day_number: 47,
  medium: 'ta',
  unit: { id: '11111111-1111-4111-8111-111111111111', position: 2, name: 'இயக்கவியல்' },
};
const item = {
  item_id: '22222222-2222-4222-8222-222222222222',
  position: 1,
  stem: 'A tuk-tuk stops in 2 s.',
  options: ['1', '2', '3', '4', '5'],
  diagram_path: null,
  difficulty: 1,
  source: 'past_paper',
};

describe('ST-60 Fizzle contract', () => {
  it('reads every state the server sends', () => {
    expect(
      FizzleResponse.parse({ state: 'none', day: '2026-12-31', seconds: 60, streak: 0, week })
        .state,
    ).toBe('none');
    expect(
      FizzleResponse.parse({ ...base, state: 'new', seconds_left: null, item: null, result: null })
        .state,
    ).toBe('new');
    expect(
      FizzleResponse.parse({ ...base, state: 'playing', seconds_left: 48, item, result: null })
        .state,
    ).toBe('playing');
    const done = FizzleResponse.parse({
      ...base,
      state: 'done',
      seconds_left: null,
      item,
      result: {
        is_correct: true,
        timed_out: false,
        selected: 2,
        time_ms: 12345,
        top_percent: 8,
        correct_option: 2,
        explanation: { theory: 'v = u + at' },
      },
    });
    expect(done.state === 'done' && done.result?.top_percent).toBe(8);
  });

  it('refuses a question that carries its answer', () => {
    expect(
      FizzleResponse.safeParse({
        ...base,
        state: 'playing',
        seconds_left: 48,
        item: { ...item, correct_option: 2 },
        result: null,
      }).success,
    ).toBe(false);
  });

  it('rounds a time to whole seconds', () => {
    expect(fizzleSeconds(12499)).toBe(12);
    expect(fizzleSeconds(-5)).toBe(0);
  });
});

describe('ST-61 sharing a Fizzle result', () => {
  const labels = {
    title: (day: number) => `Fizzle Day ${day}`,
    late: "Time's up",
    top: (p: number) => `Top ${p}%`,
    beatMe: 'Can you beat me?',
  };
  const url = 'https://share.example.test/f/AbCdEfGhIjKlMnOpQr_-12';

  it('says the day, right or wrong, the time and the place, and nothing of the question', () => {
    expect(
      fizzleShareText(
        { day_number: 47, is_correct: true, timed_out: false, seconds: 12, top_percent: 8 },
        url,
        labels,
      ),
    ).toBe(`Fizzle Day 47\n✅ 12 s · Top 8%\nCan you beat me?\n${url}`);
    expect(
      fizzleShareText(
        { day_number: 3, is_correct: false, timed_out: false, seconds: 40, top_percent: null },
        url,
        labels,
      ),
    ).toBe(`Fizzle Day 3\n❌ 40 s\nCan you beat me?\n${url}`);
    expect(
      fizzleShareText(
        { day_number: 3, is_correct: false, timed_out: true, seconds: 60, top_percent: null },
        url,
        labels,
      ),
    ).toBe(`Fizzle Day 3\n❌ Time's up\nCan you beat me?\n${url}`);
  });

  it('a shared page carries no question or answer', () => {
    const open = {
      status: 'open',
      app_name: 'Fizzix',
      download_url: null,
      sender: 'Kavi',
      day_number: 47,
      medium: 'ta',
      is_correct: true,
      timed_out: false,
      seconds: 12,
      top_percent: 8,
      today: true,
    };
    expect(FizzleSharePage.parse(open).status).toBe('open');
    expect(FizzleSharePage.safeParse({ ...open, correct_option: 2 }).success).toBe(false);
    expect(
      FizzleSharePage.parse({ status: 'unknown', app_name: 'Fizzix', download_url: null }).status,
    ).toBe('unknown');
  });
});
