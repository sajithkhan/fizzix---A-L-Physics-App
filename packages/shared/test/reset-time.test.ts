import {
  freeResetDay,
  hoursUntilReset,
  nextBusinessDayStart,
  nextFreeReset,
} from '../src/index.ts';

describe('ST-59 daily reset time (Asia/Colombo midnight, used by daily limits)', () => {
  it('is the next midnight in Sri Lanka', () => {
    // 2026-11-28 17:30 in Colombo = 12:00 UTC
    const now = new Date('2026-11-28T12:00:00Z');
    expect(nextBusinessDayStart(now).toISOString()).toBe('2026-11-28T18:30:00.000Z');
  });

  it('just after midnight in Colombo it is the following midnight', () => {
    const now = new Date('2026-11-28T18:31:00Z'); // 00:01 on the 29th in Colombo
    expect(nextBusinessDayStart(now).toISOString()).toBe('2026-11-29T18:30:00.000Z');
  });

  it('exactly at midnight the reset is the next day (today has just started)', () => {
    const now = new Date('2026-11-28T18:30:00Z');
    expect(nextBusinessDayStart(now).toISOString()).toBe('2026-11-29T18:30:00.000Z');
  });

  it('hours until reset round up, never 0 before the reset', () => {
    expect(hoursUntilReset(new Date('2026-11-28T12:00:00Z'))).toBe(7); // 6.5 h → 7
    expect(hoursUntilReset(new Date('2026-11-28T18:29:30Z'))).toBe(1);
  });
});

describe('ST-43 free monthly reset (the 1st, 00:00 Sri Lanka time)', () => {
  it('is the 1st of next month at midnight in Colombo', () => {
    expect(nextFreeReset(new Date('2026-12-07T11:00:00Z')).toISOString()).toBe(
      '2026-12-31T18:30:00.000Z',
    );
    expect(freeResetDay(new Date('2026-12-07T11:00:00Z'))).toEqual({
      day: 1,
      month: 0,
      year: 2027,
    });
  });

  it('uses the Sri Lanka date: 23:59 UTC on 31 Dec is already January there', () => {
    // 2026-12-31 19:00 UTC = 2027-01-01 00:30 in Colombo → next reset is 1 Feb.
    expect(freeResetDay(new Date('2026-12-31T19:00:00Z'))).toEqual({
      day: 1,
      month: 1,
      year: 2027,
    });
    // 2026-12-31 18:00 UTC = 23:30 on 31 Dec in Colombo → 1 Jan.
    expect(freeResetDay(new Date('2026-12-31T18:00:00Z'))).toEqual({
      day: 1,
      month: 0,
      year: 2027,
    });
  });

  it('handles short months', () => {
    expect(freeResetDay(new Date('2027-02-15T06:00:00Z'))).toEqual({
      day: 1,
      month: 2,
      year: 2027,
    });
  });
});
