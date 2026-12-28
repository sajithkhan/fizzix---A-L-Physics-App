/**
 * ST-29 · build my model paper: tick units, a count per unit (steps of 5, minimum 5) and a
 * difficulty (1, 2, 3 or mixed). Unticking a unit removes its questions from the total.
 */
import {
  PAPER_COUNT_MIN,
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
