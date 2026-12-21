import { getIntlLocale, getLocale } from '@/shared/i18n';

export function formatCalendarDate(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return date;
  return new Intl.DateTimeFormat(getIntlLocale(getLocale()), {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(day);
}
