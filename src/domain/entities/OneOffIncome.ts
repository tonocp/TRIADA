import type { BudgetSplit } from './BudgetSplit';
import { isCalendarDate } from './CalendarDate';
import { GROUP_ORDER } from './Group';

export interface OneOffIncome {
  id: string;
  budgetMonthId: string;
  date: string;
  amount: number;
  description: string;
  split: BudgetSplit;
}

type OneOffIncomeFields = Pick<OneOffIncome, 'date' | 'amount' | 'description'>;

export type SaveOneOffIncomeInput = OneOffIncomeFields & { id?: string; split?: BudgetSplit };

export function isValidOneOffIncomeFields(fields: {
  [Key in keyof OneOffIncomeFields]: unknown;
}): fields is OneOffIncomeFields {
  return (
    typeof fields.date === 'string' &&
    isCalendarDate(fields.date) &&
    typeof fields.amount === 'number' &&
    Number.isSafeInteger(fields.amount) &&
    fields.amount > 0 &&
    typeof fields.description === 'string' &&
    !!fields.description.trim()
  );
}

export function splitOneOffIncome(amount: number, split: BudgetSplit): BudgetSplit {
  const allocations = { needs: 0, wants: 0, savings: 0 };
  const whole = Math.floor(amount / 100);
  const cents = amount % 100;
  let remainder = amount;
  for (const group of GROUP_ORDER) {
    allocations[group] = whole * split[group] + Math.floor((cents * split[group]) / 100);
    remainder -= allocations[group];
  }
  // Give leftover cents to the largest fractional shares, breaking ties in group order.
  const ranked = [...GROUP_ORDER].sort(
    (a, b) => ((cents * split[b]) % 100) - ((cents * split[a]) % 100),
  );
  for (const group of ranked.slice(0, remainder)) allocations[group]++;
  return allocations;
}

export function oneOffIncomeShares(entries: readonly OneOffIncome[]): BudgetSplit {
  const totals = { needs: 0, wants: 0, savings: 0 };
  for (const entry of entries) {
    const shares = splitOneOffIncome(entry.amount, entry.split);
    for (const group of GROUP_ORDER) totals[group] += shares[group];
  }
  return totals;
}

export function totalOneOffIncome(entries: readonly OneOffIncome[] = []): number {
  return entries.reduce((sum, entry) => sum + entry.amount, 0);
}
