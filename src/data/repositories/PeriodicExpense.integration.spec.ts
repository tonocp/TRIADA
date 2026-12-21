import type { Expense } from '@/domain/entities';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  addExpense,
  createYearWithAllocations,
  deleteExpense,
  endRecurringSeries,
  ensureBudgetForMovement,
  ensureBudgetYear,
  exportDatabase,
  findRecurringOccurrence,
  getBudgetMonth,
  getBudgetYearByYear,
  getExpensesByMonthAndGroup,
  getExpensesByYear,
  getPeriodicExpenses,
  importDatabase,
  updateExpense,
} from './BudgetRepository';
import { closeFakeDatabase, openFakeDatabase } from './testSupport';

const TODAY = '2026-12-18';

async function addPeriodic(date: string, repeatMonths: number, amount = 60_000): Promise<Expense> {
  const { month } = await ensureBudgetForMovement(date, null);
  return addExpense({
    budgetMonthId: month.id,
    group: 'needs',
    amount,
    description: 'Seguro',
    date,
    repeatMonths,
  });
}

async function payments(year: number): Promise<[string | undefined, number][]> {
  const budget = (await ensureBudgetYear(year))!;
  const expenses = await getExpensesByYear(budget.id);
  return expenses
    .map(({ date, amount }): [string | undefined, number] => [date, amount])
    .sort(([left], [right]) => String(left).localeCompare(String(right)));
}

async function needsSpent(year: number, month: number): Promise<number> {
  const budget = (await getBudgetYearByYear(year))!;
  const record = (await getBudgetMonth(budget.id, month))!;
  return record.allocations.find(({ group }) => group === 'needs')!.spent;
}

describe('periodic expenses', () => {
  beforeEach(async () => {
    openFakeDatabase();
    await createYearWithAllocations(200_000, 2026, 'EUR');
  });

  afterEach(closeFakeDatabase);

  it('records the whole payment only in the months it is due', async () => {
    await addPeriodic('2026-01-31', 3);

    expect(await payments(2026)).toEqual([
      ['2026-01-31', 60_000],
      ['2026-04-30', 60_000],
      ['2026-07-31', 60_000],
      ['2026-10-31', 60_000],
    ]);
    expect(await needsSpent(2026, 4)).toBe(60_000);
    expect(await needsSpent(2026, 5)).toBe(0);
  });

  it('keeps its rhythm when years are continued', async () => {
    await addPeriodic('2026-11-15', 6);

    expect(await payments(2027)).toEqual([
      ['2027-05-15', 60_000],
      ['2027-11-15', 60_000],
    ]);
    expect(await needsSpent(2027, 5)).toBe(60_000);
    expect(await needsSpent(2027, 6)).toBe(0);
  });

  it('repeats every chosen number of months, even when it does not divide a year', async () => {
    await addPeriodic('2026-02-20', 5);

    expect((await payments(2026)).map(([date]) => date)).toEqual([
      '2026-02-20',
      '2026-07-20',
      '2026-12-20',
    ]);
    expect((await payments(2027)).map(([date]) => date)).toEqual(['2027-05-20', '2027-10-20']);
  });

  it('turns an expense repeated every month into a monthly recurring one', async () => {
    const expense = await addPeriodic('2026-10-05', 1);

    expect(expense.recurringRuleId).not.toBeNull();
    expect(expense.repeatMonths).toBeUndefined();
    expect((await payments(2026)).map(([date]) => date)).toEqual([
      '2026-10-05',
      '2026-11-05',
      '2026-12-05',
    ]);
    expect(await getPeriodicExpenses(TODAY)).toEqual([]);
  });

  it('refuses an invalid interval', async () => {
    for (const invalid of [0, -3, 2.5]) {
      await expect(addPeriodic('2026-03-10', invalid)).rejects.toThrow('Invalid repeat interval');
    }
    expect(await payments(2026)).toEqual([]);
  });

  it('skips the years in between when it is paid every two years', async () => {
    await addPeriodic('2026-03-10', 24);

    expect(await payments(2027)).toEqual([]);
    expect(await payments(2028)).toEqual([['2028-03-10', 60_000]]);
  });

  it('tells how often an expense repeats wherever it is read', async () => {
    const first = await addPeriodic('2026-03-10', 12);
    const [read] = await getExpensesByMonthAndGroup(first.budgetMonthId, 'needs');
    const scope = { ruleId: first.recurringRuleId!, year: 2026, month: 3, onlyMonth: true };

    expect(first.repeatMonths).toBe(12);
    expect(read?.repeatMonths).toBe(12);
    expect((await findRecurringOccurrence(scope))?.repeatMonths).toBe(12);

    await endRecurringSeries({ ruleId: first.recurringRuleId!, year: 2027, month: 3 });
    const detail = { expenseId: first.id, amount: 1_000, description: '' };
    expect((await updateExpense(detail)).repeatMonths).toBe(12);
    const detached = await updateExpense({ ...detail, applyToFuture: false });
    expect(detached.repeatMonths).toBeUndefined();
  });

  it('lists each series with its next payment, even in a year not created yet', async () => {
    const yearly = await addPeriodic('2026-03-10', 12);
    await addPeriodic('2026-12-18', 6, 5_000);
    await addExpense({
      budgetMonthId: yearly.budgetMonthId,
      group: 'needs',
      amount: 1_000,
      description: 'Luz',
      date: '2026-03-01',
      isRecurring: true,
    });

    expect(await getPeriodicExpenses(TODAY)).toEqual([
      expect.objectContaining({ amount: 5_000, intervalMonths: 6, nextDate: '2026-12-18' }),
      {
        id: yearly.recurringRuleId,
        group: 'needs',
        categoryId: yearly.categoryId,
        amount: 60_000,
        description: 'Seguro',
        intervalMonths: 12,
        nextDate: '2027-03-10',
      },
    ]);
    expect(await getBudgetYearByYear(2027)).toBeNull();
  });

  it('changes the price from one payment onwards and keeps the past ones', async () => {
    const first = await addPeriodic('2026-03-10', 12);
    await ensureBudgetYear(2027);
    const next = await findRecurringOccurrence({
      ruleId: first.recurringRuleId!,
      year: 2027,
      month: 3,
      onlyMonth: true,
    });
    await updateExpense({ expenseId: next!.id, amount: 65_000, description: 'Seguro' });

    expect(await payments(2026)).toEqual([['2026-03-10', 60_000]]);
    expect(await payments(2027)).toEqual([['2027-03-10', 65_000]]);
    expect(await payments(2028)).toEqual([['2028-03-10', 65_000]]);
  });

  it('moves on to the following payment when one is removed or changed on its own', async () => {
    const first = await addPeriodic('2026-03-10', 12);
    await ensureBudgetYear(2027);
    const next = await findRecurringOccurrence({
      ruleId: first.recurringRuleId!,
      year: 2027,
      month: 3,
      onlyMonth: true,
    });
    await deleteExpense({ expenseId: next!.id, applyToFuture: false });

    expect(await payments(2027)).toEqual([]);
    expect(await getPeriodicExpenses(TODAY)).toMatchObject([{ nextDate: '2028-03-10' }]);
    expect(await payments(2028)).toEqual([['2028-03-10', 60_000]]);
  });

  it('has no next payment once it has ended', async () => {
    const first = await addPeriodic('2026-03-10', 12);
    await endRecurringSeries({ ruleId: first.recurringRuleId!, year: 2027, month: 3 });

    expect(await getPeriodicExpenses(TODAY)).toEqual([]);
    expect(await payments(2026)).toHaveLength(1);
    expect(await payments(2027)).toEqual([]);
  });

  it('has no next payment past a year that was set up on its own', async () => {
    await addPeriodic('2026-03-10', 12);
    await createYearWithAllocations(250_000, 2027, 'EUR');

    expect(await payments(2028)).toEqual([]);
    expect(await getPeriodicExpenses(TODAY)).toEqual([]);
  });

  it('survives a backup', async () => {
    await addPeriodic('2026-03-10', 12);
    await importDatabase(JSON.parse(JSON.stringify(await exportDatabase())));

    expect(await getPeriodicExpenses(TODAY)).toMatchObject([{ intervalMonths: 12 }]);
    expect(await payments(2027)).toEqual([['2027-03-10', 60_000]]);
  });
});
