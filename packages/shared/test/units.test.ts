import {
  DIFFICULTIES,
  GetPracticeSetRequest,
  completionPercent,
  matchesUnitSearch,
  parseMyUnits,
} from '../src/index.ts';

const row = {
  unit_id: '10000000-0000-4000-8000-000000000001',
  unit_position: 8,
  names: { en: 'Current Electricity', ta: 'ஓட்ட மின்னியல்', si: 'ධාරා විද්‍යුතය' },
  topics: [
    { en: "Ohm's law", ta: 'ஓமின் விதி' },
    { en: 'Resistance', ta: 'மின்தடை' },
  ],
  questions: 40,
  done: 13,
};

describe('ST-14 units from my_units()', () => {
  it('parses rows and drops malformed ones', () => {
    const units = parseMyUnits([row, { ...row, unit_id: 'nope' }, null]);
    expect(units).toEqual([
      {
        unitId: row.unit_id,
        position: 8,
        names: row.names,
        topics: row.topics,
        questions: 40,
        done: 13,
      },
    ]);
    expect(parseMyUnits('x')).toEqual([]);
  });

  it('completion % is answered / questions, rounded down, 0 with no questions', () => {
    expect(completionPercent({ questions: 40, done: 13 })).toBe(32);
    expect(completionPercent({ questions: 3, done: 2 })).toBe(66);
    expect(completionPercent({ questions: 3, done: 3 })).toBe(100);
    expect(completionPercent({ questions: 0, done: 0 })).toBe(0);
  });
});

describe('ST-14 search by unit or topic name', () => {
  const [unit] = parseMyUnits([row]);
  it('matches the unit name in my medium or English, anywhere, any case', () => {
    expect(matchesUnitSearch(unit!, 'மின்னியல்', 'ta')).toBe(true);
    expect(matchesUnitSearch(unit!, '  current ', 'ta')).toBe(true);
    expect(matchesUnitSearch(unit!, 'ELECTRIC', 'si')).toBe(true);
    expect(matchesUnitSearch(unit!, 'ධාරා', 'si')).toBe(true);
  });
  it('matches a topic name', () => {
    expect(matchesUnitSearch(unit!, 'மின்தடை', 'ta')).toBe(true);
    expect(matchesUnitSearch(unit!, "ohm's", 'ta')).toBe(true);
  });
  it('does not match the other medium, or nothing', () => {
    expect(matchesUnitSearch(unit!, 'ධාරා', 'ta')).toBe(false);
    expect(matchesUnitSearch(unit!, 'gravity', 'ta')).toBe(false);
  });
  it('an empty query matches everything', () => {
    expect(matchesUnitSearch(unit!, '   ', 'ta')).toBe(true);
  });
});

describe('ST-14 practice set request', () => {
  it('takes an optional difficulty of 1, 2 or 3', () => {
    expect(DIFFICULTIES).toEqual([1, 2, 3]);
    expect(GetPracticeSetRequest.parse({ unit_id: row.unit_id, difficulty: 2 })).toEqual({
      unit_id: row.unit_id,
      size: 10,
      difficulty: 2,
    });
    expect(GetPracticeSetRequest.safeParse({ unit_id: row.unit_id, difficulty: 4 }).success).toBe(
      false,
    );
  });
});
