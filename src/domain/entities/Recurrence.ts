import type { Period } from './CalendarDate';
import type { CategoryId } from './Category';
import type { GroupType } from './Group';

export interface Cadence {
  start: Period;
  intervalMonths: number;
}

export interface RecurringExpense {
  id: string;
  group: GroupType;
  categoryId: CategoryId;
  amount: number;
  description: string;
  intervalMonths: number;
  nextDate: string;
}

function monthsBetween(from: Period, to: Period): number {
  return (to.year - from.year) * 12 + to.month - from.month;
}

export function canRepeatEvery(months: number): boolean {
  return Number.isInteger(months) && months >= 1;
}

export function isRepeatInterval(value: unknown): value is number {
  return typeof value === 'number' && canRepeatEvery(value) && value > 1;
}

export function occursIn({ start, intervalMonths }: Cadence, period: Period): boolean {
  const elapsed = monthsBetween(start, period);
  return elapsed >= 0 && elapsed % intervalMonths === 0;
}

export function occurrenceAt({ start, intervalMonths }: Cadence, index: number): Period {
  const months = start.month - 1 + index * intervalMonths;
  return { year: start.year + Math.floor(months / 12), month: (months % 12) + 1 };
}

export function isSameCadence(left: Cadence, right: Cadence): boolean {
  return (
    left.intervalMonths === right.intervalMonths &&
    monthsBetween(left.start, right.start) % left.intervalMonths === 0
  );
}
