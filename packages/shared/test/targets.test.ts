import {
  TARGET_DEFAULT,
  TARGET_MAX,
  TARGET_MIN,
  TARGET_STEP,
  isValidTarget,
  parseMyTargets,
  stepTarget,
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
