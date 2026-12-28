/**
 * ST-29 · build my model paper: tick units, a count per unit (steps of 5, minimum 5) and a
 * difficulty (1, 2, 3 or mixed). Unticking a unit removes its questions from the total.
 */
import {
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
