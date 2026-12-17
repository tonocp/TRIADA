import { describe, expect, it } from 'vitest';
import { isCalendarDate, periodOfDate } from './CalendarDate';

describe('calendar date helpers', () => {
  it('accepts only real dates in ISO format', () => {
    expect(isCalendarDate('2028-02-29')).toBe(true);
    for (const invalid of ['', '2026-02-30', '2026-13-01', '2026-6-1', '15/06/2026']) {
      expect(isCalendarDate(invalid)).toBe(false);
    }
  });

  it('rejects years that are still being typed', () => {
    for (const partial of ['0002-06-15', '0026-06-15', '0202-06-15']) {
      expect(isCalendarDate(partial)).toBe(false);
    }
  });

  it('derives the budget period from an ISO date', () => {
    expect(periodOfDate('2026-07-01')).toEqual({ year: 2026, month: 7 });
  });
});
