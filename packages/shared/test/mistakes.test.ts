import { MyMistakes, ReviewSet, daysFrom } from '../src/index.ts';

const ITEM = '11111111-1111-4111-8111-111111111111';
const served = {
  item_id: ITEM,
  position: 1,
  stem: 'Question',
  options: ['1', '2', '3', '4', '5'],
  diagram_path: null,
  difficulty: 1,
  source: 'past_paper',
};

describe('ST-68 review my mistakes', () => {
  const mine = {
    today: '2027-01-01',
    learned_after: 3,
    set_size: 10,
    due: 1,
    waiting: 2,
    learned: 5,
    items: [
      {
        unit: { ta: 'பொறிமுறை' },
        unit_position: 2,
        stem: 'A ball is thrown up…',
        step: 1,
        wrong_at: '2026-12-31T10:00:00Z',
        wrong_again: false,
      },
    ],
    upcoming: [{ day: '2027-01-02', count: 2 }],
  };

  it('parses My mistakes', () => {
    expect(MyMistakes.parse(mine).due).toBe(1);
  });

  it('refuses an answer leaking into a mistake or a review item', () => {
    const leak = { ...mine, items: [{ ...mine.items[0], correct_option: 2 }] };
    expect(MyMistakes.safeParse(leak).success).toBe(false);
    const set = {
      set_id: ITEM,
      premium: false,
      items: [{ ...served, explanation: {} }],
      units: [{ item_id: ITEM, names: { ta: 'அலகு' }, position: 1 }],
    };
    expect(ReviewSet.safeParse(set).success).toBe(false);
    expect(ReviewSet.safeParse({ ...set, items: [served] }).success).toBe(true);
  });

  it('counts days between Sri Lanka dates', () => {
    expect(daysFrom('2027-01-01', '2027-01-02')).toBe(1);
    expect(daysFrom('2026-12-30', '2027-01-06')).toBe(7);
  });
});
