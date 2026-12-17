import { afterEach, describe, expect, it, vi } from 'vitest';
import { comparePeriods, currentPeriod, dateInPeriod, defaultDateInPeriod } from './period';

afterEach(() => {
  vi.useRealTimers();
});

describe('currentPeriod', () => {
  it('should return the current year and a 1-indexed month', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-15T10:00:00Z'));

    expect(currentPeriod()).toEqual({ year: 2026, month: 3 });
  });

  it('should return month 12 for December', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-12-01T00:00:00Z'));

    expect(currentPeriod()).toEqual({ year: 2025, month: 12 });
  });
});

describe('dateInPeriod', () => {
  it('should format the day as a zero-padded ISO date', () => {
    expect(dateInPeriod({ year: 2026, month: 5 }, 4)).toBe('2026-05-04');
  });

  it.each([
    [{ year: 2026, month: 6 }, '2026-06-30'],
    [{ year: 2026, month: 2 }, '2026-02-28'],
    [{ year: 2028, month: 2 }, '2028-02-29'],
    [{ year: 2026, month: 12 }, '2026-12-31'],
  ])('should clamp day 31 to the last day of %o', (period, expected) => {
    expect(dateInPeriod(period, 31)).toBe(expected);
  });
});

describe('defaultDateInPeriod', () => {
  it('should return today for the current period and the first day for any other', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 15, 12));

    expect(defaultDateInPeriod({ year: 2026, month: 6 })).toBe('2026-06-15');
    expect(defaultDateInPeriod({ year: 2026, month: 5 })).toBe('2026-05-01');
    expect(defaultDateInPeriod({ year: 2025, month: 6 })).toBe('2025-06-01');
  });
});

describe('comparePeriods', () => {
  it('should order periods by year first and then by month', () => {
    expect(comparePeriods({ year: 2025, month: 12 }, { year: 2026, month: 1 })).toBeLessThan(0);
    expect(comparePeriods({ year: 2026, month: 3 }, { year: 2026, month: 2 })).toBeGreaterThan(0);
    expect(comparePeriods({ year: 2026, month: 3 }, { year: 2026, month: 3 })).toBe(0);
  });
});
