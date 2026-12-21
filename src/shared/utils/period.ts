import type { Period } from '@/domain/entities';

export type { Period };

export function comparePeriods(left: Period, right: Period): number {
  return left.year - right.year || left.month - right.month;
}

export function currentPeriod(): Period {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

export function dateInPeriod({ year, month }: Period, day: number): string {
  const lastDay = new Date(year, month, 0).getDate();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(Math.min(day, lastDay))}`;
}

export function defaultDateInPeriod(period: Period): string {
  const { year, month } = currentPeriod();
  const isCurrent = period.year === year && period.month === month;
  return dateInPeriod(period, isCurrent ? new Date().getDate() : 1);
}
