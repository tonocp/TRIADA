import type { BudgetMonth, BudgetYear, Expense } from '@/domain/entities';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addExpense,
  budgetExists,
  clearDatabase,
  createBudgetAllocation,
  createBudgetMonth,
  createCategory,
  createYearWithAllocations,
  deleteExpense,
  endRecurringSeries,
  ensureBudgetForMovement,
  ensureBudgetYear,
  exportDatabase,
  findRecurringOccurrence,
  getActiveBudgetYear,
  getBudgetMonth,
  getBudgetYearByYear,
  getCategoriesByGroup,
  getExpensesByYear,
  saveOneOffIncome,
  updateExpense,
} from './BudgetRepository';
import { abortOnWrite, closeFakeDatabase, openFakeDatabase, seedEmptyYear } from './testSupport';

beforeEach(() => {
  openFakeDatabase();
});

afterEach(closeFakeDatabase);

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

    await editFrom(1, 7_000);
    expect(await spentByMonth()).toEqual(year(7_000, { 3: 8_500, 5: 0 }));

    await deleteExpense({ expenseId: january.id, applyToFuture: true });
    expect(await spentByMonth()).toEqual(year(0, { 3: 8_500 }));
  });

  it('finds the first occurrence left from a month on, or only in that month', async () => {
    const september = (await occurrence(9))!;
    await deleteExpense({ expenseId: september.id, applyToFuture: false });
    const search = { ruleId: january.recurringRuleId!, year: 2026, month: 9, onlyMonth: false };

    expect(await findRecurringOccurrence(search)).toEqual(await occurrence(10));
    expect(await findRecurringOccurrence({ ...search, onlyMonth: true })).toBeNull();
    expect(await findRecurringOccurrence({ ...search, month: 8, onlyMonth: true })).toEqual(
      await occurrence(8),
    );
    expect(await findRecurringOccurrence({ ...search, year: 2027 })).toBeNull();
  });

  it('ends a series from a month with no occurrences left so it is not copied', async () => {
    const ruleId = january.recurringRuleId!;
    await updateExpense({
      expenseId: (await occurrence(12))!.id,
      amount: 8_500,
      description: 'Luz',
      applyToFuture: false,
    });
    const next = (await ensureBudgetYear(2027))!;
    expect(await getExpensesByYear(next.id)).toHaveLength(12);
    expect(await endRecurringSeries({ ruleId, year: 2025, month: 1 })).toBe(false);

    expect(await endRecurringSeries({ ruleId, year: 2026, month: 12 })).toBe(true);

    expect(await getExpensesByYear(next.id)).toEqual([]);
    expect(await spentByMonth()).toEqual(year(6_000, { 12: 8_500 }));
    expect(await endRecurringSeries({ ruleId, year: 2026, month: 12 })).toBe(false);
    expect(await endRecurringSeries({ ruleId: 'missing', year: 2026, month: 12 })).toBe(false);
  });

  async function editFrom(month: number, amount: number): Promise<void> {
    await updateExpense({
      expenseId: (await occurrence(month))!.id,
      amount,
      description: 'Luz',
      applyToFuture: true,
    });
  }

  it('keeps a single series when it is edited from a later month', async () => {
    await editFrom(7, 7_500);

    expect(await spentByMonth()).toEqual([...year(6_000).slice(0, 6), ...year(7_500).slice(6)]);
    const expenses = await getExpensesByYear(budgetYear.id);
    expect(new Set(expenses.map((expense) => expense.recurringRuleId))).toEqual(
      new Set([january.recurringRuleId]),
    );
  });

  it('reaches every following month when an earlier month is edited afterwards', async () => {
    await editFrom(7, 7_500);
    await editFrom(3, 8_000);

    expect(await spentByMonth()).toEqual(year(8_000, { 1: 6_000, 2: 6_000 }));
  });

  it('ends every following month even if the series was edited in between', async () => {
    await editFrom(7, 7_500);
    await deleteExpense({ expenseId: (await occurrence(3))!.id, applyToFuture: true });

    expect(await spentByMonth()).toEqual(year(0, { 1: 6_000, 2: 6_000 }));
  });

  it.each([
    [
      'adding',
      () =>
        addExpense({
          budgetMonthId: months[0]!.id,
          group: 'needs',
          amount: 1_000,
          description: 'Agua',
          isRecurring: true,
        }),
    ],
    [
      'editing',
      () =>
        updateExpense({
          expenseId: january.id,
          group: 'wants',
          categoryId: 'dining',
          amount: 9_000,
          description: 'Viaje',
        }),
    ],
    ['ending', () => deleteExpense({ expenseId: january.id })],
  ])('changes nothing when %s a series fails halfway', async (_name, change) => {
    await getCategoriesByGroup('wants');
    const expenses = await getExpensesByYear(budgetYear.id);
    const failure = await abortOnWrite(8);

    await expect(change()).rejects.toThrow();
    failure.mockRestore();

    expect(await spentByMonth()).toEqual(Array(12).fill(6_000));
    expect(await getExpensesByYear(budgetYear.id)).toEqual(expenses);
  });

  it('erases every budget, movement and custom category at once', async () => {
    await createCategory({ group: 'needs', name: 'Mascota' });
    await saveOneOffIncome({ date: '2026-01-10', amount: 5_000, description: 'Extra' });

    await clearDatabase();

    const { data } = await exportDatabase();
    expect(Object.values(data).flat()).toEqual([]);
    expect(await budgetExists()).toBe(false);
    expect((await getCategoriesByGroup('needs')).every((item) => item.isDefault)).toBe(true);
  });
});

describe('ensureBudgetForMovement with a real store', () => {
  const split = { needs: 60, wants: 20, savings: 20 };

  it('continues a missing year once with the previous income and settings', async () => {
    const { budgetYear } = await createYearWithAllocations(100_000, 2026, 'USD', split);

    const created = await ensureBudgetForMovement('2027-02-20', budgetYear);
    const reused = await ensureBudgetForMovement('2027-02-20', budgetYear);

    expect(created.budget).toMatchObject({ year: 2027, currency: 'USD', split });
    expect(created.month).toMatchObject({ month: 2, monthlyIncome: 100_000 });
    expect(reused.budget.id).toBe(created.budget.id);
    expect(reused.month.id).toBe(created.month.id);
    expect((await getBudgetYearByYear(2026))?.id).toBe(budgetYear.id);
  });

  it('opens the current year even when a movement created a later one', async () => {
    const { budgetYear } = await createYearWithAllocations(100_000, 2026, 'EUR', split);
    const { budget: later } = await ensureBudgetForMovement('2028-03-05', budgetYear);
    vi.useFakeTimers({ now: new Date(2027, 0, 15, 12), toFake: ['Date'] });

    try {
      expect(await getActiveBudgetYear()).toMatchObject({ year: 2027, monthlyIncome: 100_000 });
      vi.setSystemTime(new Date(2025, 0, 15, 12));
      expect((await getActiveBudgetYear())?.id).toBe(later.id);
    } finally {
      vi.useRealTimers();
    }
  });

  it('leaves no half-created year behind when saving it fails, so a retry is complete', async () => {
    const { budgetYear } = await createYearWithAllocations(100_000, 2026, 'EUR', split);
    const failure = await abortOnWrite(20);

    await expect(ensureBudgetForMovement('2027-01-20', budgetYear)).rejects.toThrow();
    failure.mockRestore();
    expect(await getBudgetYearByYear(2027)).toBeNull();

    const { budget } = await ensureBudgetForMovement('2027-01-20', budgetYear);
    const december = await getBudgetMonth(budget.id, 12);
    expect(december?.allocations).toHaveLength(3);
  });

  it('never returns a year that has no months', async () => {
    await seedEmptyYear({ monthlyIncome: 100_000, year: 2026, currency: 'EUR', split });

    expect(await getBudgetYearByYear(2026)).toBeNull();
  });

  it('completes missing months and allocations without touching the existing ones', async () => {
    const budget = await seedEmptyYear({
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
