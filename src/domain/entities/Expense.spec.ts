import { describe, expect, it } from 'vitest';
import { isMonthlyRecurring, isPeriodicPayment, type Expense } from './Expense';

const expense = (changes: Partial<Expense>): Expense => ({
  id: 'expense',
  budgetMonthId: 'month',
  group: 'needs',
  categoryId: 'housing',
  amount: 1_000,
  description: '',
  date: '2026-03-10',
  recurringRuleId: null,
  createdAt: '',
  updatedAt: '',
  ...changes,
});

describe('series kinds', () => {
  it('tells a monthly recurring expense from a one-off or periodic one', () => {
    expect(isMonthlyRecurring(expense({ recurringRuleId: 'rule' }))).toBe(true);
    expect(isMonthlyRecurring(expense({}))).toBe(false);
    expect(isMonthlyRecurring(expense({ recurringRuleId: 'rule', repeatMonths: 12 }))).toBe(false);
  });

  it('only treats a dated payment of a periodic series as periodic', () => {
    expect(isPeriodicPayment(expense({ recurringRuleId: 'rule', repeatMonths: 6 }))).toBe(true);
    expect(isPeriodicPayment(expense({ repeatMonths: 6, date: undefined }))).toBe(false);
    expect(isPeriodicPayment(expense({ recurringRuleId: 'rule' }))).toBe(false);
    expect(isPeriodicPayment(null)).toBe(false);
  });
});
