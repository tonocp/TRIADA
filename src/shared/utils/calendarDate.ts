import type { Period } from '@/domain/entities';
import { getIntlLocale, getLocale } from '@/shared/i18n';

function format(date: Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(getIntlLocale(getLocale()), options).format(date);
}

export function formatCalendarDate(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return date;
  return format(day, { dateStyle: 'medium', timeZone: 'UTC' });
}

export function monthLabel({ year, month }: Period): string {
  return format(new Date(year, month - 1, 1), { month: 'long', year: 'numeric' });
}
