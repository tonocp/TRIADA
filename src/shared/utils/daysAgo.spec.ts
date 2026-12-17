import { describe, expect, it } from 'vitest';
import { formatDaysAgo } from './daysAgo';

describe('formatDaysAgo', () => {
  const now = new Date(2026, 5, 15, 9).getTime();

  it('counts calendar days rather than blocks of 24 hours', () => {
    expect(formatDaysAgo(new Date(2026, 5, 15, 0, 5).getTime(), 'es', now)).toBe('hoy');
    expect(formatDaysAgo(new Date(2026, 5, 14, 23, 50).getTime(), 'es', now)).toBe('ayer');
    expect(formatDaysAgo(new Date(2026, 5, 3, 12).getTime(), 'es', now)).toBe('hace 12 días');
    expect(formatDaysAgo(new Date(2026, 5, 3, 12).getTime(), 'en', now)).toBe('12 days ago');
  });

  it('is not thrown off by the clock change', () => {
    const afterChange = new Date(2026, 2, 30, 0, 30).getTime();

    expect(formatDaysAgo(new Date(2026, 2, 28, 12).getTime(), 'es', afterChange)).toBe('anteayer');
  });

  it('treats a date in the future as today', () => {
    expect(formatDaysAgo(new Date(2026, 5, 20).getTime(), 'es', now)).toBe('hoy');
  });
});
