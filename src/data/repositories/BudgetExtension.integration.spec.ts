import type { BudgetMonth, BudgetYear, Expense } from '@/domain/entities';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  addExpense,
  createBudgetAllocation,
  createBudgetMonth,
  createBudgetYear,
  createYearWithAllocations,
  deleteExpense,
  ensureBudgetForMovement,
  extendBudget,
  getBudgetExtension,
  getBudgetMonth,
  getBudgetYearByYear,
  getExpensesByYear,
  updateExpense,
  updateMonthlyIncomeFromMonth,
} from './BudgetRepository';
import { abortOnWrite, closeFakeDatabase, openFakeDatabase } from './testSupport';

const split = { needs: 60, wants: 20, savings: 20 };

describe('extending a budget to another year', () => {
  let source: BudgetYear;
  let months: BudgetMonth[];
  let rent: Expense;

  function addRecurring(month: number, amount: number, description: string): Promise<Expense> {
    return addExpense({
      budgetMonthId: months[month - 1]!.id,
      group: 'needs',
      categoryId: 'housing',
      amount,
      description,
      date: `2026-${String(month).padStart(2, '0')}-31`,
      isRecurring: true,
    });
  }

  async function december(): Promise<Expense> {
    const expenses = await getExpensesByYear(source.id);
    return expenses.find((item) => item.budgetMonthId === months[11]!.id)!;
  }

  async function read(year: number, month: number): Promise<BudgetMonth> {
    return (await getBudgetMonth((await getBudgetYearByYear(year))!.id, month))!;
  }

  beforeEach(async () => {
    openFakeDatabase();
    ({ budgetYear: source, months } = await createYearWithAllocations(100_000, 2026, 'USD', split));
    rent = await addRecurring(1, 5_000, 'Alquiler');
  });

  afterEach(closeFakeDatabase);

  it('copies the latest income, the settings and the recurring expenses to every month', async () => {
    await updateMonthlyIncomeFromMonth({
      budgetYearId: source.id,
      fromMonth: 10,
      monthlyIncome: 200_000,
      split,
    });

    const extension = await getBudgetExtension(2027);
    expect(extension).toMatchObject({ source: { id: source.id }, monthlyIncome: 200_000 });
    await extendBudget(2027, { monthlyIncome: 210_000, includeRecurring: true });

    const target = await getBudgetYearByYear(2027);
    expect(target).toMatchObject({ currency: 'USD', split, monthlyIncome: 210_000 });
    for (let month = 1; month <= 12; month++) {
      expect(await read(2027, month)).toMatchObject({
        monthlyIncome: 210_000,
        allocations: [
          { group: 'needs', allocated: 126_000, spent: 5_000 },
          { group: 'wants', allocated: 42_000, spent: 0 },
          { group: 'savings', allocated: 42_000, spent: 0 },
        ],
      });
    }
    const dates = (await getExpensesByYear(target!.id)).map((item) => item.date).sort();
    expect(dates.slice(0, 3)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
    expect(await getBudgetExtension(2027)).toBeNull();
  });

  it('starts an independent series that can be ended without touching the previous year', async () => {
    await extendBudget(2027, { monthlyIncome: 100_000, includeRecurring: true });
    const target = (await getBudgetYearByYear(2027))!;
    const january = await read(2027, 1);
    const copy = (await getExpensesByYear(target.id)).find(
      (item) => item.budgetMonthId === january.id,
    )!;
    expect(copy.recurringRuleId).not.toBe(rent.recurringRuleId);

    await deleteExpense({ expenseId: copy.id, applyToFuture: true });

    expect(await getExpensesByYear(target.id)).toEqual([]);
    expect(await getExpensesByYear(source.id)).toHaveLength(12);
  });

  it('copies the series still in force, ignoring changes made only to December', async () => {
    const gym = await addRecurring(3, 3_000, 'Gimnasio');
    await deleteExpense({ expenseId: gym.id, applyToFuture: true });
    await updateExpense({
      expenseId: (await december()).id,
      amount: 9_900,
      description: 'Alquiler',
      applyToFuture: false,
    });

    expect((await getBudgetExtension(2027))?.recurring).toEqual([
      { group: 'needs', categoryId: 'housing', amount: 5_000, description: 'Alquiler', day: 31 },
    ]);
  });

  it('can leave the recurring expenses out', async () => {
    await extendBudget(2027, { monthlyIncome: 100_000, includeRecurring: false });

    expect(await getExpensesByYear((await getBudgetYearByYear(2027))!.id)).toEqual([]);
    expect((await read(2027, 6)).monthlyIncome).toBe(100_000);
  });

  it('completes a year that a single movement created, keeping what it has', async () => {
    const { month } = await ensureBudgetForMovement('2027-02-20', source);
    const input = { budgetMonthId: month.id, group: 'needs' as const, categoryId: 'housing' };
    await addExpense({ ...input, amount: 700, description: 'Viaje' });
    await addExpense({ ...input, amount: 5_500, description: 'Alquiler', isRecurring: true });

    expect((await getBudgetExtension(2027))?.recurring).toEqual([]);
    await extendBudget(2027, { monthlyIncome: 100_000, includeRecurring: true });

    expect((await read(2027, 2)).allocations[0]).toMatchObject({ allocated: 60_000, spent: 6_200 });
    expect((await read(2027, 1)).allocations[0]).toMatchObject({ allocated: 60_000, spent: 0 });
  });

  it('still copies a series that only shares category and description with a present one', async () => {
    await addRecurring(1, 1_000, '');
    await addRecurring(1, 1_500, '');
    const { month } = await ensureBudgetForMovement('2027-01-20', source);
    await addExpense({
      budgetMonthId: month.id,
      group: 'needs',
      categoryId: 'housing',
      amount: 1_000,
      description: '',
      isRecurring: true,
    });

    const amounts = (await getBudgetExtension(2027))?.recurring.map((item) => item.amount).sort();
    expect(amounts).toEqual([1_500, 5_000]);
  });

  it('copies a series again when the one in the target year was fully removed', async () => {
    const { month } = await ensureBudgetForMovement('2027-01-20', source);
    const mistake = await addExpense({
      budgetMonthId: month.id,
      group: 'needs',
      categoryId: 'housing',
      amount: 5_000,
      description: 'Alquiler',
      isRecurring: true,
    });
    expect((await getBudgetExtension(2027))?.recurring).toEqual([]);

    await deleteExpense({ expenseId: mistake.id, applyToFuture: true });

    expect((await getBudgetExtension(2027))?.recurring).toMatchObject([{ amount: 5_000 }]);
  });

  it('adds the months and allocations a year was missing', async () => {
    const partial = await createBudgetYear({ monthlyIncome: 0, year: 2027, currency: 'EUR' });
    const march = await createBudgetMonth({ budgetYearId: partial.id, year: 2027, month: 3 });
    await createBudgetAllocation({ budgetMonthId: march.id, group: 'needs', allocated: 0 });

    await extendBudget(2027, { monthlyIncome: 100_000, includeRecurring: true });

    expect((await getBudgetYearByYear(2027))?.id).toBe(partial.id);
    expect((await read(2027, 3)).id).toBe(march.id);
    for (const month of [1, 3, 12]) {
      expect((await read(2027, month)).allocations).toMatchObject([
        { group: 'needs', allocated: 50_000, spent: 5_000 },
        { group: 'wants', allocated: 30_000, spent: 0 },
        { group: 'savings', allocated: 20_000, spent: 0 },
      ]);
    }
  });

  it('skips years without income and needs an earlier budget to copy from', async () => {
    await ensureBudgetForMovement('2027-02-20', source);

    expect((await getBudgetExtension(2028))?.source.year).toBe(2026);
    expect(await getBudgetExtension(2026)).toBeNull();
    expect(await getBudgetExtension(2025)).toBeNull();
    await expect(extendBudget(2025, { monthlyIncome: 1, includeRecurring: true })).rejects.toThrow(
      'No budget to extend to 2025',
    );
  });

  it('can be retried after a failed save without duplicating anything', async () => {
    await ensureBudgetForMovement('2027-01-01', source);
    const failure = await abortOnWrite(20);
    const input = { monthlyIncome: 100_000, includeRecurring: true };

    await expect(extendBudget(2027, input)).rejects.toThrow();
    failure.mockRestore();
    expect((await read(2027, 1)).monthlyIncome).toBe(0);

    await extendBudget(2027, input);
    expect(await getExpensesByYear((await getBudgetYearByYear(2027))!.id)).toHaveLength(12);
    expect((await read(2027, 12)).allocations[0]).toMatchObject({
      allocated: 60_000,
      spent: 5_000,
    });
  });
});
