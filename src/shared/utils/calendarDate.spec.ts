import { describe, expect, it } from 'vitest';
import { formatCalendarDate } from './calendarDate';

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
