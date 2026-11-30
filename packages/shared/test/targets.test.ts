import {
  TARGET_DEFAULT,
  TARGET_MAX,
  TARGET_MIN,
  TARGET_STEP,
  isValidTarget,
  parseMyTargets,
  stepTarget,
  todayTotals,
  parseStreak,
  STREAK_MIN_PER_DAY,
  unitName,
} from '../src/index.ts';

describe('ST-08 daily target rules', () => {
  it('match the database check: 5–200 in steps of 5, default 10', () => {
    expect([TARGET_MIN, TARGET_MAX, TARGET_STEP, TARGET_DEFAULT]).toEqual([5, 200, 5, 10]);
    expect([5, 10, 200].every(isValidTarget)).toBe(true);
    expect([0, 4, 12, 205, 7.5, Number.NaN].some(isValidTarget)).toBe(false);
  });

  it('steps by 5 and stops at the limits', () => {
    expect(stepTarget(10, 1)).toBe(15);
    expect(stepTarget(10, -1)).toBe(5);
    expect(stepTarget(5, -1)).toBe(5);
    expect(stepTarget(200, 1)).toBe(200);
  });
});

describe('my_targets rows', () => {
  const row = {
    unit_id: '0b6e7c9a-1f2d-4e5a-8b9c-0d1e2f3a4b5c',
    unit_position: 2,
    names: { en: 'Mechanics', ta: 'பொறிமுறை', si: 'යාන්ත්‍ර විද්‍යාව' },
    daily_target: 10,
    done_today: 3,
  };

  it('parses valid rows into the app shape', () => {
    expect(parseMyTargets([row])).toEqual([
      { unitId: row.unit_id, position: 2, names: row.names, target: 10, done: 3 },
    ]);
  });

  it('drops malformed rows instead of crashing the home screen', () => {
    expect(parseMyTargets([row, { unit_id: 'x' }, null])).toHaveLength(1);
    expect(parseMyTargets('nope')).toEqual([]);
  });

  it('names a unit in the student medium, falling back to English, then the position', () => {
    expect(unitName(row.names, 'si')).toBe('යාන්ත්‍ර විද්‍යාව');
    expect(unitName({ en: 'Mechanics' }, 'ta')).toBe('Mechanics');
    expect(unitName({}, 'ta', 2)).toBe('Unit 2');
  });
});

describe("ST-09 today's total", () => {
  it('adds up done and targets across units, e.g. 15 / 50', () => {
    expect(
      todayTotals([
        { done: 6, target: 10 },
        { done: 9, target: 40 },
      ]),
    ).toEqual({ done: 15, total: 50, percent: 30 });
  });

  it('caps progress at 100% but keeps every answer in the count', () => {
    expect(todayTotals([{ done: 25, target: 20 }])).toEqual({ done: 25, total: 20, percent: 100 });
  });

  it('is zero with no units', () => {
    expect(todayTotals([])).toEqual({ done: 0, total: 0, percent: 0 });
  });
});

describe('ST-12 streak', () => {
  it('a day counts with 5 MCQs, matching the server', () => {
    expect(STREAK_MIN_PER_DAY).toBe(5);
  });

  it('reads the server value, treating anything odd as no streak', () => {
    expect(parseStreak(7)).toBe(7);
    expect([null, -1, 2.5, '3'].map(parseStreak)).toEqual([0, 0, 0, 0]);
  });
});
