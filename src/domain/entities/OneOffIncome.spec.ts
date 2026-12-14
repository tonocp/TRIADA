import { describe, expect, it } from 'vitest';
import {
  incomePeriod,
  isValidOneOffIncomeFields,
  oneOffIncomeShares,
  type OneOffIncome,
} from './OneOffIncome';

const entry = (amount: number, split: OneOffIncome['split']): OneOffIncome => ({
  id: String(amount),
  budgetMonthId: 'm',
  date: '2026-06-01',
  amount,
  description: 'x',
  split,
});

describe('one-off income domain helpers', () => {
  it('validates the stored fields of a one-off income', () => {
    const valid = { date: '2026-06-15', amount: 100, description: 'PC' };
    expect(isValidOneOffIncomeFields(valid)).toBe(true);
    for (const invalid of [
      { date: 20260615 },
      { date: '2026-02-30' },
      { amount: '100' },
      { amount: 1.5 },
      { amount: 0 },
      { description: 1 },
      { description: '  ' },
    ]) {
      expect(isValidOneOffIncomeFields({ ...valid, ...invalid })).toBe(false);
    }
  });

  it('derives the budget period from an ISO date', () => {
    expect(incomePeriod('2026-07-01')).toEqual({ year: 2026, month: 7 });
  });

  it('adds the per-group shares of every income', () => {
    expect(oneOffIncomeShares([])).toEqual({ needs: 0, wants: 0, savings: 0 });
    expect(
      oneOffIncomeShares([
        entry(100, { needs: 50, wants: 30, savings: 20 }),
        entry(1_000, { needs: 0, wants: 0, savings: 100 }),
      ]),
    ).toEqual({ needs: 50, wants: 30, savings: 1_020 });
  });
});
