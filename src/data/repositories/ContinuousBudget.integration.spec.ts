import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addExpense,
  createBudgetMonth,
  createYearWithAllocations,
  deleteExpense,
  ensureBudgetForMovement,
  ensureBudgetYear,
  exportDatabase,
  findRecurringOccurrence,
  getActiveBudgetYear,
  getBudgetMonth,
  getBudgetYearByYear,
  getExpensesByYear,
  importDatabase,
  saveOneOffIncome,
  softDeleteCategoryAndReassign,
  updateBudgetSplitFromCurrentMonth,
  updateExpense,
  updateMonthlyIncomeFromMonth,
} from './BudgetRepository';
import { abortOnWrite, closeFakeDatabase, openFakeDatabase, seedEmptyYear } from './testSupport';

const split = { needs: 60, wants: 20, savings: 20 };

async function month(year: number, number: number) {
  const budget = (await getBudgetYearByYear(year))!;
  return (await getBudgetMonth(budget.id, number))!;
}

describe('continuous budget', () => {
  beforeEach(async () => {
    openFakeDatabase();
    vi.useFakeTimers({ now: new Date(2026, 5, 15, 12), toFake: ['Date'] });
    await createYearWithAllocations(100_000, 2026, 'EUR');
  });

  afterEach(async () => {
    vi.useRealTimers();
    await closeFakeDatabase();
  });

  it('updates all existing years from this month, without changing past goals or saved movements', async () => {
    await createYearWithAllocations(120_000, 2027, 'EUR');
    const june = await month(2026, 6);
    await addExpense({ budgetMonthId: june.id, amount: 1_000, description: '', group: 'needs' });
    const extra = await saveOneOffIncome({
      date: '2026-06-05',
      amount: 10_000,
      description: 'Regalo',
    });

    await updateBudgetSplitFromCurrentMonth(split);
    const backup = await exportDatabase();
    await importDatabase(JSON.parse(JSON.stringify(backup)));

    expect(await month(2026, 5)).toMatchObject({ split: { needs: 50 } });
    expect((await month(2026, 5)).allocations[0]?.allocated).toBe(50_000);
    const updatedJune = await month(2026, 6);
    expect(updatedJune.allocations[0]).toMatchObject({ allocated: 65_000, spent: 1_000 });
    expect(updatedJune.oneOffIncomes).toEqual([extra]);
    expect((await month(2027, 1)).allocations[0]?.allocated).toBe(72_000);
    await ensureBudgetYear(2028);
    expect((await month(2028, 1)).allocations[0]?.allocated).toBe(72_000);
    expect((await getActiveBudgetYear())?.split).toEqual(split);

    const historical = await saveOneOffIncome({
      date: '2026-05-01',
      amount: 100,
      description: 'Extra',
    });
    expect(historical.split).toMatchObject({ needs: 50 });
  });

  it('carries forward the latest income and active series without repeating one-off changes', async () => {
    const budget = (await getBudgetYearByYear(2026))!;
    await updateMonthlyIncomeFromMonth({
      budgetYearId: budget.id,
      fromMonth: 10,
      monthlyIncome: 125_000,
    });
    await updateBudgetSplitFromCurrentMonth(split);
    const december = await month(2026, 12);
    const current = await addExpense({
      budgetMonthId: december.id,
      group: 'needs',
      amount: 1_000,
      description: 'Activo',
      date: '2026-12-31',
      repeatMonths: 1,
    });
    const ended = await addExpense({
      budgetMonthId: december.id,
      group: 'needs',
      amount: 2_000,
      description: 'Cancelado',
      date: '2026-12-01',
      repeatMonths: 1,
    });
    await deleteExpense({ expenseId: ended.id, applyToFuture: true });
    await saveOneOffIncome({ date: '2026-12-31', amount: 10_000, description: 'Extra' });

    vi.setSystemTime(new Date(2027, 0, 1, 12));
    const [active, movement] = await Promise.all([
      getActiveBudgetYear(),
      ensureBudgetForMovement('2027-02-11', budget),
    ]);
    expect(active?.id).toBe(movement.budget.id);
    expect(movement.month).toMatchObject({ monthlyIncome: 125_000, oneOffIncomes: [] });
    expect(movement.month.allocations[0]).toMatchObject({ allocated: 75_000, spent: 1_000 });
    const expenses = await getExpensesByYear(movement.budget.id);
    expect(expenses).toHaveLength(12);
    expect(expenses).toContainEqual(
      expect.objectContaining({ date: '2027-02-28', recurringRuleId: current.recurringRuleId }),
    );

    await deleteExpense({ expenseId: current.id, applyToFuture: true });
    expect(await getExpensesByYear(movement.budget.id)).toEqual([]);
    await ensureBudgetYear(2028);
    expect(await getExpensesByYear((await getBudgetYearByYear(2028))!.id)).toEqual([]);
  });

  it('updates an already prepared year but preserves a later explicit income change', async () => {
    const budget = (await getBudgetYearByYear(2026))!;
    const next = (await ensureBudgetYear(2027))!;
    await updateMonthlyIncomeFromMonth({
      budgetYearId: next.id,
      fromMonth: 3,
      monthlyIncome: 130_000,
    });
    await updateMonthlyIncomeFromMonth({
      budgetYearId: budget.id,
      fromMonth: 11,
      monthlyIncome: 110_000,
    });
    expect((await month(2027, 2)).monthlyIncome).toBe(110_000);
    expect((await month(2027, 3)).monthlyIncome).toBe(130_000);
  });

  it('keeps the previous split everywhere if a write fails', async () => {
    await createYearWithAllocations(120_000, 2027, 'EUR');
    const failure = await abortOnWrite(4);
    await expect(updateBudgetSplitFromCurrentMonth(split)).rejects.toThrow();
    failure.mockRestore();
    expect((await getActiveBudgetYear())?.split.needs).toBe(50);
    expect((await month(2026, 6)).allocations[0]?.allocated).toBe(50_000);
    expect((await month(2027, 1)).allocations[0]?.allocated).toBe(60_000);
  });

  it('saves the new split when no one has opened the current year yet', async () => {
    vi.setSystemTime(new Date(2027, 0, 1, 12));
    await updateBudgetSplitFromCurrentMonth(split);
    expect((await month(2026, 12)).allocations[0]?.allocated).toBe(50_000);
    expect((await month(2027, 1)).allocations[0]?.allocated).toBe(60_000);
  });

  it('completes a legacy draft with the prior plan, keeping the recorded movements', async () => {
    const december = await month(2026, 12);
    const first = await addExpense({
      budgetMonthId: december.id,
      group: 'needs',
      amount: 1_000,
      description: 'Luz',
      date: '2026-12-31',
      repeatMonths: 1,
    });
    const backup = await exportDatabase();
    backup.data.recurring_expense_rules = backup.data.recurring_expense_rules.map((row) => {
      const { day: _, ...rule } = row as Record<string, unknown>;
      return rule;
    });
    await importDatabase(backup);

    const draft = await createYearWithAllocations(0, 2027, 'EUR');
    const january = draft.months[0]!;
    await addExpense({
      budgetMonthId: january.id,
      group: 'needs',
      amount: 1_500,
      description: 'Luz',
      repeatMonths: 1,
    });
    await addExpense({
      budgetMonthId: january.id,
      group: 'needs',
      amount: 300,
      description: 'Viaje',
    });
    const empty = await seedEmptyYear({ monthlyIncome: 0, year: 2028, currency: 'EUR' });
    const february = await createBudgetMonth({ budgetYearId: empty.id, year: 2028, month: 2 });

    expect((await ensureBudgetYear(2027))?.id).toBe(draft.budgetYear.id);
    expect((await month(2027, 1)).allocations[0]).toMatchObject({
      allocated: 50_000,
      spent: 1_800,
    });
    expect((await ensureBudgetYear(2028))?.id).toBe(empty.id);
    expect((await month(2028, 2)).id).toBe(february.id);
    expect(
      (await getExpensesByYear(empty.id)).filter((expense) => expense.description === 'Luz'),
    ).not.toContainEqual(expect.objectContaining({ recurringRuleId: first.recurringRuleId }));
  });

  it('respects recurring expenses independently set up under the old annual flow', async () => {
    await createYearWithAllocations(120_000, 2027, 'EUR');
    await ensureBudgetYear(2028);
    const december = await month(2026, 12);
    await addExpense({
      budgetMonthId: december.id,
      group: 'needs',
      amount: 1_000,
      description: 'Luz',
      date: '2026-12-31',
      repeatMonths: 1,
    });
    expect((await month(2027, 1)).allocations[0]?.spent).toBe(0);
    expect((await month(2028, 1)).allocations[0]?.spent).toBe(0);
  });

  it('prefers the year with monthly records over an empty legacy duplicate', async () => {
    const original = (await getBudgetYearByYear(2026))!;
    vi.setSystemTime(new Date(2026, 6, 1, 12));
    await seedEmptyYear({ monthlyIncome: 0, year: 2026, currency: 'EUR' });
    expect((await ensureBudgetYear(2026))?.id).toBe(original.id);
  });

  it('finds the next occurrence of a series in the following year', async () => {
    const december = await month(2026, 12);
    const first = await addExpense({
      budgetMonthId: december.id,
      group: 'needs',
      amount: 1_000,
      description: 'Luz',
      date: '2026-12-31',
      repeatMonths: 1,
    });
    await ensureBudgetYear(2027);
    await deleteExpense({ expenseId: first.id, applyToFuture: false });
    const scope = { ruleId: first.recurringRuleId!, year: 2026, month: 12 };

    expect(await findRecurringOccurrence({ ...scope, year: 2027, month: 1 })).toMatchObject({
      date: '2027-01-31',
      recurringRuleId: first.recurringRuleId,
    });
    expect(await findRecurringOccurrence(scope)).toBeNull();
  });

  it('finds the occurrence of a month that a duplicate year repeats', async () => {
    const december = await month(2026, 12);
    const first = await addExpense({
      budgetMonthId: december.id,
      group: 'needs',
      amount: 1_000,
      description: 'Luz',
      date: '2026-12-31',
      repeatMonths: 1,
    });
    const duplicate = await seedEmptyYear({ monthlyIncome: 0, year: 2026, currency: 'EUR' });
    const backup = await exportDatabase();
    const original = backup.data.budget_months.find(
      (row) => (row as { id: string }).id === december.id,
    )!;
    backup.data.budget_months.unshift({
      ...original,
      id: '00000000-duplicate-december',
      budget_year_id: duplicate.id,
    });
    await importDatabase(backup);

    expect(
      await findRecurringOccurrence({ ruleId: first.recurringRuleId!, year: 2026, month: 12 }),
    ).toMatchObject({ id: first.id });
  });

  it('keeps a new series going into a continued year despite an empty legacy duplicate', async () => {
    await ensureBudgetYear(2027);
    vi.setSystemTime(new Date(2026, 6, 1, 12));
    await seedEmptyYear({ monthlyIncome: 0, year: 2027, currency: 'EUR' });
    const december = await month(2026, 12);
    await addExpense({
      budgetMonthId: december.id,
      group: 'needs',
      amount: 1_000,
      description: 'Luz',
      date: '2026-12-31',
      repeatMonths: 1,
    });
    expect((await month(2027, 1)).allocations[0]?.spent).toBe(1_000);
  });

  it('changes the income of the chosen year when a duplicate year has its own months', async () => {
    const budget = (await getBudgetYearByYear(2026))!;
    const duplicate = await seedEmptyYear({ monthlyIncome: 0, year: 2026, currency: 'EUR' });
    for (let number = 3; number <= 12; number++) {
      await createBudgetMonth({ budgetYearId: duplicate.id, year: 2026, month: number });
    }
    await updateMonthlyIncomeFromMonth({
      budgetYearId: budget.id,
      fromMonth: 3,
      monthlyIncome: 120_000,
    });
    const months = await Promise.all([3, 6, 12].map((number) => getBudgetMonth(budget.id, number)));
    expect(months.map((entry) => entry?.monthlyIncome)).toEqual([120_000, 120_000, 120_000]);
  });

  it('does not backdate an edit in a later year when a gap is opened afterwards', async () => {
    const december = await month(2026, 12);
    await addExpense({
      budgetMonthId: december.id,
      group: 'needs',
      amount: 1_000,
      description: 'Luz',
      date: '2026-12-31',
      repeatMonths: 1,
    });
    const later = (await ensureBudgetYear(2028))!;
    const expenses = await getExpensesByYear(later.id);
    const january = expenses.find((expense) => expense.date === '2028-01-31')!;
    await updateExpense({
      expenseId: january.id,
      amount: 2_000,
      description: 'Luz',
      categoryId: 'food',
      applyToFuture: true,
    });
    await softDeleteCategoryAndReassign({
      group: 'needs',
      categoryId: 'housing',
      replacementCategoryId: 'transport',
    });

    const gap = (await ensureBudgetYear(2027))!;
    expect((await month(2027, 1)).allocations[0]?.spent).toBe(1_000);
    expect(await getExpensesByYear(gap.id)).toContainEqual(
      expect.objectContaining({ categoryId: 'transport', date: '2027-01-31' }),
    );
    expect((await month(2028, 1)).allocations[0]?.spent).toBe(2_000);
    await ensureBudgetYear(2029);
    expect((await month(2029, 1)).allocations[0]?.spent).toBe(2_000);
  });
});
