import { closeDatabase } from '@/data/database/indexeddb';
import type { BudgetMonth, BudgetYear, Expense } from '@/domain/entities';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addExpense,
  createBudgetAllocation,
  createBudgetMonth,
  createBudgetYear,
  createYearWithAllocations,
  deleteExpense,
  ensureBudgetForMovement,
  getBudgetMonth,
  getBudgetYearByYear,
  getExpensesByYear,
  updateExpense,
} from './BudgetRepository';

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
});

afterEach(async () => {
  await closeDatabase();
  vi.unstubAllGlobals();
});

describe('recurring expense scope', () => {
  let budgetYear: BudgetYear;
  let months: BudgetMonth[];
  let january: Expense;

  beforeEach(async () => {
    ({ budgetYear, months } = await createYearWithAllocations(100_000, 2026, 'EUR'));
    january = await addExpense({
      budgetMonthId: months[0]!.id,
      group: 'needs',
      amount: 6_000,
      description: 'Luz',
      date: '2026-01-01',
      isRecurring: true,
    });
  });

  async function occurrence(month: number): Promise<Expense | undefined> {
    const expenses = await getExpensesByYear(budgetYear.id);
    return expenses.find((expense) => expense.budgetMonthId === months[month - 1]!.id);
  }

  async function spentByMonth(): Promise<number[]> {
    const spent: number[] = [];
    for (let month = 1; month <= 12; month++) {
      const record = await getBudgetMonth(budgetYear.id, month);
      spent.push(record!.allocations.find((item) => item.group === 'needs')!.spent);
    }
    return spent;
  }

  const year = (amount: number, changes: Record<number, number> = {}) =>
    Array.from({ length: 12 }, (_, index) => changes[index + 1] ?? amount);

  it('ends the series from the whole chosen month and keeps the earlier ones', async () => {
    await deleteExpense({ expenseId: (await occurrence(11))!.id, applyToFuture: true });

    expect(await spentByMonth()).toEqual(year(6_000, { 11: 0, 12: 0 }));
    expect((await occurrence(10))?.date).toBe('2026-10-01');
    expect(await occurrence(11)).toBeUndefined();
  });

  it('edits one month and leaves the rest of the series untouched', async () => {
    const march = await occurrence(3);
    await updateExpense({
      expenseId: march!.id,
      amount: 8_500,
      description: 'Luz',
      applyToFuture: false,
    });

    expect(await spentByMonth()).toEqual(year(6_000, { 3: 8_500 }));
    expect((await occurrence(3))?.recurringRuleId).toBeNull();
    expect((await occurrence(4))?.recurringRuleId).toBe(january.recurringRuleId);
  });

  it('keeps single-month changes when the whole series is edited or ended later', async () => {
    await updateExpense({
      expenseId: (await occurrence(3))!.id,
      amount: 8_500,
      description: 'Luz',
      applyToFuture: false,
    });
    await deleteExpense({ expenseId: (await occurrence(5))!.id, applyToFuture: false });
    expect(await spentByMonth()).toEqual(year(6_000, { 3: 8_500, 5: 0 }));

    await updateExpense({
      expenseId: january.id,
      amount: 7_000,
      description: 'Luz',
      applyToFuture: true,
    });
    expect(await spentByMonth()).toEqual(year(7_000, { 3: 8_500, 5: 0 }));

    await deleteExpense({ expenseId: january.id, applyToFuture: true });
    expect(await spentByMonth()).toEqual(year(0, { 3: 8_500 }));
  });
});

describe('ensureBudgetForMovement with a real store', () => {
  const split = { needs: 60, wants: 20, savings: 20 };

  it('creates a missing year once, without income and with the reference settings', async () => {
    const { budgetYear } = await createYearWithAllocations(100_000, 2026, 'USD', split);

    const created = await ensureBudgetForMovement('2027-02-20', budgetYear);
    const reused = await ensureBudgetForMovement('2027-02-20', budgetYear);

    expect(created.budget).toMatchObject({ year: 2027, currency: 'USD', split });
    expect(created.month).toMatchObject({ month: 2, monthlyIncome: 0 });
    expect(reused.budget.id).toBe(created.budget.id);
    expect(reused.month.id).toBe(created.month.id);
    expect((await getBudgetYearByYear(2026))?.id).toBe(budgetYear.id);
  });

  it('completes missing months and allocations without touching the existing ones', async () => {
    const budget = await createBudgetYear({
      monthlyIncome: 100_000,
      year: 2026,
      currency: 'EUR',
      split,
    });
    const partial = await createBudgetMonth({ budgetYearId: budget.id, year: 2026, month: 1 });
    await createBudgetAllocation({ budgetMonthId: partial.id, group: 'needs', allocated: 123 });

    await ensureBudgetForMovement('2026-01-10', null);
    await ensureBudgetForMovement('2026-02-10', null);

    const allocated = async (month: number) =>
      (await getBudgetMonth(budget.id, month))?.allocations.map((item) => item.allocated);
    expect(await allocated(1)).toEqual([123, 20_000, 20_000]);
    expect(await allocated(2)).toEqual([60_000, 20_000, 20_000]);
  });
});
