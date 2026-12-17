import { describe, expect, it } from 'vitest';
import {
  findExtensionSource,
  recurringToCopy,
  type RecurringExpenseTemplate,
} from './BudgetExtension';
import { DEFAULT_GROUP_SPLIT } from './BudgetSplit';
import type { BudgetYear } from './BudgetYear';

const budget = (year: number): BudgetYear => ({
  id: String(year),
  year,
  monthlyIncome: 0,
  currency: 'EUR',
  split: DEFAULT_GROUP_SPLIT,
  createdAt: '',
  updatedAt: '',
});
const month = (year: number, number: number, monthlyIncome: number) => ({
  budgetYearId: String(year),
  year,
  month: number,
  monthlyIncome,
});
const template = (amount: number, description = ''): RecurringExpenseTemplate => ({
  group: 'needs',
  categoryId: 'housing',
  amount,
  description,
  day: 1,
});

describe('findExtensionSource', () => {
  const years = [budget(2025), budget(2026), budget(2027)];

  it('takes the last income of the closest earlier year that has one', () => {
    const months = [month(2025, 12, 900), month(2026, 1, 1_000), month(2026, 11, 1_200)];

    expect(findExtensionSource(2028, years, [...months, month(2027, 1, 0)])).toEqual({
      source: years[1],
      monthlyIncome: 1_200,
    });
  });

  it('offers nothing to a year with income or without an earlier budget', () => {
    expect(
      findExtensionSource(2027, years, [month(2026, 1, 1_000), month(2027, 3, 1_000)]),
    ).toBeNull();
    expect(findExtensionSource(2025, years, [month(2026, 1, 1_000)])).toBeNull();
    expect(findExtensionSource(2031, years, [month(2030, 1, 1_000)])).toBeNull();
  });
});

describe('recurringToCopy', () => {
  it('pairs look-alike series one to one, equal amounts first', () => {
    const source = [template(1_500), template(1_000)];

    expect(recurringToCopy(source, [template(1_000)])).toEqual([template(1_500)]);
    expect(recurringToCopy(source, [template(1_000), template(1_700)])).toEqual([]);
  });

  it('copies series that differ in their description', () => {
    const source = [template(1_000, 'Luz')];

    expect(recurringToCopy(source, [template(1_000, 'Agua')])).toEqual(source);
  });
});
