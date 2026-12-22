import { setLocale } from '@/shared/i18n';
import { afterEach, describe, expect, it } from 'vitest';
import { formatCalendarDate, monthLabel } from './calendarDate';

describe('formatCalendarDate', () => {
  it('shows the calendar day without shifting it to another time zone', () => {
    expect(formatCalendarDate('2027-03-01')).toBe('1 mar 2027');
  });

  it.each(['2026-06-32', '2026-06-05T00:00:00.000Z', 'ayer'])(
    'shows %s as it is saved when it is not a calendar date',
    (date) => {
      expect(formatCalendarDate(date)).toBe(date);
    },
  );
});

describe('monthLabel', () => {
  afterEach(() => setLocale('es'));

  it('names a month and its year in the current language', () => {
    expect(monthLabel({ year: 2027, month: 3 })).toBe('marzo de 2027');
    setLocale('en');
    expect(monthLabel({ year: 2026, month: 12 })).toBe('December 2026');
  });
});
